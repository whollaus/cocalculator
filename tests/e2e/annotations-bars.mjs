import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { barSource, readBarSource } from '../../src/services/bar-rows.js'
import { inputFieldToken } from '../../src/services/inline-annotations.js'
import { inspectMobileDialog } from './mobile-dialogs.mjs'

async function assertRoundedFill(element, pseudo = null) {
	const corners = await element.evaluate((el, pseudo) => {
		const style = getComputedStyle(el, pseudo)
		return [style.borderTopLeftRadius, style.borderBottomLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius]
	}, pseudo)
	assert.ok(parseFloat(corners[0]) > 0 && corners.every(radius => radius === corners[0]), 'Expected four rounded corners: ' + corners.join(', '))
}

async function checkInputFieldResults(page, openFixture, waitForTitle) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Formularvariable ' + Date.now()
	const prefix = 'Wert = ', token = inputFieldToken('number')
	setContainerText(fixture.containers[0], '8+5\n' + prefix + token + '+5\nDemo = 1+2', ['plain', 'value', 'demo'], {}, {
		value: [{ id: 'number', type: 'input', from: prefix.length, to: prefix.length + token.length, title: 'Demo', description: '', value: '8' }],
	})
	await openFixture(fixture)
	const field = page.getByRole('textbox', { name: 'Demo', exact: true })
	const caption = page.locator('.inline-input-content .inline-note-title')
	const values = page.locator('.result-gutter .result-definition')
	await values.nth(1).waitFor()
	assert.deepEqual(await values.allTextContents(), ['13', '3'])
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		await field.click()
		const style = await field.evaluate(el => {
			const css = getComputedStyle(el)
			const rect = el.getBoundingClientRect()
			const title = el.closest('.inline-input-content').querySelector('.inline-note-title').getBoundingClientRect()
			const line = el.closest('.cm-line')
			const suffix = document.createRange()
			suffix.selectNodeContents(line.lastChild)
			const neighbor = suffix.getBoundingClientRect()
			const fieldCenter = rect.top + rect.height / 2
			const formulaCenter = neighbor.top + neighbor.height / 2
			return {
				shadow: css.boxShadow, color: css.color, textAlign: css.textAlign,
				offset: fieldCenter - formulaCenter,
				plainColor: getComputedStyle(line.previousElementSibling).color,
				assignmentColors: [line, line.nextElementSibling].map(row => getComputedStyle(row).color),
				titleOnBorder: title.top < rect.top && title.bottom > rect.top && title.left >= rect.left && title.right <= rect.right,
			}
		})
		assert.ok(style.shadow.includes(style.color), 'The focus border should use the native text color: ' + JSON.stringify(style))
		assert.deepEqual(style.assignmentColors, [style.plainColor, style.plainColor])
		assert.equal(style.textAlign, 'center')
		assert.ok(Math.abs(style.offset) <= 1.5, 'Vertical offset from adjacent formula text: ' + style.offset + 'px at ' + width + 'px')
		assert.ok(style.titleOnBorder, 'The caption should straddle the top border')
	}
	await caption.press('Enter')
	await page.getByRole('dialog').waitFor()
	await page.keyboard.press('Escape')
	const saved = page.waitForResponse(r => r.request().method() === 'PUT' && decodeURIComponent(r.url()).endsWith(fixture.title + '.cocalc') && r.ok())
	await field.fill('0')
	await values.filter({ hasText: /^5$/ }).waitFor()
	assert.ok(await field.evaluate(el => el === document.activeElement))
	await saved
	await page.reload()
	await waitForTitle(page, fixture.title)
	await values.nth(1).waitFor()
	assert.equal(await field.inputValue(), '0')
	assert.deepEqual(await values.allTextContents(), ['5', '3'])
}

