import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'

function measureRow({ line, number }) {
	const rects = el => {
		const box = el.getBoundingClientRect()
		return { left: box.left, width: box.width, top: box.top, height: box.height }
	}
	const textRect = el => {
		const range = document.createRange()
		range.selectNodeContents(el)
		const box = range.getBoundingClientRect()
		return { left: box.left, width: box.width, top: box.top, height: box.height }
	}
	const row = document.querySelectorAll('.calc-editor .cm-content > .cm-line')[line]
	const label = [...document.querySelectorAll('.calc-editor .cm-lineNumbers .line-number-action')].find(el => el.textContent.trim() === String(number))
	return { row: rects(row), gutter: rects(label.closest('.cm-gutterElement')), button: rects(label), text: textRect(row), number: textRect(label.querySelector('.line-number-label') || label) }
}

export async function auditRowGutter({ page, openFixture, record }) {
	const fixture = createDocument()
	fixture.title = 'Zeilennummern und Tätigkeitssuche ' + Date.now()
	setContainerText(fixture.containers[0], Array.from({ length: 12 }, () => 'f').join('\n'))
	await openFixture(fixture)
	await page.evaluate(async () => {
		await document.fonts.ready
		await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))
	})
	for (const number of [1, 10, 12]) {
		const boxes = await page.evaluate(measureRow, { line: number - 1, number })
		const center = box => box.top + box.height / 2
		assert.ok(Math.abs(center(boxes.number) - center(boxes.text)) <= 1, `Text alignment on line ${number}: ${JSON.stringify(boxes)}`)
		assert.ok(Math.abs(boxes.button.top - boxes.row.top) <= 1 && Math.abs(boxes.button.height - boxes.row.height) <= 1, `Button alignment on line ${number}: ${JSON.stringify(boxes)}`)
	}
	const rowMenu = page.locator('.cocalculator-line-menu:visible')
	for (const number of [1, 10]) {
		const trigger = page.getByRole('button', { name: new RegExp(`^(Aktionen für Zeile ${number}|Actions for row ${number})$`) })
		const measure = () => page.evaluate(measureRow, { line: number - 1, number })
		const row = page.locator('.calc-editor .cm-content > .cm-line').nth(number - 1)
		const other = page.locator('.calc-editor .cm-content > .cm-line').nth(number)
		const glyph = () => trigger.evaluate(el => getComputedStyle(el, '::after').visibility)
		await other.click()
		assert.equal(await glyph(), 'hidden')
		await row.hover()
		assert.equal(await glyph(), 'hidden')
		assert.equal(await trigger.locator('.line-number-label').isVisible(), true)
		await other.hover()
		assert.equal(await glyph(), 'hidden')
		assert.equal(await trigger.locator('.line-number-label').isVisible(), true)
		await trigger.hover()
		assert.equal(await glyph(), 'visible')
		const hoverBackground = async button => {
			await button.hover()
			return button.evaluate(async el => {
				await Promise.all(el.getAnimations().map(animation => animation.finished))
				return getComputedStyle(el).backgroundColor
			})
		}
		const plusColor = await hoverBackground(page.locator('.empty-number-action.empty-insert-last'))
		assert.match(plusColor, /^rgb\((\d+), \1, \1\)$/)
		assert.equal(await hoverBackground(trigger), plusColor)
		const idle = await measure()
		for (let pass = 0; pass < 2; pass++) {
			await trigger.click()
			await rowMenu.getByRole('textbox').waitFor()
			await rowMenu.getByRole('textbox').hover()
			assert.equal(await glyph(), 'visible')
			const open = await measure()
			await rowMenu.getByRole('textbox').press('Escape')
			await rowMenu.waitFor({ state: 'hidden' })
			assert.equal(await hoverBackground(trigger), plusColor)
			for (const state of [open, await measure()]) {
				assert.ok(Math.abs(state.number.left - idle.number.left) <= 0.5, `Row ${number} moved from ${idle.number.left} to ${state.number.left}: ${JSON.stringify(state)}`)
				assert.ok(Math.abs(state.number.top - idle.number.top) <= 0.5)
			}
		}
	}
	record('Gutter alignment', 'One- and two-digit numbers centered within one CSS pixel of the text on rows 1, 10 and 12.')
	const editor = page.locator('.calc-editor .cm-content')
	const final = page.locator('.calc-editor .cm-line').last()
	const picker = page.locator('.cocalculator-slash-line-menu')
	for (const entry of ['plus', 'slash']) {
		if (entry === 'plus') await page.locator('.calc-editor .empty-number-action.empty-insert-last').click()
		else {
			await final.click({ position: { x: 70, y: 12 } })
			await page.keyboard.type('/')
		}
		const formatting = picker.locator('[data-submenu="formatting"]')
		const boldName = /^(Fett formatieren|Bold formatting)$/i
		await formatting.waitFor()
		assert.match(await formatting.evaluate(el => el.previousElementSibling.getAttribute('aria-label')), /^(Text & Struktur|Text & structure)$/i)
		assert.match(await formatting.evaluate(el => el.nextElementSibling.getAttribute('aria-label')), /^(Überschrift|Heading) 1 \(H1\)$/)
		assert.equal(await picker.getByRole('menuitem', { name: boldName }).count(), 0)
		await formatting.press('ArrowRight')
		await picker.getByRole('menuitem', { name: boldName }).waitFor()
		await picker.locator('.line-menu-back-btn').press('Escape')
		assert.ok(await formatting.evaluate(el => el === document.activeElement))
		await picker.getByRole('textbox').fill('fett')
		await picker.getByRole('option', { name: /Fett formatieren|Bold formatting/i }).waitFor()
		await picker.getByRole('textbox').fill('')
		await picker.getByRole('textbox').press('Escape')
		await picker.waitFor({ state: 'hidden' })
	}
	record('Text formatting submenu', 'Verified its position between Text & structure and H1, keyboard return focus, and direct bold search from both plus and slash.')
	for (const entry of ['plus', 'slash']) {
		if (entry === 'plus') {
			await page.locator('.calc-editor .empty-number-action.empty-insert-last').click()
			await picker.getByRole('textbox').fill('Rabatt')
		} else {
			await final.click({ position: { x: 70, y: 12 } })
			await page.keyboard.type('/Rabatt')
		}
		const discount = picker.getByRole('option', { name: /Rabatt \(-20%\)|Discount \(−20%\)/ })
		assert.match(await discount.locator('.line-menu-search-item-title').innerText(), /^(Rabatt \(-20%\)|Discount \(−20%\))$/)
		const example = discount.locator('.line-menu-item-description')
		assert.equal(await example.innerText(), '150 EUR - 20%')
		const titleBox = await discount.locator('.line-menu-search-item-title').boundingBox()
		const exampleBox = await example.boundingBox()
		assert.ok(exampleBox.y >= titleBox.y + titleBox.height - 1, entry)
		await page.keyboard.press('Escape')
		await picker.waitFor({ state: 'hidden' })
	}
	record('Discount search preview', 'Plus and typed slash show the discount title above the example 150 EUR - 20%.')
	for (const [phrase, label] of [['Aufgaben abhaken', /Checkliste|Checklist/], ['Zeit stoppen', /Timer/], ['Gewohnheit verfolgen', /Tracker/]]) {
		await final.click({ position: { x: 70, y: 12 } })
		await page.keyboard.type('/' + phrase)
		await picker.getByRole('option', { name: label }).first().waitFor()
		await page.keyboard.press('Escape')
		await picker.waitFor({ state: 'hidden' })
		assert.equal((await editor.innerText()).includes('/'), false)
	}
	record('Slash activity search', 'Typing all three multi-word activities from the editor found their element, and Escape removed the temporary command.')
}
