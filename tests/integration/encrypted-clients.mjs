// Real Nextcloud DAV, two independently unlocked clients, no browser automation.
// Run on NC35 with Node 24 --use-system-ca. Keeps its own test sheet.
import assert from 'node:assert/strict'
import { testOrigin as base, testPassword } from '../e2e/target.mjs'
import { randomBytes } from 'node:crypto'
import { createDocument, setContainerText } from '../../src/document.js'
import { unlockDocument, createEncryptionContext, decryptDocument } from '../../src/services/encryption.js'
import { writeCheckedRevision } from '../../src/services/revisions.js'
const version = process.argv[2] || process.env.COCALC_TEST_INSTANCE || '35'
assert.ok(['35', '35-fresh'].includes(version), 'Only local Nextcloud 35 instances are supported')
const authorization = `Basic ${Buffer.from('admin:' + testPassword('admin')).toString('base64')}`
const nativeFetch = globalThis.fetch
globalThis.fetch = (url, options = {}) => {
 assert.equal(new URL(url).origin, base, 'Never forward credentials outside the local instance')
 const headers = new Headers(options.headers); headers.set('Authorization', authorization)
 return nativeFetch(url, { ...options, headers, redirect: 'error' })
}
const head = { dataset: { requesttoken: '' }, getAttribute: name => name === 'data-user' ? 'admin' : null }
globalThis.window = { location: new URL(base), _oc_webroot: '' }
globalThis.document = { head, readyState: 'complete', getElementsByTagName: () => [head], getElementById: () => null, querySelector: () => null, addEventListener() {}, removeEventListener() {} }
const { readDocument, writeNew, writeExisting, statDocument } = await import('../../src/services/files.js')
const fixture = createDocument(); fixture.title = `Beta-Verschlüsselung-${version}-${Date.now()}`
setContainerText(fixture.containers[0], 'privat = 25 EUR\nprivat * 4')
const fixturePassword = process.env.COCALC_FIXTURE_PASSWORD || randomBytes(24).toString('hex')
const initial = await createEncryptionContext(fixturePassword)
const created = await writeNew(fixture, [], initial)
const firstRead = await readDocument(created)
const baseMeta = { ...created, etag: firstRead.etag, contentHash: firstRead.contentHash }
const a = await unlockDocument(firstRead.envelope, fixturePassword)
const b = await unlockDocument(firstRead.envelope, fixturePassword)
setContainerText(a.document.containers[0], 'Tab A: 25 EUR * 4')
setContainerText(b.document.containers[0], 'Tab B: 25 EUR * 5')
const saved = await writeExisting(baseMeta, a.document, a.context)
const latest = async () => {
 const meta = await statDocument(created.path), read = await readDocument(meta)
 return { ...meta, etag: read.etag, contentHash: read.contentHash }
}
await assert.rejects(writeCheckedRevision(baseMeta, target => writeExisting(target, b.document, b.context), latest), error => error.status === 412)
const confirmed = await readDocument(saved)
assert.equal(confirmed.contentHash, saved.contentHash)
assert.equal((await decryptDocument(confirmed.envelope, a.context)).containers[0].text, a.document.containers[0].text)
// A password rotation is also a changed canonical revision, never a harmless rewrite.
const rotatedContext = await createEncryptionContext(fixturePassword + '-neu')
const rotated = await writeExisting(saved, a.document, rotatedContext)
await assert.rejects(writeExisting(saved, b.document, b.context), error => error.status === 412)
const afterRotation = await readDocument(rotated)
await assert.rejects(decryptDocument(afterRotation.envelope, b.context))
assert.equal((await decryptDocument(afterRotation.envelope, rotatedContext)).containers[0].text, a.document.containers[0].text)
console.log(JSON.stringify({ nextcloud: version, passed: ['encrypted-independent-clients', 'ciphertext-conflict', 'password-rotation-conflict'] }))
