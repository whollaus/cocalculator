import test from 'node:test'
import assert from 'node:assert/strict'
import { setContainerText, createDocument } from '../src/document.js'
import { contentFingerprint, writeCheckedRevision } from '../src/services/revisions.js'

// Run the real Nextcloud/WebDAV clients and XML parser; simulate only the
// browser environment and HTTP boundary so missing custom DAV props are caught.
const head = {
	dataset: { requesttoken: 'test-token' },
	getAttribute: name => ({ 'data-user': 'alice', 'data-user-displayname': 'Alice' })[name] ?? null,
}
globalThis.window = { location: new URL('https://cloud.example.test/'), _oc_webroot: '' }
globalThis.document = {
	head,
	readyState: 'complete',
	getElementsByTagName: name => name === 'head' ? [head] : [],
	getElementById: () => null,
	querySelector: () => null,
	addEventListener() {},
	removeEventListener() {},
}
const { readDocument, verifyDocument, writeNew, writeExisting, renameDocument } = await import('../src/services/files.js')
const { createEncryptionContext, decryptDocument, serializeStoredDocument } = await import('../src/services/encryption.js')

function fakeDav({ fileId = '42', etag = 'saved-etag', content = null } = {}) {
	const requests = []
	globalThis.fetch = async (url, options) => {
		requests.push({ url, ...options })
		if (options.method === 'GET' && content !== null) return new Response(content, { status: 200, headers: { ETag: `"${etag}"`, 'Content-Type': 'application/json' } })
		if (options.method === 'PUT') return new Response(null, { status: 201, headers: { ETag: `"${etag}"`, 'OC-FileId': `${String(fileId || '99').padStart(8, '0')}ocinstance` } })
		assert.equal(options.method, 'PROPFIND')
		const href = new URL(url).pathname
		return new Response(`<?xml version="1.0"?>
<d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">
  <d:response><d:href>${href}</d:href><d:propstat><d:prop>
    <d:getetag>"${etag}"</d:getetag><d:getcontentlength>123</d:getcontentlength>
    <d:getcontenttype>application/json</d:getcontenttype><d:resourcetype/>
    ${fileId ? `<oc:fileid>${fileId}</oc:fileid>` : ''}<oc:size>123</oc:size>
  </d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>
</d:multistatus>`, { status: 207, headers: { 'Content-Type': 'application/xml' } })
	}
	return requests
}

test('reads require the ETag of the returned body instead of borrowing stale sidebar metadata', async () => {
	globalThis.fetch = async () => new Response(JSON.stringify(createDocument()), { headers: { 'Content-Type': 'application/json' } })
	await assert.rejects(readDocument({ path: '/CoCalculator/A.cocalc', etag: 'stale' }), /no ETag/)
})

test('stream reads stop oversized files even with stale metadata and no Content-Length', async () => {
	let cancelled = false, pulls = 0
	globalThis.fetch = async () => new Response(new ReadableStream({
		pull(controller) { pulls++; controller.enqueue(new Uint8Array(100_000)) },
		cancel() { cancelled = true },
	}), { headers: { ETag: 'large' } })
	await assert.rejects(readDocument({ path: '/CoCalculator/Large.cocalc', size: 1 }), /too large/)
	assert.equal(cancelled, true)
	assert.ok(pulls <= 16, 'Cancel the transfer at the byte limit, not after buffering the file')
})

test('stream reads preserve multibyte UTF-8 split across network chunks', async () => {
	const document = createDocument()
	document.title = 'Größe €'
	const source = JSON.stringify(document), bytes = new TextEncoder().encode(source)
	globalThis.fetch = async () => new Response(new ReadableStream({
		start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close() },
	}), { headers: { ETag: 'utf8' } })
	const read = await readDocument({ path: '/CoCalculator/UTF8.cocalc' })
	assert.equal(read.document.title, document.title)
	assert.equal(read.contentHash, await contentFingerprint(source))
})

