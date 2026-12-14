import test from 'node:test'
import assert from 'node:assert/strict'
import { setContainerText, createDocument, serializeDocument } from '../src/document.js'
import { createDraftSessionId, decodeDraft, draftIndexKey, draftKey, encodeDraft, listDrafts, newDraftIndexKey, recoveryRequiresManualCopy, removeStoredDraftIfUnchanged, storeDraft } from '../src/services/drafts.js'

function memoryStorage() {
	const values = new Map()
	return {
		get length() { return values.size },
		key: index => [...values.keys()][index] ?? null,
		getItem: key => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, String(value)),
		removeItem: key => values.delete(key),
	}
}

test('recovery listing does not read excluded current drafts and still discovers other tabs', () => {
	const storage = memoryStorage()
	const current = storeDraft(storage, 'alice', createDocument(), { sessionId: 'current' })
	const other = storeDraft(storage, 'alice', createDocument(), { sessionId: 'other' })
	// A lost advisory index must not hide the other tab's recovery data.
	storage.removeItem(draftIndexKey('alice'))
	const read = storage.getItem
	storage.getItem = key => { assert.notEqual(key, current); return read(key) }
	assert.deepEqual(listDrafts(storage, 'alice', new Set([current])).map(draft => draft.key), [other])
})

test('recovery drafts are separated by account and sheet', () => {
	assert.notEqual(draftKey('alice', '42'), draftKey('bob', '42'))
	assert.notEqual(draftKey('alice', '42'), draftKey('alice', '43'))
	assert.notEqual(newDraftIndexKey('alice'), newDraftIndexKey('bob'))
})

test('a draft is safe to resume only on the ETag it was based on', () => {
	const document = createDocument()
	setContainerText(document.containers[0], '12 * 3')
	const source = encodeDraft(document, { baseEtag: 'etag-a', fileId: '42' })
	assert.equal(decodeDraft(source, 'etag-a').stale, false)
	assert.equal(decodeDraft(source, 'etag-b').stale, true)
	assert.equal(decodeDraft(source, 'etag-a').document.containers[0].text, '12 * 3')
})

test('legacy drafts open conservatively as conflicts when a server file exists', () => {
	const legacy = serializeDocument(createDocument())
	assert.equal(decodeDraft(legacy, 'server-etag').stale, true)
	assert.equal(decodeDraft(legacy).stale, false)
})

test('separate page loads keep drafts visible even when the index loses an entry', () => {
	const storage = memoryStorage()
	const firstSession = createDraftSessionId()
	const secondSession = createDraftSessionId()
	assert.notEqual(firstSession, secondSession)
	const first = createDocument()
	setContainerText(first.containers[0], 'Erster Tab')
	const second = createDocument()
	setContainerText(second.containers[0], 'Zweiter Tab')
	const firstKey = storeDraft(storage, 'alice', first, { sessionId: firstSession })
	const secondKey = storeDraft(storage, 'alice', second, { sessionId: secondSession })
	const otherKey = storeDraft(storage, 'bob', createDocument(), { sessionId: 'another-account' })
	storage.setItem(draftIndexKey('alice'), JSON.stringify([{ key: otherKey }]))
	assert.deepEqual(new Set(listDrafts(storage, 'alice').map(draft => draft.key)), new Set([firstKey, secondKey]))
	assert.deepEqual(listDrafts(storage, 'bob').map(draft => draft.key), [otherKey])
	assert.equal(removeStoredDraftIfUnchanged(storage, 'alice', otherKey, storage.getItem(otherKey)), false)
})

test('a draft changed by another tab is not removed after recovery', () => {
	const storage = memoryStorage()
	const document = createDocument()
	const key = storeDraft(storage, 'alice', document, { sessionId: 'old-page' })
	const snapshot = storage.getItem(key)
	setContainerText(document.containers[0], 'Spätere Änderung')
	storeDraft(storage, 'alice', document, { sessionId: 'old-page' })
	assert.equal(removeStoredDraftIfUnchanged(storage, 'alice', key, snapshot), false)
	assert.equal(listDrafts(storage, 'alice')[0].document.containers[0].text, 'Spätere Änderung')
	assert.equal(removeStoredDraftIfUnchanged(storage, 'alice', key, storage.getItem(key)), true)
	assert.equal(listDrafts(storage, 'alice').length, 0)
})

test('existing files resume only with the same ETag and write access', () => {
	const draft = decodeDraft(encodeDraft(createDocument(), { fileId: '42', baseEtag: 'old' }))
	assert.equal(recoveryRequiresManualCopy(draft, { etag: 'old', writable: true }), false)
	assert.equal(recoveryRequiresManualCopy(draft, { etag: 'new', writable: true }), true)
	assert.equal(recoveryRequiresManualCopy(draft, { etag: 'old', writable: false }), true)
	assert.equal(recoveryRequiresManualCopy(draft, null, 404), true)
	assert.equal(recoveryRequiresManualCopy({ ...draft, baseEtag: null }, { etag: 'old', writable: true }), true)
	assert.equal(recoveryRequiresManualCopy({ ...draft, fileId: null, pendingPath: '/CoCalculator/Neu.cocalc' }, null, 412), true)
	assert.equal(recoveryRequiresManualCopy({ ...draft, fileId: null }, null, 404), false)
})

