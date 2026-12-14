import './helpers/german-diagnostics.js'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createDocument, serializeDocument, setContainerText } from '../src/document.js'
import { createEncryptionContext, decryptDocument, decryptDraftPath, encryptDocument, MAX_STORED_BYTES, parseStoredDocument, serializeStoredDocument, unlockDocument, validateEnvelope } from '../src/services/encryption.js'
import { decodeDraft, draftIndexKey, listDrafts, prepareEncryptedDraft, recoveryRequiresManualCopy, pruneConfirmedDrafts, protectMatchingDrafts, storeDraft } from '../src/services/drafts.js'
import { contentFingerprint } from '../src/services/revisions.js'
import { createDraftWriter } from '../src/services/draft-writer.js'

test('Beim Öffnen nennt ungültiges JSON die tatsächlich gelesene Datei', () => {
	assert.throws(() => parseStoredDocument('{"title":"Test', 'Bericht.cocalc'),
		error => error.cause instanceof SyntaxError && error.message === 'Die Datei „Bericht.cocalc“ enthält kein gültiges JSON.')
})

const password = 'Wolken Kiefern 47! Möwe'
const context = await createEncryptionContext(password)
function sample() {
	const document = createDocument()
	document.title = 'Public sheet name'
	document.color = 'blue'
	document.containers[0].showTotal = true
	document.containers[0].note = 'Geschützte Bereichsnotiz'
	setContainerText(document.containers[0], 'geheim=41\ngeheim+1\n# Vertrauliche Notiz 🔒')
	document.containers[0].lineNotes[document.containers[0].lineIds[1]] = 'Nicht im Klartext speichern'
	return document
}
function storage() {
	const values = new Map()
	return { get length() { return values.size }, key: index => [...values.keys()][index], getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) }
}

test('authenticated round trip preserves source, notes, metadata and stable identities without plaintext in the envelope', async () => {
	const document = sample()
	const source = await serializeStoredDocument(document, context)
	assert.doesNotMatch(source, /geheim|Vertrauliche|Public sheet|Nicht im Klartext|Geschützte Bereichsnotiz|containers|lineNotes/)
	const stored = parseStoredDocument(source)
	assert.equal(stored.document, null)
	assert.equal(stored.encrypted, true)
	const opened = await unlockDocument(stored.envelope, password)
	assert.equal(serializeDocument(opened.document), serializeDocument(document))
	assert.equal(opened.context.key.extractable, false)
	await assert.rejects(crypto.subtle.exportKey('raw', opened.context.key))
	assert.equal(await serializeStoredDocument(document), serializeDocument(document))
})

test('each save has a fresh nonce and a changed password gets an independent salt/key', async () => {
	const document = sample()
	const one = await encryptDocument(document, context), two = await encryptDocument(document, context)
	assert.notEqual(one.iv, two.iv)
	assert.notEqual(one.data, two.data)
	const next = await createEncryptionContext('Anderes Kennwort: 9847!')
	assert.notEqual(next.salt, context.salt)
	await assert.rejects(decryptDocument(one, next))
	await assert.rejects(unlockDocument(one, 'Falsches Kennwort!'))
	assert.equal(serializeDocument(await decryptDocument(two, context)), serializeDocument(document))
})

test('altered ciphertext, nonce, authenticated header and excessive work/size fail closed', async () => {
	const envelope = await encryptDocument(sample(), context)
	const change = value => (value[0] === 'A' ? 'B' : 'A') + value.slice(1)
	for (const field of ['data', 'iv', 'salt']) await assert.rejects(decryptDocument({ ...envelope, [field]: change(envelope[field]) }, context))
	for (const changes of [{ version: 2 }, { cipher: 'AES-CBC' }, { iterations: 1 }, { iterations: 999999999 }, { salt: '' }, { data: 'x'.repeat(MAX_STORED_BYTES) }]) assert.throws(() => validateEnvelope({ ...envelope, ...changes }))
	assert.throws(() => parseStoredDocument(' '.repeat(MAX_STORED_BYTES + 1)))
	await assert.rejects(createEncryptionContext('x'.repeat(4097)))
})

test('new passwords need six Unicode characters and a pre-upgrade sheet can open and save', async () => {
	await assert.rejects(createEncryptionContext('🔒'.repeat(5)), /mindestens 6 Zeichen/)
	await createEncryptionContext('🔒'.repeat(6))
	const source = readFileSync(new URL('./fixtures/legacy-password.cocalc', import.meta.url), 'utf8')
	const { document, context } = await unlockDocument(parseStoredDocument(source).envelope, '1234')
	assert.equal(document.containers[0].text, 'Legacy compatibility = 42')
	setContainerText(document.containers[0], '42 + 1')
	const edited = await encryptDocument(document, context)
	assert.equal((await unlockDocument(edited, '1234')).document.containers[0].text, '42 + 1')
})

