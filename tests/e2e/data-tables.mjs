import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'
import { waitForSheetSave } from '../presentation-controls.mjs'
import { toISODate, writeHabitSource } from '../../src/services/habit-rows.js'

async function checkTable(table) {
	await table.waitFor()
	assert.ok(await table.evaluate(el => el.classList.contains('cocalculator-data-table')))
	assert.ok(await table.locator('thead th').evaluateAll(cells => cells.length > 0 && cells.every(cell => cell.scope === 'col')))
}

async function checkTrackerUnitDisplays(page, openFixture) {
	const fixture = createDocument()
	fixture.title = 'Runde und Runden · Diagramm und Tracker-Auswertung ' + Date.now()
	const options = { valueType: 'number', unit: 'Runden' }
	const entries = { [toISODate(new Date())]: 1 }
	const config = { ...emptyChart(), metric: 'gesamt', sources: [{ id: 'training' }, { id: 'test' }] }
	setContainerText(fixture.containers[0], [
		writeHabitSource({ title: 'Training', entries, options: { ...options, unitSingular: 'Trainingsrunde' } }),
		writeHabitSource({ title: 'test', entries, options: { ...options, unitSingular: 'Runde' } }),
		chartSource({ ...config, title: 'Vergleich' }),
		chartSource({ ...config, title: 'Verlauf', mode: 'trend', cumulative: true }),
	].join('\n'), ['training', 'test', 'vergleich', 'verlauf'])
	await openFixture(fixture)
	const tracker = page.locator('.cocalculator-habit-row').nth(1)
	const item = page.locator('.chart-item').filter({ has: page.getByText('test', { exact: true }) })
	const legend = name => page.locator('.chart-trend-legend-item').filter({ has: page.getByText(name, { exact: true }) })
	for (const expected of ['1 Runde', '2 Runden']) {
		if (expected === '2 Runden') {
			await tracker.locator('.habit-day-check.is-today').press('Enter')
			const input = tracker.locator('.habit-day-inline-input')
			await input.fill('2')
			await input.press('Enter')
		}
		await item.locator('.chart-item-value').and(page.getByText(expected, { exact: true })).waitFor()
		await legend('test').getByText(expected, { exact: true }).waitFor()
		await legend('Training').getByText('1 Trainingsrunde', { exact: true }).waitFor()

		await tracker.locator('.habit-info-btn').press('Enter')
		const table = page.locator('.habit-info-table')
		await page.locator('.cocalculator-habit-info-modal.modal-mask:not(.fade-enter-active)').waitFor()
		const valueFor = variable => table.getByRole('row').filter({ has: page.getByText(variable, { exact: true }) }).locator('.habit-info-val')
		for (const variable of ['test.gesamt', 'test.heute', 'test.schnitt']) assert.equal(await valueFor(variable).innerText(), expected)
		assert.equal(await valueFor('test.tage').innerText(), '1 Tag')
		await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen', exact: true }).press('Enter')
		await table.waitFor({ state: 'detached' })
	}
	await waitForSheetSave(page)
	return page.url()
}

export async function auditDataTables({ page, openFixture, record }) {
	const fixture = createDocument()
	fixture.title = 'Tabellenlayout ' + Date.now()
	const lines = ['klein = 9', 'gross = 100', '9 #eins', '100 #zwei',
		writeHabitSource({ title: 'Lesetage' }), chartSource({ ...emptyChart(), title: 'Vergleich', sources: [{ id: 'klein' }] })]
	setContainerText(fixture.containers[0], lines.join('\n'), ['klein', 'gross', 'eins', 'zwei', 'tracker', 'diagramm'])
	await openFixture(fixture)
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		for (const edit of [false, true]) {
			const opener = edit ? '.chart-edit' : '.chart-add-btn'
			await page.locator(opener).press('Enter')
			const dialog = page.getByRole('dialog', { name: edit ? 'Diagramm bearbeiten' : 'Diagramm hinzufügen' })
			await dialog.locator('.chart-dialog-title input:focus').waitFor()
			await dialog.locator('input[name="chart-scope"][value="sources"]').press('Enter')
			const table = dialog.getByRole('table', { name: 'Quellen auswählen' })
			await checkTable(table)
			const sort = table.getByRole('button', { name: 'Nach aktuellem Wert sortieren' })
			const row = name => table.getByRole('row').filter({ has: page.getByRole('checkbox', { name, exact: true }) })
			const checkbox = row('klein').getByRole('checkbox')
			const selected = await checkbox.isChecked()
			await row('klein').getByRole('rowheader').click()
			assert.equal(await checkbox.isChecked(), !selected)
			await checkbox.press('Space')
			assert.equal(await checkbox.isChecked(), selected)
			for (const [key, direction] of [['Enter', 'descending'], ['Space', 'ascending']]) {
				await sort.press(key)
				assert.equal(await sort.evaluate(button => button.closest('th').getAttribute('aria-sort')), direction)
				const names = await table.locator('tbody .chart-source-title').allTextContents()
				assert.equal(names.indexOf('gross') < names.indexOf('klein'), direction === 'descending')
				assert.equal(await checkbox.isChecked(), selected)
			}
			await table.locator('..').evaluate(el => { el.scrollLeft = 0 })
			assert.ok(await row('gross').locator('.chart-source-value').evaluate(cell =>
				cell.getBoundingClientRect().right <= cell.closest('.chart-source-scroll').getBoundingClientRect().right + 1), 'Source value visible at ' + width)
			await dialog.locator('input[name="chart-scope"][value="tags"]').press('Enter')
			const tags = dialog.locator('.chart-tags-table')
			await checkTable(tags)
			const all = tags.locator('thead input')
			await all.press('Space')
			assert.equal(await all.isChecked(), false)
			await tags.getByRole('checkbox', { name: '#eins', exact: true }).press('Enter')
			assert.ok(await all.evaluate(input => input.indeterminate))
			await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click()
			await dialog.waitFor({ state: 'detached' })
			await page.locator(opener + ':focus').waitFor()
		}
		await page.locator('.habit-info-btn').press('Enter')
		await checkTable(page.locator('.habit-info-table'))
		const info = page.getByRole('dialog').filter({ has: page.locator('.habit-info-table') })
		// NcModal installs its focus trap in the Vue fade transition's after-enter hook.
		await page.locator('.cocalculator-habit-info-modal.modal-mask:not(.fade-enter-active)').waitFor()
		await page.keyboard.press('Tab')
		await info.locator('.habit-info-code:focus').waitFor()
		await info.getByRole('button', { name: 'Abbrechen', exact: true }).press('Enter')
		await page.locator('.habit-info-table').waitFor({ state: 'detached' })
		await page.locator('.habit-info-btn:focus').waitFor()
	}
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.locator('.app-navigation-entry__settings').getByText('Einstellungen', { exact: true }).click()
	const templates = page.locator('.cocalculator-templates-table')
	await checkTable(templates)
	await page.setViewportSize({ width: 390, height: 844 })
	assert.ok(await templates.evaluate(el => el.getBoundingClientRect().right <= innerWidth))
	record('Files-style data tables', 'Checked sources and tags in both chart dialogs, numeric sorting, selection, and the tracker variable and template tables at desktop and phone widths.')
	await page.setViewportSize({ width: 1440, height: 900 })
	const sheet = await checkTrackerUnitDisplays(page, openFixture)
	record('Tracker units in charts and analysis', 'Checked 1 Runde and 2 Runden in the comparison chart, cumulative trend legend and tracker variable table. ' + sheet)
}
