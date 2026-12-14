import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { emptyChart, chartSource, readChartSource } from '../../src/services/chart-rows.js'
import { writeHabitSource, toISODate, readHabitSource } from '../../src/services/habit-rows.js'

import { readBarSource } from '../../src/services/bar-rows.js'

function makeFixture() {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Touchmodule ' + Date.now()
	const area = fixture.containers[0]
	const today = toISODate(new Date())
	const longLabel = 'Spaziergang im Stadtpark mit der Nachbarschaft'
	const lines = [
		'// Formatierung',
		'tabellenkopf("Bezeichnung"; "Montag"; "Dienstag"; "Mittwoch"; "Donnerstag"; "Freitag")',
		'tabellenzeile("Rundgang"; "1"; "2"; "3"; "4"; "5")',
		'tabellensumme()',
		writeHabitSource({ title: longLabel, entries: { [today]: 1 }, options: { mode: 'week', valueType: 'check' } }),
		writeHabitSource({ title: 'Runden', entries: [0, 0, 0], options: { mode: 'count', valueType: 'check' } }),
		'balken(20; "Fortschritt")',
		'code("js", "const result = 42")',
		'timer("Rundgang")',
	]
	const ids = lines.map(() => crypto.randomUUID())
	lines.push(chartSource({ ...emptyChart(), title: 'Zeitraum', sources: [{ id: ids[4] }] }),
		chartSource({ ...emptyChart(), mode: 'share', appearance: 'bars', title: 'Anteile', sources: [{ id: ids[4] }] }))
	setContainerText(area, lines.join('\n'), [...ids, crypto.randomUUID(), crypto.randomUUID()])
	return fixture
}

async function checkHitTarget(control) {
	await control.scrollIntoViewIfNeeded()
	const target = await control.evaluate(el => {
		const r = el.getBoundingClientRect()
		return { label: el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent.trim(),
			width: r.width, height: r.height, reachable: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
	})
	assert.ok(target.label && target.width >= 44 && target.height >= 44 && target.reachable,
		'Accessible touch target ' + await control.getAttribute('class') + ': ' + JSON.stringify(target))
}

async function swipeTable(page) {
	const rows = page.locator('.table-scroll')
	const first = rows.first()
	await first.scrollIntoViewIfNeeded()
	const box = await first.boundingBox()
	assert.ok(box.width >= 90 && await first.evaluate(el => el.scrollWidth > el.clientWidth))
	const session = await page.context().newCDPSession(page)
	try {
		const x = box.x + box.width - 12, y = box.y + box.height / 2
		await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
		for (let step = 1; step <= 8; step++) {
			await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - (box.width - 28) * step / 8, y }] })
			await page.evaluate(() => new Promise(requestAnimationFrame))
		}
		await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
		await page.waitForFunction(() => {
			const rows = [...document.querySelectorAll('.table-scroll')]
			return rows.length === 3 && rows[0].scrollLeft > 8 && rows.every(el => Math.abs(el.scrollLeft - rows[0].scrollLeft) < 2)
		})
	} finally {
		await session.detach()
	}
}

async function checkBounds(control) {
	await control.scrollIntoViewIfNeeded()
	const bounds = await control.evaluate(el => {
		const editor = el.closest('.calc-editor').getBoundingClientRect()
		const rect = el.getBoundingClientRect()
		return { editor: [editor.left, editor.right], row: [rect.left, rect.right],
			pageWidth: document.documentElement.scrollWidth, viewport: innerWidth }
	})
	assert.ok(bounds.row[0] >= bounds.editor[0] - 1 && bounds.row[1] <= bounds.editor[1] + 1
		&& bounds.pageWidth <= bounds.viewport && bounds.viewport === 390, 'Mobile bounds: ' + JSON.stringify(bounds))
}

