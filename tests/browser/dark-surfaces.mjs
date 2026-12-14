import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { codeSource } from '../../src/services/code-rows.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'

export function darkSurfaceFixture() {
	const doc = createDocument()
	doc.title = 'Dunkle Blattfarben – Kontraste und Bereichsfarben'
	doc.color = 'graphite'
	setContainerText(doc.containers[0], [
		'# Dunkler Editor', 'preis = 49,90 EUR', 'menge = 3', 'Summe: preis * menge',
		'// Ein gut lesbarer Kommentar', '12 + 30', 'subtotal()',
		codeSource('js', 'const preis = 49.90\nconsole.log("Summe", preis * 3)'),
		chartSource({ ...emptyChart(), title: 'Farben im Dunkeln', mode: 'share', appearance: 'bars', sources: [{ id: 'quantity' }, { id: 'example' }] }),
	].join('\n'), ['heading', 'price', 'quantity', 'sum', 'comment', 'example', 'subtotal', 'code', 'chart'])
	doc.containers[0].lineColors.example = 'orange'
	for (const [i, color] of ['blue', 'none'].entries()) {
		const area = createDocument().containers[0]
		area.alias = `c${i + 2}`
		area.color = color
		area.title = color === 'none' ? 'Neutraler Bereich' : 'Eigene Bereichsfarbe'
		setContainerText(area, '# Eigener Hintergrund\n12 + 30\n// Bleibt unabhängig vom Blatt\nsubtotal()')
		doc.containers.push(area)
	}
	doc.layout = presetLayout(doc.containers.map(area => area.id), 'row')
	return doc
}