test('new-sheet drafts retain the destination folder ID and legacy drafts use the app root', () => {
	const document = createDocument()
	setContainerText(document.containers[0], '3+4')
	assert.equal(decodeDraft(encodeDraft(document, { creationFolderId: '135' })).creationFolderId, '135')
	assert.equal(decodeDraft(encodeDraft(document)).creationFolderId, '')
	assert.equal(decodeDraft(encodeDraft(document, { creationFolderId: '../bob' })).creationFolderId, '')
})

test('recovery resumes after an identical sync rewrite only with a verified baseline fingerprint', () => {
	const hash = 'a'.repeat(64)
	const draft = decodeDraft(encodeDraft(createDocument(), { fileId: '42', baseEtag: 'old', baseContentHash: hash }))
	const server = { fileId: '42', etag: 'new', contentHash: hash, writable: true }
	assert.equal(draft.baseContentHash, hash)
	assert.equal(recoveryRequiresManualCopy(draft, server), false)
	assert.equal(recoveryRequiresManualCopy(draft, { ...server, etag: 'old', contentHash: 'b'.repeat(64) }), true)
	assert.equal(recoveryRequiresManualCopy(draft, { ...server, etag: 'old', contentHash: null }), true)
	for (const override of [{ writable: false }, { fileId: '43' }, { contentHash: 'b'.repeat(64) }, { contentHash: null }]) {
		assert.equal(recoveryRequiresManualCopy(draft, { ...server, ...override }), true)
	}
	for (const override of [{ baseEtag: null }, { legacy: true }, { baseContentHash: null }]) {
		assert.equal(recoveryRequiresManualCopy({ ...draft, ...override }, server), true)
	}
	assert.equal(recoveryRequiresManualCopy(draft, server, 412), true)
})

test('draft fingerprints are optional and invalid persisted values are discarded', () => {
	const source = encodeDraft(createDocument(), { baseContentHash: 'not-a-hash' })
	assert.equal(decodeDraft(source).baseContentHash, null)
	const stored = JSON.parse(source)
	delete stored.baseContentHash
	assert.equal(decodeDraft(JSON.stringify(stored)).baseContentHash, null)
	stored.baseContentHash = 'bad'
	assert.equal(decodeDraft(JSON.stringify(stored)).baseContentHash, null)
})

test('drafts keep the merge base when space permits and preserve edits when it does not', () => {
	const draft = createDocument()
	const base = structuredClone(draft)
	setContainerText(draft.containers[0], '20 + 22')
	const metadata = { fileId: '42', baseEtag: 'old', baseContentHash: 'a'.repeat(64), baseDocument: base }
	const source = encodeDraft(draft, metadata)
	assert.deepEqual(decodeDraft(source).baseDocument, base)
	const damaged = JSON.parse(source)
	damaged.baseDocument.settings = null
	assert.equal(decodeDraft(JSON.stringify(damaged)).baseDocument, null)
	const large = { ...base, title: 'ä'.repeat(710000) }
	assert.equal(decodeDraft(encodeDraft(draft, { ...metadata, baseDocument: large })).baseDocument, null)
	const storage = memoryStorage()
	const write = storage.setItem
	storage.setItem = (key, value) => {
		if (value.includes('"baseDocument"')) throw new DOMException('Full', 'QuotaExceededError')
		write(key, value)
	}
	const key = storeDraft(storage, 'alice', draft, metadata)
	const recovered = decodeDraft(storage.getItem(key))
	assert.equal(recovered.baseDocument, null)
	assert.equal(recovered.document.containers[0].text, '20 + 22')
})

test('draft pruning compares the edited payload and never deletes divergent edits based on their shared base', async () => {
	const { pruneConfirmedDrafts } = await import('../src/services/drafts.js')
	const { contentFingerprint } = await import('../src/services/revisions.js')
	const storage = memoryStorage(), original = createDocument()
	const confirmed = await contentFingerprint(serializeDocument(original))
	const meta = { fileId: '42', contentHash: confirmed }
	const matching = storeDraft(storage, 'alice', original, { fileId: '42', sessionId: 'saved' })
	const divergent = structuredClone(original)
	divergent.title = 'Local change'
	const other = storeDraft(storage, 'alice', divergent, { fileId: '42', sessionId: 'editing', baseContentHash: confirmed })
	await pruneConfirmedDrafts(storage, 'alice', listDrafts(storage, 'alice'), meta, original.id)
	assert.equal(storage.getItem(matching), null)
	assert.ok(storage.getItem(other))
})
