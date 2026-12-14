import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'

export async function auditEntryPoints({ page, context, openFixture, dav, origin, waitForTitle, record }) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Aktionen ' + Date.now()
	setContainerText(fixture.containers[0], '6 * 7')
	const id = await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const original = await (await context.request.get(fileUrl)).body()
	const line = page.locator('.cm-content .cm-line').first()
	await line.click({ button: 'right' })
	const commands = page.locator('.cocalculator-context-line-menu')
	await commands.getByRole('menuitem', { name: /Zeile mit Ergebnis kopieren/ }).waitFor()
	await page.keyboard.press('Escape')
	await commands.waitFor({ state: 'hidden' })
	async function openSettings() {
		await page.getByRole('button', { name: 'Aktionen für c1', exact: true }).first().click()
		const first = page.getByRole('menuitem').filter({ visible: true }).first()
		assert.equal((await first.innerText()).trim(), 'Blatteinstellungen')
		await first.click()
	}
	const action = page.getByText(/^Erinnerung (erstellen|bearbeiten)$/).filter({ visible: true }).first()
	const enabled = await page.locator('#cocalculator-app').getAttribute('data-files-reminders') === '1'
	if (enabled) {
		const endpoint = '/apps/files_reminders/api/v1/' + id
		const dialog = page.locator('[role="dialog"]').filter({ has: page.locator('.cocalculator-reminder-body') })
		async function openDialog() {
			await openSettings()
			await action.click()
			await page.getByText('Benutzerdefiniertes Datum und Uhrzeit', { exact: true }).filter({ visible: true }).click()
			await dialog.locator('input[type=datetime-local]:enabled').waitFor()
		}
		await openDialog()
		const when = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) + 'T12:00'
		await dialog.locator('input').fill(when)
		const settled = method => page.waitForResponse(r => new URL(r.url()).pathname.endsWith(endpoint) && r.request().method() === method && r.ok())
		await Promise.all([settled('PUT'), dialog.getByRole('button', { name: 'Erinnerung erstellen' }).click()])
		await dialog.waitFor({ state: 'hidden' })
		const bell = page.getByRole('button', { name: /^Erinnerung: / })
		await bell.waitFor()
		// In the overview no sheet is open, so the sidebar must find this
		// reminder using the folder's DAV properties alone.
		const direct = page.url()
		await page.goto(origin + '/index.php/apps/cocalculator/?view=all')
		const sidebar = page.locator('.app-navigation')
		const search = sidebar.getByRole('searchbox')
		if (!await search.isVisible()) await sidebar.locator('.sheet-search-toggle').click()
		await search.fill(fixture.title)
		const row = sidebar.locator('.sheet-navigation-item').filter({ hasText: fixture.title }).first()
		await row.locator('.sheet-navigation-indicators [role="img"][aria-label^="Erinnerung"]').waitFor()
		await page.goto(direct)
		await waitForTitle(page, fixture.title)
		await bell.click()
		await dialog.locator('input[type=datetime-local]:enabled').waitFor()
		assert.equal(await dialog.locator('input').inputValue(), when)
		await Promise.all([settled('DELETE'), dialog.getByRole('button', { name: 'Erinnerung entfernen' }).click()])
		await dialog.waitFor({ state: 'hidden' })
		await bell.waitFor({ state: 'hidden' })
		record('Reminder', 'Created and removed a reminder through OCS, verified the unopened sheet in the sidebar via WebDAV and reopened it by ID.')
	}
	await openSettings()
	await page.getByRole('menuitem', { name: /^Verschieben/ }).click()
	const move = page.getByRole('dialog', { name: 'Blattverzeichnis ändern' })
	for (const width of [390, 320]) {
		await page.setViewportSize({ width, height: 844 })
		await move.getByRole('combobox').waitFor()
		assert.ok(await move.locator('.folder-dialog').evaluate(form => {
			const controls = [form, form.querySelector('select')]
			const parent = form.closest('.modal-container')
			return controls.every(el => el.getBoundingClientRect().right <= parent.getBoundingClientRect().right)
				&& form.scrollWidth <= form.clientWidth + 1
		}), 'Folder picker fits at ' + width)
	}
	await move.getByRole('button', { name: 'Abbrechen' }).press('Enter')
	await page.setViewportSize({ width: 1440, height: 900 })
	// Render the no-capability state without disabling a server app for other users.
	const direct = new URL('/index.php/apps/cocalculator/', origin)
	direct.searchParams.set('fileId', id)
	if (enabled) {
		await page.route(direct.href, async route => {
			const response = await route.fetch()
			const html = await response.text()
			assert.ok(html.includes('data-files-reminders="1"'))
			await route.fulfill({ response, body: html.replace('data-files-reminders="1"', 'data-files-reminders="0"') })
		}, { times: 1 })
	}
	await page.goto(direct.href)
	await waitForTitle(page, fixture.title)
	await openSettings()
	assert.equal(await action.count(), 0)
	await page.keyboard.press('Escape')
	assert.deepEqual(await (await context.request.get(fileUrl)).body(), original)
	record('Entry points', 'Opened the editor context menu, closed it with Escape, and verified the absence of the reminder action when its server capability flag is off. Source bytes were unchanged.')
}