async function checkUntitledFieldWidths(page, openFixture, waitForTitle) {
	const fixture = createDocument()
	fixture.title = 'Dreisatz mit Eingabefeldern ' + Date.now()
	const lines = [], notes = {}
	for (const [id, title, comment] of [['a', '\u00a0', 'Bekannte Menge'], ['b', 'Test', 'Bekannter Wert'], ['c', '', 'Neue Menge']]) {
		const prefix = id + ' = ', token = inputFieldToken(id)
		lines.push(prefix + token + ' // ' + comment)
		notes[id] = [{ id, type: 'input', from: prefix.length, to: prefix.length + token.length,
			title, description: '', value: id === 'b' ? '8' : '' }]
	}
	setContainerText(fixture.containers[0], [...lines, 'x = b / a * c'].join('\n'), ['a', 'b', 'c', 'x'], {}, notes)
	await openFixture(fixture)
	const fields = page.locator('.inline-input-value')
	await fields.nth(2).waitFor()
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		for (const field of [fields.first(), fields.nth(1)]) {
			await field.click()
			await field.fill('')
			const widthBefore = (await field.boundingBox()).width
			assert.ok(widthBefore >= 48, 'An empty field must have room for the placeholder and caret')
			await page.keyboard.type('123456789012345')
			assert.equal(await field.inputValue(), '123456789012345')
			const geometry = await field.evaluate(el => ({
				focused: el === document.activeElement, client: el.clientWidth, scroll: el.scrollWidth,
			}))
			assert.ok(geometry.focused && geometry.scroll <= geometry.client + 1, JSON.stringify(geometry))
			const widthAfter = (await field.boundingBox()).width
			assert.ok(widthAfter > widthBefore + 40, 'The field should grow with the number at ' + width + 'px')
			await field.fill('3')
			assert.ok((await field.boundingBox()).width <= widthBefore + 1)
		}
		await fields.first().press('Enter')
		assert.ok(await fields.nth(1).evaluate(el => el === document.activeElement))
		await fields.nth(1).press('Shift+Tab')
		assert.ok(await fields.first().evaluate(el => el === document.activeElement))
	}
	const saved = page.waitForResponse(r => r.request().method() === 'PUT' && decodeURIComponent(r.url()).endsWith(fixture.title + '.cocalc') && r.ok())
	await fields.nth(1).fill('12')
	await fields.nth(2).fill('5')
	const result = page.locator('.result-gutter .result-definition').last()
	await result.filter({ hasText: /^20$/ }).waitFor()
	await saved
	await page.reload()
	await waitForTitle(page, fixture.title)
	await result.filter({ hasText: /^20$/ }).waitFor()
	assert.deepEqual(await fields.evaluateAll(inputs => inputs.map(el => el.value)), ['3', '12', '5'])
	return page.url()
}

