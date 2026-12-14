import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultTemplates, serializeTemplates } from '../src/services/calculation-templates.js'

const head = { dataset: { requesttoken: 'test-token' }, getAttribute: name => ({ 'data-user': 'alice', 'data-user-displayname': 'Alice' })[name] ?? null }
globalThis.window = { location: new URL('https://cloud.example.test/'), _oc_webroot: '' }
globalThis.document = { documentElement: { dataset: { locale: 'en_US' }, lang: 'en' }, head, readyState: 'complete', getElementsByTagName: name => name === 'head' ? [head] : [], getElementById: () => null, querySelector: () => null, addEventListener() {}, removeEventListener() {} }
const { readTemplateLibrary, writeTemplateLibrary, TEMPLATE_PATH } = await import('../src/services/template-library.js')

function dav({ exists = true, folderExists = true, size = 100, content = serializeTemplates(defaultTemplates()), status = 200, putStatus = 204, putEtag = 'saved', getEtag = 'loaded' } = {}) {
	const requests = []
	globalThis.fetch = async (url, options) => {
		requests.push({ url, ...options })
		if (options.method === 'GET') return new Response(content, { status, headers: { ETag: `"${getEtag}"`, 'Content-Type': 'application/json' } })
		if (options.method === 'PUT') return new Response(null, { status: putStatus, headers: putEtag ? { ETag: `"${putEtag}"` } : {} })
		if (options.method === 'MKCOL') return new Response(null, { status: 201 })
		assert.equal(options.method, 'PROPFIND')
		if (!String(url).endsWith('Vorlagen.cocalc-templates.json') ? !folderExists : !exists) return new Response(null, { status: 404 })
		return new Response(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>${new URL(url).pathname}</d:href><d:propstat><d:prop><d:getetag>"${getEtag}"</d:getetag><d:getcontentlength>${size}</d:getcontentlength><d:resourcetype/></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>`, { status: 207, headers: { 'Content-Type': 'application/xml' } })
	}
	return requests
}

test('missing library supplies editable examples without creating a folder or file', async () => {
	const requests = dav({ exists: false })
	assert.deepEqual(await readTemplateLibrary(), { templates: defaultTemplates(), etag: null })
	assert.deepEqual(requests.map(request => request.method), ['PROPFIND'])
})

test('stale template size metadata cannot bypass the download limit', async () => {
	dav({ size: 1, content: 'x'.repeat(1_000_001) })
	await assert.rejects(readTemplateLibrary(), /too large/)
})

test('read returns the actual GET revision and persists explicit deletion of all supplied templates', async () => {
	const requests = dav({ content: serializeTemplates([]) })
	assert.deepEqual(await readTemplateLibrary(), { templates: [], etag: 'loaded' })
	assert.equal(requests.length, 2)
	assert.ok(String(requests[0].url).includes('/files/alice/CoCalculator/'))
})

test('first save creates only the personal catalog and refuses to replace a concurrently created one', async () => {
	const requests = dav({ folderExists: false })
	const saved = await writeTemplateLibrary([], null)
	assert.deepEqual(saved, { templates: [], etag: 'saved' })
	assert.deepEqual(requests.map(request => request.method), ['PROPFIND', 'MKCOL', 'PUT'])
	const put = requests.at(-1)
	assert.equal(new Headers(put.headers).get('If-None-Match'), '*')
	assert.ok(String(put.url).endsWith(TEMPLATE_PATH))
	assert.deepEqual(JSON.parse(put.body).templates, [])
	const race = dav({ putStatus: 412 })
	await assert.rejects(writeTemplateLibrary(defaultTemplates(), null), error => error.status === 412)
	assert.equal(race.filter(request => request.method === 'PUT').length, 1)
})

test('updates send the loaded ETag and retain conflicts without automatic overwrite/retry', async () => {
	const requests = dav()
	await writeTemplateLibrary(defaultTemplates(), 'previous')
	assert.deepEqual(requests.map(request => request.method), ['PUT'])
	assert.equal(new Headers(requests[0].headers).get('If-Match'), '"previous"')
	const conflict = dav({ putStatus: 412 })
	await assert.rejects(writeTemplateLibrary([], 'previous'), error => error.status === 412)
	assert.deepEqual(conflict.map(request => request.method), ['PUT'])
	await assert.rejects(writeTemplateLibrary([], ''), /Reload the templates/)
})

test('permission, corrupt-file and size failures never replace personal templates with defaults', async () => {
	dav({ status: 403 })
	await assert.rejects(readTemplateLibrary(), error => error.status === 403)
	dav({ content: '{bad JSON}' })
	await assert.rejects(readTemplateLibrary(), /JSON/)
	const large = dav({ size: 1_000_001 })
	await assert.rejects(readTemplateLibrary(), /too large/)
	assert.equal(large.length, 1, 'oversized library is rejected before GET')
	dav({ content: 'x'.repeat(1_000_001) })
	await assert.rejects(readTemplateLibrary(), /too large/)
})

test('a PUT without a revision is verified against the actual content before confirming the save', async () => {
	const templates = defaultTemplates().slice(1)
	const requests = dav({ putEtag: '', content: serializeTemplates(templates) })
	assert.equal((await writeTemplateLibrary(templates, 'old')).etag, 'loaded')
	assert.deepEqual(requests.map(request => request.method), ['PUT', 'GET'])
	dav({ putEtag: '', content: serializeTemplates([]) })
	await assert.rejects(writeTemplateLibrary(templates, 'old'), /could not be confirmed/)
})

test('custom nested storage folder reads and writes templates under that directory', async () => {
	const { templatePathForFolder } = await import('../src/services/template-library.js')
	const appFolder = '/Dokumente/Rechnen'
	assert.equal(templatePathForFolder(appFolder), '/Dokumente/Rechnen/Vorlagen.cocalc-templates.json')

	const readRequests = dav({ content: serializeTemplates([]) })
	assert.deepEqual(await readTemplateLibrary(appFolder), { templates: [], etag: 'loaded' })
	assert.ok(String(readRequests[0].url).endsWith('/files/alice/Dokumente/Rechnen/Vorlagen.cocalc-templates.json'))

	const writeRequests = dav({ folderExists: false })
	const saved = await writeTemplateLibrary([], null, null, appFolder)
	assert.deepEqual(saved, { templates: [], etag: 'saved' })
	assert.deepEqual(writeRequests.map(request => request.method), ['PROPFIND', 'PROPFIND', 'MKCOL', 'MKCOL', 'PUT'])
	assert.deepEqual(
		writeRequests.filter(request => request.method === 'MKCOL').map(request => decodeURIComponent(new URL(request.url).pathname)),
		['/remote.php/dav/files/alice/Dokumente/', '/remote.php/dav/files/alice/Dokumente/Rechnen/'],
	)
	assert.ok(String(writeRequests.at(-1).url).endsWith('/Dokumente/Rechnen/Vorlagen.cocalc-templates.json'))
})
