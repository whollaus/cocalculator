import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { inputFieldToken } from '../../src/services/inline-annotations.js'
import { codeSource } from '../../src/services/code-rows.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { tableSource } from '../../src/services/table-rows.js'
import { counterSource } from '../../src/services/counter-rows.js'
import { timerSource } from '../../src/services/timer-rows.js'
import { writeHabitSource } from '../../src/services/habit-rows.js'
import { writeTocSource } from '../../src/services/toc.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'
import { waitForSheetSave } from '../presentation-controls.mjs'

// Click next to the rendered element itself. A compact table can end well
// before the editor's right padding, so clicking only the row edge misses it.
async function checkElementSides(page, element, widgetSelector, controlSelector, before, after) {
	const widgets = page.locator(widgetSelector)
	const first = widgets.first(), last = widgets.last()
	const target = await widgets.count() > 2 ? widgets.nth(1) : first
	const marker = page.locator('.sheet-insertion-point:focus')
	const check = async (end, action) => {
		const label = element + ' ' + action + ' at ' + page.viewportSize().width + 'px'
		await marker.waitFor({ timeout: 3500 }).catch(() => { throw new Error(label + ': missing focused caret') })
		assert.equal(await marker.getAttribute('data-gap'), String(end ? after : before), label)
		assert.equal(await marker.getAttribute('data-edge'), end ? 'end' : 'start', label)
		const widget = end ? last : first
		assert.ok(await widget.evaluate((el, end) => {
			const caret = document.activeElement
			const rect = caret.getBoundingClientRect()
			const edge = el.getBoundingClientRect()
			const y = rect.top + rect.height / 2
			const distance = end ? rect.left - edge.right : edge.left - rect.right
			return el.closest('.cm-line') === caret.closest('.cm-line') && distance >= -1 && distance <= 18
				&& rect.width <= 2 && rect.height >= 12 && document.elementFromPoint(rect.left + rect.width / 2, y) === caret
		}, end), label + ': caret must be visible beside the element')
	}
	for (const end of [false, true]) {
		await target.scrollIntoViewIfNeeded()
		const row = target.locator('xpath=ancestor::*[contains(concat(" ", @class, " "), " cm-line ")][1]')
		const box = await target.boundingBox(), outer = await row.boundingBox()
		const leftMargin = box.x - outer.x
		await row.click({ position: { x: end ? leftMargin + box.width + 2 : leftMargin / 2, y: box.y - outer.y + box.height / 2 } })
		await check(end, end ? 'right click' : 'left click')
	}
	const control = target.locator(controlSelector).first()
	await control.focus()
	await page.keyboard.press('Escape')
	await check(false, 'Escape')
	await page.keyboard.press('ArrowRight')
	await check(true, 'Right')
	await page.keyboard.press('ArrowLeft')
	await check(false, 'Left')
}