export async function auditMobileModules({ browser, context, openFixture, dav, origin, waitForTitle, guardFixtureWrites, browserDiagnostics, directory, record }) {
	const fixture = makeFixture(), id = await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const mobile = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
	try {
		const errors = browserDiagnostics(mobile)
		const newPage = guardFixtureWrites(mobile, new Set([decodeURIComponent(new URL(fileUrl).pathname)]))
		await mobile.addCookies(await context.cookies(origin))
		const page = await newPage()
		await page.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id)
		await waitForTitle(page, fixture.title)
		assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true)
		await page.locator('.line-number-action').first().tap()
		const menu = page.locator('.cocalculator-line-menu:visible')
		await menu.locator('[data-submenu="formatting"]').tap()
		const bold = menu.getByRole('menuitem', { name: /Fett|Bold/i })
		await checkHitTarget(bold)
		await bold.tap()
		await menu.waitFor({ state: 'hidden' })
		record('Touch formatting', 'Opened inline formatting from the row number using taps and applied bold from its menu.')

		for (const selector of ['.table-line', '.chart-row', '.cocalculator-habit-row', '.bar-row', '.code-row']) {
			const rows = page.locator(selector)
			await rows.first().waitFor()
			for (const row of await rows.all()) await checkBounds(row)
		}
		await swipeTable(page)
		const body = page.locator('.table-line').nth(1)
		await body.locator('.table-cell-input').last().tap()
		// With line numbers enabled, phones use the row number as the menu trigger.
		assert.ok(!await body.locator('.table-row-menu').isVisible())
		const tableMenu = page.getByRole('button', { name: /^(Aktionen für Zeile|Actions for row) 3$/ })
		await checkHitTarget(tableMenu)
		await tableMenu.tap()
		const tableDialog = page.locator('.cocalculator-table-menu[role="dialog"]')
		await tableDialog.locator('[data-table-picker]').first().tap()
		const picker = tableDialog.locator('.line-color-picker')
		await picker.waitFor()
		await page.keyboard.press('Escape')
		await picker.waitFor({ state: 'hidden' })
		await tableDialog.locator('.line-menu-mobile-close').tap()
		await tableDialog.waitFor({ state: 'hidden' })
		const check = page.locator('.habit-count-check').first()
		await checkHitTarget(check)
		await check.tap()
		await page.locator('.habit-count-check.is-checked').first().waitFor({ timeout: 5000 })
		const period = page.locator('.chart-period-select').first()
		await checkHitTarget(period)
		await period.tap()
		await period.selectOption('monat')
		await page.waitForFunction(() => document.querySelector('.chart-period-select')?.value === 'monat')
		const share = page.locator('.chart-row').last()
		const legend = share.locator('.chart-legend-entry').first()
		if (!await legend.isVisible()) await share.locator('.chart-legend-toggle').tap()
		await checkHitTarget(legend)
		await legend.tap()
		const tooltip = share.locator('.chart-bar-tooltip[data-ready="true"]')
		await tooltip.waitFor()
		await checkBounds(legend)
		await checkBounds(tooltip)
		await page.screenshot({ path: new URL('editor-touch-chart-390.png', directory).pathname })
		for (const selector of ['.code-copy', '.timer-toggle']) await checkHitTarget(page.locator(selector))
		await page.locator('.bar-title').tap()
		const settings = page.locator('.bar-settings-btn')
		await checkHitTarget(settings)
		await settings.tap()
		const slider = page.locator('.bar-fill-slider')
		await checkHitTarget(slider)
		const rect = await slider.boundingBox()
		await slider.tap({ position: { x: Math.floor(rect.width * .74), y: Math.floor(rect.height / 2) } })
		const value = Number(await slider.inputValue())
		assert.ok(value > 60 && value < 85)
		const saved = page.waitForResponse(response => {
			if (response.url() !== fileUrl || response.request().method() !== 'PUT' || !response.ok()) return false
			const line = JSON.parse(response.request().postData()).containers[0].text.split('\n')[6]
			return Number(readBarSource(line)?.expression?.replace(',', '.')) === value
		})
		await page.getByRole('dialog').getByRole('button', { name: /^(Save|Speichern)$/ }).tap()
		await saved
		const lines = (await (await context.request.get(fileUrl)).json()).containers[0].text.split('\n')
		assert.match(lines[0], /\*\*Text\*\*/)
		assert.equal(readHabitSource(lines[5]).entries[0], 1)
		assert.equal(Number(readBarSource(lines[6]).expression.replace(',', '.')), value)
		assert.equal(readChartSource(lines[9]).metric, 'monat')
		await slider.waitFor({ state: 'hidden' })
		await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('.bar-row')).getPropertyValue('--bar-fill')) > 60)
		await page.screenshot({ path: new URL('editor-touch-modules-390.png', directory).pathname })
		assert.deepEqual(errors, [])
		record('Mobile module layout and interaction', 'At 390 × 844, checked five module bounds, swiped a synchronized six-column table, opened its row menu, checked a habit, changed a chart period, opened a legend tooltip and applied the progress slider value.')
	} finally {
		await mobile.close()
	}
}
