import assert from 'node:assert/strict'
import { waitForSheetSave } from '../presentation-controls.mjs'
import { observeMenuOpening } from './menu-frames.mjs'
import { createDocument, setContainerText } from '../../src/document.js'
import { barSource, readBarSource } from '../../src/services/bar-rows.js'
import { chartSource, emptyChart, readChartSource } from '../../src/services/chart-rows.js'
import { readHabitSource, writeHabitSource } from '../../src/services/habit-rows.js'
import { counterSource } from '../../src/services/counter-rows.js'

export async function assertMenuRowsFillWidth(menu, { hasSubmenus = true } = {}) {
	const { width, rows, arrows } = await menu.locator('.line-menu-scroll-content').evaluate(el => {
		const css = getComputedStyle(el)
		const rows = Array.from(el.querySelectorAll(':scope > button[role="menuitem"]'))
		return {
			width: el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
			rows: rows.map(row => row.getBoundingClientRect().width),
			arrows: rows.flatMap(row => {
				const arrow = row.querySelector('.line-menu-submenu-arrow')
				return arrow ? [row.getBoundingClientRect().right - arrow.getBoundingClientRect().right] : []
			}),
		}
	})
	assert.ok(rows.length && rows.every(value => Math.abs(value - width) <= 1), 'Expected full menu rows of ' + width + ' px, got ' + rows.join(', '))
	if (!hasSubmenus) return
	assert.ok(arrows.length > 1 && Math.max(...arrows) - Math.min(...arrows) <= 1 && Math.max(...arrows) < 24, 'Expected aligned trailing arrows, got insets ' + arrows.join(', '))
}

async function waitForFocus(locator) {
	try {
		await locator.page().waitForFunction(element => element.contains(document.activeElement), await locator.elementHandle(), { timeout: 5000 })
	} catch {
		const state = await locator.page().evaluate(el => ({
			expected: [el?.className, el?.getAttribute('aria-labelledby')],
			active: [document.activeElement?.tagName, document.activeElement?.className, document.activeElement?.getAttribute('aria-label')],
			menu: document.activeElement?.closest('[role=menu]')?.getAttribute('aria-labelledby'),
			trigger: [document.activeElement?.id, document.activeElement?.getAttribute('aria-expanded')],
			items: el?.querySelectorAll('.focusable').length,
			popover: el?.closest('.v-popper__popper')?.className,
		}), await locator.elementHandle({ timeout: 500 }).catch(() => null))
		throw new Error('Keyboard focus: ' + JSON.stringify(state))
	}
}

async function cycleDialog(dialog, { duringEntry = false } = {}) {
	await dialog.waitFor()
	await waitForFocus(dialog)
	const page = dialog.page()
	if (!duringEntry) await dialog.evaluate(async el => {
		const animations = el.getAnimations({ subtree: true }).filter(animation => animation.effect?.getComputedTiming().endTime <= 500)
		await Promise.all(animations.map(animation => animation.finished.catch(() => {})))
	})
	const controls = dialog.locator('button:enabled, input:enabled, select:enabled, textarea:enabled, a[href]')
	const stops = []
	for (const control of await controls.all()) {
		if (await control.isVisible() && await control.evaluate(el => el.tabIndex >= 0 && (el.type !== 'radio' || !el.name || el.checked))) stops.push(control)
	}
	assert.ok(stops.length >= 3, 'Expected editable controls and dialog actions')
	const index = async () => {
		const focused = await Promise.all(stops.map(control => control.evaluate(el => el === document.activeElement)))
		return focused.indexOf(true)
	}
	const name = await dialog.evaluate(el => el.getAttribute('aria-label') || document.getElementById(el.getAttribute('aria-labelledby'))?.textContent)
	const start = await index()
	assert.ok(start >= 0, 'Initial focus is on a dialog control')
	for (const [key, direction] of [['Tab', 1], ['Shift+Tab', -1]]) {
		for (let step = 1; step <= stops.length; step++) {
			await page.keyboard.press(key)
			const expected = (start + direction * step + stops.length) % stops.length
			const actual = await index()
			if (actual !== expected) {
				const focus = await dialog.evaluate(el => ({
					active: [document.activeElement?.tagName, document.activeElement?.className, document.activeElement?.getAttribute('aria-label')],
					dialog: el.className,
					controls: [...el.querySelectorAll('button:enabled,input:enabled')].map(control => [control.type, control.getAttribute('aria-label') || control.textContent.trim()]),
				}))
				assert.fail(`${key} in ${name} at step ${step}: expected control ${expected}, got ${actual}. ${JSON.stringify(focus)}`)
			}
		}
	}
}

