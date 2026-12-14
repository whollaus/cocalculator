import { testOrigin } from './target.mjs'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { loginToApp } from './login.mjs'
import { createDocument, serializeDocument, setContainerText } from '../../src/document.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { writeHabitSource } from '../../src/services/habit-rows.js'
import { emptyChart, chartSource } from '../../src/services/chart-rows.js'
import { browserDiagnostics } from './diagnostics.mjs'
import { guardFixtureWrites } from './fixture-guard.mjs'
import { auditSettingsLayout, captureEmptyNavigation } from './settings-layout.mjs'
import { auditSettingsContrast } from './settings-contrast.mjs'
import { auditTemplateInsertion } from './settings-templates.mjs'

async function verifyProvisioning(response) {
	assert.equal(response.status(), 200, 'Local test account provisioning returned HTTP ' + response.status())
	const { ocs } = await response.json()
	assert.equal(ocs.meta.status, 'ok', 'Local test account provisioning returned OCS ' + ocs.meta.statuscode)
}

async function changePreference(page, endpoint, key, value, action) {
	const origin = new URL(endpoint).origin
	const attempts = []
	try {
		const [response] = await Promise.all([
			page.waitForResponse(response => {
				const url = new URL(response.url())
				if (url.origin !== origin || !url.pathname.endsWith('/apps/cocalculator/api/settings') || response.request().method() !== 'POST') return false
				const match = response.request().postDataJSON()?.[key] === value
				attempts.push({ match, status: response.status() })
				return match
			}),
			action(),
		])
		assert.equal(response.status(), 200, 'Saving ' + key)
	} catch (error) {
		throw new Error('Saving ' + key + ': ' + JSON.stringify({ attempts, focused: await page.evaluate(() => document.activeElement?.id) }), { cause: error })
	}
}

