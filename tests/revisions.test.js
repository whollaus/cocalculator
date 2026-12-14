import test from 'node:test'
import assert from 'node:assert/strict'
import { compareSheetRevision, contentFingerprint, readSheetRevision, sameStoredContent, writeCheckedRevision } from '../src/services/revisions.js'

const hash = await contentFingerprint('confirmed stored body')
const base = { fileId: '42', path: '/CoCalculator/A.cocalc', etag: 'opened', contentHash: hash, writable: true }
const fresh = { ...base, etag: 'sync-rewrite' }
const failure = status => Object.assign(new Error('DAV request failed'), { status })

test('fingerprints compare the complete stored source, including unknown fields and whitespace', async () => {
	assert.equal(await contentFingerprint('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
	assert.notEqual(await contentFingerprint('{"text":"42","future":1}'), await contentFingerprint('{"text":"42","future":2}'))
	assert.notEqual(await contentFingerprint('{"text":"42"}'), await contentFingerprint('{ "text":"42" }'))
	assert.equal(await contentFingerprint('ciphertext'), await contentFingerprint('ciphertext'))
})

test('unavailable or failing WebCrypto never supplies a weak comparison', async () => {
	assert.equal(await contentFingerprint('abc', null), null)
	assert.equal(await contentFingerprint('abc', { subtle: { digest() { throw new Error('unavailable') } } }), null)
	assert.equal(sameStoredContent({ ...base, contentHash: null }, { ...fresh, contentHash: null }), false)
	assert.equal(sameStoredContent(base, { ...fresh, fileId: '43' }), false)
})

test('an unchanged ETag needs no body request and retains the acknowledged fingerprint', async () => {
	const checked = await compareSheetRevision(base, { ...base, writable: false, contentHash: undefined }, () => assert.fail('unnecessary body read'))
	assert.equal(checked.changed, false)
	assert.equal(checked.metadata.contentHash, hash)
	assert.equal(checked.metadata.writable, false)
})

test('a different ETag is silently adopted only after verifying the same stored content and file identity', async () => {
	const verified = { ...fresh, etag: 'even-newer-rewrite', path: '/CoCalculator/Moved.cocalc', writable: false }
	const checked = await compareSheetRevision(base, { ...fresh, contentHash: undefined }, async () => verified)
	assert.equal(checked.changed, false)
	assert.equal(checked.metadata, verified)
	assert.equal((await compareSheetRevision(base, fresh, async () => ({ ...verified, fileId: '43' }))).changed, true)
})

test('real changes, earlier versions and unknown fields remain remote changes', async () => {
	for (const source of ['another user edit', 'older revision', 'confirmed stored body ']) {
		assert.equal((await compareSheetRevision(base, fresh, async () => ({ ...fresh, contentHash: await contentFingerprint(source) }))).changed, true)
	}
})

test('missing baseline fingerprints stay conservative and verification errors do not become version notices', async () => {
	assert.equal((await compareSheetRevision({ ...base, contentHash: null }, fresh, () => assert.fail('no baseline'))).changed, true)
	assert.equal((await compareSheetRevision(base, { ...fresh, fileId: '43' }, () => assert.fail('wrong identity'))).changed, true)
	await assert.rejects(compareSheetRevision(base, fresh, async () => { throw failure(503) }), { status: 503 })
})

test('verified fingerprints always belong to the DAV response ETag, including a metadata/read race', async () => {
	let reads = 0
	const verified = await readSheetRevision(base, {
		getMetadata: async () => ({ ...fresh, etag: 'metadata', contentHash: undefined }),
		read: async () => { reads++; return { etag: 'body', contentHash: hash, encrypted: true } },
	})
	assert.equal(reads, 2)
	assert.equal(verified.etag, 'body')
	assert.equal(verified.contentHash, hash)
	assert.equal(verified.encrypted, true)
})

test('successful writes need no extra verification', async () => {
	const written = { etag: 'saved' }
	assert.deepEqual(await writeCheckedRevision(base, async target => { assert.equal(target, base); return written }, () => assert.fail('unnecessary verification')), { metadata: base, written })
})

test('a same-content 412 retries exactly once using the verified revision', async () => {
	const attempts = []
	const result = await writeCheckedRevision(base, async target => {
		attempts.push(target.etag)
		if (attempts.length === 1) throw failure(412)
		return { etag: 'saved' }
	}, async () => fresh)
	assert.deepEqual(attempts, ['opened', 'sync-rewrite'])
	assert.equal(result.metadata, fresh)
	assert.equal(result.written.etag, 'saved')
})

test('real changes, missing evidence and replacement files prevent a retry', async () => {
	for (const candidate of [{ ...fresh, contentHash: await contentFingerprint('remote edit') }, { ...fresh, contentHash: null }, { ...fresh, fileId: '43' }]) {
		let attempts = 0
		await assert.rejects(writeCheckedRevision(base, async () => { attempts++; throw failure(412) }, async () => candidate), { status: 412 })
		assert.equal(attempts, 1)
	}
})

test('a real edit between verification and retry is protected by the second conditional write', async () => {
	let attempts = 0, verifications = 0
	await assert.rejects(writeCheckedRevision(base, async () => { attempts++; throw failure(412) }, async () => { verifications++; return fresh }), { status: 412 })
	assert.equal(attempts, 2)
	assert.equal(verifications, 1)
})

test('a moved file can retain its ETag, including older drafts without a fingerprint', async () => {
	const moved = { ...base, path: '/CoCalculator/Moved.cocalc', contentHash: null }
	let attempts = 0
	const result = await writeCheckedRevision({ ...base, contentHash: null }, async target => {
		if (++attempts === 1) throw failure(404)
		assert.equal(target.path, moved.path)
		return { etag: 'saved' }
	}, async () => moved)
	assert.equal(result.metadata, moved)
})

test('permissions, locks and server errors never trigger a content-based write retry', async () => {
	for (const status of [403, 409, 423, 500]) {
		await assert.rejects(writeCheckedRevision(base, async () => { throw failure(status) }, () => assert.fail('must not retry')), { status })
	}
})

test('a reused ETag cannot supersede a verified change in stored bytes', async () => {
	const changed = { ...base, contentHash: await contentFingerprint('different bytes') }
	assert.equal((await compareSheetRevision(base, changed, () => assert.fail('already verified'))).changed, true)
	let writes = 0
	await assert.rejects(writeCheckedRevision(base, async () => { writes++; throw failure(404) }, async () => changed), { status: 412 })
	assert.equal(writes, 1)
})
