import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { draftKey, encodeDraft } from '../../src/services/drafts.js'
import { checkGrid } from './layout.mjs'

import { acceptanceDirectory as directory } from './target.mjs'
const selectors = {
	editor: '.area-heading-title h1',
	variable: '.cm-variable-definition',
	tag: '.cm-tag',
	result: '.result-gutter .line-result-wrap .line-result',
	sidebar: '.app-navigation-entry__settings .app-navigation-entry__name',
	table: '.table-cell-input',
	chart: '.chart-title',
	banner: '.draft-recovery-notice > span',
}

// Sample the composited backdrop in Chromium. Hiding glyphs for this one frame
// keeps actual surface fills, transparent overlays and theme colors in place.
export async function measureContrast(page, samples = selectors) {
	const background = await page.screenshot({ animations: 'disabled', caret: 'hide',
		style: '#cocalculator-app *, [role="dialog"] * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }' })
	return page.evaluate(async ({ selectors, png }) => {
		const image = await createImageBitmap(new Blob([Uint8Array.fromBase64(png)], { type: 'image/png' }))
		const canvas = document.createElement('canvas')
		canvas.width = image.width
		canvas.height = image.height
		const pixels = canvas.getContext('2d', { willReadFrequently: true })
		pixels.drawImage(image, 0, 0)
		image.close()
		const luminance = color => color.slice(0, 3).map(channel => {
			const n = channel / 255
			return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
		}).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
		const measurements = {}
		for (const [region, selector] of Object.entries(selectors)) {
			const node = [...document.querySelectorAll(selector)].find(el => el.checkVisibility() && el.getBoundingClientRect().width > 0)
			if (!node) throw new Error('Missing contrast sample in ' + region)
			const rect = node.getBoundingClientRect()
			const x = Math.floor(rect.x + rect.width / 2), y = Math.floor(rect.y + rect.height / 2)
			if (!node.contains(document.elementFromPoint(x, y))) throw new Error('Obscured contrast sample in ' + region)
			const backdrop = [...pixels.getImageData(x, y, 1, 1).data]
			const foreground = getComputedStyle(node).color
			pixels.fillStyle = foreground
			pixels.fillRect(x, y, 1, 1)
			const text = [...pixels.getImageData(x, y, 1, 1).data]
			const [low, high] = [luminance(backdrop), luminance(text)].sort((a, b) => a - b)
			measurements[region] = { foreground: text.slice(0, 3), background: backdrop.slice(0, 3), ratio: (high + 0.05) / (low + 0.05) }
		}
		return measurements
	}, { selectors: samples, png: background.toString('base64') })
}

export async function auditSettingsContrast({ page, origin, headers, user, fixture, id, waitForTitle, record }) {
	const sessionId = 'contrast-fixture'
	const key = draftKey(user, 'file:' + id, sessionId)
	const local = structuredClone(fixture)
	local.title += ' draft'
	const draft = encodeDraft(local, { fileId: id, sessionId, baseEtag: 'previous' })
	await page.evaluate(({ key, draft }) => localStorage.setItem(key, draft), { key, draft })
	const results = {}
	const themes = [
		{ name: 'light', colorScheme: 'light' },
		{ name: 'dark', colorScheme: 'dark' },
		{ name: 'high-contrast', colorScheme: 'light', contrast: 'more' },
		{ name: 'custom-accent', colorScheme: 'light' },
	]
	for (const { name, colorScheme, contrast = 'no-preference' } of themes) {
		if (name === 'custom-accent') {
			// A shipped background sets the personal accent through the real NC35
			// theming service and leaves the instance's branding untouched.
			const changed = await page.context().request.post(origin + '/index.php/apps/theming/background/shipped', {
				headers, data: { value: 'hannah-maclean-soft-floral.jpg' },
			})
			assert.equal(changed.status(), 200)
			assert.equal((await changed.json()).primaryColor, '#9f652f')
		}
		await page.emulateMedia({ colorScheme, contrast, reducedMotion: 'reduce' })
		await page.reload()
		await waitForTitle(page, fixture.title)
		await page.locator('.draft-recovery-notice').waitFor()
		await page.locator('.chart-title').first().waitFor()
		const tokens = await page.evaluate(() => {
			const css = getComputedStyle(document.documentElement)
			return { accent: css.getPropertyValue('--color-primary-element').trim(), text: css.getPropertyValue('--color-text-maxcontrast').trim() }
		})
		const measurements = await measureContrast(page)
		const tagColors = await page.locator('.cm-tag').first().evaluate(tag => ({
			foreground: getComputedStyle(tag).color,
			selected: getComputedStyle(tag, '::selection').color,
			background: getComputedStyle(tag).backgroundColor,
		}))
		assert.equal(tagColors.selected, tagColors.foreground)
		for (const [region, { ratio }] of Object.entries(measurements)) {
			assert.ok(ratio >= 4.5, name + ' ' + region + ' text contrast ' + ratio.toFixed(2))
		}
		const stem = 'theme-contrast-' + name
		await checkGrid(page, directory, stem, { probe: fixture.containers[0].id + '-header', geometry: measurements })
		const { width, height } = page.viewportSize()
		const { y } = await page.locator('.workspace').boundingBox()
		const top = Math.max(0, Math.ceil(y))
		await page.screenshot({ path: new URL(stem + '.png', directory).pathname, animations: 'disabled',
			clip: { x: 0, y: top, width, height: height - top } })
		results[name] = { tokens, measurements, tagColors }
	}
	assert.notEqual(results.light.tokens.text, results['high-contrast'].tokens.text, 'NC35 high-contrast palette was applied')
	assert.notEqual(results.light.tokens.accent, results['custom-accent'].tokens.accent, 'Personal accent reached the browser')
	assert.notEqual(results.light.tagColors.background, results['custom-accent'].tagColors.background, 'Tag inherited the personal accent')
	assert.notDeepEqual(results.light.measurements.editor.background, results.dark.measurements.editor.background, 'Distinct light and dark surfaces')
	await writeFile(new URL('theme-contrast.json', directory), JSON.stringify(results, null, 2) + '\n')
	const minimum = Math.min(...Object.values(results).flatMap(({ measurements }) => Object.values(measurements).map(item => item.ratio)))
	record('Theme contrast', 'Measured headings, variables, tags, results, sidebar entries, table cells, chart titles and recovery-banner text on rendered light, dark, NC35 high-contrast and personal-accent surfaces. Tag selection kept its readable foreground. The minimum of the 32 samples was ' + minimum.toFixed(2) + ':1.')
}