test('reads fingerprint the original stored JSON before document normalization', async () => {
	const content = JSON.stringify({ ...createDocument(), futureField: { value: 'retain in comparison' } }, null, 4)
	const requests = fakeDav({ etag: 'returned-body', content })
	const loaded = await readDocument({ path: '/CoCalculator/A #1?.cocalc', etag: 'sidebar' })
	assert.equal(requests[0].cache, 'no-store')
	assert.equal(new URL(requests[0].url).pathname, '/remote.php/dav/files/alice/CoCalculator/A%20%231%3F.cocalc')
	assert.equal(new Headers(requests[0].headers).get('requesttoken'), 'test-token')
	assert.equal(loaded.contentHash, await contentFingerprint(content))
	assert.equal(loaded.etag, 'returned-body')
})

test('the confirmed fingerprint belongs to the written snapshot even if editing continues during PUT', async () => {
	const document = createDocument()
	setContainerText(document.containers[0], 'before save')
	let body
	globalThis.fetch = async (url, options) => {
		assert.equal(options.method, 'PUT')
		body = options.body
		setContainerText(document.containers[0], 'edited during save')
		return new Response(null, { status: 204, headers: { ETag: 'saved' } })
	}
	const written = await writeExisting({ fileId: '42', path: '/CoCalculator/A.cocalc', etag: 'opened' }, document)
	assert.equal(JSON.parse(body).containers[0].text, 'before save')
	assert.equal(written.contentHash, await contentFingerprint(body))
	assert.equal(written.etag, 'saved')
})

test('a sync rewrite retries the real WebDAV PUT with the newly verified If-Match', async () => {
	const document = createDocument()
	const source = await serializeStoredDocument(document)
	const base = { fileId: '42', path: '/CoCalculator/A.cocalc', etag: 'opened', contentHash: await contentFingerprint(source) }
	setContainerText(document.containers[0], 'local changes')
	const conditions = []
	globalThis.fetch = async (url, options) => {
		assert.equal(options.method, 'PUT')
		conditions.push(new Headers(options.headers).get('If-Match'))
		return conditions.length === 1 ? new Response(null, { status: 412 }) : new Response(null, { status: 204, headers: { ETag: 'saved' } })
	}
	const result = await writeCheckedRevision(base, target => writeExisting(target, document), async () => ({ ...base, etag: 'sync-rewrite' }))
	assert.deepEqual(conditions, ['"opened"', '"sync-rewrite"'])
	assert.equal(result.written.etag, 'saved')
	assert.notEqual(result.written.contentHash, base.contentHash)
})

test('sheet-read cancellation reaches the real WebDAV client HTTP boundary', async () => {
	const controller = new AbortController()
	let receivedSignal
	globalThis.fetch = (url, options) => new Promise((resolve, reject) => {
		receivedSignal = options.signal
		options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
	})
	const pending = readDocument({ path: '/CoCalculator/A.cocalc' }, { signal: controller.signal })
	await new Promise(resolve => setImmediate(resolve))
	assert.equal(receivedSignal, controller.signal)
	controller.abort()
	await assert.rejects(pending, error => error.name === 'AbortError')
})

test('first save retains the Nextcloud file id, ETag and create precondition', async () => {
	const requests = fakeDav()
	const document = createDocument()
	document.title = 'Local smoke test'
	setContainerText(document.containers[0], '12 + 30')
	const saved = await writeNew(document)
	assert.equal(saved.fileId, '42')
	assert.equal(saved.etag, 'saved-etag')
	assert.equal(saved.size, new TextEncoder().encode(requests.find(request => request.method === 'PUT').body).byteLength)
	assert.equal(saved.path, '/CoCalculator/Local smoke test.cocalc')
	assert.equal(requests.filter(request => request.method === 'PROPFIND' && String(request.url).includes('.cocalc')).length, 1)
	const write = requests.find(request => request.method === 'PUT')
	assert.equal(new Headers(write.headers).get('If-None-Match'), '*')
	assert.equal(JSON.parse(write.body).containers[0].text, '12 + 30')
})

test('missing file id does not crash creation or discard an existing identity', async () => {
	const requests = fakeDav({ fileId: '' })
	const document = createDocument()
	setContainerText(document.containers[0], '12 + 30')
	assert.equal((await writeNew(document)).fileId, '')
	const saved = await writeExisting({ path: '/CoCalculator/test.cocalc', fileId: '42', etag: 'loaded-etag' }, document)
	assert.equal(saved.fileId, '42')
	assert.equal(saved.etag, 'saved-etag')
	const write = requests.filter(request => request.method === 'PUT').at(-1)
	assert.equal(new Headers(write.headers).get('If-Match'), '"loaded-etag"')
})

