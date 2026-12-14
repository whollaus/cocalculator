import assert from 'node:assert/strict'
import { createDocument, serializeDocument, setContainerText } from '../../src/document.js'
import { createEncryptionContext, serializeStoredDocument } from '../../src/services/encryption.js'

// Install before navigation. Execute the actual production polling callback on
// demand so each server mutation has a deterministic check, without idle waits.
export async function captureRevisionPolling(page) {
	await page.addInitScript(() => {
		const original = window.setInterval
		window.setInterval = (callback, delay, ...args) => {
			if (delay === 15000) {
				window.cocalculatorTestPoll = () => callback(...args)
				return original(() => {}, delay)
			}
			return original(callback, delay, ...args)
		}
	})
}

async function eventually(check, message) {
	const deadline = Date.now() + 15000
	while (Date.now() < deadline) {
		if (await check()) return
		await new Promise(resolve => setTimeout(resolve, 100))
	}
	assert.fail(message)
}

// Requires an authenticated page and writes only its own uniquely named sheets.
// Leave those sheets and any conflict drafts available for manual inspection.
export async function auditSyncStability(page, { baseUrl, accountId }) {
	const request = page.context().request
	const token = await page.evaluate(() => document.head.dataset.requesttoken)
	const headers = { requesttoken: token, 'Content-Type': 'application/json' }
	const reports = [], fixtures = [], pageErrors = []
	page.on('pageerror', error => pageErrors.push(error.message))
	page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss())
	let sequence = 0, mtime = Math.floor(Date.now() / 1000) + 10
	const poll = () => page.evaluate(() => window.cocalculatorTestPoll())
	const clean = async () => {
		assert.equal(await page.locator('.update-notice').count(), 0, 'unexpected remote version notice')
		assert.equal(await page.locator('.workspace > .save-warning').count(), 0, 'unexpected save warning')
	}
	async function newFixture(label, context = null) {
		const document = createDocument()
		document.title = `Synchronisationsprüfung ${label} ${Date.now()}-${++sequence}`
		setContainerText(document.containers[0], 'Ausgangswert: 12 + 30')
		const source = await serializeStoredDocument(document, context)
		const path = `/CoCalculator/${document.title}.cocalc`
		const url = `${baseUrl}/remote.php/dav/files/${encodeURIComponent(accountId)}${path.split('/').map(encodeURIComponent).join('/')}`
		const created = await request.put(url, { data: source, headers: { ...headers, 'If-None-Match': '*' } })
		assert.ok(created.ok(), `fixture creation: ${created.status()}`)
		const list = await request.get(`${baseUrl}/index.php/apps/cocalculator/api/sheets`, { headers })
		const sheet = (await list.json()).sheets.find(item => item.path === path)
		assert.ok(sheet, 'new fixture listed')
		const fixture = { document, source, url, fileId: sheet.fileId }
		fixtures.push({ fileId: sheet.fileId, title: document.title })
		await page.goto(`${baseUrl}/index.php/apps/cocalculator/?fileId=${sheet.fileId}`)
		await page.locator(context ? '.encrypted-sheet-locked' : '.cm-content').first().waitFor()
		await page.waitForFunction(() => typeof window.cocalculatorTestPoll === 'function')
		return fixture
	}
	async function rewrite(fixture, source = fixture.source) {
		const before = await request.get(fixture.url)
		assert.ok(before.ok())
		const previous = before.headers().etag
		const result = await request.put(fixture.url, { data: source, headers: { ...headers, 'If-Match': previous, 'X-OC-Mtime': String(++mtime) } })
		assert.ok(result.ok(), `external rewrite: ${result.status()}`)
		const after = await request.get(fixture.url)
		assert.equal(await after.text(), source)
		assert.notEqual(after.headers().etag, previous, 'rewrite must really change ETag')
		return after.headers().etag
	}
	async function append(text) {
		const editor = page.locator('.cm-content').first()
		await editor.click()
		await page.keyboard.press('ControlOrMeta+End')
		await page.keyboard.press('Enter')
		await page.keyboard.insertText(text)
		await page.keyboard.press('ControlOrMeta+s')
	}
	const storedText = async fixture => JSON.parse(await (await request.get(fixture.url)).text()).containers[0].text
	const waitStored = (fixture, text) => eventually(async () => (await storedText(fixture)).includes(text), `server did not retain ${text}`)
	const first = await newFixture('Identische Daten')
	await page.evaluate(() => { window.cocalculatorOriginalEditor = document.querySelector('.cm-content') })
	await rewrite(first)
	const trace = []
	const collect = req => { if (req.url() === first.url) trace.push(req.method()) }
	page.on('request', collect)
	await poll()
	await clean()
	assert.equal(await page.evaluate(() => window.cocalculatorOriginalEditor === document.querySelector('.cm-content')), true)
	assert.deepEqual(trace, ['GET'], 'one content comparison, no write')
	await poll()
	assert.deepEqual(trace, ['GET'], 'no repeated body reads after verification')
	page.off('request', collect)
	reports.push('identical rewrite: no notice, same editor, one body read, subsequent poll metadata only')

	const syncEtag = await rewrite(first)
	const attempts = []
	const collectWrite = req => { if (req.url() === first.url && req.method() === 'PUT') attempts.push(req.headers()['if-match']) }
	page.on('request', collectWrite)
	await append('Eigene Eingabe: 7 * 8')
	await waitStored(first, 'Eigene Eingabe')
	await poll()
	await clean()
	assert.equal(attempts.length, 2)
	assert.notEqual(attempts[0], syncEtag)
	assert.equal(attempts[1], syncEtag)
	page.off('request', collectWrite)
	reports.push('same-content 412: one protected retry retains local edits')

	await rewrite(first, first.source)
	await poll()
	await page.locator('.update-notice').waitFor()
	assert.ok((await page.locator('.cm-content').first().innerText()).includes('Eigene Eingabe'))
	assert.equal(await storedText(first), first.document.containers[0].text)
	reports.push('restored older version: notice, no automatic replacement')

	const conflict = await newFixture('Echter Konflikt')
	const remote = structuredClone(conflict.document)
	setContainerText(remote.containers[0], 'Änderung des zweiten Clients: 99')
	const remoteSource = serializeDocument(remote)
	await rewrite(conflict, remoteSource)
	await append('Meine noch nicht gespeicherte Eingabe: 123')
	await page.locator('.save-warning').first().waitFor()
	assert.equal(await (await request.get(conflict.url)).text(), remoteSource)
	assert.ok((await page.locator('.cm-content').first().innerText()).includes('Meine noch nicht gespeicherte Eingabe'))
	await eventually(() => page.evaluate(fileId => Object.values(localStorage).some(source => {
		try { const draft = JSON.parse(source); return draft.fileId === fileId && draft.document?.containers?.[0]?.text?.includes('Meine noch nicht gespeicherte Eingabe') } catch { return false }
	}), conflict.fileId), 'local conflict draft missing')
	reports.push('genuine concurrent edit: remote file and local recovery draft both preserved')

	const race = await newFixture('Verzögerter Abgleich')
	await rewrite(race)
	let release, began
	const blocked = new Promise(resolve => { began = resolve })
	const gate = new Promise(resolve => { release = resolve })
	let held = false
	await page.route(race.url, async route => {
		if (route.request().method() !== 'GET' || held) return route.continue()
		held = true
		const response = await route.fetch()
		began()
		await gate
		await route.fulfill({ response })
	})
	const checking = poll()
	await blocked
	await append('Während des Abgleichs: 100 + 1')
	await waitStored(race, 'Während des Abgleichs')
	release()
	await checking
	await page.unroute(race.url)
	await poll()
	await clean()
	reports.push('delayed comparison overlapping an edit/save: no stale baseline or false conflict')

	const secondRace = await newFixture('Änderung vor Wiederholung')
	await rewrite(secondRace)
	const racingRemote = structuredClone(secondRace.document)
	setContainerText(racingRemote.containers[0], 'Zweiter Client zwischen Prüfung und PUT: 999')
	const racingSource = serializeDocument(racingRemote)
	let puts = 0
	await page.route(secondRace.url, async route => {
		if (route.request().method() === 'PUT' && ++puts === 2) await rewrite(secondRace, racingSource)
		await route.continue()
	})
	await append('Eigene Fassung beim Wettlauf: 111')
	await page.locator('.save-warning').first().waitFor()
	assert.equal(puts, 2, 'no unbounded retry')
	assert.equal(await (await request.get(secondRace.url)).text(), racingSource)
	assert.ok((await page.locator('.cm-content').first().innerText()).includes('Eigene Fassung beim Wettlauf'))
	await page.unroute(secondRace.url)
	reports.push('new remote content just before retry: second If-Match rejects, both versions preserved')

	const recovery = await newFixture('Wiederherstellung')
	await page.route(recovery.url, route => route.request().method() === 'PUT' ? route.abort('internetdisconnected') : route.continue())
	await append('Offline bearbeitet: 17 * 3')
	await page.locator('.save-warning').first().waitFor()
	await eventually(() => page.evaluate(fileId => Object.values(localStorage).some(source => {
		try { const draft = JSON.parse(source); return draft.fileId === fileId && /^[a-f0-9]{64}$/.test(draft.baseContentHash) } catch { return false }
	}), recovery.fileId), 'recovery baseline fingerprint missing')
	await rewrite(recovery)
	await page.unroute(recovery.url)
	await page.reload()
	await page.locator('.cm-content').first().waitFor()
	await page.getByRole('button', { name: 'Entwürfe ansehen', exact: true }).click()
	const entry = page.locator('.cocalculator-recovery-item').filter({ hasText: recovery.document.title })
	await entry.getByRole('button', { name: 'Wiederherstellen', exact: true }).click()
	await waitStored(recovery, 'Offline bearbeitet')
	await clean()
	reports.push('offline draft + same-content sync: recovery resumes and saves without false conflict')

	const encryption = await createEncryptionContext(process.env.COCALC_FIXTURE_PASSWORD || crypto.randomUUID())
	const encrypted = await newFixture('Verschlüsselt', encryption)
	await rewrite(encrypted)
	await poll()
	await clean()
	const changed = structuredClone(encrypted.document)
	setContainerText(changed.containers[0], 'Neue verschlüsselte Fassung: 77')
	await rewrite(encrypted, await serializeStoredDocument(changed, encryption))
	await poll()
	await page.locator('.update-notice').waitFor()
	assert.equal(await page.locator('.cm-content').count(), 0)
	reports.push('locked encrypted file: identical ciphertext silent; changed ciphertext announces a new version')
	assert.deepEqual(pageErrors, [])
	return { reports, fixtures }
}
