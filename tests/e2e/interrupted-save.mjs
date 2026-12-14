import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { largeSheetFixture } from '../performance-browser.mjs'
import { createEncryptionContext, serializeStoredDocument, unlockDocument } from '../../src/services/encryption.js'

const digest = data => createHash('sha256').update(data).digest('hex')

export async function auditInterruptedSave({ context, page, openFixture, newFixturePage, waitForTitle, dav, token, record }) {
	const fixture = largeSheetFixture()
	fixture.title = 'Freigabeprüfung Uploadabbruch ' + Date.now()
	const id = await openFixture(fixture)
	const url = dav(fixture.title)
	const read = async () => {
		const response = await context.request.get(url)
		assert.ok(response.ok())
		return { data: await response.body(), etag: response.headers().etag }
	}
	const before = await read()
	assert.ok(before.etag && before.data.length > 200000)
	const tab = await newFixturePage()
	try {
		await tab.goto(page.url())
		await waitForTitle(tab, fixture.title)
		const cdp = await context.newCDPSession(tab)
		await cdp.send('Network.enable')
		await cdp.send('Network.emulateNetworkConditions', {
			offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: 16000,
		})
		const editor = tab.locator('.cm-line').filter({ hasText: /Eingabe/ }).first()
		await editor.click()
		await tab.keyboard.press('End')
		await tab.keyboard.type(' Abbruch')
		let finished = false
		tab.on('response', r => { if (r.url() === url && r.request().method() === 'PUT') finished = true })
		const started = tab.waitForRequest(r => r.url() === url && r.method() === 'PUT')
		await tab.keyboard.press('Control+s')
		const request = await started
		const data = request.postDataBuffer()
		assert.ok(data.length > 200000)
		assert.equal(request.headers()['x-cocalculator-bytes'], String(data.length))
		assert.equal(request.headers()['x-cocalculator-sha256'], digest(data))
		// At this upload rate the complete body requires at least 12 seconds.
		await delay(750)
		assert.equal(finished, false)
	} finally { await tab.close() }
	assert.deepEqual(await read(), before)

	// A proxy can deliver a shortened body with its own, valid Content-Length.
	// Use a complete JSON prefix to ensure byte counts are checked separately.
	const put = (target, data, conditions) => context.request.put(target, {
		data: Buffer.from(data), headers: { requesttoken: token, 'Content-Type': 'application/json', ...conditions },
	})
	const headers = { 'If-Match': before.etag, 'X-CoCalculator-Bytes': String(before.data.length) }
	assert.equal((await put(url, '{}', headers)).status(), 400)
	assert.equal((await put(url, '{"title":', { 'If-Match': before.etag })).status(), 400)
	assert.equal((await put(url, before.data, { ...headers, 'X-CoCalculator-SHA256': '0'.repeat(64) })).status(), 400)
	assert.deepEqual(await read(), before)

	const freshUrl = dav(fixture.title + ' Neuanlage')
	assert.equal((await context.request.get(freshUrl)).status(), 404)
	assert.equal((await put(freshUrl, '{}', { 'If-None-Match': '*', 'X-CoCalculator-Bytes': String(before.data.length) })).status(), 400)
	assert.equal((await context.request.get(freshUrl)).status(), 404)

	const password = crypto.randomUUID()
	const key = await createEncryptionContext(password)
	const ciphertext = await serializeStoredDocument(fixture, key)
	const encryptedHeaders = { 'If-Match': before.etag, 'X-CoCalculator-Bytes': String(Buffer.byteLength(ciphertext)), 'X-CoCalculator-SHA256': digest(ciphertext) }
	assert.ok((await put(url, ciphertext, encryptedHeaders)).ok())
	const encrypted = await read()
	assert.equal(encrypted.data.toString(), ciphertext)
	assert.equal((await put(url, ciphertext.slice(0, -32), { ...encryptedHeaders, 'If-Match': encrypted.etag })).status(), 400)
	assert.deepEqual(await read(), encrypted)
	assert.equal((await unlockDocument(JSON.parse(encrypted.data), password)).document.id, fixture.id)
	assert.equal((await put(url, before.data, headers)).status(), 412)
	assert.ok((await put(url, before.data, { ...headers, 'If-Match': encrypted.etag })).ok())
	assert.deepEqual((await read()).data, before.data)
	await page.reload()
	await waitForTitle(page, fixture.title)
	assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
	record('Interrupted upload', 'Closed a tab during a throttled real sheet save. Verified exact prior bytes and ETag, rejected truncated creation, length and checksum mismatches, retained decryptable ciphertext and file ID, and rejected a stale retry.')
}
