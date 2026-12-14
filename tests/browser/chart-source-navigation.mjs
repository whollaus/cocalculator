import assert from 'node:assert/strict'
import { keyboardFixture } from './module-keyboard.mjs'
import { createDocument, setContainerText } from '../../src/document.js'
import { emptyChart, chartSource } from '../../src/services/chart-rows.js'
import { presetLayout } from '../../src/services/area-layout.js'

export function chartSourceFixture() {
	const doc = keyboardFixture()
	doc.title = 'Diagramme – Zur Quelle springen'
	const first = doc.containers[0]
	first.title = 'Diagramme und Tracker'
	const table = { ...createDocument().containers[0], alias: 'c2', title: 'Eingeklappte Tabellenquelle', collapsed: true }
	setContainerText(table, 'tabellenkopf("Posten"; "Betrag"; "Ziel")\ntabellenzeile("A"; "10 €"; "100 €")\ntabellensumme()', ['source-head', 'source-value', 'source-footer'])
	const extra = [
		chartSource({ ...emptyChart(), title: 'Tabellensummen', sources: [{ id: 'source-footer_c2' }, { id: 'source-footer_c3' }] }),
		chartSource({ ...emptyChart(), title: 'Quellen als Säulen', appearance: 'columns', sources: [{ id: 'source-footer_c2' }] }),
		chartSource({ ...emptyChart(), title: 'Quellen als Ringe', mode: 'progress', appearance: 'rings', sources: [{ id: first.lineIds[0] }] }),
		chartSource({ ...emptyChart(), title: 'Quellen als Anteile', mode: 'share', appearance: 'donut', legendVisible: true, sources: [{ id: 'source-footer_c2' }, { id: 'source-footer_c3' }] }),
	]
	setContainerText(first, `${first.text}\n${extra.join('\n')}`, [...first.lineIds, ...extra.map(() => crypto.randomUUID())])
	doc.containers.push(table)
	doc.layout = presetLayout(doc.containers.map(area => area.id), 'column')
	return doc
}

export async function auditChartSourceNavigation(page) {
	const writes = []
	const onRequest = request => { if (request.method() === 'PUT' && request.url().includes('/remote.php/dav/')) writes.push(request.url()) }
	page.on('request', onRequest)
	const chart = title => page.locator(`.chart-row[aria-label="Diagramm: ${title}"]`)
	const active = locator => locator.evaluate(element => element === document.activeElement)
	for (const mobile of [false, true]) {
		await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 1100 })
		const first = chart('Vergleich'), link = first.locator('.chart-source-link')
		await link.waitFor()
		await link.focus()
		await page.keyboard.press('Shift+Tab')
		assert(await first.evaluate(el => el.contains(document.activeElement) && document.activeElement.matches('select, button, [role="button"], [tabindex="0"]')), 'Shift+Tab reaches the preceding chart control')
		await page.keyboard.press('Tab')
		assert(await active(link), 'Tab returns to the source label')

		for (const [title, key] of [['Vergleich', 'Enter'], ['Fortschritt', 'Space'], ['Zeiträume', 'Enter'], ['Quellen als Ringe', 'Space']]) {
			await chart(title).locator('.chart-source-link').first().focus()
			await page.keyboard.press(key)
			const marked = page.locator('.cm-source-highlight')
			await marked.waitFor()
			await page.waitForFunction(() => document.querySelector('.cm-source-highlight .habit-title') === document.activeElement)
			assert.equal(await marked.locator('.habit-title').inputValue(), 'Kalender Häkchen')
			await page.waitForTimeout(2100)
			assert.equal(await page.locator('.cm-source-highlight').count(), 0, 'Highlight is temporary')
		}
		for (const [title, column] of [['Tabellensummen', 2], ['Quellen als Säulen', 2], ['Quellen als Anteile', 2]]) {
			const source = chart(title).locator('.chart-source-link').first()
			await source.click()
			const target = page.locator('.cm-source-highlight .table-cell').nth(column - 1).locator('.table-sum.result-action')
			await target.waitFor()
			await page.waitForFunction(() => document.activeElement?.matches('.cm-source-highlight .table-sum.result-action'))
			assert(await active(target), 'The selected table column receives focus')
			assert(await page.locator('.calculation-container').last().evaluate(element => !element.classList.contains('is-collapsed')), 'Collapsed source is revealed')
		}
		const edit = first.locator('.chart-edit')
		await edit.focus(); await page.keyboard.press('Enter')
		const dialog = page.getByRole('dialog', { name: 'Diagramm bearbeiten', exact: true })
		await dialog.waitFor()
		assert.equal(await dialog.locator('.chart-source-link').count(), 0, 'Preview cannot navigate away from an unsaved draft')
		await page.keyboard.press('Escape')
		await dialog.waitFor({ state: 'detached' })
		await first.locator('.chart-edit:focus').waitFor()
	}
	await page.waitForTimeout(900)
	page.off('request', onRequest)
	assert.equal(writes.length, 0, 'Source navigation never saves the sheet')
	console.log('PASS chart source navigation: click, Enter/Space, Tab/Shift+Tab, periods, rings, columns, share legend, collapsed area, table column, temporary highlight, preview and no writes on desktop/mobile')
}