async function checkReadingLayout(page) {
	const centers = await page.locator('.timer-row').first().evaluate(row =>
		['.timer-icon-btn svg', '.timer-title', '.timer-toggle svg'].map(selector => {
			const box = row.querySelector(selector).getBoundingClientRect()
			return box.top + box.height / 2
		}))
	assert.ok(Math.max(...centers) - Math.min(...centers) <= 0.5, 'Timer title and icons are centered: ' + centers)
	const { left, right, stopwatchHeight, playHeight } = await page.locator('.timer-row').first().evaluate(row => {
		const glyph = selector => {
			const path = row.querySelector(selector + ' svg path')
			const box = path.getBBox()
			const transform = path.getScreenCTM()
			return {
				start: box.x * transform.a + transform.e,
				end: (box.x + box.width) * transform.a + transform.e,
				height: box.height * transform.d,
			}
		}
		const input = row.querySelector('.timer-title')
		const style = getComputedStyle(input)
		const start = input.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft)
		const range = document.createRange()
		range.selectNodeContents(row.querySelector('.timer-title-measure'))
		const end = start + range.getBoundingClientRect().width
		const stopwatch = glyph('.timer-icon-btn')
		const play = glyph('.timer-toggle')
		return { left: start - stopwatch.end, right: play.start - end, stopwatchHeight: stopwatch.height, playHeight: play.height }
	})
	assert.ok(Math.abs(left - right) <= 2, `Timer title gaps: ${left}px and ${right}px`)
	assert.ok(Math.abs(stopwatchHeight - playHeight) <= 2, `Timer glyph heights: ${stopwatchHeight}px and ${playHeight}px`)
	const preview = page.locator('.code-preview').first()
	assert.deepEqual(await preview.evaluate(el => [getComputedStyle(el).padding, getComputedStyle(el).borderWidth]), ['0px', '0px'])
	const dividers = await page.locator('.calc-editor.has-results').first().evaluate(editor =>
		['before', 'after'].map(side => {
			const el = editor.querySelector(':scope > .cm-editor > .cm-scroller > .cm-gutters-' + side)
			const css = getComputedStyle(el, '::after')
			return [css.content, css.width, css.backgroundColor, side === 'before' ? css.insetInlineEnd : css.insetInlineStart]
		}))
	assert.deepEqual(dividers[1], dividers[0], 'Both column dividers have the same width, color and edge offset')
	assert.equal(dividers[1][1], '1px')
	assert.notEqual(dividers[1][2], 'rgba(0, 0, 0, 0)')
	return { left, right, stopwatchHeight, playHeight }
}

function captionFont(el) {
	const { fontFamily, fontSize, fontWeight } = getComputedStyle(el)
	return { fontFamily, fontSize, fontWeight }
}

async function hoverRing(control) {
	await control.hover()
	return control.evaluate(async el => {
		getComputedStyle(el).boxShadow
		await Promise.allSettled(el.getAnimations().map(animation => animation.finished))
		return getComputedStyle(el).boxShadow
	})
}

async function checkElementTitleFields(page, sheetTitle, width, settingsFont) {
	const heading = page.getByRole('heading', { name: sheetTitle, exact: true })
	const hover = await hoverRing(page.locator('.table-cell-input').first())
	assert.match(hover, /0px 0px 0px 1px/)
	assert.equal(await hoverRing(heading), hover, 'Sheet title matches a native table cell')
	for (const selector of ['.code-preview', '.callout-text', '.counter-value']) {
		assert.equal(await hoverRing(page.locator(selector).first()), hover, selector)
	}
	await heading.click()
	const file = page.getByRole('textbox', { name: 'Dateiname', exact: true })
	const fieldStyle = input => {
		const css = getComputedStyle(input)
		return { height: input.getBoundingClientRect().height, padding: css.padding, radius: css.borderRadius,
			fontSize: css.fontSize, outline: css.outline, offset: css.outlineOffset, shadow: css.boxShadow }
	}
	await file.focus()
	const reference = await file.evaluate(fieldStyle)
	const focusColor = await file.evaluate(el => getComputedStyle(el).color)
	await file.press('Tab')
	await page.keyboard.press('Shift+Tab')
	const keyboardReference = await file.evaluate(fieldStyle)
	await file.press('Escape')
	const preview = page.locator('.code-preview').first()
	await preview.press('Enter')
	await page.locator('.code-input .cm-content:focus').waitFor()
	assert.equal(await page.locator('.code-input.cm-focused').evaluate(el => getComputedStyle(el).outline), '2px solid ' + focusColor)
	await page.keyboard.press('Escape')
	const language = page.getByRole('combobox', { name: 'Code-Typ', exact: true })
	assert.deepEqual(await language.evaluate(captionFont), settingsFont)
	assert.equal(await hoverRing(language), hover, 'Code type uses the sheet title hover')
	await language.focus()
	const codeLabel = page.locator('.code-language-label')
	assert.ok(await codeLabel.isVisible())
	assert.equal(await language.evaluate(el => el.getBoundingClientRect().height), reference.height)
	await language.press('Tab')
	await page.keyboard.press('Shift+Tab')
	assert.ok(await language.evaluate(el => el === document.activeElement))
	await language.press('Escape')
	assert.ok(await codeLabel.isHidden())
	for (const type of ['timer', 'counter', 'chart', 'habit', 'toc', 'bar', 'callout']) {
		const input = page.locator('input.' + type + '-title').first()
		assert.deepEqual(await input.evaluate(captionFont), settingsFont, type + ' caption font')
		assert.equal(await hoverRing(input), hover, type + ' uses the sheet title hover')
		assert.equal(await input.evaluate(el => el.getBoundingClientRect().height), 32, type + ' hover height')
		await input.click()
		assert.ok(await input.evaluate(el => el === document.activeElement), type + ' title click')
		assert.deepEqual(await input.evaluate(fieldStyle), reference, type + ' title at ' + width + 'px')
		const label = input.locator('..').locator('label')
		assert.equal(await label.innerText(), 'Beschriftung')
		assert.ok(await label.evaluate(el => el.scrollWidth <= el.clientWidth + 1), type + ' label fits at ' + width + 'px')
		assert.ok(await label.evaluate(el => {
			const box = el.getBoundingClientRect()
			el.style.pointerEvents = 'auto'
			try {
				return [box.top + 2, box.bottom - 2].every(y => document.elementFromPoint(box.x + box.width / 2, y) === el)
			} finally { el.style.removeProperty('pointer-events') }
		}), type + ' label visible on the frame at ' + width + 'px')
		await input.press('Tab')
		await page.keyboard.press('Shift+Tab')
		assert.ok(await input.evaluate(el => document.activeElement === el), type + ' returns to the title')
		assert.deepEqual(await input.evaluate(fieldStyle), keyboardReference, type + ' keyboard focus at ' + width + 'px')
		await input.press('Escape')
		assert.ok(await label.isHidden(), type + ' label closes with Escape')
	}
}

