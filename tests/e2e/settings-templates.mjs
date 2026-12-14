import assert from 'node:assert/strict'
import { createDocument, serializeDocument, setContainerText } from '../../src/document.js'
import { checkGrid } from './layout.mjs'

import { acceptanceDirectory as directory } from './target.mjs'

export async function auditTemplateInsertion({ page, allowed, remoteFolder, headers, app, openSettings, footer, waitForTitle, record }) {
	const request = page.context().request
	const sheet = createDocument()
	sheet.title = 'Equipment estimate'
	setContainerText(sheet.containers[0], '// Weekly estimate')
	const file = new URL(remoteFolder + '/' + sheet.title + '.cocalc')
	const created = await request.put(file.href, { data: serializeDocument(sheet), headers: { ...headers, 'If-None-Match': '*' } })
	assert.equal(created.status(), 201)
	const id = /^0*([1-9]\d*)/.exec(created.headers()['oc-fileid'])?.[1]
	assert.ok(id)
	const library = new URL(remoteFolder + '/Vorlagen.cocalc-templates.json')
	assert.equal((await request.get(library.href)).status(), 404)
	allowed.add(decodeURIComponent(file.pathname))
	allowed.add(decodeURIComponent(library.pathname))
	await page.goto(app + '?fileId=' + id + '&forceLanguage=en')
	await waitForTitle(page, sheet.title)
	await openSettings()
	const title = 'Weekly equipment rental'
	const expression = '7 * 8'
	const templates = page.locator('.cocalculator-templates-section')
	await templates.getByRole('button', { name: 'Add', exact: true }).click()
	const editor = page.getByRole('dialog', { name: 'New template' })
	await editor.locator('#template-editor-title').fill(title)
	await editor.locator('#template-editor-source').fill(expression)
	const [saved] = await Promise.all([
		page.waitForResponse(response => response.url() === library.href && response.request().method() === 'PUT'),
		editor.getByRole('button', { name: 'Add', exact: true }).press('Enter'),
	])
	assert.equal(saved.status(), 201)
	assert.equal(saved.request().headers()['if-none-match'], '*')
	await editor.waitFor({ state: 'hidden' })
	await templates.getByText(title, { exact: true }).waitFor()
	const libraryData = await (await request.get(library.href)).json()
	assert.equal(libraryData.templates.find(item => item.title === title)?.source, expression)
	await footer.press('Enter')
	await waitForTitle(page, sheet.title)
	// The insert button enters the keyboard path from its empty editor row.
	await page.locator('.cm-content .cm-line').last().click()
	await page.keyboard.press('Tab')
	await page.locator('.empty-number-action.empty-insert-last:focus').waitFor()
	await page.keyboard.press('Enter')
	const menu = page.locator('.cocalculator-slash-line-menu')
	await menu.getByRole('textbox').waitFor()
	const template = menu.locator('.line-menu-template-item').filter({ hasText: title })
	await template.waitFor()
	const [updated] = await Promise.all([
		page.waitForResponse(response => response.url() === file.href && response.request().method() === 'PUT'),
		template.press('Enter'),
	])
	assert.ok(updated.ok())
	assert.ok(updated.request().headers()['if-match'])
	assert.equal((await (await request.get(file.href)).json()).containers[0].text, '// Weekly estimate\n' + expression)
	await page.reload()
	await waitForTitle(page, sheet.title)
	await page.locator('.result-action').filter({ hasText: /^56$/ }).first().waitFor()
	for (const theme of ['light', 'dark']) {
		await page.emulateMedia({ colorScheme: theme, contrast: 'no-preference', reducedMotion: 'reduce' })
		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
		const stem = 'editor-single-' + theme
		await checkGrid(page, directory, stem, { probe: sheet.containers[0].id + '-header' })
		await page.locator('.workspace').screenshot({ path: new URL(stem + '.png', directory).pathname, animations: 'disabled' })
	}
	record('Single area', 'Created and saved a template in Settings, inserted it through the row menu and confirmed a conditional WebDAV update. Reloaded the single-area sheet, verified source and result 56 and captured both color schemes.')
}