async function arrowTo(menu, choice) {
	const page = menu.page()
	await waitForFocus(menu)
	const count = await menu.locator('[role^="menuitem"]').count()
	const steps = []
	for (let index = 0; index <= count; index++) {
		const active = await choice.evaluateAll(elements => elements.some(el => el.contains(document.activeElement)))
		if (active) return
		if (!await choice.isVisible()) {
			const state = await page.evaluate(() => ({
				focused: [document.activeElement?.className, document.activeElement?.getAttribute('aria-label')],
				menus: [...document.querySelectorAll('[role=menu]')].filter(el => el.checkVisibility())
					.map(el => [el.getAttribute('aria-labelledby'), el.querySelector('[data-area-menu-back]')?.getAttribute('data-area-menu-back')]),
			}))
			throw new Error('Keyboard menu changed while navigating: ' + JSON.stringify({ steps, state }))
		}
		steps.push(await menu.evaluate(el => el.contains(document.activeElement) ? document.activeElement.textContent.trim().slice(0, 60) : 'outside menu'))
		await page.keyboard.press('ArrowDown')
	}
	throw new Error('Arrow navigation did not reach the menu action: ' + JSON.stringify(steps))
}

export async function auditKeyboardShell({ page, context, openFixture, dav, record }) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Tastatur und Dialoge ' + crypto.randomUUID()
	setContainerText(fixture.containers[0], ['6 * 7', 'balken(25; "Weg")', counterSource({ title: 'Runden' })].join('\n'))
	const id = await openFixture(fixture), fileUrl = dav(fixture.title)
	await page.setViewportSize({ width: 1440, height: 900 })
	const before = await (await context.request.get(fileUrl)).text()
	const writes = []
	const countWrite = request => {
		if (request.method() === 'PUT' && new URL(request.url()).pathname.includes('/remote.php/dav/')) writes.push(request.method())
	}
	page.on('request', countWrite)
	try {
		const addFolder = page.getByRole('button', { name: /^(Neuer Ordner|New folder)$/ })
		await addFolder.focus()
		await page.keyboard.press('Space')
		const folder = page.getByRole('dialog').filter({ has: page.locator('.folder-dialog') })
		await cycleDialog(folder)
		await folder.getByRole('textbox').focus()
		await page.keyboard.press('Escape')
		await folder.waitFor({ state: 'hidden' })
		await waitForFocus(addFolder)

		const line = page.locator('.cm-content .cm-line').first()
		await line.click()
		const slash = page.locator('.cocalculator-slash-line-menu')
		const checkSlashOpening = await observeMenuOpening(page, '.cocalculator-slash-line-menu')
		await page.keyboard.press('ControlOrMeta+/')
		await slash.waitFor()
		await checkSlashOpening()
		await page.keyboard.press('Escape')
		await slash.waitFor({ state: 'hidden' })

		const rowTrigger = page.locator('.line-number-action').first()
		await rowTrigger.focus()
		const checkRowOpening = await observeMenuOpening(page, '.v-popper__popper .cocalculator-line-menu')
		await page.keyboard.press('Enter')
		const lineMenu = page.locator('.cocalculator-line-menu:visible')
		await lineMenu.waitFor()
		await waitForFocus(lineMenu)
		await checkRowOpening()
		await assertMenuRowsFillWidth(lineMenu)
		const submenu = lineMenu.locator('.line-menu-submenu-toggle').first()
		await submenu.scrollIntoViewIfNeeded()
		const bounds = await submenu.boundingBox()
		await submenu.click({ position: { x: bounds.width - 3, y: bounds.height / 2 } })
		await lineMenu.locator('.line-menu-back-btn').waitFor()
		await assertMenuRowsFillWidth(lineMenu, { hasSubmenus: false })
		await page.keyboard.press('Escape')
		await submenu.waitFor()
		const search = lineMenu.locator('.line-menu-search-input')
		await search.focus()
		await page.keyboard.press('Tab')
		assert.ok(await lineMenu.evaluate(el => el.contains(document.activeElement)), 'Tab stays inside the row menu')
		await page.keyboard.press('Shift+Tab')
		await waitForFocus(search)
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('ArrowUp')
		await page.keyboard.press('Escape')
		await lineMenu.waitFor({ state: 'hidden' })
		await waitForFocus(rowTrigger)

		for (const [settingsButton, form] of [['.counter-settings', '.cocalculator-counter-form'], ['.bar-settings-btn', '.cocalculator-bar-form']]) {
			const action = page.locator(settingsButton)
			await action.focus()
			await page.keyboard.press('Enter')
			const rowDialog = page.getByRole('dialog').filter({ has: page.locator(form) })
			await cycleDialog(rowDialog)
			await rowDialog.getByRole('textbox').first().focus()
			await page.keyboard.press('Escape')
			await rowDialog.waitFor({ state: 'hidden' })
			await waitForFocus(action)
		}

		const trigger = page.getByRole('button', { name: /^(Aktionen für|Actions for) c1$/ })
		await trigger.focus()
		const menuSelector = '[role=menu][aria-labelledby="' + await trigger.getAttribute('id') + '"]'
		const checkActionsOpening = await observeMenuOpening(page, menuSelector)
		await page.keyboard.press('Enter')
		const menu = page.locator(menuSelector)
		await menu.waitFor()
		await waitForFocus(menu)
		await checkActionsOpening()
		// NcActions focuses the first item again after the opening transition.
		// Navigate the submenu after that handoff, even on fast machines.
		await menu.evaluate(async element => {
			const popover = element.closest('.v-popper__popper') || element
			const transitions = popover.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition)
			await Promise.allSettled(transitions.map(animation => animation.finished))
			await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
		})
		const first = await page.evaluateHandle(() => document.activeElement)
		await page.keyboard.press('ArrowDown')
		assert.ok(await page.evaluate(el => document.activeElement !== el, first))
		await page.keyboard.press('ArrowUp')
		assert.ok(await page.evaluate(el => document.activeElement === el, first))
		await first.dispose()
		const settings = menu.locator('[data-area-menu-open="settings"] button')
		await arrowTo(menu, settings)
		await page.keyboard.press('Enter')
		const encrypt = menu.getByRole('menuitem', { name: /^(Blatt verschlüsseln|Encrypt sheet)/ })
		await encrypt.waitFor()
		await waitForFocus(menu.locator('[data-area-menu-back="settings"] button'))
		await page.keyboard.press('Escape')
		await settings.waitFor({ timeout: 5000 })
		await waitForFocus(settings)
		assert.equal(await trigger.getAttribute('aria-expanded'), 'true', 'Escape returns to the parent menu with its popover still open')
		await page.keyboard.press('Space')
		await encrypt.waitFor()
		await waitForFocus(menu.locator('[data-area-menu-back="settings"] button'))
		await arrowTo(menu, encrypt)
		await page.keyboard.press('Enter')
		const encryption = page.getByRole('dialog').filter({ has: page.locator('.encryption-form') })
		await cycleDialog(encryption, { duringEntry: true })
		await encryption.locator('input[type=password]').first().focus()
		await page.keyboard.press('Escape')
		await encryption.waitFor({ state: 'hidden' })
		await waitForFocus(trigger)

		// Allow the regular autosave debounce to elapse before checking navigation-only interactions.
		await page.waitForTimeout(1200)
		assert.deepEqual(writes, [], 'Keyboard navigation wrote to a sheet')
		assert.equal(await (await context.request.get(fileUrl)).text(), before)
		assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
		record('Dialog and menu keyboard navigation', 'Traversed folder, counter, progress bar and encryption dialogs in both directions. Verified row and nested area menus, restoration to the originating controls, zero DAV writes and unchanged sheet contents.')
	} finally {
		page.off('request', countWrite)
	}
	await auditTrackerMenus({ page, context, openFixture, dav, record })
}

