import assert from 'node:assert/strict'
import { checkGrid } from './layout.mjs'

export async function inspectMobileDialog(page, directory, name, dialog, minimumActions = 2) {
	assert.equal(page.viewportSize().width, 390)
	try {
		for (const theme of ['light', 'dark']) {
			await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
			await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
			const geometry = await dialog.evaluate(element => {
				const panel = element.querySelector('.modal-container')
				const actions = element.querySelector('.dialog__actions')
				const bounds = node => node.getBoundingClientRect().toJSON()
				const buttons = [...actions.querySelectorAll('button')].map(button => {
					const rect = bounds(button)
					const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
					return { ...rect, clickable: button.contains(hit) && !button.disabled }
				})
				const visible = node => node.getClientRects().length && node.getBoundingClientRect().width > 0
				const form = element.querySelector('[data-grid-area]')
				const fields = [...form.querySelectorAll('input:not([type=hidden]), textarea, select, [role=textbox]')].filter(visible)
				const fieldLayout = fields.map(field => ({
					tag: field.tagName,
					labelled: Boolean(field.getAttribute('aria-label')?.trim() || field.labels?.length
						|| field.getAttribute('aria-labelledby')?.split(/\s+/).some(id => document.getElementById(id)?.textContent.trim())),
					// NcRadioGroupButton renders its visible choice around an offscreen native radio.
					...bounds(field.matches('input[type=radio].hidden-visually') ? field.parentElement : field),
				}))
				// Flexbox can place a toolbar above its editor regardless of DOM order.
				const sections = [...form.children].filter(visible).map(bounds).sort((a, b) => a.top - b.top)
				return { panel: bounds(panel), buttons, fieldLayout, sections, pageWidth: document.documentElement.scrollWidth }
			})
			const { width, height } = page.viewportSize()
			assert.ok(geometry.pageWidth <= width, name + ' causes horizontal overflow')
			assert.ok(geometry.buttons.length >= minimumActions, name + ' is missing actions')
			for (const rect of [geometry.panel, ...geometry.buttons]) {
				assert.ok(rect.left >= -1 && rect.top >= -1 && rect.right <= width + 1 && rect.bottom <= height + 1, name + ' extends outside the viewport: ' + JSON.stringify(rect))
			}
			assert.ok(geometry.buttons.every(button => button.clickable), name + ' has an obscured or disabled footer action')
			for (const field of geometry.fieldLayout) {
				assert.ok(field.labelled, name + ' has an unlabelled ' + field.tag)
				assert.ok(field.left >= -1 && field.right <= width + 1, name + ' clips a form field: ' + JSON.stringify(field))
			}
			for (let i = 1; i < geometry.sections.length; i++) {
				assert.ok(geometry.sections[i].top >= geometry.sections[i - 1].bottom - 1, name + ' has overlapping or side-by-side primary form sections')
			}
			const stem = 'dialog-' + name + '-390-' + theme
			await checkGrid(page, directory, stem, { area: name, geometry })
			await dialog.locator('.modal-container').screenshot({ path: new URL(stem + '.png', directory).pathname, animations: 'disabled' })
		}
	} finally { await page.emulateMedia({ colorScheme: null, reducedMotion: null }) }
}