test('large Unicode documents stay within the encrypted wire bound and decode without regex/stack overflow', async () => {
	const document = createDocument()
	setContainerText(document.containers[0], Array.from({ length: 49 }, () => '漢'.repeat(1900)).join('\n'))
	const source = await serializeStoredDocument(document, context)
	assert.ok(new TextEncoder().encode(source).length < MAX_STORED_BYTES)
	assert.equal(serializeDocument(await decryptDocument(parseStoredDocument(source).envelope, context)), serializeDocument(document))
})

test('draft recovery stores ciphertext only and preserves account/session/ETag isolation', async () => {
	const local = storage(), document = sample()
	const payload = await encryptDocument(document, context)
	const key = storeDraft(local, 'alice', payload, { fileId: '42', identity: 'file:42', sessionId: 'a', title: document.title, baseEtag: 'old', baseContentHash: 'a'.repeat(64), baseDocument: document })
	assert.doesNotMatch(local.getItem(key), /geheim|Vertrauliche|Nicht im Klartext/)
	const draft = listDrafts(local, 'alice')[0]
	assert.equal(draft.encrypted, true)
	assert.equal(draft.baseDocument, null)
	assert.equal(draft.document, null)
	assert.notEqual(draft.title, document.title)
	assert.ok(!local.getItem(key).includes(document.title))
	assert.ok(!local.getItem(draftIndexKey('alice')).includes(document.title))
	assert.equal(draft.baseEtag, 'old')
	assert.equal(decodeDraft(local.getItem(key), 'new').stale, true)
	assert.deepEqual(listDrafts(local, 'bob'), [])
	assert.equal(serializeDocument(await decryptDocument(draft.envelope, context)), serializeDocument(document))
})

test('opening recovery scrubs historical plaintext labels while preserving account isolation and ciphertext', async () => {
	const local = storage(), document = sample()
	const envelope = await encryptDocument(document, context)
	const label = 'Private heading derived from source'
	const seed = account => {
		const key = storeDraft(local, account, envelope, { fileId: '42' })
		local.setItem(key, JSON.stringify({ ...JSON.parse(local.getItem(key)), title: label }))
		local.setItem(draftIndexKey(account), JSON.stringify([{ key, title: label }]))
		return key
	}
	const alice = seed('alice'), bob = seed('bob')
	const readOnly = Object.create(local)
	readOnly.setItem = () => { throw new Error('Storage unavailable for writes') }
	const [recoverable] = listDrafts(readOnly, 'alice')
	assert.deepEqual(recoverable.envelope, envelope)
	assert.notEqual(recoverable.title, label)
	assert.equal(recoverable.source, local.getItem(alice))
	const [draft] = listDrafts(local, 'alice')
	assert.notEqual(draft.title, label)
	assert.deepEqual(draft.envelope, envelope)
	assert.equal(draft.source, local.getItem(alice))
	assert.ok(!draft.source.includes(label))
	assert.ok(!local.getItem(draftIndexKey('alice')).includes(label))
	assert.ok(local.getItem(bob).includes(label))
	assert.ok(local.getItem(draftIndexKey('bob')).includes(label))
})

test('a filename derived from private source stays out of encrypted drafts, including interrupted first saves', async () => {
	const local = storage(), document = sample()
	document.title = ''
	const heading = 'Private heading used as the filename'
	setContainerText(document.containers[0], '# ' + heading)
	const path = '/CoCalculator/' + heading + '.cocalc'
	for (const fileId of ['42', null]) {
		const metadata = { fileId, identity: fileId ? 'file:42' : 'new:' + document.id, path, pendingPath: path }
		const prepared = await prepareEncryptedDraft(document, metadata, context)
		const key = storeDraft(local, 'alice', prepared.document, prepared.metadata)
		const source = local.getItem(key)
		assert.ok(!source.includes(heading))
		assert.ok(!local.getItem(draftIndexKey('alice')).includes(heading))
		const draft = decodeDraft(source)
		assert.equal(draft.path, null)
		assert.equal(draft.pendingPath, null)
		assert.equal(draft.fileId, fileId)
		if (fileId) assert.equal(draft.sealedPath, undefined)
		else {
			assert.equal(await decryptDraftPath(draft.sealedPath, draft.envelope, context), path)
			const other = await encryptDocument(document, context)
			await assert.rejects(decryptDraftPath(draft.sealedPath, other, context))
			const next = await createEncryptionContext('Anderes Passwort zur Probe')
			await protectMatchingDrafts(local, 'alice', document.id, null, next, context)
			const rotated = decodeDraft(local.getItem(key))
			assert.equal(await decryptDraftPath(rotated.sealedPath, rotated.envelope, next), path)
			assert.ok(!local.getItem(key).includes(heading))
		}
	}
})