async function clickBlankSpace(surface) {
	await surface.scrollIntoViewIfNeeded()
	const position = await surface.evaluate(el => {
		const box = el.getBoundingClientRect()
		const y = box.height / 2
		for (let x = box.width - 18; x >= 8; x -= 4) {
			const hit = document.elementFromPoint(box.left + x, box.top + y)
			if (hit && el.contains(hit) && !hit.closest('button, input, select, textarea, label, .element-title-field')) return { x, y }
		}
	})
	assert.ok(position, 'Expected unused space on the element')
	await surface.click({ position })
}

async function checkLabelDismissal(page, width) {
	await page.setViewportSize({ width, height: 900 })
	const actions = { timer: '.timer-actions', counter: '.counter-actions', chart: '.chart-actions',
		habit: '.habit-title-actions', toc: '.toc-actions', bar: '.bar-settings-btn', callout: '.callout-actions' }
	const types = Object.keys(actions)
	const caption = type => page.locator('input.' + type + '-title').first()
	const timer = page.locator('.timer-row').first()
	for (const type of types) {
		const input = caption(type)
		await input.click()
		await input.fill(type + ' ' + width)
		assert.ok(await input.evaluate(el => el === document.activeElement), type + ' title focus after editing at ' + width)
		await clickBlankSpace(type === 'timer' ? page.locator('.counter-widget').first() : timer)
		assert.equal(await input.evaluate(el => el === document.activeElement), false, type + ' outside click at ' + width)
		await input.locator('..').locator('label').waitFor({ state: 'hidden' })
		await page.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).opacity === '0', actions[type], { timeout: 3000 })
	}
	if (width === 1440) {
		for (const [type, header] of [['chart', '.chart-row-heading'], ['habit', '.habit-title-wrap'], ['toc', '.toc-header']]) {
			await caption(type).click()
			await clickBlankSpace(page.locator(header).first())
			assert.equal(await caption(type).evaluate(el => el === document.activeElement), false, type + ' header whitespace')
		}
	}
	await caption('callout').press('Tab')
	await page.locator('.callout-tools button:focus').waitFor()
	await clickBlankSpace(timer)
	await page.locator('.callout-row.is-focused').waitFor({ state: 'hidden' })
	const language = page.locator('.code-language').first()
	await language.focus()
	await clickBlankSpace(timer)
	assert.equal(await language.evaluate(el => el === document.activeElement), false)
	await waitForSheetSave(page)
	await page.reload()
	for (const type of types) assert.equal(await caption(type).inputValue(), type + ' ' + width)
}