test('encrypted create/update preserve DAV preconditions and never send plaintext source', async () => {
	const requests = fakeDav()
	const context = await createEncryptionContext('Browser encryption test 74!')
	const document = createDocument()
	document.title = 'Visible title'
	setContainerText(document.containers[0], 'secret_variable=42\nsecret_variable+4')
	const created = await writeNew(document, [], context)
	assert.equal(created.encrypted, true)
	const saved = await writeExisting({ ...created, encrypted: true }, document, context)
	assert.equal(saved.fileId, '42')
	const writes = requests.filter(request => request.method === 'PUT')
	assert.equal(created.contentHash, await contentFingerprint(writes[0].body))
	assert.equal(saved.contentHash, await contentFingerprint(writes[1].body))
	assert.notEqual(created.contentHash, saved.contentHash, 'randomized ciphertext has its own stored-source fingerprint')
	assert.equal(new Headers(writes[0].headers).get('If-None-Match'), '*')
	assert.equal(new Headers(writes[1].headers).get('If-Match'), '"saved-etag"')
	for (const request of writes) {
		assert.doesNotMatch(request.body, /secret_variable|containers/)
		assert.equal((await decryptDocument(JSON.parse(request.body), context)).containers[0].text, document.containers[0].text)
	}
	await assert.rejects(writeExisting(saved, document), /without its key/)
	assert.equal(requests.filter(request => request.method === 'PUT').length, 2)
	const removed = await writeExisting(saved, document, null, { removeEncryption: true })
	assert.equal(removed.encrypted, false)
})

test('encrypted reads stay locked and confirmation compares authenticated plaintext despite randomized ciphertext', async () => {
	const context = await createEncryptionContext('Confirm encrypted writes 918!')
	const document = createDocument()
	setContainerText(document.containers[0], '41+1')
	const content = await serializeStoredDocument(document, context)
	fakeDav({ content })
	const meta = { path: '/CoCalculator/Encrypted.cocalc', fileId: '42', encrypted: true }
	const read = await readDocument(meta)
	assert.equal(read.document, null)
	assert.equal(read.encrypted, true)
	assert.equal(read.etag, 'saved-etag')
	assert.equal(read.contentHash, await contentFingerprint(content))
	assert.equal((await verifyDocument(meta, document, context)).etag, 'saved-etag')
	await assert.rejects(verifyDocument(meta, document), error => error.status === 412)
	setContainerText(document.containers[0], '43+1')
	await assert.rejects(verifyDocument(meta, document, context), error => error.status === 412)
})