export async function auditSettingsPersistence({ browser, context, origin, token, waitForTitle, record }) {
	assert.equal(origin, testOrigin)
	const user = 'cocalc-settings-' + randomBytes(8).toString('hex')
	const password = randomBytes(24).toString('base64url') + 'aA9!'
	const usersEndpoint = origin + '/ocs/v2.php/cloud/users'
	const accountEndpoint = usersEndpoint + '/' + user
	const adminHeaders = { 'OCS-APIRequest': 'true', requesttoken: token, Accept: 'application/json' }
	const lookupAccount = () => context.request.get(accountEndpoint, { headers: adminHeaders })
	assert.equal((await lookupAccount()).status(), 404, 'The fixture account must be new')
	const isolated = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
	let createdAccount = false
	try {
		await verifyProvisioning(await context.request.post(usersEndpoint, {
			headers: adminHeaders, form: { userid: user, password },
		}))
		createdAccount = true
		const errors = browserDiagnostics(isolated)
		const allowed = new Set()
		const newGuardedPage = guardFixtureWrites(isolated, allowed, origin)
		const page = await newGuardedPage()
		const app = origin + '/index.php/apps/cocalculator/'
		const endpoint = app + 'api/settings'
		// Direct overview links open an empty library without seeding example sheets.
		await loginToApp(page, user, password, new URL(app).pathname + '?view=all&forceLanguage=en')
		await page.locator('.new-sheet-button:not([disabled])').waitFor()
		const headers = { requesttoken: await page.evaluate(() => document.head.dataset.requesttoken) }
		const getPreferences = async () => {
			const response = await isolated.request.get(endpoint, { headers })
			assert.equal(response.status(), 200)
			const preferences = await response.json()
			assert.equal(preferences.user_id, user)
			return preferences
		}
		const original = await getPreferences()
		assert.equal(original.storage_folder, '/CoCalculator')
		assert.equal(original.start, 'last')
		assert.equal(original.theme_mode, 'auto')
		await captureEmptyNavigation(page, false)
		const folder = 'Settings acceptance'
		const target = original.storage_folder + '/' + folder
		const dav = origin + '/remote.php/dav/files/' + user
		const root = await isolated.request.fetch(dav + original.storage_folder, { method: 'MKCOL', headers })
		assert.ok([201, 405].includes(root.status()), 'Creating isolated settings fixture root: ' + root.status())
		const mkdir = await isolated.request.fetch(dav + target, { method: 'MKCOL', headers })
		assert.equal(mkdir.status(), 201, 'Creating isolated settings fixture folder')
		const fixture = createDocument()
		fixture.title = 'Quarterly costs'
		setContainerText(fixture.containers[0], 'price = 20\nprice * 2 #budget')
		fixture.containers[0].color = 'blue'
		const breakdown = createDocument().containers[0]
		breakdown.alias = 'c2'
		breakdown.title = 'Breakdown'
		breakdown.color = 'green'
		const chart = chartSource({ ...emptyChart(), title: 'Cost overview', sources: [{ id: fixture.containers[0].lineIds[1] }] })
		const habit = writeHabitSource({ title: 'Water', entries: [0, 0, 0], options: { mode: 'count', valueType: 'check' } })
		setContainerText(breakdown, 'tabellenkopf("Item"; "EUR")\ntabellenzeile("Setup"; "40")\ntabellensumme()\n' + chart + '\n' + habit)
		fixture.containers.push(breakdown)
		fixture.layout = presetLayout(fixture.containers.map(area => area.id))
		const file = new URL(dav + target + '/' + fixture.title + '.cocalc')
		const contents = serializeDocument(fixture)
		const created = await isolated.request.put(file.href, { data: contents, headers: { ...headers, 'If-None-Match': '*' } })
		assert.equal(created.status(), 201)
		const id = /^0*([1-9]\d*)/.exec(created.headers()['oc-fileid'])?.[1]
		assert.ok(id)
		assert.equal('sheet_search_threshold' in original, false)
		const invalid = await isolated.request.post(endpoint, { headers, data: { start: 'invalid' } })
		assert.equal(invalid.status(), 400)
		assert.equal((await getPreferences()).start, 'last')
		await page.goto(app + '?fileId=' + id + '&forceLanguage=en')
		await waitForTitle(page, fixture.title)
		const footer = page.locator('.app-navigation-entry__settings').getByRole('link', { name: 'Settings', exact: true })
		const openSettings = async () => {
			await footer.press('Enter')
			try {
				await page.locator('#settings-panel-title:focus').waitFor()
			} catch (error) {
				const state = await page.evaluate(() => ({
					panel: Boolean(document.querySelector('.settings-panel')),
					heading: Boolean(document.getElementById('settings-panel-title')),
					focused: [document.activeElement?.tagName, document.activeElement?.id, document.activeElement?.className],
					inert: Boolean(document.querySelector('.app-navigation-entry__settings')?.closest('[inert]')),
				}))
				throw new Error('Opening Settings: ' + JSON.stringify({ state, errors }), { cause: error })
			}
			await page.keyboard.press('Tab')
			await page.locator('#settings-start-mode:focus').waitFor()
		}
		const closeSettings = async () => {
			await footer.press('Enter')
			await waitForTitle(page, fixture.title)
			await page.locator('.cm-content:focus').first().waitFor()
		}
		await openSettings()
		const startup = page.locator('#settings-start-mode')
		await startup.press('ArrowDown')
		const newSheet = page.getByRole('listbox').getByTitle('Start a new sheet', { exact: true })
		await newSheet.waitFor({ timeout: 5000 })
		await changePreference(page, endpoint, 'start', 'new', () => newSheet.click())
		const theme = page.locator('input[name="cocalculator-theme-mode"]')
		await changePreference(page, endpoint, 'themeMode', 'dark', () => theme.first().press('End'))
		assert.equal(await page.locator('#settings-sheet-search-threshold').count(), 0)
		await startup.press('ArrowDown')
		const allSheets = page.getByRole('listbox').getByTitle('All sheets', { exact: true })
		await changePreference(page, endpoint, 'start', 'overview', () => allSheets.click())
		const storage = page.locator('#settings-storage-folder')
		await storage.press('Enter')
		const picker = page.getByRole('dialog', { name: 'Storage folder' })
		await picker.locator('[data-filename="CoCalculator"]').press('Enter')
		await picker.locator('[data-filename="Settings acceptance"]').press('Enter')
		await changePreference(page, endpoint, 'storageFolder', target, () => picker.getByRole('button', { name: 'Choose folder' }).click())
		await picker.waitFor({ state: 'hidden' })
		await closeSettings()
		assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
		await page.reload()
		await waitForTitle(page, fixture.title)
		const saved = await getPreferences()
		assert.deepEqual([saved.storage_folder, saved.theme_mode, saved.start], [target, 'dark', 'overview'])
		await openSettings()
		await page.locator('.cocalculator-native-select').getByTitle('All sheets', { exact: true }).waitFor()
		assert.equal(await page.getByRole('radio', { name: 'Dark', exact: true }).isChecked(), true)
		assert.equal(await page.locator('.app-navigation input[type=search]').count(), 0)
		assert.equal((await storage.innerText()).trim(), target)
		await closeSettings()
		assert.equal(await (await isolated.request.get(file.href)).text(), contents)
		assert.deepEqual(errors, [], 'Settings browser errors')
		await page.goto(app + '?forceLanguage=en')
		const overview = page.locator('.sheet-overview')
		await overview.getByRole('heading', { name: 'All sheets' }).waitFor()
		assert.equal(await page.locator('.sheet-view').count(), 0, 'Overview startup skips the editor')
		assert.equal(new URL(page.url()).searchParams.get('view'), 'all')
		assert.equal(new URL(page.url()).searchParams.has('fileId'), false)
		const sheet = overview.locator('.sheet-overview-link[data-file-id="' + id + '"]')
		await sheet.press('Enter')
		await waitForTitle(page, fixture.title)
		const editor = page.locator('.sheet-view .cm-content').first()
		await editor.waitFor()
		const mounted = await editor.elementHandle()
		await page.goBack()
		await sheet.waitFor()
		assert.ok(await mounted.evaluate(node => node.isConnected), 'Returning to the overview preserves the editor')
		await mounted.dispose()
		await page.goto(app + '?fileId=' + id + '&forceLanguage=en')
		await waitForTitle(page, fixture.title)
		assert.equal(await overview.count(), 0)
		record('Persist personal settings', 'Verified storage folder, theme and All sheets startup. Checked direct sheet links, keyboard opening and Back to the overview.')
		await auditSettingsLayout({ page, fixture, openSettings, closeSettings, record,
			changeTheme: value => changePreference(page, endpoint, 'themeMode', value, () => page.getByRole('radio', { name: value === 'light' ? 'Light' : 'Dark', exact: true }).press('Space')),
		})
		await openSettings()
		await changePreference(page, endpoint, 'themeMode', 'auto', () => page.getByRole('radio', { name: 'Follow Nextcloud', exact: true }).press('Space'))
		await closeSettings()
		const search = page.locator('.app-navigation input[type=search]')
		await page.locator('.sheet-search-toggle').press('Enter')
		await search.fill('no-such-sheet')
		await captureEmptyNavigation(page, true)
		await search.fill('')
		await page.locator('.empty-navigation').waitFor({ state: 'hidden' })
		record('Sidebar', 'A fresh account without sheets and a search without results both displayed their native empty states in light and dark. Clearing the search restored the existing sheet.')
		await auditTemplateInsertion({ page, allowed, remoteFolder: dav + target, headers, app, openSettings, footer, waitForTitle, record })
		await page.goto(app + '?fileId=' + id + '&forceLanguage=en')
		await waitForTitle(page, fixture.title)
		await auditSettingsContrast({ page, origin, headers, user, fixture, id, waitForTitle, record })
		for (const language of ['de', 'en']) {
			await page.goto(app + '?fileId=' + id + '&forceLanguage=' + language)
			await waitForTitle(page, fixture.title)
			const german = language === 'de'
			const settingsLink = page.locator('.app-navigation-entry__settings').getByRole('link', { name: german ? 'Einstellungen' : 'Settings', exact: true })
			await settingsLink.press('Enter')
			const headerOptions = page.getByRole('region', { name: german ? 'Nextcloud-Header anzeigen' : 'Show Nextcloud header', exact: true })
			const desktop = headerOptions.getByRole('switch', { name: 'Desktop', exact: true })
			const mobile = headerOptions.getByRole('switch', { name: german ? 'Mobil' : 'Mobile', exact: true })
			await desktop.focus()
			await page.keyboard.press('Tab')
			assert.ok(await mobile.evaluate(el => el === document.activeElement))
			const previous = await mobile.isChecked()
			const previousDesktop = await desktop.isChecked()
			await changePreference(page, endpoint, 'showNextcloudHeaderMobile', !previous, () => mobile.press('Space'))
			assert.equal(await desktop.isChecked(), previousDesktop)
			await changePreference(page, endpoint, 'showNextcloudHeaderMobile', previous, () => mobile.press('Space'))
			await startup.press('ArrowDown')
			await page.getByRole('listbox').getByTitle(german ? 'Alle Blätter' : 'All sheets', { exact: true }).waitFor()
			await startup.press('Escape')
			await settingsLink.press('Enter')
			await waitForTitle(page, fixture.title)
			await page.locator('.chart-edit').first().press('Enter')
			const chartDialog = page.getByRole('dialog', { name: german ? 'Diagramm bearbeiten' : 'Edit chart', exact: true })
			await chartDialog.getByRole('radio', { name: german ? 'Quellen vergleichen' : 'Compare sources', exact: true }).waitFor()
			await chartDialog.getByRole('radio', { name: german ? 'Standard Bunt' : 'Colorful', exact: true }).waitFor()
			await chartDialog.getByRole('button', { name: german ? 'Nach aktuellem Wert sortieren' : 'Sort by current value' }).click()
			await chartDialog.locator('[aria-sort="descending"]').waitFor()
			await chartDialog.getByRole('button', { name: german ? 'Abbrechen' : 'Cancel', exact: true }).click()
			await chartDialog.waitFor({ state: 'hidden' })
			await page.waitForFunction(() => document.activeElement?.matches('.chart-edit'))
			await page.locator('.habit-settings-btn').first().press('Enter')
			const trackerDialog = page.getByRole('dialog', { name: german ? 'Tracker bearbeiten' : 'Edit tracker', exact: true })
			await trackerDialog.getByText(german ? 'Feste Anzahl Kästchen' : 'Fixed number of boxes', { exact: true }).waitFor()
			const targetSwitch = trackerDialog.getByRole('switch', { name: german ? 'Ziel festlegen' : 'Set a target' })
			assert.equal(await targetSwitch.isChecked(), false)
			assert.equal(await trackerDialog.locator('#habit-target-value').count(), 0)
			await trackerDialog.locator('#habit-unit-select').click()
			await page.getByRole('listbox').getByTitle(german ? 'Tage' : 'Days', { exact: true }).waitFor()
			await page.keyboard.press('Escape')
			await trackerDialog.getByRole('button', { name: german ? 'Abbrechen' : 'Cancel', exact: true }).click()
			await trackerDialog.waitFor({ state: 'hidden' })
			const cell = page.locator('.table-cell-input').first()
			assert.equal(await cell.getAttribute('aria-label'), german ? 'Spaltenüberschrift, Spalte 1' : 'Column heading, column 1')
			await page.locator('.table-row-menu').first().press('Enter')
			const tableMenu = page.locator('.cocalculator-table-menu')
			await tableMenu.getByRole('menuitem', { name: german ? 'Spalte hinzufügen' : 'Add column', exact: true }).waitFor()
			await tableMenu.getByRole('menuitem', { name: german ? 'Zeilenbreite ändern' : 'Change row width', exact: true }).click()
			await tableMenu.getByRole('button', { name: german ? 'Schmal' : 'Narrow', exact: true }).waitFor()
			await page.keyboard.press('Escape')
			await tableMenu.getByRole('button', { name: german ? 'Schmal' : 'Narrow', exact: true }).waitFor({ state: 'hidden' })
			await page.keyboard.press('Escape')
			await tableMenu.waitFor({ state: 'hidden' })
			await page.getByRole('button', { name: german ? 'Aktionen für c1' : 'Actions for c1', exact: true }).first().click()
			const overviewName = german ? 'Variablen & Ergebnisse' : 'Variables & results'
			await page.getByRole('menuitem', { name: overviewName, exact: true }).press('Enter')
			const inspector = page.getByRole('dialog', { name: overviewName })
			const input = inspector.getByRole('textbox')
			assert.equal(await input.getAttribute('placeholder'), german ? 'Nach Name, Bereich, Wert oder Formel suchen …' : 'Search by name, area, value or formula…')
			await input.fill('not-present')
			await inspector.getByText(german ? 'Keine passenden Einträge gefunden.' : 'No matching entries.', { exact: true }).waitFor()
			await inspector.getByRole('button', { name: german ? 'Schließen' : 'Close', exact: true }).last().click()
			await inspector.waitFor({ state: 'hidden' })
			assert.equal(await (await isolated.request.get(file.href)).text(), contents)
		}
		record('Chart, tracker, table and inspector', 'Opened the same sheet in German and English, sorted chart sources using the translated button, checked chart and tracker options and the stable unit value, checked table column and width actions and the inspector search in both languages, then verified identical stored bytes.')
		assert.deepEqual(errors, [], 'Settings and sidebar snapshot browser errors')
	} finally {
		await isolated.close()
		// NC can create an account before a provisioning listener fails. Keep
		// its sheet for inspection, but disable even a partially created account.
		if (createdAccount || (await lookupAccount()).ok()) {
			await verifyProvisioning(await context.request.put(accountEndpoint + '/disable', { headers: adminHeaders }))
		}
	}
}
