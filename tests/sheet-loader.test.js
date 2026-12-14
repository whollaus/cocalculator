import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSheet } from '../src/services/sheet-loader.js'

const sheet = { fileId: '42', path: '/CoCalculator/A.cocalc', etag: 'old', writable: true }
const deferred = () => {
	let resolve, reject
	const promise = new Promise((yes, no) => { resolve = yes; reject = no })
	return { promise, resolve, reject }
}

test('opens with one network round trip while awaiting current permission and revision checks', async () => {
	const metadata = deferred(), content = deferred(), calls = []
	let opened = false
	const opening = loadSheet(sheet, {
		getMetadata: id => { calls.push(['metadata', id]); return metadata.promise },
		read: target => { calls.push(['read', target.path]); return content.promise },
	}).then(value => { opened = true; return value })
	assert.deepEqual(calls, [['metadata', '42'], ['read', sheet.path]])
	const result = { document: { title: 'Current version' }, etag: 'current' }
	content.resolve(result)
	await Promise.resolve()
	assert.equal(opened, false, 'a readable body alone does not confirm file identity/access')
	metadata.resolve({ ...sheet, etag: 'current', writable: false })
	const loaded = await opening
	assert.equal(loaded.result, result)
	assert.equal(loaded.sheet.writable, false)
	assert.equal(calls.length, 2, 'a stale sidebar ETag does not add a request when both reads agree')
})

test('a moved file discards content from the reused old path and follows its numeric file ID', async () => {
	const moved = { ...sheet, path: '/CoCalculator/Archive/A.cocalc' }
	const paths = []
	const loaded = await loadSheet(sheet, {
		getMetadata: async () => moved,
		read: async target => { paths.push(target.path); return { etag: 'old', document: { title: target.path === sheet.path ? 'Different file' : 'Correct file' } } },
	})
	assert.deepEqual(paths, [sheet.path, moved.path])
	assert.equal(loaded.sheet.fileId, '42')
	assert.equal(loaded.result.document.title, 'Correct file')
})

test('remote edits between parallel responses trigger a fresh read, never a stale editor revision', async () => {
	let reads = 0
	const loaded = await loadSheet(sheet, {
		getMetadata: async () => ({ ...sheet, etag: 'new' }),
		read: async () => ({ etag: ++reads === 1 ? 'old' : 'new', document: { revision: reads } }),
	})
	assert.equal(reads, 2)
	assert.equal(loaded.result.document.revision, 2)
	assert.equal(loaded.result.etag, 'new')
})

test('revoked access cannot be bypassed by a successful speculative body', async () => {
	const denied = Object.assign(new Error('Access revoked'), { status: 404 })
	let reads = 0
	await assert.rejects(loadSheet(sheet, {
		getMetadata: async () => { throw denied },
		read: async () => { reads++; return { etag: 'old', document: {} } },
	}), error => error === denied)
	assert.equal(reads, 1)
})

test('a failed old path read recovers at the current path; errors after retry propagate', async () => {
	for (const fails of [false, true]) {
		const paths = []
		const missing = Object.assign(new Error('Not found'), { status: 404 })
		const opening = loadSheet(sheet, {
			getMetadata: async () => ({ ...sheet, path: '/CoCalculator/Moved.cocalc' }),
			read: async target => {
				paths.push(target.path)
				if (target.path === sheet.path || fails) throw missing
				return { etag: 'old', document: {} }
			},
		})
		if (fails) await assert.rejects(opening, error => error === missing)
		else assert.equal((await opening).result.etag, 'old')
		assert.deepEqual(paths, [sheet.path, '/CoCalculator/Moved.cocalc'])
	}
})

test('direct file-ID links without a known path only read the resolved file', async () => {
	const paths = []
	const loaded = await loadSheet({ fileId: '42' }, {
		getMetadata: async () => sheet,
		read: async target => { paths.push(target.path); return { etag: 'old', encrypted: true, envelope: { ciphertext: 'opaque' } } },
	})
	assert.deepEqual(paths, [sheet.path])
	assert.equal(loaded.result.encrypted, true)
	assert.equal(loaded.result.document, undefined)
})

test('a hanging read is aborted at the deadline and cannot keep navigation blocked', async () => {
	let metadataOptions, readOptions
	await assert.rejects(loadSheet(sheet, {
		timeoutMs: 10,
		getMetadata: async (id, options) => { metadataOptions = options; return sheet },
		read: (target, options) => { readOptions = options; return new Promise(() => {}) },
	}), error => error.code === 'SHEET_LOAD_TIMEOUT')
	assert.equal(metadataOptions.details, false, 'opening uses metadata without a second server-side content read')
	assert.equal(metadataOptions.signal, readOptions.signal)
	assert.equal(readOptions.signal.aborted, true)
})

test('a hanging metadata lookup is bounded too, and its late response cannot retry the read', async () => {
	const metadata = deferred()
	let reads = 0
	await assert.rejects(loadSheet(sheet, {
		timeoutMs: 10,
		getMetadata: () => metadata.promise,
		read: async () => { reads++; return { etag: 'old' } },
	}), error => error.code === 'SHEET_LOAD_TIMEOUT')
	metadata.resolve({ ...sheet, path: '/CoCalculator/Moved.cocalc' })
	await new Promise(resolve => setImmediate(resolve))
	assert.equal(reads, 1)
})

test('denied metadata aborts a stalled speculative read immediately', async () => {
	const denied = Object.assign(new Error('Access revoked'), { status: 404 })
	let signal
	await assert.rejects(loadSheet(sheet, {
		getMetadata: async () => { throw denied },
		read: (target, options) => { signal = options.signal; return new Promise(() => {}) },
	}), error => error === denied)
	assert.equal(signal.aborted, true)
})

test('server, permission and parsing failures are not retried against the same path', async () => {
	for (const failure of [Object.assign(new Error('Server failure'), { status: 500 }), Object.assign(new Error('Denied'), { status: 403 }), new SyntaxError('Invalid sheet')]) {
		let reads = 0
		await assert.rejects(loadSheet(sheet, {
			getMetadata: async () => sheet,
			read: async () => { reads++; throw failure },
		}), error => error === failure)
		assert.equal(reads, 1)
	}
})

test('temporary storage outages retain their HTTP status instead of reporting a missing file', async () => {
	for (const status of [500, 503]) {
		const failure = Object.assign(new Error('Storage unavailable'), { status })
		await assert.rejects(loadSheet(sheet, {
			getMetadata: async () => { throw failure }, read: async () => ({ etag: sheet.etag }),
		}), error => error === failure)
	}
})