async function auditTrackerMenus({ page, context, openFixture, dav, record }) {
	const fixture = createDocument()
	fixture.title = 'Tracker-Menüs ' + crypto.randomUUID()
	setContainerText(fixture.containers[0], '6 * 7\n\n3 + 4')
	await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const rows = page.locator('.cm-content .cm-line')
	const trackers = page.locator('.cocalculator-habit-row')
	const dialog = page.getByRole('dialog', { name: 'Tracker hinzufügen', exact: true })
	for (const [index, origin] of ['slash', 'row'].entries()) {
		const label = origin === 'slash' ? 'Lesen' : 'Sport'
		if (origin === 'row') {
			await page.locator('.line-number-action').first().press('Enter')
			await page.getByRole('menuitem', { name: 'Zeile darunter einfügen', exact: true }).press('Enter')
			await page.locator('.v-popper__popper .cocalculator-line-menu:visible').waitFor({ state: 'hidden' })
			await waitForSheetSave(page)
		}
		for (const confirm of [false, true]) {
			let menu
			if (origin === 'slash') {
				await rows.nth(1).click({ position: { x: 3, y: 8 } })
				await page.keyboard.type('/')
				menu = page.locator('.cocalculator-slash-line-menu')
			} else {
				await page.locator('.empty-number-action[data-insert-row="2"]').click()
				menu = page.locator('.cocalculator-line-menu:visible')
			}
			await menu.locator('.line-menu-search-input').fill('Tracker')
			await menu.getByRole('option').filter({ has: page.getByText('Tracker', { exact: true }) }).click()
			await dialog.waitFor()
			await waitForFocus(dialog)
			assert.equal(await trackers.count(), index)
			const field = dialog.getByRole('textbox', { name: 'Beschriftung', exact: true })
			assert.equal(await field.inputValue(), 'Tracker')
			await field.fill(label)
			if (confirm) {
				await dialog.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
			} else {
				await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click()
			}
			await dialog.waitFor({ state: 'hidden' })
			assert.equal(await trackers.count(), index + Number(confirm), origin + ' confirmed=' + confirm)
			await waitForSheetSave(page)
			const stored = (await (await context.request.get(fileUrl)).json()).containers[0]
			const content = stored.text.split('\n').map(line => readHabitSource(line)?.title ?? line)
			const expected = ['6 * 7', index || confirm ? 'Lesen' : '', '3 + 4']
			if (index) expected.splice(1, 0, confirm ? 'Sport' : '')
			assert.deepEqual(content, expected)
		}
	}
	record('Tracker menus', 'Cancelled and confirmed tracker creation from a typed slash on an empty row and from a blank row inserted below a formula. Verified placement, labels and adjacent formulas in the saved sheet.')
}