test('new sheets use their resolved subfolder and never recreate a missing destination', async () => {
	const document = createDocument()
	setContainerText(document.containers[0], '2+3')
	const requests = fakeDav()
	const result = await writeNew(document, [], null, '/CoCalculator/Projekt')
	assert.match(result.path, /^\/CoCalculator\/Projekt\//)
	assert.ok(requests.some(request => request.method === 'PUT' && request.url.includes('/Projekt/')))
	globalThis.fetch = async () => new Response(null, { status: 404 })
	await assert.rejects(writeNew(document, [], null, '/CoCalculator/Gelöscht'), /destination folder/)
	for (const path of ['/Outside', '/CoCalculator/../Other', '/CoCalculator/./Other', '/CoCalculator/']) await assert.rejects(writeNew(document, [], null, path), /Invalid destination folder/)
})

test('moving entries protects ETag and disables overwriting; storage identity is preserved', async () => {
	const { moveEntry } = await import('../src/services/files.js')
	const source = { path: '/CoCalculator/A.cocalc', name: 'A.cocalc', fileId: '42', movable: true, storageKey: 'disk', etag: 'original' }
	const target = { path: '/CoCalculator/Projekt', creatable: true, storageKey: 'disk' }
	const requests = []
	globalThis.fetch = async (url, options) => { requests.push({ url, ...options }); return new Response(null, { status: 201 }) }
	const moved = await moveEntry(source, target)
	assert.equal(moved.fileId, '42')
	assert.equal(moved.path, '/CoCalculator/Projekt/A.cocalc')
	assert.equal(requests[0].method, 'MOVE')
	assert.equal(requests[0].headers.Overwrite, 'F')
	assert.equal(requests[0].headers['If-Match'], '"original"')
	await assert.rejects(moveEntry(source, { ...target, storageKey: 'other' }), /same Nextcloud storage/)
	await assert.rejects(moveEntry(source, target, '../B.cocalc'), /valid name/)
})

test('folder moves verify the numeric ID/revision then use the collection existence precondition', async () => {
	const { moveEntry } = await import('../src/services/files.js')
	const source = { folderId: '42', path: '/CoCalculator/A', name: 'A', movable: true, storageKey: 'disk', etag: 'saved-etag' }
	const target = { path: '/CoCalculator/B', storageKey: 'disk', creatable: true }
	const dav = fakeDav()
	const statFetch = globalThis.fetch
	let moveRequest
	globalThis.fetch = async (url, options) => {
		if (options.method !== 'MOVE') return statFetch(url, options)
		moveRequest = options
		return new Response(null, { status: 201 })
	}
	assert.equal((await moveEntry(source, target)).folderId, '42')
	assert.equal(dav.length, 1)
	assert.equal(moveRequest.headers['If-Match'], '*')
	assert.equal(moveRequest.headers.Overwrite, 'F')
	fakeDav({ fileId: '99' })
	await assert.rejects(moveEntry(source, target), error => error.status === 412)
	fakeDav({ etag: 'changed' })
	await assert.rejects(moveEntry(source, target), error => error.status === 412)
})

test('renaming and choosing a folder uses one protected move and preserves existing destination sheets', async () => {
	const source = { fileId: '42', path: '/CoCalculator/Old.cocalc', name: 'Old.cocalc', etag: 'loaded-etag', movable: true, storageKey: 'disk' }
	const target = { folderId: '71', path: '/CoCalculator/Project', creatable: true, storageKey: 'disk' }
	const requests = []
	globalThis.fetch = async (url, options) => { requests.push({ url, ...options }); return new Response(null, { status: requests.length === 1 ? 409 : 201 }) }
	const renamed = await renameDocument(source, 'New', ['/CoCalculator/Project/New.cocalc'], target)
	assert.equal(renamed.fileId, '42')
	assert.equal(renamed.path, '/CoCalculator/Project/New 3.cocalc')
	assert.equal(renamed.etag, 'loaded-etag')
	for (const request of requests) {
		assert.equal(request.method, 'MOVE')
		assert.equal(request.headers.Overwrite, 'F')
		assert.equal(request.headers['If-Match'], '"loaded-etag"')
		assert.match(request.url, /Old\.cocalc$/)
	}
	assert.match(requests[0].headers.Destination, /Project\/New%202\.cocalc$/)
	assert.match(requests[1].headers.Destination, /Project\/New%203\.cocalc$/)
	await assert.rejects(renameDocument(source, 'New', [], { ...target, storageKey: 'other' }), /same Nextcloud storage/)
	await assert.rejects(renameDocument(source, 'New', [], { ...target, creatable: false }), /selected folder/)
	assert.equal(requests.length, 2)
})

test('a combined rename/move stops at a changed source ETag without retrying another filename', async () => {
	const source = { fileId: '42', path: '/CoCalculator/Old.cocalc', etag: 'loaded-etag', movable: true, storageKey: 'disk' }
	const target = { path: '/CoCalculator/Project', creatable: true, storageKey: 'disk' }
	let requests = 0
	globalThis.fetch = async () => { requests++; return new Response(null, { status: 412 }) }
	await assert.rejects(renameDocument(source, 'New', [], target), error => error.status === 412)
	assert.equal(requests, 1)
})

test('saving a collision-suffixed sheet title keeps its existing filename', async () => {
	const source = { fileId: '42', path: '/CoCalculator/New 2.cocalc', name: 'New 2.cocalc', etag: 'loaded-etag' }
	globalThis.fetch = async () => assert.fail('An unchanged existing filename must not be moved again')
	assert.equal(await renameDocument(source, 'New', ['/CoCalculator/New.cocalc', source.path]), source)
})

test('custom nested storage folders create missing parent chains and scope move/rename targets', async () => {
	const { moveEntry } = await import('../src/services/files.js')
	const appFolder = '/Dokumente/Rechnen'
	const document = createDocument()
	document.title = 'Steuern'
	setContainerText(document.containers[0], '10 + 5')

	const requests = []
	let putDone = false
	globalThis.fetch = async (url, options) => {
		requests.push({ url, method: options.method, headers: options.headers })
		if (options.method === 'MKCOL') return new Response(null, { status: 201 })
		if (options.method === 'PUT') {
			putDone = true
			return new Response(null, { status: 201, headers: { ETag: '"saved-etag"' } })
		}
		if (options.method === 'MOVE') return new Response(null, { status: 201 })
		if (options.method === 'PROPFIND' && !putDone) return new Response(null, { status: 404 })
		return new Response(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:response><d:href>${new URL(url).pathname}</d:href><d:propstat><d:prop><d:getetag>"saved-etag"</d:getetag><d:resourcetype/><oc:fileid>42</oc:fileid><oc:size>64</oc:size></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`, { status: 207, headers: { 'Content-Type': 'application/xml' } })
	}

	const created = await writeNew(document, [], null, appFolder, appFolder)
	assert.equal(created.fileId, '42')
	assert.equal(created.path, '/Dokumente/Rechnen/Steuern.cocalc')
	assert.deepEqual(
		requests.filter(r => r.method === 'MKCOL').map(r => decodeURIComponent(new URL(r.url).pathname)),
		['/remote.php/dav/files/alice/Dokumente/', '/remote.php/dav/files/alice/Dokumente/Rechnen/'],
	)

	await assert.rejects(writeNew(document, [], null, '/CoCalculator', appFolder), /Invalid destination folder/)
	globalThis.fetch = async () => new Response(null, { status: 404 })
	await assert.rejects(writeNew(document, [], null, `${appFolder}/Gelöscht`, appFolder), /destination folder/)

	const moveCalls = []
	globalThis.fetch = async (url, options) => { moveCalls.push({ url, ...options }); return new Response(null, { status: 201 }) }
	const source = { fileId: '42', path: `${appFolder}/Steuern.cocalc`, name: 'Steuern.cocalc', etag: 'saved-etag', movable: true, storageKey: 'disk' }
	const validTarget = { path: `${appFolder}/Projekt`, creatable: true, storageKey: 'disk' }
	const outsideTarget = { path: '/CoCalculator/Projekt', creatable: true, storageKey: 'disk' }

	assert.equal((await moveEntry(source, validTarget, source.name, appFolder)).path, `${appFolder}/Projekt/Steuern.cocalc`)
	await assert.rejects(moveEntry(source, outsideTarget, source.name, appFolder), /cannot be moved/)
	assert.equal((await renameDocument(source, 'Neu', [], validTarget, appFolder)).path, `${appFolder}/Projekt/Neu.cocalc`)
	await assert.rejects(renameDocument(source, 'Neu', [], outsideTarget, appFolder), /cannot be moved/)
	assert.equal(moveCalls.length, 2)
})

test('DAV failures report localized HTTP status, network failures and invalid UTF-8 separately', async () => {
	const { readFile } = await import('node:fs/promises')
	const { register, unregister } = await import('@nextcloud/l10n')
	const catalog = JSON.parse(await readFile(new URL('../l10n/de.json', import.meta.url), 'utf8'))
	try {
		for (const language of ['en', 'de']) {
			if (language === 'de') register('cocalculator', catalog.translations)
			globalThis.fetch = async () => new Response(null, { status: 503 })
			await assert.rejects(readDocument({ path: '/test.cocalc' }), error => error.status === 503 && error.message === (language === 'en'
				? 'Could not read the file from Nextcloud (HTTP 503).' : 'Die Datei konnte nicht aus Nextcloud gelesen werden (HTTP 503).'))
			const failure = new TypeError('Fetch failed')
			globalThis.fetch = async () => { throw failure }
			await assert.rejects(readDocument({ path: '/test.cocalc' }), error => error.cause === failure && error.message.includes(language === 'en' ? 'Check your connection' : 'Prüfe deine Verbindung'))
			globalThis.fetch = async () => new Response(new Uint8Array([0xe2, 0x82]), { headers: { ETag: '1' } })
			await assert.rejects(readDocument({ path: '/test.cocalc' }), error => error.message === (language === 'en'
				? 'The file does not contain valid UTF-8 text.' : 'Die Datei enthält keinen gültigen UTF-8-Text.'))
		}
	} finally { unregister('cocalculator') }
})