test('old encrypted drafts with an unconfirmed filename retain the sheet for manual recovery', async () => {
	const local = storage(), document = sample()
	const envelope = await encryptDocument(document, context)
	const key = storeDraft(local, 'alice', envelope, { identity: 'new:' + document.id })
	const path = '/CoCalculator/Private old destination.cocalc'
	local.setItem(key, JSON.stringify({ ...JSON.parse(local.getItem(key)), pendingPath: path, baseDocument: document }))
	assert.deepEqual(listDrafts(local, 'alice', new Set([key])), [])
	assert.ok(!local.getItem(key).includes(path))
	assert.ok(!local.getItem(key).includes(document.title))
	const draft = decodeDraft(local.getItem(key))
	assert.equal(recoveryRequiresManualCopy(draft), true)
	assert.equal(serializeDocument(await decryptDocument(draft.envelope, context)), serializeDocument(document))
})

test('enabling encryption converts other local drafts without losing unsaved source or touching other accounts/files', async () => {
	const local = storage(), document = sample()
	const a = storeDraft(local, 'alice', document, { fileId: '42', sessionId: 'a' })
	setContainerText(document.containers[0], 'Noch nicht gespeicherte Änderung')
	const b = storeDraft(local, 'alice', document, { fileId: '42', sessionId: 'b' })
	const other = storeDraft(local, 'bob', document, { fileId: '42', sessionId: 'c' })
	await protectMatchingDrafts(local, 'alice', document.id, '42', context)
	assert.equal(decodeDraft(local.getItem(a)).encrypted, true)
	assert.equal((await decryptDocument(decodeDraft(local.getItem(b)).envelope, context)).containers[0].text, document.containers[0].text)
	assert.equal(decodeDraft(local.getItem(other)).encrypted, false)
	const next = await createEncryptionContext('Neues Kennwort 76342!')
	await protectMatchingDrafts(local, 'alice', document.id, '42', next, context)
	assert.equal((await decryptDocument(decodeDraft(local.getItem(b)).envelope, next)).containers[0].text, document.containers[0].text)
	await assert.rejects(decryptDocument(decodeDraft(local.getItem(b)).envelope, context))
})

test('draft jobs cannot resurrect a saved draft or overtake a newer edit', async () => {
	const writer = createDraftWriter(), commits = []
	let release
	const slow = writer.write(() => new Promise(resolve => { release = resolve }), payload => commits.push(payload))
	await writer.write(() => 'newest', payload => commits.push(payload))
	release('obsolete'); await slow
	assert.deepEqual(commits, ['newest'])
	const pending = writer.write(() => new Promise(resolve => { release = resolve }), payload => commits.push(payload))
	writer.invalidate(); release('already saved'); await pending
	assert.deepEqual(commits, ['newest'])
})

test('encryption does not silently ignore or destroy a damaged local draft of the same sheet', async () => {
	const local = storage(), document = sample()
	const key = storeDraft(local, 'alice', document, { fileId: '42', sessionId: 'damaged' })
	local.setItem(key, '{"document":broken')
	await assert.rejects(protectMatchingDrafts(local, 'alice', document.id, '42', context), /beschädigter lokaler Entwurf/)
	assert.equal(local.getItem(key), '{"document":broken')
	await protectMatchingDrafts(local, 'alice', 'different-document', '420', context)
})

test('encrypted recovery requires a confirmed byte-identical envelope for the same file', async () => {
	const local = storage(), document = sample()
	const first = await encryptDocument(document, context)
	const changed = await encryptDocument(document, context)
	const key = storeDraft(local, 'alice', first, { fileId: '42' })
	const confirmed = await contentFingerprint(JSON.stringify(first) + '\n')
	const different = await contentFingerprint(JSON.stringify(changed) + '\n')
	for (const metadata of [{ fileId: '42' }, { fileId: '43', contentHash: confirmed }, { fileId: '42', contentHash: different }]) {
		await pruneConfirmedDrafts(local, 'alice', listDrafts(local, 'alice'), metadata, document.id)
		assert.ok(local.getItem(key))
	}
	await pruneConfirmedDrafts(local, 'alice', listDrafts(local, 'alice'), { fileId: '42', contentHash: confirmed }, document.id)
	assert.equal(local.getItem(key), null)
})