export async function auditDarkSurfaces(page, { fileUrl, screenshotDirectory } = {}) {
	const originalClasses = await page.evaluate(() => document.documentElement.className)
	const errors = [], writes = []
	page.on('pageerror', error => errors.push(error.message))
	const collect = request => { if (request.method() === 'PUT' && request.url() === fileUrl) writes.push(request) }
	page.on('request', collect)
	const first = page.locator('.calculation-surface').nth(0)
	const second = page.locator('.calculation-surface').nth(1)
	const neutral = page.locator('.calculation-surface').nth(2)
	const getStored = async () => (await page.request.get(fileUrl)).json()
	const baseline = await getStored()
	const sources = doc => doc.containers.map(area => ({ text: area.text, lineIds: area.lineIds, lineColors: area.lineColors }))
	const theme = name => page.evaluate(name => {
		document.documentElement.classList.remove('cocalculator-theme-light', 'cocalculator-theme-dark', 'cocalculator-theme-auto')
		document.documentElement.classList.add(`cocalculator-theme-${name}`)
	}, name)
	const openPicker = async (area = false) => {
		const surface = area ? second : first
		if (!await surface.locator('.inline-title-editor').count()) await surface.locator(area ? 'h2' : 'h1').click()
		const label = area ? 'Bereichsfarbe ändern' : 'Blattfarbe ändern'
		const trigger = surface.getByRole('button', { name: label, exact: true })
		await trigger.focus()
		await page.keyboard.press('Enter')
		const picker = page.getByRole('group', { name: area ? 'Bereichsfarbe' : 'Blattfarbe', exact: true })
		await picker.locator('[data-surface-color]').first().waitFor()
		await page.waitForFunction(() => Boolean(document.activeElement?.dataset.surfaceColor))
		return { picker, trigger }
	}
	const choose = async (id, { area = false, key = 'Enter' } = {}) => {
		const { picker } = await openPicker(area)
		const saved = page.waitForResponse(response => response.url() === fileUrl && response.request().method() === 'PUT')
		await picker.locator(`[data-surface-color="${id}"]`).focus()
		await page.keyboard.press(key)
		await picker.waitFor({ state: 'hidden' })
		assert.ok((await saved).ok())
		const document = await getStored()
		assert.equal(area ? document.containers[1].color : document.color, id)
		assert.deepEqual(sources(document), sources(baseline), 'color changes preserve content and row metadata')
	}
	async function checkContrast() {
		const metrics = await first.evaluate(surface => {
			const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1
			const ctx = canvas.getContext('2d', { willReadFrequently: true })
			const rgb = color => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3) }
			const luminance = values => values.map(value => { value /= 255; return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4 }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0)
			const editorBg = getComputedStyle(surface).getPropertyValue('--cocalculator-editor-background')
			const background = luminance(rgb(editorBg))
			const items = [...surface.querySelectorAll('.cm-content, .cm-variable-definition, .cm-line-comment, .line-subtotal, .line-result, .code-token-keyword, .code-token-string, .code-token-number, .code-token-variable')].map(el => {
				const color = getComputedStyle(el).color, foreground = luminance(rgb(color))
				return { class: el.className, color, contrast: (Math.max(background, foreground) + .05) / (Math.min(background, foreground) + .05) }
			})
			const line = surface.querySelector('.cm-line') || surface
			const probe = document.createElement('span')
			probe.style.backgroundColor = 'var(--color-background-selection)'
			probe.style.color = 'var(--color-text-selection)'
			line.appendChild(probe)
			try {
				const probeStyle = getComputedStyle(probe)
				ctx.clearRect(0, 0, 1, 1)
				ctx.fillStyle = editorBg
				ctx.fillRect(0, 0, 1, 1)
				ctx.fillStyle = probeStyle.backgroundColor
				ctx.fillRect(0, 0, 1, 1)
				const selectionBackground = luminance([...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3))
				for (const [label, color] of [['selection-token', probeStyle.color], ['cm-line::selection', getComputedStyle(line, '::selection').color]]) {
					const foreground = luminance(rgb(color))
					items.push({ class: label, color, contrast: (Math.max(selectionBackground, foreground) + .05) / (Math.min(selectionBackground, foreground) + .05) })
				}
			} finally {
				probe.remove()
			}
			const toggle = document.querySelector('.app-navigation-toggle')
			const heading = surface.querySelector('.area-heading')
			if (toggle && heading) {
				const headerProbe = document.createElement('span')
				headerProbe.style.backgroundColor = 'var(--cocalculator-header-background)'
				surface.appendChild(headerProbe)
				let headerBgColor
				try {
					headerBgColor = getComputedStyle(heading).backgroundColor
					if (!headerBgColor || headerBgColor === 'rgba(0, 0, 0, 0)' || headerBgColor === 'transparent') {
						headerBgColor = getComputedStyle(headerProbe).backgroundColor
					}
				} finally {
					headerProbe.remove()
				}
				const headerBg = luminance(rgb(headerBgColor || editorBg))
				const toggleColor = getComputedStyle(toggle).color
				const toggleFg = luminance(rgb(toggleColor))
				items.push({ class: 'app-navigation-toggle', color: toggleColor, contrast: (Math.max(headerBg, toggleFg) + .05) / (Math.min(headerBg, toggleFg) + .05) })
			}
			return items
		})
		assert.ok(metrics.length >= 9)
		for (const metric of metrics) assert.ok(metric.contrast >= 4.5, `${metric.class}: contrast ${metric.contrast.toFixed(2)} (${metric.color})`)
		return Math.min(...metrics.map(metric => metric.contrast))
	}
	await page.setViewportSize({ width: 1600, height: 1000 })
	await theme('light')
	await first.locator('.cm-content').first().waitFor()
	const count = writes.length
	let { picker, trigger } = await openPicker()
	assert.equal(await picker.locator('[data-surface-color][tabindex="0"]').count(), 1)
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), baseline.color)
	await page.keyboard.press('Home')
	await page.keyboard.press('ArrowUp')
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), 'gray')
	await page.keyboard.press('ArrowDown')
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), 'graphite')
	await page.keyboard.press('ArrowRight')
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), 'slate')
	await page.keyboard.press('ArrowDown')
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), 'slate')
	await page.keyboard.press('ArrowUp')
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), 'blue')
	await page.keyboard.press('End')
	await page.keyboard.press('Tab')
	assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Keine Farbe')
	await page.keyboard.press('Shift+Tab')
	assert.equal(await page.evaluate(() => document.activeElement.dataset.surfaceColor), 'aubergine')
	if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/picker.png` })
	await page.keyboard.press('Escape')
	await picker.waitFor({ state: 'hidden' })
	await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Blattfarbe ändern')
	assert.equal(writes.length, count, 'focus, arrows and Escape never save')
	const contrast = {}
	for (const [index, id] of ['slate', 'midnight', 'aubergine', 'graphite'].entries()) {
		await choose(id, { key: index % 2 ? 'Space' : 'Enter' })
		contrast[id] = await checkContrast()
		assert.equal(await second.evaluate(el => getComputedStyle(el).color), 'rgb(34, 34, 34)', 'pastel area retains light text theme')
		assert.equal(await neutral.evaluate(el => getComputedStyle(el).color), 'rgb(34, 34, 34)', 'neutral area retains light text theme')
		assert.equal(await second.evaluate(el => getComputedStyle(el.querySelector('.cm-line'), '::selection').color), 'rgb(34, 34, 34)', 'pastel area retains dark selection text in light theme')
		assert.equal(await neutral.evaluate(el => getComputedStyle(el.querySelector('.cm-line'), '::selection').color), 'rgb(34, 34, 34)', 'neutral area retains dark selection text in light theme')
		assert.equal(await neutral.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(242, 242, 242)', 'neutral title retains light backing')
		await page.reload()
		await first.locator('.cm-content').first().waitFor()
		await theme('light')
		assert.ok((await first.getAttribute('class')).includes(`surface-color-${id}`))
		assert.equal((await getStored()).color, id)
		assert.ok(await page.locator(`.sheet-navigation-item.surface-color-${id} .app-navigation-entry.active`).count())
	}
	if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/light.png` })
	await theme('dark')
	await checkContrast()
	assert.equal(await neutral.evaluate(el => getComputedStyle(el).color), 'rgb(243, 243, 243)')
	if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/dark.png` })
	await theme('auto')
	await page.emulateMedia({ colorScheme: 'dark' })
	await checkContrast()
	await page.emulateMedia({ colorScheme: 'light' })
	await theme('light')
	await choose('midnight', { area: true, key: 'Space' })
	assert.ok((await second.getAttribute('class')).includes('surface-dark'))
	await choose('blue', { area: true })
	assert.equal(await second.evaluate(el => getComputedStyle(el).color), 'rgb(34, 34, 34)')
	await choose('blue')
	assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.app-navigation-toggle')).color), 'rgb(34, 34, 34)', 'light sheet keeps dark navigation toggle icon')
	await page.setViewportSize({ width: 390, height: 844 })
	;({ picker, trigger } = await openPicker())
	const bounds = await picker.boundingBox()
	assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390, 'mobile palette fits the viewport')
	await page.keyboard.press('End')
	await page.keyboard.press('Tab')
	assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Keine Farbe')
	await page.keyboard.press('Shift+Tab')
	await page.keyboard.press('Escape')
	await picker.waitFor({ state: 'hidden' })
	await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Blattfarbe ändern')
	await choose('midnight', { key: 'Space' })
	await checkContrast()
	if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/mobile.png` })
	assert.deepEqual(sources(await getStored()), sources(baseline))
	assert.deepEqual(errors, [])
	page.off('request', collect)
	await page.evaluate(value => { document.documentElement.className = value }, originalClasses)
	return { contrast, writes: writes.length, retainedColor: 'midnight' }
}