export async function auditElementBoundaries({ page, context, openFixture, dav, record }) {
	const fixture = createDocument()
	fixture.title = 'Einfügepositionen – Code am Blattanfang ' + Date.now()
	const lines = [codeSource('plain', 'Hier ist ein Code\nZeile 3'), counterSource(), timerSource('Zeit'),
		'balken(0.5; "Budget")', writeTocSource(),
		writeHabitSource({ title: 'Tage', entries: [0, 0], options: { mode: 'count', valueType: 'check' } }),
		'> [!NOTE] Hinweis', '> erste Zeile', '> zweite Zeile',
		tableSource('header', ['Posten', 'Preis']), tableSource('row', ['Reise', '4']), 'tabellensumme()', '7 * 6']
	const area = fixture.containers[0]
	setContainerText(area, lines.join('\n'))
	lines.push(chartSource({ ...emptyChart(), title: 'Kosten', sources: [{ id: area.lineIds[12] }] }))
	setContainerText(area, lines.join('\n'))
	const secondArea = createDocument().containers[0]
	secondArea.alias = 'c2'
	secondArea.title = 'Zweiter Bereich'
	const fieldToken = inputFieldToken('anzahl')
	setContainerText(secondArea, fieldToken)
	secondArea.inlineNotes = { [secondArea.lineIds[0]]: [{ id: 'anzahl', type: 'input', from: 0, to: fieldToken.length, title: 'Anzahl', description: '', value: '3' }] }
	const areas = [area, secondArea]
	for (const locked of [false, true]) {
		await openFixture({ ...fixture, title: 'Hover – Bereichstitel ' + Date.now(), containers: areas,
			layout: presetLayout(areas.map(item => item.id), 'tabs'), settings: { ...fixture.settings, formLocked: locked } })
		const captionStyle = (input, pseudo) => {
			const { color, fontSize, fontWeight, fontFamily } = getComputedStyle(input, pseudo)
			return { color, fontSize, fontWeight, fontFamily }
		}
		const toc = page.locator('.toc-title')
		assert.equal(await toc.getAttribute('placeholder'), 'Inhaltsverzeichnis')
		assert.equal(await toc.inputValue(), '')
		assert.deepEqual(await toc.evaluate(captionStyle, '::placeholder'), await page.locator('.timer-title').evaluate(captionStyle), 'Default contents caption matches the timer, locked=' + locked)
		const tab = page.locator('.area-tab-label').first()
		assert.equal(await hoverRing(tab), await hoverRing(page.locator('.table-cell-input').first()))
		if (locked) {
			for (const selector of ['.area-tab-label', '.table-cell-input', '.code-language', '.code-preview', '.callout-text', '.counter-value',
				...['timer', 'counter', 'chart', 'habit', 'toc', 'bar', 'callout'].map(type => 'input.' + type + '-title')]) {
				assert.equal(await hoverRing(page.locator(selector).first()), 'none', 'No editing ring on locked ' + selector)
			}
		}
		await openFixture({ ...fixture, title: 'Hover – Blatt und Eingabefeld ' + Date.now(), containers: areas,
			layout: presetLayout(areas.map(item => item.id), 'column'), settings: { ...fixture.settings, formLocked: locked } })
		const tableRing = await hoverRing(page.locator('.table-cell-input').first())
		for (const selector of ['.area-heading-title h1', '.area-heading-title h2']) {
			assert.equal(await hoverRing(page.locator(selector).first()), tableRing, selector + ' locked=' + locked)
		}
		const value = page.locator('.inline-input-value')
		const idleShadow = await value.evaluate(el => getComputedStyle(el).boxShadow)
		assert.equal(await hoverRing(value), locked ? idleShadow : tableRing, 'Inline value locked=' + locked)
		record(locked ? 'Locked sheet hover' : 'Editable sheet hover', 'Checked table cells, tab labels, sheet and area headings, and the inline number field. ' + page.url())

	}
	await openFixture({ ...fixture, title: 'Beschriftungen – Außenklick ' + Date.now() })
	for (const width of [1440, 390]) await checkLabelDismissal(page, width)
	record('Element label dismissal', 'Edited seven element labels, clicked unused sheet space and verified the labels after reload at desktop and mobile widths. Checked blank headers and code language focus.')
	await page.setViewportSize({ width: 1440, height: 900 })
	const fixtureId = await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const saved = async () => {
		await waitForSheetSave(page)
		return (await (await context.request.get(fileUrl)).json()).containers[0]
	}
	const marker = page.locator('.sheet-insertion-point:focus')
	const checkGap = async gap => {
		await marker.waitFor({ timeout: 3500 })
		assert.equal(await marker.getAttribute('data-gap'), String(gap))
	}
	const sheetUrl = page.url()
	await page.locator('.app-navigation-entry__settings').getByText('Einstellungen', { exact: true }).click()
	const settingsFont = await page.locator('label[for="settings-start-mode"]').evaluate(captionFont)
	await page.goto(sheetUrl)
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		const { left, right, stopwatchHeight, playHeight } = await checkReadingLayout(page)
		record('Timer layout', `At ${width}px the title gaps are ${left.toFixed(1)}px and ${right.toFixed(1)}px. The stopwatch and play glyphs are ${stopwatchHeight.toFixed(1)}px and ${playHeight.toFixed(1)}px tall.`)
		await checkElementTitleFields(page, fixture.title, width, settingsFont)
		for (const args of [
			['Table', '.table-scroll', '.table-cell-input', 9, 12],
			['Chart', '.chart-row', '.chart-title', 13, 14],
			['Tracker', '.cocalculator-habit-row', '.habit-title', 5, 6],
			['Code', '.code-row', '.code-preview', 0, 1],
			['Counter', '.counter-row', '.counter-title', 1, 2],
			['Timer', '.timer-row', '.timer-title', 2, 3],
			['Progress bar', '.bar-row', '.bar-title', 3, 4],
			['Contents', '.cocalculator-toc-card', '.toc-title', 4, 5],
			['Callout', '.callout-row', '.callout-text', 6, 9],
		]) await checkElementSides(page, ...args)
	}
	await page.setViewportSize({ width: 1440, height: 900 })
	const timerTitle = page.locator('input.timer-title').first()
	await timerTitle.click()
	await timerTitle.press('ControlOrMeta+a')
	await page.keyboard.type('Zeit Arbeit')
	await timerTitle.press('Enter')
	assert.equal((await saved()).text, lines.map((line, i) => i === 2 ? timerSource('Zeit Arbeit') : line).join('\n'))
	await timerTitle.fill('Zeit')
	await timerTitle.press('Enter')
	assert.deepEqual((await saved()).lineIds, area.lineIds)
	assert.equal((await saved()).text, area.text)
	record('Element margins', 'Clicked both visible edges and used Escape, Right and Left inside tables, charts, trackers, code, counters, timers, progress bars, contents and callouts at 390 and 1440 pixels.')
	for (const [control, before, after] of [['.table-cell-input', 9, 12], ['.chart-title', 13, 14], ['.habit-title', 5, 6]]) {
		for (const gap of [before, after]) {
			await page.locator(control).first().press('Escape')
			if (gap === after) await page.keyboard.press('ArrowRight')
			await checkGap(gap)
			await page.keyboard.press('Enter')
			await page.keyboard.type('8 + 4')
			const inserted = await saved()
			assert.equal(inserted.text, [...lines.slice(0, gap), '8 + 4', ...lines.slice(gap)].join('\n'))
			assert.deepEqual([...inserted.lineIds.slice(0, gap), ...inserted.lineIds.slice(gap + 1)], area.lineIds)
			await page.keyboard.press('ControlOrMeta+z')
			await page.keyboard.press('ControlOrMeta+z')
			assert.equal((await saved()).text, area.text)
		}
	}
	const preview = page.locator('.code-preview').first()
	await preview.press('Enter')
	await page.locator('.code-input .cm-content:focus').waitFor()
	await page.keyboard.press('Escape')
	await checkGap(0)
	const codeRow = page.locator('.cm-line.line-code').first()
	async function checkCodeCaret(after) {
		await checkGap(after ? 1 : 0)
		assert.equal(await marker.getAttribute('data-edge'), after ? 'end' : 'start')
		assert.ok(await marker.evaluate((el, after) => {
			const caret = el.getBoundingClientRect()
			const row = el.closest('.line-code')?.getBoundingClientRect()
			if (!row) return false
			const middle = caret.y + caret.height / 2
			const inset = after ? row.right - caret.right : caret.left - row.left
			return caret.width <= 2 && caret.height >= 12 && inset >= 0 && inset <= 16
				&& Math.abs(middle - (row.y + row.height / 2)) <= 1
				&& document.elementFromPoint(caret.x + caret.width / 2, middle) === el
		}, after), 'Thin vertical caret at the clicked side of the code row')
	}
	async function clickCodeSide(after) {
		await codeRow.scrollIntoViewIfNeeded()
		const rect = await codeRow.boundingBox()
		await codeRow.click({ position: { x: after ? rect.width - 6 : 6, y: rect.height / 2 } })
		await checkCodeCaret(after)
	}
	await checkCodeCaret(false)
	await page.keyboard.press('Enter')
	await page.keyboard.type('12 + 30')
	const edited = await saved()
	assert.equal(edited.text, '12 + 30\n' + area.text)
	assert.deepEqual(edited.lineIds.slice(1), area.lineIds)
	await page.keyboard.press('ControlOrMeta+z')
	await page.keyboard.press('ControlOrMeta+z')
	const restored = await saved()
	assert.equal(restored.text, area.text)
	assert.deepEqual(restored.lineIds, area.lineIds)
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		await clickCodeSide(false)
		await page.keyboard.press('Enter')
		await page.keyboard.type('6 * 7')
		assert.equal((await saved()).text, '6 * 7\n' + area.text)
		await page.keyboard.press('ControlOrMeta+z')
		await page.keyboard.press('ControlOrMeta+z')
		for (const after of [true, false]) {
			await clickCodeSide(after)
			await page.keyboard.press(after ? 'Backspace' : 'Delete')
			const removed = await saved()
			assert.equal(removed.text, lines.slice(1).join('\n'))
			assert.deepEqual(removed.lineIds, area.lineIds.slice(1))
			await page.keyboard.press('ControlOrMeta+z')
			const undone = await saved()
			assert.equal(undone.text, area.text)
			assert.deepEqual(undone.lineIds, area.lineIds)
		}
	}
	await page.setViewportSize({ width: 1440, height: 900 })
	for (const [selector, gap] of [['.counter-title', 1], ['.timer-title', 2], ['.bar-title', 3],
		['.toc-title', 4], ['.habit-title', 5], ['.callout-text', 6], ['.table-cell-input', 9], ['.chart-title', 13]]) {
		await page.locator(selector).first().press('Escape')
		await checkGap(gap)
	}
	await page.keyboard.press('Control+End')
	await checkGap(lines.length)
	await page.keyboard.press('Control+Home')
	await checkGap(0)
	await page.keyboard.press('Tab')
	await page.locator('.code-language:focus').waitFor()
	await page.keyboard.press('Escape')
	await checkGap(0)
	await page.keyboard.press('ArrowDown')
	await page.locator('.code-row :focus').waitFor()
	await page.keyboard.press('Escape')
	await page.keyboard.press('ArrowRight')
	await checkGap(1)
	await page.keyboard.press('ArrowDown')
	assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.counter-row')))
	const callout = page.locator('.cm-line.line-callout')
	await callout.scrollIntoViewIfNeeded()
	const rect = await callout.boundingBox()
	await callout.click({ position: { x: rect.width - 3, y: rect.height / 2 } })
	await checkGap(9)
	await page.keyboard.press('Enter')
	await page.keyboard.type('99')
	assert.equal((await saved()).text, [...lines.slice(0, 9), '99', ...lines.slice(9)].join('\n'))
	await page.locator('.line-number-action').first().click()
	await page.getByRole('menuitem', { name: 'Zeile darüber einfügen', exact: true }).click()
	await page.keyboard.type('8 * 8')
	assert.ok((await saved()).text.startsWith('8 * 8\n' + lines[0]))
	const tableButton = page.locator('.table-row-menu').first()
	await tableButton.press('Enter')
	await page.locator('.cocalculator-table-menu').waitFor()
	await page.keyboard.press('Escape')
	assert.ok(await tableButton.evaluate(el => el === document.activeElement))
	await page.keyboard.press('Escape')
	await checkGap(11)
	await page.setViewportSize({ width: 390, height: 844 })
	const extras = createDocument()
	extras.title = 'Einfügepositionen – Listen und Felder ' + Date.now()
	const token = inputFieldToken('anzahl')
	const more = ['# Planung', '- [ ] Aufgabe', '* Einkauf', '1. Liste', '--- Trenner', '[^a]: Fußnote',
		'[Blatt](/index.php/f/' + fixtureId + ')', token, ...Array(240).fill('1 + 1'), codeSource('plain', 'Ende')]
	const extraArea = extras.containers[0]
	setContainerText(extraArea, more.join('\n'))
	extraArea.inlineNotes = { [extraArea.lineIds[7]]: [{ id: 'anzahl', type: 'input', from: 0, to: token.length, title: 'Anzahl', description: '', value: '3' }] }
	await openFixture(extras)
	const rows = page.locator('.calc-editor > .cm-editor > .cm-scroller > .cm-content > .cm-line')
	for (let i = 0; i < 6; i++) {
		await rows.nth(i).click({ position: { x: 8, y: 1 } })
		await checkGap(i)
	}
	await page.locator('.file-reference-chip').press('Escape')
	await checkGap(6)
	await page.locator('.inline-input-value').press('Escape')
	await checkGap(7)
	await page.keyboard.press('ArrowDown')
	assert.ok(await page.locator('.inline-input-value').evaluate(el => el === document.activeElement))
	await page.keyboard.press('Escape')
	await page.keyboard.press('Control+End')
	await checkGap(more.length)
	await page.keyboard.press('ArrowUp')
	await page.locator('.code-row :focus').waitFor()
	await page.keyboard.press('Escape')
	await checkGap(more.length - 1)
	await page.keyboard.press('ArrowRight')
	await checkGap(more.length)
	await page.keyboard.press('Enter')
	await page.keyboard.type('11 * 3')
	await waitForSheetSave(page)
	const extraSaved = (await (await context.request.get(dav(extras.title))).json()).containers[0]
	assert.equal(extraSaved.text, extraArea.text + '\n11 * 3')
	assert.deepEqual(extraSaved.inlineNotes, extraArea.inlineNotes)
	record('Element boundaries', 'Esc and Enter before the first multiline code block, left and right margin clicks, deletion from either side on desktop and mobile widths, immediate typing, saved source and stable IDs, undo, keyboard navigation across elements, multiline pointer edge and row menu.')
}
