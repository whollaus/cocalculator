import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { waitForSheetSave } from '../presentation-controls.mjs'

async function renameFromSlashMenu(page, area, previous, next) {
	await page.keyboard.type('/')
	const menu = page.locator('.cocalculator-slash-line-menu')
	await menu.getByRole('menuitem', { name: /^(Rename area|Bereich umbenennen)$/ }).click({ timeout: 5000 })
	const input = area.locator('.inline-title-editor input')
	await input.waitFor()
	assert.ok(await input.evaluate(el => {
		const rect = el.getBoundingClientRect()
		return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el
	}), 'Area title is on screen after choosing Rename')
	assert.equal(await input.inputValue(), previous)
	assert.ok(await input.evaluate(el => document.activeElement === el && el.selectionStart === 0 && el.selectionEnd === el.value.length), 'Title is focused and selected')
	await page.keyboard.type(next)
	await page.keyboard.press('Enter')
	await waitForSheetSave(page)
}

export async function auditAreaRename({ page, context, openFixture, dav, allowed, waitForTitle, record }) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Bereich umbenennen ' + crypto.randomUUID()
	const second = createDocument().containers[0]
	second.alias = 'c2'
	second.title = 'Ausgaben'
	setContainerText(second, Array.from({ length: 120 }, (_, i) => String(i + 1)).join('\n') + '\n')
	fixture.containers.push(second)
	fixture.layout = presetLayout(fixture.containers.map(area => area.id), 'column')
	const id = await openFixture(fixture)
	const areas = page.locator('.calculation-container')
	const area = areas.nth(1)
	await area.locator('.cm-content').focus()
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End')
	await area.locator('.cm-line').filter({ hasText: /^120$/ }).waitFor()
	const lastRow = area.locator('.cm-line').last()
	await lastRow.scrollIntoViewIfNeeded()
	await lastRow.click()
	assert.ok(await lastRow.evaluate(el => el.textContent.trim() === '' && el.contains(window.getSelection()?.anchorNode)), 'Caret is on the empty last row')
	await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
	await renameFromSlashMenu(page, area, second.title, 'Kostenplanung')
	await page.reload()
	await waitForTitle(page, fixture.title)
	await area.getByRole('heading', { name: 'Kostenplanung' }).waitFor()

	const newSheetTitle = 'Umbenannt ' + crypto.randomUUID()
	const url = dav(newSheetTitle)
	allowed.add(decodeURIComponent(new URL(url).pathname))
	await areas.first().locator('.cm-content .cm-line').first().click()
	await renameFromSlashMenu(page, areas.first(), fixture.title, newSheetTitle)
	await page.reload()
	await waitForTitle(page, newSheetTitle)
	assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
	const response = await context.request.get(url)
	assert.ok(response.ok())
	const saved = await response.json()
	assert.equal(saved.title, newSheetTitle)
	assert.deepEqual(saved.containers.map(area => area.title), [newSheetTitle, 'Kostenplanung'])
	assert.deepEqual(saved.containers.map(area => area.text), fixture.containers.map(area => area.text))
	record('area-rename', 'Renamed the first and second areas from the slash menu, checked title visibility from a distant row and verified both titles, sources and file ID after reload.')
}
