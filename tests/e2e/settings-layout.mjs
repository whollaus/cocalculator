import assert from 'node:assert/strict'
import { checkGrid } from './layout.mjs'

import { acceptanceDirectory as directory } from './target.mjs'

async function captureVisibleSection(page, locator, stem) {
	const rect = await locator.boundingBox()
	const viewport = page.viewportSize()
	const x = Math.max(0, Math.ceil(rect.x)), y = Math.max(0, Math.ceil(rect.y))
	const width = Math.min(viewport.width, Math.floor(rect.x + rect.width)) - x
	const height = Math.min(viewport.height, Math.floor(rect.y + rect.height)) - y
	assert.ok(width > 0 && height > 0, 'Visible screenshot area for ' + stem)
	await page.screenshot({ path: new URL(stem + '.png', directory).pathname, clip: { x, y, width, height }, animations: 'disabled' })
}

export async function captureEmptyNavigation(page, filtered) {
	const empty = page.locator('.empty-navigation.empty-content')
	const caption = filtered ? 'No matching sheets.' : 'No calculation sheets'
	await empty.getByText(caption, { exact: true }).waitFor()
	if (!filtered) await empty.getByText('Start typing to create your first sheet.', { exact: true }).waitFor()
	for (const theme of ['light', 'dark']) {
		await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
		const stem = 'sidebar-' + (filtered ? 'no-matches-' : 'empty-') + theme
		await empty.screenshot({ path: new URL(stem + '.png', directory).pathname, animations: 'disabled' })
	}
	await page.emulateMedia({ colorScheme: null })
}

async function inspectSettingsLabels(panel) {
	return panel.evaluate(root => {
		const labels = new Set(root.querySelectorAll(
			'h1,h2,.cocalculator-form-label,legend,.cocalculator-template-title,#settings-storage-folder,'
			+ '.cocalculator-settings-switches label,.cocalculator-currency-actions button,.cocalculator-templates-header button',
		))
		for (const radio of root.querySelectorAll('input[type=radio][aria-labelledby]')) {
			const label = document.getElementById(radio.getAttribute('aria-labelledby'))
			if (label) labels.add(label)
		}
		const clipped = []
		let count = 0
		for (const label of labels) {
			if (!label.checkVisibility() || label.closest('.hidden-visually')) continue
			count++
			const text = document.createRange()
			text.selectNodeContents(label)
			for (const rect of text.getClientRects()) {
				if (!rect.width) continue
				const section = label.closest('section') || root
				const bounds = section.getBoundingClientRect()
				if (rect.left < Math.max(0, bounds.left) - 1 || rect.right > Math.min(innerWidth, bounds.right) + 1
					|| label.clientWidth && label.scrollWidth > label.clientWidth + 1 && getComputedStyle(label).overflowX !== 'visible') {
					clipped.push(label.textContent.trim())
					break
				}
			}
		}
		return { count, clipped }
	})
}

export async function auditSettingsLayout({ page, fixture, openSettings, closeSettings, changeTheme, record }) {
	const panel = page.locator('.cocalculator-settings-panel')
	const first = fixture.containers[0]
	const entry = page.locator('.sheet-navigation-item').filter({ has: page.getByText(fixture.title, { exact: true }) }).first()
	for (const theme of ['light', 'dark']) {
		await openSettings()
		await changeTheme(theme)
		await page.locator('html.cocalculator-theme-' + theme).waitFor()
		await panel.getByRole('button', { name: 'Add', exact: true }).waitFor()
		for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
			await page.setViewportSize({ width, height })
			await panel.locator('h1').evaluate(el => el.scrollIntoView({ block: 'start' }))
			await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
			const labels = await inspectSettingsLabels(panel)
			assert.ok(labels.count >= 30, 'Expected visible settings and template labels')
			assert.deepEqual(labels.clipped, [], 'Clipped labels at ' + width)
			const stem = 'settings-forms-' + width + '-' + theme
			await checkGrid(page, directory, stem, { probe: 'settings', geometry: labels })
			await captureVisibleSection(page, panel, stem)
			const templates = panel.locator('.cocalculator-templates-section')
			await templates.locator('h2').evaluate(el => el.scrollIntoView({ block: 'center' }))
			await captureVisibleSection(page, templates, 'settings-templates-' + width + '-' + theme)
		}
		await page.setViewportSize({ width: 1440, height: 900 })
		await closeSettings()
		await page.locator('.calculation-surface.surface-colored').first().waitFor()
		const areas = page.locator('.calculation-container:visible')
		assert.equal(await areas.count(), 2)
		const [left, right] = await areas.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
		assert.ok(left.right <= right.left + 1 && Math.abs(left.top - right.top) <= 1, 'Expected a desktop row of areas')
		const stem = 'editor-colored-grid-' + theme
		await checkGrid(page, directory, stem, { probe: first.id + '-header' })
		await page.locator('.workspace').screenshot({ path: new URL(stem + '.png', directory).pathname, animations: 'disabled' })
		await entry.hover()
		const actions = entry.locator('.app-navigation-entry__actions button').first()
		await actions.click()
		const menu = page.getByRole('menu').filter({ has: page.getByRole('menuitem', { name: 'Rename', exact: true }) }).filter({ visible: true }).first()
		await menu.waitFor()
		const menuStem = 'sidebar-sheet-menu-' + theme
		await checkGrid(page, directory, menuStem, { probe: first.id + '-header' })
		await menu.screenshot({ path: new URL(menuStem + '.png', directory).pathname, animations: 'disabled' })
		await page.keyboard.press('Escape')
		await menu.waitFor({ state: 'hidden' })
	}
	record('Settings layout and themes', 'Verified settings and template label bounds at 320, 390 and 1440 px, keyboard entry from the footer, and captured both explicitly selected themes for Settings, the populated two-area colored desktop grid and the sidebar sheet menu. All ten grid checks passed.')
}
