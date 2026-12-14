// Real HTTP sockets + the production DAV, encryption, recovery and save services.
// The peer is a fault-injecting test server, not a Nextcloud server or browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createDocument, setContainerText } from '../../src/document.js'
import { createSaveCoordinator } from '../../src/services/persistence.js'
import { contentFingerprint, writeCheckedRevision } from '../../src/services/revisions.js'
import { storeDraft, listDrafts, decodeDraft } from '../../src/services/drafts.js'
import { createEncryptionContext, serializeStoredDocument, unlockDocument, encryptDocument, decryptDocument } from '../../src/services/encryption.js'
import { loadSheet } from '../../src/services/sheet-loader.js'

let source = '', etag = 'initial', fault = '', writes = 0
const server = createServer(async (req, res) => {
 const chunks = []; for await (const part of req) chunks.push(part)
 if (req.method === 'PUT') {
  writes++
  if (fault === 'two-locks' && writes <= 2) { res.writeHead(423); res.end(); return }
  if (fault === 'disconnect-before') { req.socket.destroy(); return }
  if (/^\d+$/.test(fault)) { res.writeHead(Number(fault)); res.end(); return }
  if (req.headers['if-match'] !== `"${etag}"`) { res.writeHead(412); res.end(); return }
  source = Buffer.concat(chunks).toString(); etag = 'saved-' + writes
  if (fault === 'disconnect-after') { req.socket.destroy(); return }
  res.writeHead(204, { ETag: `"${etag}"` }); res.end(); return
 }
 if (req.method === 'GET') {
  if (fault === 'stall') return // aborted by the production loader's deadline
  res.writeHead(200, { ETag: `"${etag}"`, 'Content-Type': 'application/json' })
  if (fault === 'cut-read') { res.write(source.slice(0, 20)); setImmediate(() => res.destroy()); return }
  res.end(source); return
 }
 res.writeHead(405); res.end()
})
server.listen(0, '127.0.0.1'); await once(server, 'listening')
const base = `http://127.0.0.1:${server.address().port}`
const head = { dataset: { requesttoken: 'local-fixture' }, getAttribute: name => name === 'data-user' ? 'alice' : null }
globalThis.window = { location: new URL(base), _oc_webroot: '' }
globalThis.document = { head, readyState: 'complete', getElementsByTagName: () => [head], getElementById: () => null, querySelector: () => null, addEventListener() {}, removeEventListener() {} }
const { readDocument, writeExisting, verifyDocument, isConflict } = await import('../../src/services/files.js')
const path = '/CoCalculator/Network-acceptance.cocalc'
const metadata = async () => ({ fileId: '42', path, etag, writable: true })
function storage() {
 const values = new Map()
 return { get length() { return values.size }, key: i => [...values.keys()][i], getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
}
async function reset() {
 const document = createDocument(); setContainerText(document.containers[0], 'original = 25 EUR\noriginal * 4')
 source = await serializeStoredDocument(document); etag = 'initial'; fault = ''; writes = 0
 return { document, meta: { ...await metadata(), contentHash: await contentFingerprint(source) } }
}

test.after(() => { server.closeAllConnections(); server.close() })

for (const failure of ['disconnect-before', '403', '423', '500', '507']) {
 test(`${failure}: failed saves retain source, dirty state and account-isolated recovery, then retry safely`, async () => {
  const { document, meta } = await reset(); const original = source
  setContainerText(document.containers[0], 'unsaved local changes = 123')
  const disk = storage(); const key = storeDraft(disk, 'alice', document, { fileId: '42', baseEtag: meta.etag, sessionId: 'tab-a' })
  let dirty = true
  const coordinator = createSaveCoordinator({ isDirty: () => dirty, isBlocked: () => false, isEphemeral: () => false,
   getRevision: () => 1, clearEphemeral: () => assert.fail('not ephemeral'),
   writeRevision: async () => { await writeExisting(meta, document); dirty = false; return true },
  })
  fault = failure
  await assert.rejects(coordinator.save())
  if (failure === '423') assert.equal(writes, 4)
  assert.equal(dirty, true); assert.equal(coordinator.isSaving(), false); assert.equal(source, original)
  assert.equal(decodeDraft(disk.getItem(key)).document.containers[0].text, document.containers[0].text)
  assert.equal(listDrafts(disk, 'bob').length, 0)
  fault = ''; assert.equal(await coordinator.save(), true); assert.equal(dirty, false)
  assert.equal(JSON.parse(source).containers[0].text, document.containers[0].text)
 })
}

test('lost response after committed PUT is verified before recovery; stale retry never overwrites', async () => {
 const { document, meta } = await reset(); setContainerText(document.containers[0], 'committed despite lost response')
 fault = 'disconnect-after'; await assert.rejects(writeExisting(meta, document)); const committed = source
 fault = ''; await assert.rejects(writeExisting(meta, document), error => error.status === 412)
 assert.equal(source, committed)
 const verified = await verifyDocument(meta, document)
 assert.equal(verified.etag, etag); assert.equal(verified.contentHash, await contentFingerprint(source))
})

test('interrupted and stalled GET never yield a partial document; a fresh attempt succeeds', async () => {
 const { meta } = await reset()
 fault = 'cut-read'; await assert.rejects(readDocument(meta))
 fault = 'stall'
 await assert.rejects(loadSheet(meta, { getMetadata: metadata, read: readDocument, timeoutMs: 100 }), error => error.code === 'SHEET_LOAD_TIMEOUT')
 fault = ''; assert.equal((await readDocument(meta)).document.containers[0].text, 'original = 25 EUR\noriginal * 4')
})

test('two unlocked encrypted clients conflict over actual HTTP and retain separate encrypted recovery drafts', async () => {
 const { document } = await reset(); const password = 'Only this disposable network fixture!'
 const initialContext = await createEncryptionContext(password)
 source = await serializeStoredDocument(document, initialContext)
 const baseMeta = { ...await metadata(), encrypted: true, contentHash: await contentFingerprint(source) }
 const a = await unlockDocument(JSON.parse(source), password), b = await unlockDocument(JSON.parse(source), password)
 setContainerText(a.document.containers[0], 'private tab A'); setContainerText(b.document.containers[0], 'private tab B')
 await writeExisting(baseMeta, a.document, a.context)
 const committed = source
 const disk = storage()
 const draftA = storeDraft(disk, 'alice', await encryptDocument(a.document, a.context), { fileId: '42', sessionId: 'tab-a', baseEtag: baseMeta.etag })
 const draftB = storeDraft(disk, 'alice', await encryptDocument(b.document, b.context), { fileId: '42', sessionId: 'tab-b', baseEtag: baseMeta.etag })
 const beforeWrites = writes
 await assert.rejects(writeCheckedRevision(baseMeta, target => writeExisting(target, b.document, b.context), async () => {
  const read = await readDocument(baseMeta); return { ...await metadata(), etag: read.etag, contentHash: read.contentHash }
 }), error => error.status === 412)
 assert.equal(writes, beforeWrites + 1, 'Conflict does not silently retry changed ciphertext')
 assert.equal(source, committed)
 assert.notEqual(draftA, draftB); assert.equal(listDrafts(disk, 'alice').length, 2)
 for (const key of [draftA, draftB]) assert.doesNotMatch(disk.getItem(key), /private tab/)
 assert.equal((await decryptDocument(decodeDraft(disk.getItem(draftB)).envelope, b.context)).containers[0].text, 'private tab B')
 assert.equal(listDrafts(disk, 'bob').length, 0)
})

test('local storage exhaustion preserves the previous draft and current in-memory document', async () => {
 const { document } = await reset(), disk = storage()
 const key = storeDraft(disk, 'alice', document, { fileId: '42', sessionId: 'tab-a' }), previous = disk.getItem(key)
 setContainerText(document.containers[0], 'new unsaved content')
 disk.setItem = () => { throw new DOMException('Quota full', 'QuotaExceededError') }
 assert.throws(() => storeDraft(disk, 'alice', document, { fileId: '42', sessionId: 'tab-a' }), error => error.name === 'QuotaExceededError')
 assert.equal(disk.getItem(key), previous); assert.equal(document.containers[0].text, 'new unsaved content')
})

test('two transient locks complete the original save using the latest revision', async () => {
 const { document, meta } = await reset()
 assert.equal(isConflict({ status: 423 }), false)
 let dirty = true, revision = 0
 const coordinator = createSaveCoordinator({
  isDirty: () => dirty, isBlocked: () => false, isEphemeral: () => false,
  getRevision: () => revision,
  waitForRetry: async () => { setContainerText(document.containers[0], 'changed during retry ' + ++revision) },
  writeRevision: async () => { await writeExisting(meta, document); dirty = false; return true },
 })
 fault = 'two-locks'
 assert.equal(await coordinator.save(), true)
 assert.equal(writes, 3)
 assert.equal(JSON.parse(source).containers[0].text, 'changed during retry 2')
})