export async function auditBarAndChartCreation({ page, context, openFixture, dav, record }) {
	const dataRow = writeHabitSource({ title: 'Lesetage' })
	for (const name of ['Fortschrittsbalken', 'Diagramm']) {
		const chart = name === 'Diagramm'
		const fixture = createDocument()
		fixture.title = name + ' über Plus und Menüs ' + crypto.randomUUID()
		const original = chart
			? chartSource({ ...emptyChart(), title: 'Original', sources: [{ id: 'lesetage' }] })
			: barSource({ expression: '25', label: 'Original' })
		const expected = [original, '', dataRow]
		setContainerText(fixture.containers[0], expected.join('\n'), ['original', 'leer', 'lesetage'])
		await openFixture(fixture)
		const readLines = async () => (await (await context.request.get(dav(fixture.title))).json()).containers[0].text.split('\n')
		const rows = page.locator('.cm-content .cm-line')
		const elements = page.locator(chart ? '.chart-row' : '.bar-widget')
		const dialog = page.getByRole('dialog', { name: name + ' hinzufügen', exact: true })
		for (const [index, origin] of ['slash', 'plus', 'row'].entries()) {
			if (origin === 'row') {
				await page.locator('.line-number-action').first().press('Enter')
				await page.getByRole('menuitem', { name: 'Zeile darunter einfügen', exact: true }).press('Enter')
				await page.locator('.v-popper__popper .cocalculator-line-menu:visible').waitFor({ state: 'hidden' })
				await waitForSheetSave(page)
				expected.splice(1, 0, '')
			}
			for (const confirm of [false, true]) {
				if (origin === 'plus') {
					await elements.first().locator(chart ? '.chart-title' : '.bar-title').focus()
					await elements.first().locator(chart ? '.chart-add-btn' : '.bar-add-btn').press('Enter')
				} else {
					let menu
					if (origin === 'slash') {
						await rows.nth(1).click({ position: { x: 3, y: 8 } })
						await page.keyboard.type('/')
						menu = page.locator('.cocalculator-slash-line-menu')
					} else {
						await page.locator('.empty-number-action[data-insert-row="2"]').click()
						menu = page.locator('.cocalculator-line-menu:visible')
					}
					await menu.waitFor({ timeout: 5000 }).catch(async () => {
						throw new Error(`Missing ${name} picker (${origin}, confirm=${confirm}), focused control: ${await page.evaluate(() => document.activeElement.className)}`)
					})
					await menu.locator('.line-menu-search-input').fill(name)
					await menu.getByRole('option').filter({ has: page.locator('.line-menu-search-item-title', { hasText: new RegExp('^' + name + '$') }) }).click()
				}
				await waitForFocus(dialog)
				assert.equal(await elements.count(), index + 1, name + ' before confirmation via ' + origin)
				assert.equal(await dialog.getByRole('button', { name: 'Löschen', exact: true }).count(), 0)
				const label = name + ' ' + origin
				await dialog.getByRole('textbox', { name: /^Beschriftung/ }).fill(label)
				if (chart) {
					await dialog.locator('input[name="chart-scope"][value="sources"]').press('Enter')
					await dialog.locator('input[name="chart-display"][value="compare"]').press('Enter')
					await dialog.getByRole('checkbox', { name: 'Lesetage', exact: true }).press('Space')
				}
				if (confirm) {
					await Promise.all([
						page.waitForResponse(response => response.url() === dav(fixture.title) && response.request().method() === 'PUT' && response.ok() && response.request().postData()?.includes(label)),
						dialog.getByRole('button', { name: 'Hinzufügen', exact: true }).press('Enter'),
					])
				} else if (origin === 'plus') await page.keyboard.press('Escape')
				else await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click()
				await dialog.waitFor({ state: 'hidden' })
				if (!confirm && origin === 'plus') await waitForFocus(elements.first().locator(chart ? '.chart-add-btn' : '.bar-add-btn'))
				await waitForSheetSave(page)
				const stored = await readLines()
				if (confirm) {
					const added = chart ? readChartSource(stored[1]) : readBarSource(stored[1])
					assert.equal(chart ? added?.title : added?.label, label)
					expected.splice(1, origin === 'plus' ? 0 : 1, stored[1])
				}
				assert.deepEqual(stored, expected, name + ' ' + origin + ' confirmed=' + confirm)
			}
		}
		record(name + ' creation', 'Cancelled and confirmed the creation dialog from plus, slash and row menus. Checked placement and preserved source in the saved sheet.')
	}
}