export async function auditDarkSurfaceMenus(page, { fileUrl }) {
	await page.setViewportSize({ width: 1600, height: 1000 })
	const initial = await (await page.request.get(fileUrl)).json()
	const activate = async name => {
		const item = page.getByRole('menuitem', { name, exact: true })
		await item.focus()
		await page.keyboard.press('Enter')
	}
	const save = async action => {
		const saved = page.waitForResponse(response => response.url() === fileUrl && response.request().method() === 'PUT')
		await action()
		assert.ok((await saved).ok())
	}
	await page.getByRole('button', { name: 'Aktionen für c1', exact: true }).focus()
	await page.keyboard.press('Enter')
	await activate('Blatteinstellungen')
	await activate('Blattfarbe ändern')
	for (const name of ['Graphit', 'Schiefer', 'Nachtblau', 'Dunkelviolett']) await page.getByRole('menuitem', { name, exact: true }).waitFor()
	await page.getByRole('menuitem', { name: 'Graphit', exact: true }).focus()
	// NcActions uses PageUp/PageDown and its own index for menu navigation.
	await page.keyboard.press('PageUp')
	for (let index = 0; index < 8; index++) await page.keyboard.press('ArrowDown')
	assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Schiefer')
	await save(() => page.keyboard.press('Enter'))
	assert.equal((await (await page.request.get(fileUrl)).json()).color, 'slate')
	const navigation = page.locator('.sheet-navigation-item').filter({ has: page.locator('.app-navigation-entry.active') })
	await navigation.locator('button').last().focus()
	await page.keyboard.press('Enter')
	await activate('Blatteinstellungen')
	await activate('Blattfarbe ändern')
	await save(() => activate('Nachtblau'))
	assert.equal((await (await page.request.get(fileUrl)).json()).color, 'midnight')
	await page.getByRole('button', { name: 'Aktionen für c2', exact: true }).focus()
	await page.keyboard.press('Enter')
	await activate('Bereichsfarbe ändern')
	for (const name of ['Graphit', 'Schiefer', 'Nachtblau', 'Dunkelviolett']) await page.getByRole('menuitem', { name, exact: true }).waitFor()
	await page.keyboard.press('Escape')
	assert.equal((await (await page.request.get(fileUrl)).json()).containers[1].color, initial.containers[1].color)
	return { editorMenu: true, navigationMenu: true, areaMenu: true }
}