export async function auditAnnotationsAndBars({ page, context, openFixture, dav, waitForTitle, directory, record }) {
	const inputUrl = await checkUntitledFieldWidths(page, openFixture, waitForTitle)
	record('Eingabefelder ohne oder mit kurzer Beschriftung', 'Verified pointer and keyboard focus, growing and shrinking field widths, and the saved rule-of-three result at desktop and mobile widths. ' + inputUrl)
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Anmerkung und Balken ' + Date.now()
	const area = fixture.containers[0]
	setContainerText(area, '20 + 20\n' + barSource({ expression: '100', label: 'Stand' }))
	area.note = 'Bereichsnotiz zur Freigabeprüfung'
	area.lineNotes[area.lineIds[0]] = 'Basis'
	area.inlineNotes[area.lineIds[0]] = [{ id: 'quantity', from: 0, to: 2, title: 'Menge', description: '' }]
	const id = await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const read = async () => (await (await context.request.get(fileUrl)).json()).containers[0]
	const saved = () => page.waitForResponse(r => r.url() === fileUrl && r.request().method() === 'PUT' && r.ok())
	await page.setViewportSize({ width: 390, height: 844 })
	try {
		for (const language of ['de', 'en']) {
			const en = language === 'en'
			const url = new URL(page.url())
			url.searchParams.set('forceLanguage', language)
			assert.equal(url.searchParams.get('fileId'), id)
			await page.goto(url.href)
			await waitForTitle(page, fixture.title)
			await page.locator('.row-note-trigger').click()
			const note = page.getByRole('dialog', { name: en ? 'Edit annotation on line 1' : 'Anmerkung zu Zeile 1 bearbeiten' })
			await note.getByRole('toolbar', { name: en ? 'Text formatting' : 'Textformatierung' }).waitFor()
			const editor = note.locator('.cm-content')
			await editor.click()
			await editor.press('ControlOrMeta+End')
			await editor.press('Enter')
			await page.keyboard.insertText('/' + (en ? 'heading' : 'überschrift'))
			await note.getByRole('option', { name: en ? 'Heading' : 'Überschrift', exact: true }).click()
			await page.keyboard.insertText(language)
			if (en) await inspectMobileDialog(page, directory, 'annotation-form', note)
			await Promise.all([saved(), note.getByRole('button', { name: en ? 'Save' : 'Speichern', exact: true }).click()])
			await page.reload()
			await waitForTitle(page, fixture.title)
			assert.equal((await read()).lineNotes[area.lineIds[0]], en ? 'Basis\n# de\n# en' : 'Basis\n# de')
			const titleLabel = en ? 'Bar label: Stand de' : 'Beschriftung des Balkens: Stand'
			await page.setViewportSize({ width: en ? 390 : 1440, height: 844 })
			const track = page.locator('.bar-row-label')
			const title = page.getByRole('textbox', { name: titleLabel, exact: true })
			await assertRoundedFill(track, '::before')
			await title.click()
			assert.ok(await title.evaluate(el => el === document.activeElement))
			await assertRoundedFill(track, '::before')
			await title.press('Tab')
			const editButton = page.getByRole('button', { name: en ? 'Edit progress bar' : 'Fortschrittsbalken bearbeiten', exact: true })
			assert.ok(await editButton.evaluate(el => el === document.activeElement))
			await assertRoundedFill(track, '::before')
			await editButton.press('Enter')
			const bar = page.getByRole('dialog', { name: en ? 'Edit progress bar' : 'Fortschrittsbalken bearbeiten' })
			await assertRoundedFill(bar.locator('.bar-preview-fill'))
			await bar.getByRole('textbox', { name: en ? 'Label' : 'Beschriftung', exact: true }).fill('Stand ' + language)
			await bar.getByRole('textbox', { name: en ? 'Fill (%)' : 'Füllung (%)', exact: true }).fill(en ? '75' : '50')
			if (en) await inspectMobileDialog(page, directory, 'bar-form', bar)
			await Promise.all([saved(), bar.getByRole('button', { name: en ? 'Save' : 'Speichern', exact: true }).click()])
			await page.reload()
			await waitForTitle(page, fixture.title)
			const stored = await read()
			assert.deepEqual(stored.lineIds, area.lineIds)
			const config = readBarSource(stored.text.split('\n')[1])
			assert.equal(config.label, 'Stand ' + language)
			assert.equal(config.expression, en ? '75' : '50')
			await page.setViewportSize({ width: 390, height: 844 })
		}
		const openInline = page.getByRole('button', { name: 'Menge: Edit Annotation', exact: false })
		await openInline.press('Enter')
		const annotation = page.getByRole('dialog', { name: 'Edit annotation', exact: true })
		await annotation.locator('legend label').filter({ hasText: /^Label$/ }).click()
		const caption = annotation.getByRole('textbox', { name: 'Label', exact: true })
		assert.ok(await caption.evaluate(field => field === document.activeElement))
		await caption.press('Tab')
		const gray = annotation.getByRole('radio', { name: 'Gray', exact: true })
		assert.ok(await gray.evaluate(field => field === document.activeElement))
		await gray.press('ArrowRight')
		const blue = annotation.getByRole('radio', { name: 'Blue', exact: true })
		assert.ok(await blue.isChecked())
		await blue.press('Tab')
		const description = annotation.getByRole('textbox', { name: 'Description (optional)' })
		assert.ok(await description.evaluate(field => field === document.activeElement))
		await description.fill('Units per order')
		await Promise.all([saved(), annotation.getByRole('button', { name: 'Save', exact: true }).click()])
		await openInline.press('Enter')
		await annotation.getByRole('radio', { name: 'Input field (number)' }).press('Space')
		const field = page.getByRole('dialog', { name: 'Edit input field', exact: true })
		const input = field.getByRole('textbox', { name: 'Value (optional)' })
		await input.fill('abc')
		assert.ok(await field.getByRole('button', { name: 'Save', exact: true }).isDisabled())
		await input.fill('21')
		await Promise.all([saved(), field.getByRole('button', { name: 'Save', exact: true }).click()])
		await page.reload()
		await waitForTitle(page, fixture.title)
		const [storedField] = (await read()).inlineNotes[area.lineIds[0]]
		assert.deepEqual([storedField.type, storedField.value, storedField.color, storedField.description], ['input', '21', 'blue', 'Units per order'])
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.locator('.empty-number-action.empty-insert-last').press('Enter')
		const menu = page.locator('.cocalculator-line-menu:visible')
		await menu.locator('.line-menu-search-input').fill('Progress bar')
		await menu.getByRole('option').filter({ has: page.getByText('Progress bar', { exact: true }) }).click()
		const add = page.getByRole('dialog', { name: 'Add progress bar', exact: true })
		const label = add.getByRole('textbox', { name: 'Label', exact: true })
		await label.fill('Allocation')
		await label.press('Tab')
		const value = add.getByRole('textbox', { name: 'Value (optional)' })
		assert.ok(await value.evaluate(el => el === document.activeElement))
		await value.fill('42')
		await value.press('Tab')
		const manual = add.getByRole('radio', { name: 'Manual', exact: true })
		assert.ok(await manual.evaluate(el => el === document.activeElement && el.checked))
		await manual.press('ArrowRight')
		const calculated = add.getByRole('radio', { name: 'Calculated', exact: true })
		assert.ok(await calculated.isChecked())
		await calculated.press('Tab')
		const formula = add.getByRole('textbox', { name: 'Fill formula' })
		assert.ok(await formula.evaluate(el => el === document.activeElement))
		await formula.fill('25 + 25')
		await formula.press('Tab')
		await page.keyboard.press('ArrowRight')
		assert.ok(await add.getByRole('radio', { name: 'Green', exact: true }).isChecked())
		assert.equal(await add.locator('.bar-preview-fill').evaluate(el => el.style.width), '50%')
		await Promise.all([saved(), add.getByRole('button', { name: 'Add', exact: true }).press('Enter')])
		await page.reload()
		await waitForTitle(page, fixture.title)
		const added = (await read()).text.split('\n').map(readBarSource).find(config => config?.label === 'Allocation')
		assert.ok(added)
		assert.deepEqual([added.expression, added.value, added.color], ['25 + 25', '42', 'green'])
		await page.locator('.row-note-trigger').click()
		const note = page.getByRole('dialog', { name: 'Edit annotation on line 1', exact: true })
		const beforeDelete = await read()
		await Promise.all([saved(), note.getByRole('button', { name: 'Delete', exact: true }).press('Space')])
		const afterDelete = await read()
		assert.equal(afterDelete.lineNotes[area.lineIds[0]], undefined)
		assert.equal(afterDelete.text, beforeDelete.text)
		assert.deepEqual(afterDelete.inlineNotes, beforeDelete.inlineNotes)
		await page.locator('.area-note-trigger').click()
		const areaNote = page.getByRole('dialog', { name: 'Edit area note', exact: true })
		await Promise.all([saved(), areaNote.getByRole('button', { name: 'Delete', exact: true }).press('Enter')])
		await page.reload()
		await waitForTitle(page, fixture.title)
		assert.equal(await page.locator('.area-note-trigger').count(), 0)
		assert.equal((await read()).text, beforeDelete.text)
		await page.locator('.inline-input-content .inline-note-title').press('Enter')
		await Promise.all([saved(), field.getByRole('button', { name: 'Delete', exact: true }).press('Space')])
		const plain = await read()
		assert.equal(plain.text.split('\n')[0], '(21) + 20')
		const barIndex = plain.text.split('\n').findIndex(line => readBarSource(line)?.label === 'Allocation')
		const addedBar = page.locator('[data-bar-line="' + plain.lineIds[barIndex] + '"]')
		await addedBar.locator('.bar-title').focus()
		await addedBar.locator('.bar-settings-btn').press('Enter')
		const editBar = page.getByRole('dialog', { name: 'Edit progress bar', exact: true })
		await Promise.all([saved(), editBar.getByRole('button', { name: 'Delete', exact: true }).press('Space')])
		assert.deepEqual((await read()).lineIds, plain.lineIds.filter(id => id !== plain.lineIds[barIndex]))
		await checkInputFieldResults(page, openFixture, waitForTitle)
		record('Inline numeric fields and variable results', 'Verified the focus border and clickable caption on desktop and mobile, both assignment results, and recalculation after changing and reloading the saved value.')
		record('Annotations and bars', 'Edited an annotation and a manual progress bar in German and English. Created a calculated bar with keyboard controls and verified its formula, value and color after reload. Both mobile dialogs passed geometry checks in light and dark mode.')
	} finally { await page.setViewportSize({ width: 1440, height: 900 }) }
}
