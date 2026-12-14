import { auditDataTables } from './data-tables.mjs'
import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { checkGrid } from './layout.mjs'
import { auditModuleKeyboard, keyboardFixture } from '../browser/module-keyboard.mjs'
import { auditChartSourceNavigation, chartSourceFixture } from '../browser/chart-source-navigation.mjs'
import { confirmFixtureSaved, waitForSheetSave } from '../presentation-controls.mjs'
import { largeSheetFixture, auditTypingPerformance } from '../performance-browser.mjs'
import { auditElementBoundaries } from './element-boundaries.mjs'
import { auditAreaRename } from './area-rename.mjs'
import { auditResponsive } from './responsive.mjs'
import { checkFixtureGuard } from './check-fixture-guard.mjs'
import { guardFixtureWrites } from './fixture-guard.mjs'
import { auditSettingsPersistence } from './settings-persistence.mjs'
import { auditRowGutter } from './row-gutter.mjs'
import { auditVariableBlocks } from './variable-blocks.mjs'
import { auditEmptyRowInsert } from './empty-row-insert.mjs'
import { auditEntryPoints } from './entry-points.mjs'
import { assertMenuRowsFillWidth, auditBarAndChartCreation, auditKeyboardShell } from './keyboard-shell.mjs'
import { auditMobileModules } from './mobile-modules.mjs'
import { auditHeadingAndFootnote, auditReferenceActions, auditStructuredRows, auditReadOnlyTableShare } from './structured-rows.mjs'
import { auditFileCurrency } from './file-currency.mjs'
import { observeMenuOpening } from './menu-frames.mjs'
import { auditEncryption } from './encryption.mjs'
import { serverDiagnostics, browserDiagnostics } from './diagnostics.mjs'
import { loginToApp } from './login.mjs'
import { chromium } from 'playwright'
import { calculate } from '../../src/engine.js'
import { chartToCsv } from '../../src/services/chart-export.js'
import { createDocument, serializeDocument, setContainerText } from '../../src/document.js'
import { auditInterruptedSave } from './interrupted-save.mjs'
import { auditDraftRecovery } from './recovery.mjs'
import { inspectMobileDialog } from './mobile-dialogs.mjs'
import { auditInspectorAndTemplates } from './inspector-templates.mjs'
import { auditAnnotationsAndBars } from './annotations-bars.mjs'
import { auditCountersAndTimers } from './counters-timers.mjs'
import { auditLargeLibrary } from './large-library.mjs'
import { auditLanguages } from './languages.mjs'

import { acceptanceDirectory as directory, testPassword, testOrigin as origin } from './target.mjs'
const accountId = process.argv[2] === 'large-library' ? 'testuser' : 'admin'
const recipient = 'testuser'
await mkdir(directory, { recursive: true })
const suite = process.argv[2] || 'all'
const headedPresentation = suite === 'presentation' && process.env.COCALC_HEADED === '1'
const browser = await chromium.launch({ headless: !headedPresentation })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const expectedFailures = new Set()
const errors = browserDiagnostics(context, expectedFailures, () => results.at(-1)?.criterion || 'start')
const finishServerDiagnostics = await serverDiagnostics()
const allowed = new Set()
const newFixturePage = guardFixtureWrites(context, allowed)
const page = await newFixturePage()
async function signIn(target, user, path) {
	await loginToApp(target, user, testPassword(user), path)
}
async function waitForTitle(target, title) {
	await target.waitForFunction(expected => [...document.querySelectorAll('.area-heading-title h1, .area-tab-label')].some(title => title.textContent.trim() === expected) && document.querySelector('.new-sheet-button:not([disabled])'), title)
}
const results = []
const record = (criterion, evidence) => {
	const entry = { criterion, evidence, browser: browser.version() }
	results.push(entry)
	console.log('CHECK_PASSED', JSON.stringify(entry))
	if (suite === 'all') appendFileSync(new URL('browser-all.jsonl', directory), JSON.stringify(entry) + '\n')
}
assert.ok(['all', 'large-library', 'sync', 'interrupted-save', 'modules', 'module-keyboard', 'area-rename', 'settings', 'row-gutter', 'empty-row-insert', 'variable-blocks', 'mobile-modules', 'entry-points', 'keyboard-shell', 'bar-chart-creation', 'data-tables', 'file-currency', 'heading-footnote', 'reference-actions', 'element-boundaries', 'structured-rows', 'read-only-table-share', 'chart-navigation', 'counters-timers', 'annotations-bars', 'inspector-templates', 'layout', 'performance', 'presentation', 'lifecycle', 'touch', 'open', 'languages', 'resources', 'encryption', 'encryption-layout', 'responsive', 'reload'].includes(suite), 'Unknown browser suite')
try {
	if (suite === 'all') await writeFile(new URL('browser-all.jsonl', directory), '')
	await signIn(page, accountId, '/index.php/apps/cocalculator/')
	await page.locator('.new-sheet-button:not([disabled])').waitFor()
	const token = await page.evaluate(() => document.head.dataset.requesttoken)
	const headers = { requesttoken: token, 'Content-Type': 'application/json' }
	const doc = createDocument()
	doc.title = 'Freigabeprüfung Sperre ' + Date.now()
	setContainerText(doc.containers[0], 'preis = 20\npreis * 2')
	const folderResponse = await context.request.get(origin + '/index.php/apps/cocalculator/api/settings', { headers })
	assert.ok(folderResponse.ok())
	const folder = (await folderResponse.json()).storage_folder || '/CoCalculator'
	const dav = (name, subfolders = []) => origin + '/remote.php/dav/files/' + accountId + [...folder.split('/'), ...subfolders, name + '.cocalc'].map(encodeURIComponent).join('/')
	const url = dav(doc.title)
	const renamed = doc.title + ' umbenannt'
	let fixtureFolderReady = false
	async function openFixture(fixture, subfolders = []) {
		const link = dav(fixture.title, subfolders)
		if (!fixtureFolderReady && folder === '/CoCalculator') {
			// A fresh account gets its default folder on its first normal sheet save.
			const folderUrl = dav(fixture.title).split('/').slice(0, -1).join('/')
			const probe = () => context.request.fetch(folderUrl, { method: 'PROPFIND', headers: { ...headers, Depth: '0' } })
			let found = await probe()
			if (found.status() === 404) {
				const created = await context.request.fetch(folderUrl, { method: 'MKCOL', headers })
				assert.ok([201, 405].includes(created.status()), 'Creating the default fixture folder: ' + created.status())
				found = await probe()
			}
			assert.ok(found.status() === 207 && /<(?:[\w-]+:)?collection\b/i.test(await found.text()), 'Expected the default DAV fixture folder')
			fixtureFolderReady = true
		}
		allowed.add(decodeURIComponent(new URL(link).pathname))
		const created = await context.request.put(link, { data: serializeDocument(fixture), headers: { ...headers, 'If-None-Match': '*' } })
		assert.ok(created.ok(), 'Could not create fresh fixture: ' + created.status())
		const id = /^0*([1-9]\d*)/.exec(created.headers()['oc-fileid'])?.[1]
		assert.ok(id, 'Fixture must have a stable file ID')
		await page.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id)
		await waitForTitle(page, fixture.title)
		assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
		return id
	}
	if (suite === 'large-library') await auditLargeLibrary({ page, context, origin, headers, expectedFailures, record })
	if (['all', 'settings'].includes(suite)) {
		// The separate settings account owns its entire UI session. Don't keep
		// the provisioning account's sidebar loading metadata during sign-in.
		await page.goto(origin + '/robots.txt')
		await auditSettingsPersistence({ browser, context, origin, token, waitForTitle, record })
	}
	async function lifecycleChecks() {
		const fixture = 'Freigabeprüfung Lebenszyklus ' + Date.now()
		const originalUrl = dav(fixture), copyTitle = fixture + ' – Kopie', copyUrl = dav(copyTitle)
		for (const link of [originalUrl, copyUrl]) allowed.add(decodeURIComponent(new URL(link).pathname))
		assert.equal((await context.request.get(originalUrl)).status(), 404)
		let writes = 0
		const countWrite = request => { if (request.method() === 'PUT') writes++ }
		page.on('request', countWrite)
		await page.locator('.new-sheet-button').click()
		const titleInput = page.getByRole('textbox', { name: 'Dateiname', exact: true })
		await titleInput.waitFor()
		await page.waitForTimeout(900)
		assert.equal(writes, 0)
		assert.equal(new URL(page.url()).searchParams.get('fileId'), null)
		// The navigation may start in the last sheet's subfolder. This fixture uses the root DAV path.
		await page.locator('.sheet-title-editor select').selectOption('')
		await titleInput.fill(fixture)
		await titleInput.press('Enter')
		await waitForTitle(page, fixture)
		const editor = page.locator('.cm-content').first()
		await editor.click()
		// Finishing the title can also write the file. Wait for the formula itself.
		const write = page.waitForResponse(r => r.url() === originalUrl && r.request().method() === 'PUT' && r.ok()
			&& r.request().postDataJSON().containers[0].text.includes('preis * 2'))
		await page.keyboard.insertText('preis = 20\npreis * 2')
		await page.keyboard.press('ControlOrMeta+s')
		await write
		page.off('request', countWrite)
		await page.waitForURL(link => Boolean(link.searchParams.get('fileId')))
		const id = new URL(page.url()).searchParams.get('fileId')
		await page.reload()
		await waitForTitle(page, fixture)
		let original = await (await context.request.get(originalUrl)).json()
		assert.match(original.containers[0].text, /preis = 20\npreis \* 2/)
		await page.locator('.result-action').filter({ hasText: '40' }).first().waitFor()
		const reference = '@{' + original.containers[0].lineIds[1] + '} + 1'
		const autosave = page.waitForResponse(r => r.url() === originalUrl && r.request().method() === 'PUT' && r.ok())
		await editor.click()
		await page.keyboard.press('ControlOrMeta+End')
		await page.keyboard.insertText(reference)
		await autosave
		await page.reload()
		await waitForTitle(page, fixture)
		await page.locator('.result-action').filter({ hasText: '41' }).first().waitFor()
		original = await (await context.request.get(originalUrl)).json()
		assert.ok(original.containers[0].text.includes(reference))
		record('Create, save and reopen', 'Empty sheet created no file. An explicit save and an autosave persisted a variable, formula and stable row reference. Reload showed the referenced result of 41.')
		const menu = async () => {
			await page.getByRole('button', { name: 'Aktionen für c1', exact: true }).first().click()
		}
		const settingsMenu = async () => {
			await menu()
			await page.getByText('Blatteinstellungen', { exact: true }).filter({ visible: true }).first().click()
		}
		for (const pinned of [true, false]) {
			await settingsMenu()
			const confirmed = page.waitForResponse(r => r.url().endsWith('/api/settings/pins') && r.ok() && r.request().postDataJSON().fileId === id)
			await page.getByText(pinned ? 'Zu den Favoriten hinzufügen' : 'Aus Favoriten entfernen', { exact: true }).filter({ visible: true }).first().click()
			const data = await (await confirmed).json()
			assert.equal(data.pinned_file_ids.map(String).includes(id), pinned)
			await page.locator('.toast-success').filter({ hasText: pinned ? 'Zu den Favoriten hinzugefügt.' : 'Aus den Favoriten entfernt.' }).waitFor()
			const rows = page.locator('.sheet-navigation-item').filter({ has: page.getByText(fixture, { exact: true }) })
			if (pinned) {
				const star = rows.last().locator('.sheet-navigation-icon .favorite-indicator svg')
				await star.waitFor()
				assert.ok(await star.evaluate(el => {
					const icon = el.closest('.sheet-navigation-icon').querySelector('svg').getBoundingClientRect()
					const badge = el.getBoundingClientRect()
					return badge.top < icon.top && badge.bottom > icon.top && badge.left < icon.right && badge.right > icon.right
				}), 'Favorite star overlaps the top right corner of the sheet icon')
			}
			else await rows.locator('.favorite-indicator').waitFor({ state: 'hidden' })
		}
		await settingsMenu()
		await page.getByText('Schlagworte verwalten', { exact: true }).filter({ visible: true }).first().click()
		const tagDialog = page.getByRole('dialog', { name: 'Schlagworte für ' + fixture })
		const tagSearch = tagDialog.getByRole('textbox')
		const tagName = 'CoCalculator Freigabeprüfung'
		const tagUrl = origin + '/index.php/apps/cocalculator/api/sheets/' + id + '/tags'
		const openTags = async () => {
			await settingsMenu()
			await page.getByText('Schlagworte verwalten', { exact: true }).filter({ visible: true }).first().click()
			await tagSearch.fill(tagName)
		}
		await tagSearch.fill(tagName)
		await tagSearch.press('Enter')
		await tagDialog.getByRole('button', { name: 'Abbrechen' }).click()
		const afterCancel = await context.request.get(tagUrl, { headers })
		assert.ok(afterCancel.ok(), 'Tag lookup after cancel returned HTTP ' + afterCancel.status())
		assert.ok(!(await afterCancel.json()).fileTags.some(tag => tag.name === tagName))
		await openTags()
		let tagLocked = false
		const lockStatus = '423 ' + new URL(tagUrl).pathname
		expectedFailures.add(lockStatus)
		const tagLock = route => {
			if (route.request().method() !== 'POST' || tagLocked) return route.fallback()
			tagLocked = true
			return route.fulfill({ status: 423, contentType: 'application/json', body: '{"error":"Temporary tag lock"}' })
		}
		await page.route(tagUrl, tagLock)
		const assign = page.waitForResponse(r => r.url() === tagUrl && r.request().method() === 'POST' && r.status() !== 423)
		await tagSearch.press('Enter')
		await tagDialog.getByRole('button', { name: 'Speichern' }).click()
		const response = await assign
		assert.ok(response.ok(), 'Tag assignment HTTP ' + response.status())
		assert.ok(tagLocked)
		await page.unroute(tagUrl, tagLock)
		expectedFailures.delete(lockStatus)
		const assigned = await response.json()
		const tag = assigned.availableTags.find(item => item.name === tagName)
		assert.ok(tag && assigned.assignedTagIds.includes(tag.id))
		await tagDialog.waitFor({ state: 'hidden' })
		await openTags()
		const checkbox = tagDialog.getByRole('checkbox', { name: tagName, exact: true })
		await checkbox.waitFor({ state: 'attached' })
		assert.equal(await checkbox.isChecked(), true)
		await checkbox.press('Space')
		const [unassigned] = await Promise.all([
			page.waitForResponse(r => r.url() === tagUrl + '/' + tag.id && r.request().method() === 'DELETE'),
			tagDialog.getByRole('button', { name: 'Speichern' }).click(),
		])
		assert.ok(unassigned.ok(), 'Tag removal HTTP ' + unassigned.status())
		assert.ok(!(await unassigned.json()).assignedTagIds.includes(tag.id))

		await tagDialog.waitFor({ state: 'hidden' })
		record('Favorites/tags', 'Pinned and unpinned the test sheet. A transient tag lock was retried once, the tag was assigned and removed, and both server responses were verified.')
		await menu()
		await page.getByText('Duplizieren', { exact: true }).filter({ visible: true }).first().click()
		await waitForTitle(page, copyTitle)
		const copy = await (await context.request.get(copyUrl)).json()
		assert.notEqual(copy.id, original.id)
		assert.notEqual(copy.containers[0].id, original.containers[0].id)
		assert.ok(copy.containers[0].lineIds.every(line => !original.containers[0].lineIds.includes(line)))
		assert.equal(copy.containers[0].text, original.containers[0].text.replace(reference, '@{' + copy.containers[0].lineIds[1] + '} + 1'))
		const copyId = new URL(page.url()).searchParams.get('fileId')
		assert.ok(copyId && copyId !== id)
		await menu()
		await page.getByText('Blatt löschen', { exact: true }).filter({ visible: true }).first().click()
		const dialog = page.getByRole('dialog', { name: 'Blatt löschen' })
		assert.match(await dialog.innerText(), new RegExp(copyTitle))
		const deleted = page.waitForResponse(r => r.url() === copyUrl && r.request().method() === 'DELETE' && r.ok())
		await dialog.getByRole('button', { name: 'Löschen', exact: true }).click()
		await deleted
		assert.equal((await context.request.get(copyUrl)).status(), 404)
		assert.equal((await context.request.get(originalUrl)).status(), 200)
		record('Duplicate/delete', 'Duplicated through the sheet menu, verified fresh document/area/row IDs and deleted only the synthetic copy.')
		await page.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id)
		await waitForTitle(page, fixture)
		const entry = page.locator('.sheet-navigation-item').filter({ has: page.getByText(fixture, { exact: true }) }).first()
		await entry.hover()
		await entry.locator('.app-navigation-entry__actions button').first().click()
		await page.getByRole('menuitem', { name: 'Umbenennen', exact: true }).filter({ visible: true }).first().click()
		const renamedTitle = fixture + ' Navigation'
		const destination = dav(renamedTitle)
		assert.equal((await context.request.get(destination)).status(), 404)
		allowed.add(decodeURIComponent(new URL(destination).pathname))
		const moved = page.waitForResponse(r => r.url() === originalUrl && r.request().method() === 'MOVE' && r.ok())
		await titleInput.fill(renamedTitle)
		await titleInput.press('Enter')
		await moved
		await waitForTitle(page, renamedTitle)
		assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
		assert.equal((await context.request.get(originalUrl)).status(), 404)
		assert.equal((await (await context.request.get(destination)).json()).containers[0].text, original.containers[0].text)
		record('Sidebar', 'Renamed the test sheet from its sidebar action and verified the new path, stable file ID and preserved source.')
	}
	async function syncChecks() {
		allowed.add(decodeURIComponent(new URL(dav(renamed)).pathname))
		const id = await openFixture(doc)
		const editor = page.locator('.cm-content').first()
		expectedFailures.add('423 ' + new URL(url).pathname)
		let attempts = 0, lockUntil = 2
		const lockRoute = route => {
			if (route.request().method() === 'PUT' && ++attempts <= lockUntil) return route.fulfill({ status: 423, body: '' })
			return route.fallback()
		}
		await page.route(url, lockRoute)
		async function append(line) {
			await editor.click()
			await page.keyboard.press('ControlOrMeta+End')
			await page.keyboard.press('Enter')
			await page.keyboard.insertText(line)
		}
		const successfulWrite = target => page.waitForResponse(r => r.url() === target && r.request().method() === 'PUT' && r.ok())
		const transient = successfulWrite(url)
		await append('preis * 3')
		await transient
		assert.equal(attempts, 3)
		assert.equal(await page.locator('.save-warning').count(), 0)
		record('Save after a temporary lock', 'Two HTTP 423 responses followed by a confirmed conditional PUT in the editor.')

		lockUntil = Infinity
		await append('preis * 4')
		const banner = page.locator('.save-warning[role=alert]')
		const retry = banner.getByRole('button', { name: /Erneut speichern|Try saving again/ })
		await retry.waitFor()
		assert.equal(attempts, 7)
		assert.match(await editor.innerText(), /preis \* 4/)
		assert.doesNotMatch(await (await context.request.get(url)).text(), /preis \* 4/)
		await retry.focus()
		await page.keyboard.press('Tab')
		assert.equal(await banner.getByRole('button', { name: /Als Datei sichern|Save as file/ }).evaluate(el => el === document.activeElement), true)
		for (const theme of ['light', 'dark']) {
			await page.emulateMedia({ colorScheme: theme })
			await banner.screenshot({ path: new URL('lock-' + theme + '.png', directory).pathname })
		}
		lockUntil = 0
		const recovered = successfulWrite(url)
		await page.keyboard.press('Shift+Tab')
		await page.keyboard.press('Enter')
		await recovered
		await banner.waitFor({ state: 'hidden' })
		assert.match(await (await context.request.get(url)).text(), /preis \* 4/)
		record('Persistent lock and manual retry', 'Bounded persistent-lock warning, local edits preserved, successful keyboard retry.')
		await page.unroute(url, lockRoute)
		await append('preis * 5')
		await page.locator('.area-heading-title h1').first().dblclick()
		await page.getByRole('textbox', { name: 'Dateiname' }).fill(renamed)
		const move = page.waitForResponse(r => r.request().method() === 'MOVE' && r.ok())
		await page.getByRole('textbox', { name: 'Dateiname' }).press('Enter')
		await move
		const subsequent = successfulWrite(dav(renamed))
		await append('preis * 6')
		await subsequent
		assert.match((await (await context.request.get(dav(renamed))).json()).containers[0].text, /preis \* 5\n+preis \* 6/)
		assert.equal(await banner.count(), 0)
		assert.deepEqual(errors, [])
		record('Rename', 'Dirty title edit, conditional MOVE and subsequent edit persisted in the renamed fixture.')
		const peer = await newFixturePage()
		await peer.goto(page.url())
		await peer.locator('.cm-content').first().waitFor()
		await peer.waitForFunction(id => location.search === '?fileId=' + id && document.querySelector('.new-sheet-button:not([disabled])'), id)
		await peer.evaluate(user => {
			window.testHintTime = null
			window.testHintChannel = new BroadcastChannel('cocalculator.revisions.v1:' + user)
			window.testHintChannel.onmessage = () => { window.testHintTime = performance.now() }
		}, accountId)
		const update = successfulWrite(dav(renamed))
		await append('preis * 7')
		await update
		await peer.waitForFunction(() => window.testHintTime !== null, null, { timeout: 3000 })
		await peer.waitForFunction(() => [...document.querySelectorAll('.cm-content .cm-line')].some(el => el.textContent.includes('* 7')), null, { timeout: 3000 })
		const latency = await peer.evaluate(() => performance.now() - window.testHintTime)
		assert.ok(latency < 500, 'Broadcast adoption took ' + Math.round(latency) + ' ms')
		assert.equal(await peer.locator('.save-warning,.update-notice').count(), 0)
		// Hold this tab's conditional PUT while the other tab publishes an update.
		// A broadcast must not replace the dirty editor or bypass the ETag check.
		let releaseWrite, startedWrite
		const hold = new Promise(resolve => { releaseWrite = resolve })
		const started = new Promise(resolve => { startedWrite = resolve })
		expectedFailures.add('412 ' + new URL(dav(renamed)).pathname)
		let firstPeerPut = true
		await peer.route(dav(renamed), async route => {
			if (route.request().method() === 'PUT' && firstPeerPut) {
				firstPeerPut = false
				startedWrite()
				await hold
			}
			return route.fallback()
		})
		await peer.locator('.cm-content .cm-line').nth(3).click()
		await peer.keyboard.press('End')
		await peer.keyboard.insertText(' + 0')
		await Promise.race([started, new Promise((_, reject) => {
			const timeout = setTimeout(() => reject(new Error('Peer save did not start')), 8000)
			timeout.unref()
		})])
		await peer.evaluate(() => { window.testHintTime = null })
		const ownerEdit = successfulWrite(dav(renamed))
		await append('// Änderung im ersten Tab')
		await ownerEdit
		await peer.waitForFunction(() => window.testHintTime !== null, null, { timeout: 5000 })
		assert.match(await peer.locator('.cm-content').first().innerText(), /\+ 0/)
		const peerWrite = peer.waitForResponse(r => r.url() === dav(renamed) && r.request().method() === 'PUT' && r.ok())
		const ownerReads = []
		const observeRead = async response => {
			if (response.request().method() === 'GET' && response.url() === dav(renamed)) {
				const result = await response.json().catch(() => null)
				ownerReads.push({ status: response.status(), merged: result?.containers?.[0]?.text?.includes('+ 0'), cacheControl: response.headers()['cache-control'] })
			}
		}
		page.on('response', observeRead)
		releaseWrite()
		await peerWrite
		const sharedText = (await (await context.request.get(dav(renamed))).json()).containers[0].text
		assert.ok(sharedText.includes('+ 0') && sharedText.includes('Änderung im ersten Tab'))
		await page.waitForFunction(() => [...document.querySelectorAll('.cm-content .cm-line')].some(line => line.textContent.includes('+ 0')), null, { timeout: 5000 }).catch(async () => {
			const ui = await page.evaluate(() => ({
				merged: document.querySelector('.cm-content')?.innerText.includes('+ 0'),
				conflict: !!document.querySelector('.save-warning'),
				remote: !!document.querySelector('.update-notice'),
			}))
			throw new Error('Owner did not adopt merged revision: ' + JSON.stringify({ ownerReads, ui }))
		})
		page.off('response', observeRead)
		record('Concurrent tab revisions', 'A revision hint received during a pending save preserved local edits. Both changes survived the conditional merge.')
		await peer.close()
		record('Clean tab refresh', 'Clean second tab adopted a confirmed edit within 500 ms.')

		// Share only the fresh fixture. A separate account cannot receive the
		// same-account BroadcastChannel, so its save exercises the server 412.
		const share = await context.request.post(origin + '/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json', {
			form: { path: folder + '/' + renamed + '.cocalc', shareType: '0', shareWith: recipient, permissions: '1' },
			headers: { requesttoken: token, 'OCS-APIRequest': 'true' },
		})
		assert.ok(share.ok(), 'Could not share the fresh fixture')
		const shared = (await share.json()).ocs
		assert.ok([100, 200].includes(shared.meta.statuscode))
		assert.match(String(shared.data.id), /^[1-9]\d*$/)
		const shareUrl = origin + '/ocs/v2.php/apps/files_sharing/api/v1/shares/' + shared.data.id + '?format=json'
		const second = await browser.newContext()
		const expectedRecipientFailures = new Set()
		const recipientErrors = browserDiagnostics(second, expectedRecipientFailures)
		const recipientPaths = new Set()
		const newGuardedPage = guardFixtureWrites(second, recipientPaths)
		const other = await newGuardedPage()
		await signIn(other, recipient, '/index.php/apps/cocalculator/?fileId=' + id)
		const remoteInfo = await second.request.get(origin + '/index.php/apps/cocalculator/api/sheets/' + id, { headers: { requesttoken: await other.evaluate(() => document.head.dataset.requesttoken) } })
		assert.equal(remoteInfo.status(), 200, 'Recipient lookup by stable ID')
		const recipientSheet = await remoteInfo.json()
		assert.equal(recipientSheet.writable, false)
		assert.equal(recipientSheet.fileId, id)
		recipientPaths.add('/remote.php/dav/files/' + recipient + recipientSheet.path)
		expectedRecipientFailures.add('412 ' + new URL('/remote.php/dav/files/' + recipient + recipientSheet.path, origin).pathname)
		await waitForTitle(other, renamed)
		await other.locator('.cm-content[contenteditable="false"]').first().waitFor()
		const upgraded = await context.request.put(shareUrl, { headers: { requesttoken: token, 'OCS-APIRequest': 'true' }, form: { permissions: '3' } })
		assert.ok(upgraded.ok() && [100, 200].includes((await upgraded.json()).ocs.meta.statuscode))
		await other.reload()
		await waitForTitle(other, renamed)
		await other.locator('.cm-content[contenteditable="true"]').first().waitFor()
		record('Permissions', 'The recipient saw a read-only editor. Upgrading the synthetic share made the same sheet editable.')

		const editLine = async (target, line, suffix) => {
			await target.locator('.cm-content .cm-line').nth(line).click()
			await target.keyboard.press('End')
			await target.keyboard.type(suffix)
		}
		const ownerChange = successfulWrite(dav(renamed))
		await editLine(page, 0, '0')
		await ownerChange
		const merged = other.waitForResponse(r => decodeURIComponent(new URL(r.url()).pathname).endsWith(renamed + '.cocalc') && r.request().method() === 'PUT' && r.ok())
		await editLine(other, 1, '0')
		await merged
		const combined = (await (await context.request.get(dav(renamed))).json()).containers[0].text
		assert.ok(combined.includes('preis = 200') && combined.includes('preis * 20'), 'Both row edits must survive')
		assert.equal(await other.locator('.save-warning').count(), 0)
		record('Merge independent edits', 'Real owner and share recipient saved edits to independent rows through conditional WebDAV requests.')
		await page.reload()
		await waitForTitle(page, renamed)
		const sameRow = successfulWrite(dav(renamed))
		await editLine(page, 0, '1')
		await sameRow
		await editLine(other, 0, '2')
		await other.locator('.save-warning').getByRole('button', { name: /Eigene Fassung als neues Blatt|Keep own version/ }).waitFor()
		assert.ok((await other.locator('.cm-content').first().innerText()).includes('preis = 2002'))
		assert.ok((await (await context.request.get(dav(renamed))).json()).containers[0].text.includes('preis = 2001'))
		record('Preserve overlapping edits', 'Same-row collision preserved the server and local versions in two Nextcloud accounts.')
		for (const theme of ['light', 'dark']) {
			await other.emulateMedia({ colorScheme: theme })
			await other.locator('.save-warning').screenshot({ path: new URL('conflict-' + theme + '.png', directory).pathname })
		}
		record('Conflict recovery actions', 'Conflict recovery actions captured in light and dark mode.')
		const recipientSettings = await second.request.get(origin + '/index.php/apps/cocalculator/api/settings', { headers: { requesttoken: await other.evaluate(() => document.head.dataset.requesttoken) } })
		const copyTitle = renamed + ' – Kopie'
		const recipientFolder = (await recipientSettings.json()).storage_folder || '/CoCalculator'
		const copyPath = '/remote.php/dav/files/' + recipient + recipientFolder + '/' + copyTitle + '.cocalc'
		assert.equal((await second.request.get(origin + encodeURI(copyPath))).status(), 404)
		recipientPaths.add(copyPath)
		await other.getByRole('button', { name: 'Eigene Fassung als neues Blatt', exact: true }).click()
		await waitForTitle(other, copyTitle)
		const copy = await (await second.request.get(origin + encodeURI(copyPath))).json()
		assert.ok(copy.containers[0].text.includes('preis = 2002'))
		assert.ok((await (await context.request.get(dav(renamed))).json()).containers[0].text.includes('preis = 2001'))
		const revoked = await context.request.delete(shareUrl, { headers: { requesttoken: token, 'OCS-APIRequest': 'true' } })
		assert.ok(revoked.ok() && [100, 200].includes((await revoked.json()).ocs.meta.statuscode))
		expectedRecipientFailures.add('404 /index.php/apps/cocalculator/api/sheets/' + id)
		await other.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id)
		await other.getByRole('button', { name: 'Erneut öffnen', exact: true }).waitFor()
		assert.equal(await other.locator('.cm-content').count(), 0)
		record('Conflict copy and revocation', 'Recipient kept the conflicting edit in a new private copy. Revoking the test share immediately blocked reopening the original by ID.')

		assert.deepEqual(recipientErrors, [], 'Recipient browser errors')
		await second.close()
		const folderName = 'Freigabeprüfung Ordner ' + Date.now()
		await page.getByRole('button', { name: 'Neuer Ordner', exact: true }).click()
		const folderDialog = page.getByRole('dialog', { name: 'Neuer Ordner' })
		await folderDialog.getByRole('textbox').fill(folderName)
		await folderDialog.getByRole('button', { name: 'Anlegen' }).click()
		await folderDialog.waitFor({ state: 'hidden' })
		await append('preis * 8')
		await page.locator('.area-heading-title h1').first().click()
		const folderField = page.getByRole('combobox', { name: 'Ordner', exact: true })
		const targetFolder = folderField.locator('option').filter({ hasText: folderName })
		await targetFolder.waitFor({ state: 'attached' })
		const targetId = await targetFolder.getAttribute('value')
		const folderInfo = await (await context.request.get(origin + '/index.php/apps/cocalculator/api/folders/' + targetId, { headers })).json()
		const movedUrl = origin + '/remote.php/dav/files/' + accountId + [...folderInfo.path.split('/'), renamed + '.cocalc'].map(encodeURIComponent).join('/')
		allowed.add(decodeURIComponent(new URL(movedUrl).pathname))
		await folderField.selectOption(targetId)
		const folderMove = page.waitForResponse(r => r.url() === dav(renamed) && r.request().method() === 'MOVE' && r.ok())
		await folderField.press('Enter')
		await folderMove
		const afterMove = successfulWrite(movedUrl)
		await append('preis * 9')
		await afterMove
		assert.match((await (await context.request.get(movedUrl)).json()).containers[0].text, /preis \* 8\n+preis \* 9/)
		record('Move with unsaved edits', 'Saved dirty edits across a title change and a folder move, then verified the next edit at the new path.')

		await append('preis * 10')
		const lifecycle = successfulWrite(movedUrl)
		const persisted = await page.evaluate(id => {
			window.dispatchEvent(new PageTransitionEvent('pagehide'))
			return Object.entries(localStorage).some(([key, source]) => key.startsWith('cocalculator.draft.v2:') && JSON.parse(source).fileId === id && JSON.parse(source).document?.containers?.[0].text.includes('preis * 10'))
		}, id)
		assert.ok(persisted, 'pagehide must synchronously store the pending plaintext draft')
		await lifecycle
		await page.reload()
		await waitForTitle(page, renamed)
		assert.ok((await (await context.request.get(movedUrl)).json()).containers[0].text.includes('preis * 10'))
		await page.waitForFunction(id => !Object.entries(localStorage).some(([key, data]) => key.startsWith('cocalculator.draft.v2:') && JSON.parse(data).fileId === id), id)
		record('Flush on page exit', 'Immediate pagehide flushed the pending local draft synchronously and the server save before reopening.')
	}
	if (suite === 'all' || suite === 'languages') {
		await auditLanguages({ browser, page, context, expectedFailures, openFixture, dav, directory, origin, folder, token, accountId, recipient, signIn, waitForTitle, record })
	}
	if (['all', 'area-rename'].includes(suite)) {
		await auditAreaRename({ page, context, openFixture, dav, allowed, waitForTitle, record })
	}
	if (suite === 'all' || suite === 'open') {
		const fixture = createDocument()
		fixture.title = 'Freigabeprüfung Direktlink ' + Date.now()
		setContainerText(fixture.containers[0], '6 * 7')
		const id = await openFixture(fixture)
		const path = '/index.php/apps/cocalculator/api/sheets/' + id
		const pattern = origin + path + '*'
		expectedFailures.add('503 ' + path)
		await page.route(pattern, route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Test storage unavailable' }) }))
		await page.reload()
		const retryOpen = page.getByRole('button', { name: /Erneut öffnen|Try opening again/ })
		await retryOpen.waitFor()
		assert.equal(await page.locator('.cm-content').count(), 0)
		assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
		await page.unroute(pattern)
		await retryOpen.click()
		await waitForTitle(page, fixture.title)
		assert.match(await page.locator('.cm-content').first().innerText(), /6 \* 7/)
		expectedFailures.delete('503 ' + path)
		record('Direct open', 'A storage outage left the direct link on an explicit retry screen. Retry reopened the requested sheet by file ID.')

		const api = origin + '/index.php/apps/cocalculator/api'
		async function createTestFolder(name, parentId = '') {
			const response = await context.request.post(api + '/folders', { headers, data: { name, parentId } })
			assert.ok(response.ok(), 'Could not create fixture folder: ' + response.status())
			return response.json()
		}
		const parent = await createTestFolder('Freigabeprüfung Navigation ' + Date.now())
		const child = await createTestFolder('Unterordner', parent.folderId)
		const nested = createDocument()
		nested.title = 'Blatt im Unterordner ' + Date.now()
		setContainerText(nested.containers[0], '6 * 7')
		const settingsSaved = page.waitForResponse(r => r.url() === api + '/settings' && r.request().method() === 'POST' && r.ok())
		const nestedId = await openFixture(nested, [parent.name, child.name])
		await settingsSaved
		const settings = await (await context.request.get(api + '/settings', { headers })).json()
		assert.equal(String(settings.last_file_id), nestedId)
		// Isolate the startup and tree-view preferences to this test page.
		await page.route(api + '/settings', route => route.request().method() === 'GET'
			? route.fulfill({ json: { ...settings, start: 'last', folder_view: 'folders' } })
			: route.fallback())
		try {
			for (const direct of [true, false]) {
				if (direct) await page.reload()
				else await page.goto(origin + '/index.php/apps/cocalculator/')
				await waitForTitle(page, nested.title)
				assert.equal(new URL(page.url()).searchParams.get('fileId'), nestedId)
				for (const name of [parent.name, child.name]) {
					const row = page.locator('.folder-navigation-item').filter({ has: page.getByText(name, { exact: true }) })
					await row.locator('.folder-collapse-button[aria-expanded="true"]').waitFor()
				}
				await page.locator('.sheet-navigation-item').getByText(nested.title, { exact: true }).waitFor()
				// Collapse the folders section to exercise the next startup.
				if (direct) await page.locator('.navigation-group-toggle').filter({ hasText: /^(Folders|Ordner)$/ }).click()
			}
		} finally { await page.unroute(api + '/settings') }
		record('Nested sheet startup', 'Reload and last-file startup expanded both ancestor folders and displayed the open sheet.')
	}
	if (suite === 'all' || suite === 'lifecycle') {
		const start = results.length
		await lifecycleChecks()
		await writeFile(new URL('browser-lifecycle.json', directory), JSON.stringify(results.slice(start), null, 2) + '\n')
	}
	if (suite === 'all' || suite === 'sync') {
		const start = results.length
		await syncChecks()
		await writeFile(new URL('save-recovery.json', directory), JSON.stringify(results.slice(start), null, 2) + '\n')
	}
	if (suite === 'all' || suite === 'reload') {
		const fixture = createDocument()
		fixture.title = 'Freigabeprüfung Neuladen ' + Date.now()
		setContainerText(fixture.containers[0], '// Eingabe\n// Basis')
		const id = await openFixture(fixture)
		const marker = ' Neuladen ' + id
		const editor = page.locator('.cm-content').first()
		await editor.locator('.cm-line').first().click()
		await page.keyboard.press('End')
		// Record both timestamps in the same page. Reload immediately after the
		// browser has delivered input, well before the draft and save timers.
		await page.evaluate(() => document.addEventListener('input', () => {
			window.ccInputTime = performance.now()
		}, { once: true, capture: true }))
		await page.keyboard.insertText(marker)
		const acceptUnload = dialog => dialog.accept()
		page.on('dialog', acceptUnload)
		try {
			const navigation = page.waitForEvent('domcontentloaded')
			await page.evaluate(() => {
				sessionStorage.setItem('cc-test-reload-delay', String(performance.now() - window.ccInputTime))
				location.reload()
			})
			await navigation
		} finally { page.off('dialog', acceptUnload) }
		await waitForTitle(page, fixture.title)
		const delay = await page.evaluate(() => Number(sessionStorage.getItem('cc-test-reload-delay')))
		assert.ok(Number.isFinite(delay) && delay < 200, 'Reload after input took ' + delay + ' ms')
		if (!(await editor.innerText()).includes(marker)) {
			await page.locator('.draft-recovery-notice button').click()
			const card = page.locator('.cocalculator-recovery-item').filter({ has: page.locator('[data-discard-key*=":file:' + id + ':"]') })
			await card.getByRole('button', { name: /Wiederherstellen|^Restore$/ }).click()
			await editor.getByText(marker.trim(), { exact: false }).first().waitFor()
		}
		assert.equal(await page.locator('.save-warning').count(), 0)
		await page.keyboard.press('ControlOrMeta+s')
		await page.waitForFunction(id => !Object.entries(localStorage).some(([key, data]) =>
			key.startsWith('cocalculator.draft.v2:') && JSON.parse(data).fileId === id), id)
		assert.ok((await (await context.request.get(dav(fixture.title))).json()).containers[0].text.includes(marker))
		record('Immediate reload', 'Reload requested ' + Math.round(delay) + ' ms after input. The original file retained the edit after save or draft recovery, without a conflict copy.')
		await auditDraftRecovery({ browser, context, fixture, id, fileUrl: dav(fixture.title), origin, accountId, directory, waitForTitle, guardFixtureWrites, record })
	}
	if (suite === 'resources') {
		await checkFixtureGuard(browser)
		const fixture = createDocument()
		fixture.title = 'Freigabeprüfung Modulabruf ' + Date.now()
		setContainerText(fixture.containers[0], '6 * 7')
		await openFixture(fixture)
		for (let i = 0; i < 32; i++) {
			await page.reload()
			await waitForTitle(page, fixture.title)
			assert.equal(await page.locator('.line-result.result-calculation').first().textContent(), '42')
			if (errors.length) break
		}
		assert.deepEqual(errors, [], 'Static module delivery across reloads')
		record('NC35 static modules', 'All 32 guarded page reloads retained the calculation result and produced no browser resource errors.')
	}
	if (['all', 'encryption', 'encryption-layout'].includes(suite)) {
		await auditEncryption({ page, browser, context, openFixture, dav, origin, folder, token, recipient, signIn, guardFixtureWrites, browserDiagnostics, waitForTitle, directory })
		record('Shared encrypted sheet and password rotation', 'Encrypted the fixture and its local draft, unlocked a read-only share, rotated its password and verified that only the new password could reopen it.')
	}

	if (['all', 'layout', 'encryption-layout'].includes(suite)) {
		doc.title = 'Freigabeprüfung Layout ' + Date.now()
		await openFixture(doc)
		for (const screen of ['editor', 'settings']) {
			if (screen === 'settings') {
				await page.setViewportSize({ width: 1440, height: 900 })
				await page.locator('.app-navigation-entry__settings').getByText(/^(Settings|Einstellungen)$/).click()
				await page.locator('.cocalculator-settings-grid').waitFor()
			} else await page.locator('.area-heading').first().waitFor()
			for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
				await page.setViewportSize({ width, height })
				for (const theme of ['light', 'dark']) {
					await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
					await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
					assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen + ' overflows at ' + width)
					if (screen === 'settings' && width <= 390) {
						const columns = await page.locator('.cocalculator-settings-column').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
						assert.equal(columns.length, 2)
						assert.ok(columns[1].top >= columns[0].bottom && Math.abs(columns[0].left - columns[1].left) <= 1, 'Settings columns overlap on mobile')
					}
					const prefix = screen === 'settings' ? 'layout-settings-' : 'layout-'
					await checkGrid(page, directory, prefix + width + (theme === 'light' ? '' : '-dark'), {
						probe: screen === 'settings' ? 'settings' : doc.containers[0].id + '-header',
					})
				}
				record('Responsive grid geometry', screen + ' at ' + width + '×' + height + ' passed grid and document overflow checks in both color schemes.')
			}
		}
		await page.emulateMedia({ colorScheme: null, reducedMotion: null })
	}
	await page.setViewportSize({ width: 1440, height: 900 })
	if (suite === 'all' || suite === 'responsive') {
		await auditResponsive(page, openFixture, directory, record)
		await page.setViewportSize({ width: 1440, height: 900 })
	}

	if (suite === 'all' || suite === 'touch') {
		const fixture = createDocument()
		fixture.title = 'Freigabeprüfung Touch ' + Date.now()
		setContainerText(fixture.containers[0], ['20 + 20', '20 * 3', 'preis = 20', ...Array(17).fill('// Zeile'), '// Slashprobe', '// Variablenprobe', ...Array(24).fill('// Zeile')].join('\n'))
		const id = await openFixture(fixture)
		const mobile = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
		const mobileErrors = browserDiagnostics(mobile)
		const mobilePaths = new Set([decodeURIComponent(new URL(dav(fixture.title)).pathname)])
		const newGuardedPage = guardFixtureWrites(mobile, mobilePaths)
		await mobile.addCookies(await context.cookies(origin))
		const phone = await newGuardedPage()
		await phone.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id)
		await waitForTitle(phone, fixture.title)
		assert.equal(await phone.evaluate(() => matchMedia('(pointer: coarse)').matches), true)
		await phone.locator('.app-navigation-toggle[aria-expanded="false"]').tap()
		const searchToggle = phone.locator('.sheet-search-toggle')
		const sidebarInput = phone.locator('.app-navigation').getByRole('searchbox')
		if (await sidebarInput.isVisible()) await searchToggle.tap()
		await sidebarInput.waitFor({ state: 'hidden' })
		await searchToggle.tap()
		await sidebarInput.waitFor()
		assert.ok(await sidebarInput.evaluate(el => el === document.activeElement))
		assert.ok(await searchToggle.evaluate(el => el.offsetHeight >= 44 && el.offsetWidth >= 44))
		await sidebarInput.fill(fixture.title)
		await phone.locator('.all-sheets-navigation a').tap()
		const overview = phone.locator('.sheet-overview')
		await overview.getByRole('searchbox').waitFor()
		assert.equal(await overview.locator('.sheet-overview-header :focus').count(), 0, 'Touch opening leaves the keyboard closed')
		const overviewMenu = overview.getByRole('button', { name: 'Alle Blätter', exact: true })
		const newFromOverview = overview.getByRole('button', { name: 'Neu', exact: true })
		for (const control of [overviewMenu, newFromOverview]) {
			assert.ok(await control.evaluate(el => el.offsetHeight >= 44 && el.offsetWidth >= 44))
		}
		await newFromOverview.tap()
		await phone.getByRole('menuitem', { name: 'Neues Blatt', exact: true }).waitFor()
		await phone.getByRole('menuitem', { name: 'Neuer Ordner', exact: true }).tap()
		const createFolderDialog = phone.getByRole('dialog', { name: 'Neuer Ordner' })
		await createFolderDialog.getByRole('button', { name: 'Abbrechen' }).tap()
		await createFolderDialog.waitFor({ state: 'hidden' })
		await overview.getByRole('searchbox').fill('touch-reload')
		await overviewMenu.tap()
		await phone.getByRole('menuitem', { name: 'Inhalt erneut laden', exact: true }).tap()
		assert.equal(await overview.getByRole('searchbox').inputValue(), '')
		await overview.getByRole('searchbox').fill(fixture.title)
		assert.equal(new URL(phone.url()).searchParams.get('view'), 'all')
		const filter = overview.locator('[data-filter="all"] button')
		assert.ok(await filter.evaluate(el => el.offsetHeight >= 44 && el.offsetWidth >= 44))
		assert.ok(!await overview.locator('[data-filter="elements"]').isVisible())
		await filter.tap()
		const filterPanel = phone.locator('.sheet-filter-panel:visible')
		await filterPanel.waitFor()
		assert.deepEqual(await filterPanel.locator('[data-group]').evaluateAll(items => items.map(el => el.dataset.group)),
			['modified', 'elements', 'tags', 'colors', 'folders'])
		await filterPanel.getByRole('button', { name: 'Enthält', exact: true }).tap()
		await filterPanel.getByRole('button', { name: 'Tracker', exact: true }).locator('.target-icon').waitFor()
		await filterPanel.getByRole('button', { name: 'Tracker', exact: true }).tap()
		await overview.getByText('Keine passenden Blätter.', { exact: true }).waitFor()
		await filterPanel.getByRole('button', { name: 'Zurück', exact: true }).tap()
		await filterPanel.locator('[data-group="elements"]').waitFor()
		assert.ok(await filterPanel.evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.getBoundingClientRect().left >= 0))
		assert.ok(await filterPanel.locator('[data-group="elements"]').evaluate(el => el.offsetHeight >= 44))
		await overview.locator('.sheet-overview-header').tap({ position: { x: 2, y: 48 } })
		await filterPanel.waitFor({ state: 'hidden' })
		await overview.locator('.sheet-filter-chips .nc-chip__icon .target-icon').waitFor()
		assert.ok(await filter.evaluate(el => el.classList.contains('sheet-filter-active')), 'Hidden tracker shortcut marks the mobile Filter button')
		await overview.locator('.sheet-filter-chips button').first().tap()
		assert.ok(await filter.evaluate(el => !el.classList.contains('sheet-filter-active')))
		const folderSort = overview.getByRole('button', { name: 'Ordner', exact: true })
		await folderSort.tap()
		assert.equal(await overview.locator('thead .sheet-overview-folder').getAttribute('aria-sort'), 'ascending')
		await folderSort.tap()
		assert.equal(await overview.locator('thead .sheet-overview-folder').getAttribute('aria-sort'), 'descending')
		const favorites = overview.getByRole('button', { name: 'Favoriten', exact: true })
		await favorites.tap()
		await overview.getByText('Keine passenden Blätter.', { exact: true }).waitFor()
		await favorites.tap()
		const sheetLink = overview.locator('.sheet-overview-link').filter({ hasText: fixture.title })
		await sheetLink.locator('.sheet-overview-meta').waitFor()
		for (const target of [sheetLink, favorites, overview.locator('.sheet-overview-menu button').first()]) {
			await target.waitFor()
			const bounds = await target.boundingBox()
			assert.ok(bounds.width >= 44 && bounds.height >= 44, 'Small overview touch target ' + JSON.stringify(bounds))
		}
		const sheetActions = overview.locator('tbody tr').filter({ hasText: fixture.title }).locator('th')
		await sheetActions.locator('button').tap()
		await phone.getByRole('menuitem', { name: 'Blatteinstellungen', exact: true }).waitFor()
		assert.equal(new URL(phone.url()).searchParams.get('view'), 'all')
		await overview.locator('.sheet-overview-header').tap({ position: { x: 2, y: 48 } })
		await phone.getByRole('menuitem', { name: 'Blatteinstellungen', exact: true }).waitFor({ state: 'hidden' })
		// Tap the empty cell padding outside the name link.
		await sheetActions.tap({ position: { x: 2, y: 22 } })
		await overview.waitFor({ state: 'hidden' })
		assert.equal(new URL(phone.url()).searchParams.get('fileId'), id)
		await phone.goBack()
		await sheetLink.waitFor()
		assert.equal(await overview.getByRole('searchbox').inputValue(), fixture.title)
		assert.equal(await overview.locator('thead .sheet-overview-folder').getAttribute('aria-sort'), 'descending')
		await phone.goForward()
		await overview.waitFor({ state: 'hidden' })
		record('All sheets touch', 'Opened the overview, searched, applied and cleared the tracker filter, toggled favorites and returned to the sheet by touch at 390px.')
		const result = phone.locator('.line-result-wrap').filter({ hasText: '40' }).first()
		await result.tap()
		const resultSheet = phone.locator('.cocalculator-result-sheet')
		await resultSheet.waitFor()
		const resultActions = resultSheet.locator('.cocalculator-result-sheet-actions button')
		assert.equal(await resultActions.count(), 3)
		for (const control of [...await resultActions.all(), phone.locator('.line-number-action').first()]) {
			const bounds = await control.boundingBox()
			assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, 'Touch control below 44 px: ' + JSON.stringify(bounds))
		}
		await resultSheet.locator('.cocalculator-result-sheet-close').tap()
		await resultSheet.waitFor({ state: 'hidden' })
		await phone.locator('.line-number-action').first().tap()
		const rowMenu = phone.locator('.cocalculator-line-menu:visible')
		await rowMenu.waitFor()
		// NcPopover activates its focus trap after rendering. Verify keyboard
		// focus entered the menu before exercising its Escape handler.
		await rowMenu.locator(':focus').waitFor()
		await phone.keyboard.press('Escape')
		await rowMenu.waitFor({ state: 'hidden' })
		for (const width of [390, 320]) {
			await phone.setViewportSize({ width, height: width === 390 ? 844 : 568 })
			await phone.locator('.area-heading-title h1').tap()
			await phone.getByRole('textbox', { name: 'Dateiname' }).waitFor()
			assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
			await phone.keyboard.press('Escape')
			await phone.locator('.workspace').screenshot({ path: new URL('editor-touch-' + width + '.png', directory).pathname })
		}
		await phone.setViewportSize({ width: 390, height: 844 })
		const input = phone.locator('.cm-content').first()
		for (const [prefix, label, selector] of [['/', 'Slashprobe', '.cocalculator-slash-line-menu'], ['pr', 'Variablenprobe', '.cocalculator-variable-menu']]) {
			const target = input.locator('.cm-line').filter({ hasText: label })
			await target.tap()
			await phone.keyboard.press('Home')
			await phone.keyboard.press('Shift+End')
			assert.ok((await phone.evaluate(() => getSelection().toString())).includes(label))
			const checkOpening = await observeMenuOpening(phone, selector)
			await phone.keyboard.type(prefix)
			const overlay = phone.locator(selector + ':visible').last()
			await overlay.waitFor({ timeout: 5000 }).catch(() => { throw new Error('Missing ' + selector + ' after replacing ' + label) })
			await checkOpening()
			if (prefix === '/') await assertMenuRowsFillWidth(overlay)
			await phone.evaluate(() => {
				Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: 398 })
				window.visualViewport.dispatchEvent(new Event('resize'))
			})
			await phone.waitForFunction(selector => {
				const panel = document.querySelector(selector)
				const menu = panel?.getBoundingClientRect()
				if (panel?.classList.contains('cocalculator-mobile-sheet')) {
					return Math.abs(menu.top - visualViewport.offsetTop) <= 1 && Math.abs(menu.height - visualViewport.height) <= 1
				}
				const selection = window.getSelection()
				const node = selection?.anchorNode
				const anchor = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement
				const row = anchor?.closest('.cm-line')?.getBoundingClientRect()
				const { offsetTop, height } = window.visualViewport
				return [menu, row].every(rect => rect && rect.top >= offsetTop - 1 && rect.bottom <= offsetTop + height + 1)
			}, selector, { timeout: 5000 }).catch(async () => {
				const geometry = await phone.evaluate(selector => {
					const node = getSelection().anchorNode
					const anchor = node?.nodeType === 1 ? node : node?.parentElement
					return [document.querySelector(selector), anchor?.closest('.cm-line'), document.activeElement].map(el => {
						const rect = el?.getBoundingClientRect(); return rect ? [el.tagName, rect.y, rect.bottom] : null
					})
				}, selector)
				throw new Error('Keyboard obscured menu or active row: ' + selector + ' ' + JSON.stringify(geometry))
			})
			await phone.keyboard.press('Escape')
			await overlay.waitFor({ state: 'hidden' })
			await phone.evaluate(() => {
				delete window.visualViewport.height
				window.visualViewport.dispatchEvent(new Event('resize'))
			})
		}
		record('Virtual keyboard viewport', 'Checked full-screen menu bounds and inline suggestions above a simulated keyboard with a 398px visual viewport.')
		await phone.setViewportSize({ width: 390, height: 844 })
		const openTitle = async () => {
			await phone.locator('.area-heading-title h1').tap()
			await phone.getByRole('textbox', { name: 'Dateiname' }).waitFor()
		}
		await openTitle()
		const folderSelect = phone.getByRole('combobox', { name: 'Ordner', exact: true })
		await folderSelect.tap()
		await folderSelect.selectOption(await folderSelect.inputValue())
		await phone.keyboard.press('Escape')
		if (!await phone.getByRole('textbox', { name: 'Dateiname' }).isVisible()) await openTitle()
		const colorButton = phone.getByRole('button', { name: 'Blattfarbe ändern', exact: true })
		await colorButton.tap()
		await phone.locator('[data-surface-color="blue"]:visible').tap()
		await phone.locator('.workspace.surface-color-blue').waitFor()
		if (!await phone.getByRole('textbox', { name: 'Dateiname' }).isVisible()) await openTitle()
		async function checkNotice(message) {
			const toast = phone.locator('.toast-success').filter({ hasText: message })
			const close = toast.getByRole('button')
			await close.waitFor()
			assert.ok(await close.evaluate(button => {
				const notice = button.parentElement
				const right = notice.getBoundingClientRect().right - parseFloat(getComputedStyle(notice).paddingRight)
				return Math.abs(right - button.getBoundingClientRect().right) <= 1
			}), message + ' — close button at the right edge')
			await close.tap()
			await toast.waitFor({ state: 'hidden' })
		}
		await phone.getByRole('button', { name: 'Blatt sperren', exact: true }).tap()
		await phone.locator('.cm-content[contenteditable="false"]').first().waitFor()
		await checkNotice('Blatt gesperrt.')
		await phone.getByRole('button', { name: 'Blatt entsperren', exact: true }).tap()
		await phone.locator('.cm-content[contenteditable="true"]').first().waitFor()
		await checkNotice('Blatt entsperrt.')
		await phone.keyboard.press('Control+s')
		await checkNotice('Blatt gespeichert.')
		await phone.getByRole('button', { name: 'Aktionen für c1', exact: true }).tap()
		await phone.getByRole('menuitem', { name: 'Gesamtsumme anzeigen', exact: true }).tap()
		await phone.locator('.area-total-result').first().waitFor()
		const newTitle = fixture.title + ' mobil'
		const destination = dav(newTitle)
		assert.equal((await context.request.get(destination)).status(), 404)
		mobilePaths.add(decodeURIComponent(new URL(destination).pathname))
		await openTitle()
		await phone.getByRole('textbox', { name: 'Dateiname' }).fill(newTitle)
		const moved = phone.waitForResponse(r => r.url() === dav(fixture.title) && r.request().method() === 'MOVE' && r.ok())
		await phone.getByRole('textbox', { name: 'Dateiname' }).press('Enter')
		await moved
		await phone.reload()
		await waitForTitle(phone, newTitle)
		assert.equal(new URL(phone.url()).searchParams.get('fileId'), id)
		await phone.locator('.workspace.surface-color-blue .area-total-result').first().waitFor()
		record('Mobile sheet actions', 'At 390px, the folder selector, sheet color, lock/unlock and area total were reachable by touch. The renamed fixture reopened by its original file ID with its color and total.')
		assert.deepEqual(mobileErrors, [])
		await mobile.close()
		record('Touch row actions', 'Touch-only 390px editor reveals 44px copy/reference targets and opens the row menu. Inline rename and editor fit at 390px and 320px.')
	}
	if (['all', 'modules', 'module-keyboard', 'chart-navigation'].includes(suite)) {
		for (const [factory, audit] of [[keyboardFixture, auditModuleKeyboard], [chartSourceFixture, auditChartSourceNavigation]]) {
			if (suite === 'chart-navigation' && audit !== auditChartSourceNavigation) continue
			if (suite === 'module-keyboard' && audit !== auditModuleKeyboard) continue
			const fixture = factory()
			fixture.title += ' ' + Date.now()
			await openFixture(fixture)
			await audit(page, { inspectMobileDialog: async (name, dialog) => {
				await inspectMobileDialog(page, directory, name, dialog)
				record('Mobile dialog: ' + name, 'Verified dialog bounds, hit-tested footer actions and checked the grid in both color schemes at 390 × 844.')
			} })
			record('Module keyboard navigation', audit.name + ' passed on a new sheet.')
			if (audit === auditChartSourceNavigation) {
				await page.setViewportSize({ width: 1440, height: 900 })
				await page.reload()
				await waitForTitle(page, fixture.title)
				const chart = page.locator('.chart-row').first()
				for (const [title, shortcut] of [['Prüfung per Tastatur', true], ['Prüfung per Schaltfläche', false]]) {
					await chart.locator('.chart-edit').press('Enter')
					const dialog = page.getByRole('dialog', { name: 'Diagramm bearbeiten' })
					const input = dialog.locator('.chart-dialog-title').getByRole('textbox', { name: 'Beschriftung (optional)' })
					await input.fill(title)
					const saved = page.waitForResponse(response => response.url() === dav(fixture.title) && response.request().method() === 'PUT' && response.ok())
					if (shortcut) await input.press('ControlOrMeta+Enter')
					else await dialog.getByRole('button', { name: 'Speichern', exact: true }).click()
					await saved
					await page.reload()
					await waitForTitle(page, fixture.title)
					await page.locator('.chart-row[aria-label="Diagramm: ' + title + '"]').waitFor()
				}
				await chart.locator('.chart-export-btn').press('Enter')
				const exportMenu = page.locator('.chart-export-popover:visible')
				await exportMenu.getByRole('button', { name: /CSV.*Tabellendaten/ }).click()
				const [download] = await Promise.all([page.waitForEvent('download'),
					exportMenu.getByRole('button', { name: /CSV-Datei herunterladen/ }).click()])
				assert.match(download.suggestedFilename(), /\.csv$/i)
				const saved = await (await context.request.get(dav(fixture.title))).json()
				const expected = calculate(saved.containers, saved.settings).flatMap(area => area.rows).find(row => row.chart)?.chart
				const { getLanguage, register, setLanguage, unregister } = await import('@nextcloud/l10n')
				const previousLanguage = getLanguage()
				const language = await page.locator('html').getAttribute('lang')
				let expectedCsv
				try {
					setLanguage(language || 'en')
					if (language?.startsWith('de')) {
						const catalog = JSON.parse(await readFile(new URL('../../l10n/de.json', import.meta.url), 'utf8'))
						register('cocalculator', catalog.translations)
					}
					expectedCsv = chartToCsv(expected)
				} finally {
					unregister('cocalculator')
					setLanguage(previousLanguage)
				}
				assert.ok(expectedCsv.split('\r\n').length >= 3, 'A chart export must contain data')
				assert.equal(await readFile(await download.path(), 'utf8'), expectedCsv)
				record('Chart export', 'Downloaded the chart CSV using its export menu and compared every byte with the chart derived from the saved sheet.')
				record('Chart persistence', 'Edited the chart through its native dialog using the keyboard shortcut and the primary button. Both title changes survived reload.')
				await chart.locator('.chart-add-btn').press('Enter')
				const add = page.getByRole('dialog', { name: 'Diagramm hinzufügen', exact: true })
				const titleField = add.locator('.chart-dialog-title')
				await titleField.locator('legend label').click()
				assert.ok(await titleField.locator('input').evaluate(input => input === document.activeElement))
				await titleField.locator('input').fill('Vergleich mit Referenz')
				await add.locator('input[name="chart-scope"][value="sources"]').press('Enter')
				await add.locator('input[name="chart-display"][value="compare"]').press('Enter')
				await add.getByRole('checkbox', { name: 'Kalender Häkchen', exact: true }).press('Space')
				await add.locator('.chart-reference-summary').press('Enter')
				await add.getByRole('combobox', { name: 'Art des Zielwerts oder der Referenzlinie' }).selectOption('manual')
				const reference = add.locator('.chart-reference-value-input')
				const hint = await reference.getAttribute('aria-describedby')
				assert.ok(hint && await reference.locator('[id="' + hint + '"]').isVisible())
				await reference.getByRole('textbox').fill('12')
				await Promise.all([
					page.waitForResponse(response => response.url() === dav(fixture.title) && response.request().method() === 'PUT' && response.ok()),
					add.getByRole('button', { name: 'Hinzufügen', exact: true }).press('Enter'),
				])
				await page.reload()
				await waitForTitle(page, fixture.title)
				await page.locator('.chart-row[aria-label="Diagramm: Vergleich mit Referenz"] .chart-edit').press('Enter')
				const edit = page.getByRole('dialog', { name: 'Diagramm bearbeiten', exact: true })
				if (!await edit.locator('.chart-reference-details').evaluate(el => el.open)) await edit.locator('.chart-reference-summary').press('Enter')
				assert.equal(await edit.locator('.chart-reference-value-input input').inputValue(), '12')
				await edit.getByRole('button', { name: 'Abbrechen', exact: true }).click()
				await edit.waitFor({ state: 'hidden' })
				record('Chart creation', 'Created a chart with a labelled field and a numeric reference line. Its reference value survived reload and reopening the editor.')
			}
		}
	}
	if (['all', 'mobile-modules'].includes(suite)) await auditMobileModules({ browser, context, openFixture, dav, origin, waitForTitle, guardFixtureWrites, browserDiagnostics, directory, record })
	if (['all', 'row-gutter'].includes(suite)) await auditRowGutter({ page, openFixture, record })
	if (['all', 'empty-row-insert'].includes(suite)) await auditEmptyRowInsert({ browser, context, page, openFixture, dav, origin, waitForTitle, record })
	if (['all', 'entry-points'].includes(suite)) await auditEntryPoints({ page, context, openFixture, dav, origin, waitForTitle, record })
	if (['all', 'modules', 'variable-blocks'].includes(suite)) await auditVariableBlocks({ page, context, openFixture, dav, record })
	if (['all', 'modules', 'data-tables'].includes(suite)) await auditDataTables({ page, openFixture, record })
	if (['all', 'modules', 'bar-chart-creation'].includes(suite)) await auditBarAndChartCreation({ page, context, openFixture, dav, record })
	if (['all', 'modules', 'keyboard-shell'].includes(suite)) await auditKeyboardShell({ page, context, openFixture, dav, record })
	if (['all', 'modules', 'file-currency'].includes(suite)) await auditFileCurrency({ page, context, openFixture, dav, origin, waitForTitle, record })
	if (['all', 'modules', 'heading-footnote'].includes(suite)) await auditHeadingAndFootnote({ page, context, openFixture, dav, waitForTitle, record })
	if (['all', 'modules', 'reference-actions'].includes(suite)) await auditReferenceActions({ page, context, openFixture, dav, waitForTitle, record })
	if (['all', 'element-boundaries'].includes(suite)) await auditElementBoundaries({ page, context, openFixture, dav, record })
	if (['all', 'read-only-table-share'].includes(suite)) await auditReadOnlyTableShare({ page, context, browser, recipient, signIn, openFixture, dav, folder, token, origin, record })
	if (['all', 'modules', 'structured-rows'].includes(suite)) await auditStructuredRows({ page, context, openFixture, dav, waitForTitle, record })
	if (['all', 'modules', 'counters-timers'].includes(suite)) await auditCountersAndTimers({ page, context, openFixture, dav, waitForTitle, directory, record })
	if (['all', 'modules', 'annotations-bars'].includes(suite)) await auditAnnotationsAndBars({ page, context, openFixture, dav, waitForTitle, directory, record })
	if (['all', 'modules', 'inspector-templates'].includes(suite)) await auditInspectorAndTemplates({ page, context, openFixture, dav, directory, record })
	if (['all', 'interrupted-save'].includes(suite)) await auditInterruptedSave({ context, page, openFixture, newFixturePage, waitForTitle, dav, token, record })
	if (suite === 'presentation') {
		const fixture = largeSheetFixture()
		await openFixture(fixture)
		const confirmSave = () => confirmFixtureSaved(page, fixture, dav(fixture.title))
		const fixturePage = page.url()
		try {
			if (process.env.COCALC_FRAME_FEEDBACK === '1') {
				const { auditFrameFeedback } = await import('../presentation-feedback.mjs')
				await auditFrameFeedback(page, directory, headedPresentation, confirmSave)
			} else {
				const { auditPresentation } = await import('../presentation-browser.mjs')
				await auditPresentation(page, directory, headedPresentation, confirmSave)
			}
		} finally {
			if (!page.isClosed() && page.url() === fixturePage) await waitForSheetSave(page)
		}
	}
	if (suite === 'all' || suite === 'performance') {
		await page.setViewportSize({ width: 1440, height: 900 })
		await openFixture(largeSheetFixture())
		try { await auditTypingPerformance(page, directory) } finally { await waitForSheetSave(page) }
		record('Large-sheet input latency', 'On 4,000 rows, text and formula edits met the 16 ms P95 limits for DOM updates and main-thread work. Cursor navigation completed. Physical display latency requires separate measurement.')
	}
	assert.deepEqual(errors, [], 'Browser page errors')
	if (!['performance', 'presentation'].includes(suite)) await writeFile(new URL('browser-' + suite + '.json', directory), JSON.stringify(results, null, 2) + '\n')
} catch (error) {
	// Playwright request errors include cookies and request tokens in their call logs.
	console.error(error.message.split('Call log:')[0].trim())
	console.error(error.stack?.split('\n').filter(line => /^\s+at /.test(line) && line.includes('/tests/')).slice(0, 3).join('\n') || '')
	process.exitCode = 1
} finally {
	if (errors.length) { console.error('Browser errors: ' + JSON.stringify(errors)); process.exitCode = 1 }
	await browser.close()
	const php = await finishServerDiagnostics()
	if (php.errors) { console.error(php.errors + ' new PHP/CoCalculator server errors'); process.exitCode = 1 }
}
