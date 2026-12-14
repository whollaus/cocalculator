import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { emptyChart, chartSource } from '../../src/services/chart-rows.js'
import { writeHabitSource } from '../../src/services/habit-rows.js'

async function captureWorkspace(page, path) {
	const viewport = page.viewportSize()
	const rect = await page.locator('.workspace').boundingBox()
	const x = Math.max(0, Math.ceil(rect.x)), y = Math.max(0, Math.ceil(rect.y))
	const width = Math.min(viewport.width, Math.floor(rect.x + rect.width)) - x
	const height = Math.min(viewport.height, Math.floor(rect.y + rect.height)) - y
	await page.screenshot({ path, animations: 'disabled', clip: { x, y, width, height } })
}

async function selectTab(page, title) {
	const area = page.locator('.calculation-container:visible')
	const label = area.locator('.area-tab-label').filter({ hasText: title })
	if (await label.count() && await label.first().isVisible()) {
		await label.first().click()
	} else {
		const trigger = area.locator('.area-tabs-overflow button').first()
		await trigger.click()
		const choice = page.locator('.v-popper__popper--shown, [role="menu"]:visible').getByText(title, { exact: true }).filter({ visible: true }).first()
		try {
			await choice.click({ timeout: 3000 })
		} catch {
			throw new Error('Tab choice missing. Trigger ' + await trigger.getAttribute('aria-expanded') + ', menu labels ' + JSON.stringify(await page.locator('[role="menu"]:visible [role="menuitem"]').allTextContents()))
		}
		await choice.waitFor({ state: 'hidden' })
	}
}

async function checkSheetOverview(page, prefix, longTitle, directory) {
	const overview = page.locator('.sheet-overview')
	const nav = page.locator('.all-sheets-navigation a')
	const sidebar = page.locator('.app-navigation')
	const sidebarSearch = sidebar.getByRole('searchbox')
	const searchToggle = sidebar.locator('.sheet-search-toggle')
	const originalUrl = page.url()
	const search = overview.getByRole('searchbox')
	const favorite = overview.getByRole('button', { name: 'Favoriten', exact: true })
	const hasDot = button => button.evaluate(el => {
		const dot = getComputedStyle(el, '::after')
		return dot.content !== 'none' && dot.width === '6px' && dot.height === '6px' && dot.borderRadius === '50%'
	})
	const chips = overview.locator('.sheet-filter-chips')
	const chipIcon = selector => chips.locator('.nc-chip__icon ' + selector)
	const link = overview.locator('.sheet-overview-link').filter({ hasText: longTitle })
	const actions = overview.getByRole('button', { name: 'Aktionen für ' + longTitle, exact: true })
	const toggle = page.locator('.app-navigation-toggle[aria-expanded="false"]')
	if (await toggle.isVisible()) await toggle.click()
	assert.equal(new URL(await nav.evaluate(el => el.href)).searchParams.get('view'), 'all')
	await sidebarSearch.press('Escape')
	await sidebarSearch.waitFor({ state: 'hidden' })
	assert.ok(await searchToggle.evaluate(el => el === document.activeElement))
	await searchToggle.press('Space')
	await sidebarSearch.waitFor()
	assert.ok(await sidebarSearch.evaluate(el => el === document.activeElement))
	await sidebarSearch.fill(prefix)
	await nav.click()
	await overview.getByRole('heading', { name: 'Alle Blätter' }).waitFor()
	assert.equal(await overview.locator('.sheet-overview-header :focus').count(), 0, 'Pointer opening leaves the toolbar unfocused')
	const overviewUrl = page.url()
	assert.equal(new URL(overviewUrl).searchParams.get('view'), 'all')
	assert.equal(new URL(overviewUrl).searchParams.has('fileId'), false)
	await search.fill(prefix)
	await link.waitFor()
	await page.waitForFunction(() => document.querySelectorAll('.sheet-overview tbody tr').length === 2)
	const green = overview.locator('tbody tr.surface-color-green')
	const dark = overview.locator('tbody tr.surface-color-midnight.surface-dark')
	await green.waitFor()
	await dark.waitFor()
	await green.locator('.sheet-overview-statuses [title="Gesperrt"] .lock-outline-icon').waitFor()
	assert.equal(await link.getAttribute('aria-description'), 'Gesperrt, Bergtour')
	assert.equal(await green.locator('.sheet-overview-tag').textContent(), 'Bergtour')
	assert.equal(await dark.locator('.sheet-overview-statuses').count(), 0)
	const rowColor = row => row.evaluate(el => [...el.cells].map(cell => getComputedStyle(cell).backgroundColor))
	const greenColors = await rowColor(green)
	assert.equal(new Set(greenColors).size, 1)
	assert.notEqual(greenColors[0], (await rowColor(dark))[0])
	assert.ok(await dark.evaluate(el => getComputedStyle(el).colorScheme === 'dark'))
	await green.hover()
	assert.notEqual((await rowColor(green))[0], greenColors[0])
	await search.hover()
	assert.deepEqual(await rowColor(green), greenColors)
	const shortcuts = await overview.locator('.sheet-filter-bar [data-filter] button:visible').all()
	await search.press('Tab')
	if (await overview.locator('.sheet-overview-tools :focus').count()) await page.keyboard.press('Tab')
	assert.ok(await favorite.evaluate(el => el === document.activeElement))
	assert.equal(await hasDot(favorite), false)
	const background = await favorite.evaluate(el => getComputedStyle(el).backgroundColor)
	await favorite.press('Space')
	await chipIcon('.star-icon').waitFor()
	assert.equal(await hasDot(favorite), true)
	assert.equal(await favorite.evaluate(el => getComputedStyle(el).backgroundColor), background)
	await overview.getByText('Keine passenden Blätter.', { exact: true }).waitFor()
	await favorite.press('Space')
	assert.equal(await hasDot(favorite), false)
	const headings = overview.locator('thead th')
	const sortButtons = overview.locator('thead button')
	const activeSort = overview.locator('thead th[aria-sort]')
	const names = overview.locator('tbody .sheet-overview-name')
	const checkSort = async (label, direction) => {
		assert.equal((await activeSort.innerText()).trim(), label)
		assert.equal(await activeSort.getAttribute('aria-sort'), direction)
		const arrow = activeSort.locator('.sheet-sort-arrow')
		assert.ok(await arrow.isVisible())
		assert.ok(await arrow.evaluate((el, direction) => el.classList.contains(direction === 'ascending' ? 'menu-up-icon' : 'menu-down-icon'), direction))
	}
	for (const trigger of shortcuts) {
		await page.keyboard.press('Tab')
		assert.ok(await trigger.evaluate(el => el === document.activeElement))
	}
	for (const previous of [favorite, ...shortcuts.slice(0, -1)].reverse()) {
		await page.keyboard.press('Shift+Tab')
		assert.ok(await previous.evaluate(el => el === document.activeElement))
	}
	for (const trigger of shortcuts) {
		await page.keyboard.press('Tab')
		assert.ok(await trigger.evaluate(el => el === document.activeElement))
	}
	await page.keyboard.press('Tab')
	assert.ok(await sortButtons.first().evaluate(el => el === document.activeElement))
	if (await headings.first().getAttribute('aria-sort') === 'ascending') await page.keyboard.press('Enter')
	await page.keyboard.press('Enter')
	await checkSort('Name', 'ascending')
	assert.deepEqual(await names.allTextContents(), [prefix, longTitle])
	await page.keyboard.press('Space')
	await checkSort('Name', 'descending')
	assert.deepEqual(await names.allTextContents(), [longTitle, prefix])
	await page.keyboard.press('Tab')
	await page.keyboard.press('Enter')
	await checkSort('Ordner', 'ascending')
	await sortButtons.nth(1).click()
	await checkSort('Ordner', 'descending')
	await sortButtons.nth(2).click()
	await checkSort('Zuletzt geändert', 'descending')
	await sortButtons.nth(2).click()
	await checkSort('Zuletzt geändert', 'ascending')
	await page.keyboard.press('Shift+Tab')
	assert.ok(await sortButtons.nth(1).evaluate(el => el === document.activeElement))
	await link.focus()
	await link.press('Tab')
	assert.ok(await actions.evaluate(el => el === document.activeElement))
	await page.keyboard.press('Shift+Tab')
	assert.ok(await link.evaluate(el => el === document.activeElement))
	await page.keyboard.press('Tab')
	await actions.press('Enter')
	await page.getByRole('menuitem', { name: 'Zu den Favoriten hinzufügen', exact: true }).click()
	await overview.locator('.favorite-indicator').waitFor()
	assert.equal(await link.getAttribute('aria-description'), 'Favorit, Gesperrt, Bergtour')
	await favorite.click()
	assert.equal(await overview.locator('tbody tr').count(), 1)
	for (const width of [390, 320, 540, 560, 768, 1024, 1280, 1440, 1740]) {
		await page.setViewportSize({ width, height: 800 })
		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
		const wide = await overview.evaluate(el => el.clientWidth > 640)
		assert.equal(await overview.locator('tbody .sheet-overview-date').isVisible(), wide)
		assert.equal(await link.locator('.sheet-overview-meta').isVisible(), !wide)
		assert.ok(await green.evaluate(el => {
			const tag = el.querySelector('.sheet-overview-tag').getBoundingClientRect()
			const status = el.querySelector('.sheet-overview-statuses svg').getBoundingClientRect()
			const menu = el.querySelector('.sheet-overview-menu').getBoundingClientRect()
			const name = el.cells[0].getBoundingClientRect()
			const date = el.cells[2].getBoundingClientRect()
			const tagsVisible = el.closest('.sheet-overview').clientWidth >= 512
			return el.getBoundingClientRect().height === 44 && status.width > 0
				&& el.cells.length === 3 && menu.right <= name.right
				&& date.width <= 172 && name.width > el.clientWidth / 2
				&& status.right <= menu.left && menu.left - status.right <= 9
				&& (tagsVisible ? tag.height === 32 && tag.right <= status.left : !tag.width)
		}), 'Files row height and right-aligned tags and lock at ' + width)
		const header = overview.locator('.sheet-overview-header')
		assert.ok(await header.evaluate(el => {
			const bounds = el.getBoundingClientRect()
			const title = el.querySelector('[role="heading"] button').getBoundingClientRect()
			const create = el.querySelector('.sheet-overview-actions button').getBoundingClientRect()
			const search = el.querySelector('.sheet-overview-tools input').getBoundingClientRect()
			const favorite = el.querySelector('.sheet-filter-favorites').getBoundingClientRect()
			const filter = el.querySelector('[data-filter="all"] button').getBoundingClientRect()
			const middle = rect => (rect.top + rect.bottom) / 2
			const chips = el.querySelector('.sheet-filter-chips')
			return search.left >= bounds.left && search.right <= favorite.left && favorite.left - search.right < 14
				&& filter.right <= bounds.right && chips.firstElementChild.getBoundingClientRect().left - chips.getBoundingClientRect().left < 4
				&& Math.abs(middle(search) - middle(filter)) < 1
				&& create.right <= title.left && title.right <= bounds.right
				&& (bounds.width <= 640 ? title.bottom <= search.top : (title.right <= search.left && Math.abs(middle(title) - middle(filter)) < 2))
		}), 'Overview toolbar alignment at ' + width)
		assert.ok(await overview.evaluate(el => {
			const workspace = el.closest('.workspace').getBoundingClientRect()
			const list = el.querySelector('.sheet-overview-list')
			const table = list.querySelector('table').getBoundingClientRect()
			return Math.abs(table.left - workspace.left) < 1
				&& Math.abs(table.right + list.offsetWidth - list.clientWidth - workspace.right) < 1
		}), 'Table reaches both workspace edges at ' + width)
		assert.ok(await overview.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth))
		assert.ok(await actions.evaluate(el => el.getBoundingClientRect().right <= innerWidth))
		await checkSort('Zuletzt geändert', 'ascending')
		const sortCenters = await sortButtons.evaluateAll(buttons => buttons.map(button => {
			const rect = button.getBoundingClientRect()
			return rect.top + rect.height / 2
		}))
		assert.ok(Math.max(...sortCenters) - Math.min(...sortCenters) < 1, 'Aligned sort buttons at ' + width)
		for (const button of await sortButtons.all()) {
			assert.ok(await button.evaluate(el => el.getBoundingClientRect().right <= innerWidth &&
				el.querySelector('.button-vue__text').scrollWidth <= el.querySelector('.button-vue__text').clientWidth + 1))
		}
	}
	assert.deepEqual((await headings.allTextContents()).map(text => text.trim()), ['Name', 'Ordner', 'Zuletzt geändert'])
	await sortButtons.first().click()
	await checkSort('Name', 'ascending')
	await link.press('Enter')
	await overview.waitFor({ state: 'hidden' })
	await page.goBack()
	await link.waitFor()
	assert.equal(await search.inputValue(), prefix)
	assert.equal(await favorite.getAttribute('aria-pressed'), 'true')
	assert.equal(await names.count(), 1)
	await checkSort('Name', 'ascending')
	const fileId = await link.getAttribute('data-file-id')
	const context = page.context()
	const tabCount = context.pages().length
	const href = await link.evaluate(el => el.href)
	const rowTargets = ['.sheet-overview-folder', '.sheet-overview-date', '.sheet-overview-tag', '.sheet-overview-statuses svg']
	async function checkNewTab(target, click) {
		const [tab] = await Promise.all([
			context.waitForEvent('page', { timeout: 5000 }).catch(error => {
				throw new Error('No new tab for ' + target, { cause: error })
			}),
			click(),
		])
		try {
			await tab.waitForURL(href)
			await tab.getByRole('heading', { name: longTitle, exact: true }).waitFor()
			assert.equal(context.pages().length, tabCount + 1)
			assert.equal(page.url(), overviewUrl)
			assert.equal(await search.inputValue(), prefix)
			assert.equal(await favorite.getAttribute('aria-pressed'), 'true')
			await checkSort('Name', 'ascending')
		} finally { await tab.close() }
	}
	for (const target of ['.sheet-overview-name', ...rowTargets]) {
		await checkNewTab(target, () => green.locator(target).click({ modifiers: ['ControlOrMeta'] }))
	}
	await checkNewTab('row padding', () => green.locator('th').click({
		modifiers: ['ControlOrMeta'], position: { x: 2, y: 22 },
	}))
	// macOS turns a physical Ctrl+click into a context menu. Exercise the
	// other platform's click event separately without overriding that shortcut.
	const otherKey = await page.evaluate(() => /Mac/.test(navigator.platform) ? 'ctrlKey' : 'metaKey')
	await checkNewTab(otherKey, () => green.locator('.sheet-overview-date').dispatchEvent('click', { [otherKey]: true }))
	for (const target of rowTargets) {
		const cell = green.locator(target)
		assert.equal(await cell.evaluate(el => getComputedStyle(el).cursor), 'pointer')
		await cell.click()
		await page.waitForURL(url => url.searchParams.get('fileId') === fileId)
		await overview.waitFor({ state: 'hidden' })
		await page.goBack()
		await link.waitFor()
		assert.equal(page.url(), overviewUrl)
		await page.waitForFunction(() => document.activeElement?.matches('.sheet-overview-link'))
	}
	await actions.click({ modifiers: ['ControlOrMeta'] })
	assert.equal(page.url(), overviewUrl)
	await page.getByRole('menuitem', { name: 'Aus Favoriten entfernen', exact: true }).click()
	assert.equal(context.pages().length, tabCount)
	await link.waitFor({ state: 'hidden' })
	await overview.getByRole('button', { name: 'Filter Favoriten entfernen' }).click()
	assert.equal(await favorite.getAttribute('aria-pressed'), 'false')
	await link.press('Enter')
	await overview.waitFor({ state: 'hidden' })
	await page.getByRole('heading', { name: longTitle, exact: true }).waitFor()
	const sheetUrl = page.url()
	assert.ok(new URL(sheetUrl).searchParams.has('fileId'))
	assert.ok(!new URL(sheetUrl).searchParams.has('view'))
	assert.equal(await sidebarSearch.inputValue(), prefix)
	await page.goBack()
	await search.waitFor()
	assert.equal(page.url(), overviewUrl)
	assert.equal(await nav.getAttribute('aria-current'), 'page')
	assert.equal(await search.inputValue(), prefix)
	assert.equal(await favorite.getAttribute('aria-pressed'), 'false')
	await checkSort('Name', 'ascending')
	await page.goBack()
	await page.getByRole('heading', { name: prefix, exact: true }).waitFor()
	assert.equal(page.url(), originalUrl)
	await page.goForward()
	await search.waitFor()
	assert.equal(await search.inputValue(), prefix)
	await checkSort('Name', 'ascending')
	await page.goForward()
	await page.getByRole('heading', { name: longTitle, exact: true }).waitFor()
	assert.equal(page.url(), sheetUrl)
	await nav.press('Enter')
	await overview.getByRole('heading', { name: 'Alle Blätter' }).waitFor()
	assert.ok(await search.evaluate(el => el === document.activeElement), 'Keyboard opening focuses the overview search')
	assert.equal(await search.inputValue(), '')
	assert.equal(await sidebarSearch.inputValue(), prefix)
	await sidebarSearch.fill(longTitle)
	assert.equal(await search.inputValue(), '')
	await searchToggle.click()
	await sidebarSearch.waitFor({ state: 'hidden' })
	await page.reload()
	await search.waitFor()
	assert.equal(page.url(), overviewUrl)
	await sidebar.locator('.new-sheet-button:not([disabled])').waitFor()
	assert.equal(await searchToggle.getAttribute('aria-expanded'), 'false')
	assert.equal(await sidebarSearch.count(), 0, 'Manual close survives reload')
	assert.equal(await overview.locator('.sheet-overview-header :focus').count(), 0, 'Reload does not focus the title or search')
	await page.mouse.move(0, 0)
	await sidebar.locator('.navigation-tools').screenshot({ path: new URL('overview-navigation.png', directory).pathname, animations: 'disabled' })
	for (const control of [nav, searchToggle]) {
		assert.ok(await control.evaluate(el => {
			const style = getComputedStyle(el)
			return style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.boxShadow === 'none'
		}), 'Both overview actions have transparent resting surfaces')
	}
	await nav.focus()
	await page.keyboard.press('Tab')
	assert.ok(await searchToggle.evaluate(el => el === document.activeElement))
	await page.keyboard.press('Shift+Tab')
	assert.ok(await nav.evaluate(el => el === document.activeElement))
	await searchToggle.press('Enter')
	await sidebarSearch.waitFor()
	assert.equal(await searchToggle.getAttribute('aria-expanded'), 'true')
	assert.equal(await sidebarSearch.inputValue(), '')
	await sidebar.locator('.navigation-tools').screenshot({ path: new URL('sidebar-search-focus.png', directory).pathname, animations: 'disabled' })
	for (const [region, field] of [[sidebar, sidebarSearch], [overview, search]]) {
		const before = await field.boundingBox()
		await field.focus()
		assert.equal(await field.getAttribute('aria-label'), 'Blätter suchen')
		assert.equal(await field.getAttribute('placeholder'), 'Blätter suchen …')
		assert.ok(await field.evaluate(el => el.matches(':focus:placeholder-shown')
			&& !el.closest('.input-field').querySelector('label')
			&& Number(getComputedStyle(el, '::placeholder').opacity) > 0))
		await field.fill(prefix)
		assert.deepEqual(await field.boundingBox(), before, 'Typing keeps the search field in place')
		await region.getByRole('button', { name: 'Suche zurücksetzen', exact: true }).press('Enter')
		assert.equal(await field.inputValue(), '')
		assert.ok(await field.evaluate(el => el.matches(':placeholder-shown')))
	}
	assert.ok(await sidebar.evaluate(el => {
		const create = el.querySelector('.creation-buttons').getBoundingClientRect()
		const split = el.querySelector('.all-sheets-navigation').getBoundingClientRect()
		const field = el.querySelector('.navigation-tools .input-field').getBoundingClientRect()
		return split.top > create.bottom && Math.abs((split.top - create.bottom) - (field.top - split.bottom)) <= 1
	}))
	await search.fill(prefix)
	await page.waitForFunction(() => document.querySelectorAll('.sheet-overview tbody tr').length === 2)
	const trigger = id => overview.locator('[data-filter="' + id + '"] button')
	const panel = page.locator('.sheet-filter-panel:visible')
	const option = name => panel.getByRole('button', { name, exact: true })
	await green.waitFor()
	await dark.waitFor()
	assert.deepEqual(await rowColor(green), greenColors, 'All three columns retain their sheet color on desktop')
	assert.deepEqual(await dark.locator('.sheet-overview-tag').allTextContents(), ['Demo', '+2'])
	assert.equal(await dark.locator('.sheet-overview-tag.is-more').getAttribute('title'), 'Reise, Sport')
	await trigger('modified').press('Enter')
	await option('Heute').waitFor()
	assert.equal(await hasDot(trigger('modified')), false)
	await option('Heute').press('ArrowDown')
	assert.ok(await option('Letzte 7 Tage').evaluate(el => el === document.activeElement))
	await page.keyboard.press('Enter')
	await panel.waitFor({ state: 'hidden' })
	assert.equal(await hasDot(trigger('modified')), true)
	assert.equal(await trigger('elements').getAttribute('aria-label'), 'Enthält')
	await trigger('elements').click()
	await option('Tracker').locator('.target-icon').waitFor()
	const paths = await panel.locator('.sheet-filter-options .button-vue__icon svg path').evaluateAll(nodes => nodes.map(node => node.getAttribute('d')))
	assert.equal(new Set(paths).size, 11)
	await option('Tracker').press('ArrowDown')
	assert.ok(await option('Timer').evaluate(el => el === document.activeElement))
	await page.keyboard.press('ArrowUp')
	await page.keyboard.press('Enter')
	await option('Tracker').locator('.check-icon').waitFor()
	await page.waitForFunction(() => document.querySelectorAll('.sheet-overview tbody tr').length === 1)
	await link.waitFor()
	await page.keyboard.press('Escape')
	await panel.waitFor({ state: 'hidden' })
	await page.waitForFunction(() => document.activeElement?.closest('[data-filter="elements"]'))
	assert.equal(await hasDot(trigger('elements')), true)
	assert.equal(await hasDot(trigger('all')), false)
	await trigger('all').press('Enter')
	await panel.locator('[data-group="tags"]').press('Enter')
	await option('Bergtour').locator('.tag-outline-icon').waitFor()
	await option('Bergtour').click()
	assert.equal(await hasDot(trigger('all')), true)
	await page.keyboard.press('Escape')
	await panel.waitFor({ state: 'hidden' })
	await trigger('all').click()
	await panel.locator('[data-group="colors"]').click()
	const swatch = el => getComputedStyle(el).backgroundColor
	const greenSwatch = await option('Grün').locator('.surface-color-swatch').evaluate(swatch)
	const darkSwatch = await option('Nachtblau').locator('.surface-color-swatch').evaluate(swatch)
	await option('Grün').click()
	await option('Nachtblau').click()
	await page.keyboard.press('Escape')
	await panel.waitFor({ state: 'hidden' })
	assert.notEqual(greenSwatch, darkSwatch)
	assert.equal(await chipIcon('.surface-color-green').evaluate(swatch), greenSwatch)
	assert.equal(await chipIcon('.surface-color-midnight').evaluate(swatch), darkSwatch)
	await chips.getByRole('button', { name: 'Filter Nachtblau entfernen' }).press('Enter')
	assert.equal(await chipIcon('.surface-color-midnight').count(), 0)
	assert.ok(await trigger('all').evaluate(el => el === document.activeElement))
	await trigger('all').press('Enter')
	await panel.getByText('Gesperrt', { exact: true }).waitFor()
	for (const width of [1740, 1440, 620, 390, 1740]) {
		await page.setViewportSize({ width, height: 800 })
		await page.waitForFunction(() => {
			const shortcuts = [...document.querySelectorAll('.sheet-filter-bar [data-filter]:not([data-filter="all"])')]
			const visible = shortcuts.filter(el => el.getClientRects().length).map(el => el.dataset.filter)
			const hidden = ['modified', 'elements', 'tags', 'colors', 'folders'].filter(id => !visible.includes(id))
			const menu = document.querySelector('.sheet-filter-panel[aria-label="Filter"]')
			const items = [...(menu?.querySelectorAll('[data-group]') || [])]
			return menu && items.length === hidden.length && items.every((el, i) => el.dataset.group === hidden[i])
		})
		await panel.waitFor()
		assert.equal(await panel.getByRole('switch').count(), 3, 'Switches at ' + width)
		assert.equal(await panel.locator('hr').count(), 1)
		if (width === 1740) assert.deepEqual(await panel.locator('[data-group]').evaluateAll(items => items.map(el => el.dataset.group)), ['tags', 'colors', 'folders'])
		if (width === 390) {
			assert.ok(await overview.evaluate(el => {
				const chips = el.querySelector('.sheet-filter-chips')
				const head = el.querySelector('thead').getBoundingClientRect()
				return chips.offsetHeight > chips.firstElementChild.offsetHeight
					&& chips.getBoundingClientRect().bottom <= head.top && head.bottom < innerHeight
			}), 'Wrapped filters leave the mobile table header visible')
			await panel.locator('[data-group="elements"]').press('Enter')
			await page.waitForFunction(() => document.activeElement?.matches('.sheet-filter-panel input[type="search"]'))
			await option('Zurück').press('Enter')
			await page.waitForFunction(() => document.activeElement?.matches('[data-group="elements"]'))
		}
	}
	await panel.getByText('Gesperrt', { exact: true }).click()
	await link.waitFor()
	await panel.locator('input:checked').waitFor({ state: 'attached' })
	await page.keyboard.press('Escape')
	await sortButtons.nth(1).click()
	await sortButtons.nth(1).click()
	await checkSort('Ordner', 'descending')
	const selections = await chips.innerText()
	assert.equal(page.url(), overviewUrl)
	await link.click()
	await overview.waitFor({ state: 'hidden' })
	await page.goBack()
	for (const reload of [false, true]) {
		if (reload) await page.reload()
		await link.waitFor()
		assert.equal(await search.inputValue(), prefix)
		assert.equal(await chips.innerText(), selections)
		for (const symbol of ['.calendar-edit-icon', '.target-icon', '.tag-outline-icon', '.lock-outline-icon']) {
			assert.ok(await chipIcon(symbol).isVisible(), symbol + ' remains visible when returning to the overview')
		}
		assert.equal(await chipIcon('.surface-color-green').evaluate(swatch), greenSwatch)
		assert.equal(await names.count(), 1)
		await checkSort('Ordner', 'descending')
	}
	await favorite.click()
	assert.equal(await favorite.getAttribute('aria-pressed'), 'true')
	await overview.getByRole('button', { name: 'Filter zurücksetzen' }).click()
	assert.equal(await favorite.getAttribute('aria-pressed'), 'false')
	await chips.waitFor({ state: 'hidden' })
	assert.equal(await overview.locator('.sheet-filter-bar .sheet-filter-active').count(), 0)
	await page.waitForFunction(() => document.querySelectorAll('.sheet-overview tbody tr').length === 2)
	await trigger('modified').click()
	await option('Benutzerdefinierter Bereich').click()
	const dates = panel.locator('input[type=date]')
	await dates.first().fill('2001-01-01')
	await dates.last().fill('2000-12-31')
	assert.ok(await option('Anwenden').isDisabled())
	await dates.first().fill('2000-01-01')
	await option('Anwenden').click()
	await overview.getByText('Keine passenden Blätter.', { exact: true }).waitFor()
	await favorite.click()
	await sidebarSearch.fill(prefix)
	const menu = overview.getByRole('button', { name: 'Alle Blätter', exact: true })
	const create = overview.getByRole('button', { name: 'Neu', exact: true })
	const reload = page.getByRole('menuitem', { name: 'Inhalt erneut laden', exact: true })
	await create.press('Tab')
	assert.ok(await menu.evaluate(el => document.activeElement === el))
	await menu.press('Enter')
	await reload.waitFor()
	const headerBox = await overview.locator('.sheet-overview-header').boundingBox()
	await page.screenshot({ path: new URL('overview-reload.png', directory).pathname,
		clip: { x: headerBox.x, y: headerBox.y - 6, width: 410, height: 110 }, animations: 'disabled' })
	await page.keyboard.press('Escape')
	await reload.waitFor({ state: 'hidden' })
	await page.waitForFunction(() => document.activeElement?.closest('.sheet-overview-actions [role="heading"]'))
	assert.equal(await search.inputValue(), prefix)
	await menu.press('Space')
	await reload.waitFor()
	await Promise.all([
		page.waitForResponse(response => {
			const url = new URL(response.url())
			return url.pathname.endsWith('/api/sheets') && url.searchParams.has('limit') && !url.searchParams.get('query')
				&& !url.searchParams.get('cursor') && response.ok()
		}),
		reload.press('Enter'),
	])
	await chips.waitFor({ state: 'hidden' })
	assert.equal(await search.inputValue(), '')
	assert.equal(await favorite.getAttribute('aria-pressed'), 'false')
	assert.equal(await sidebarSearch.inputValue(), prefix)
	await checkSort('Ordner', 'descending')
	const sheetItem = page.getByRole('menuitem', { name: 'Neues Blatt', exact: true })
	const folderItem = page.getByRole('menuitem', { name: 'Neuer Ordner', exact: true })
	await create.press('Space')
	await sheetItem.and(page.locator(':focus')).waitFor()
	await page.keyboard.press('ArrowDown')
	await folderItem.and(page.locator(':focus')).waitFor()
	await page.keyboard.press('Enter')
	const folderDialog = page.getByRole('dialog', { name: 'Neuer Ordner' })
	await folderDialog.getByRole('textbox').waitFor()
	await folderDialog.getByRole('combobox').waitFor()
	// NcModal activates its focus trap after the entry transition.
	await folderDialog.locator(':focus').waitFor()
	await page.waitForFunction(dialog => !dialog.closest('.fade-enter-active'), await folderDialog.elementHandle())
	await page.keyboard.press('Escape')
	await folderDialog.waitFor({ state: 'hidden' })
	await checkSort('Ordner', 'descending')
	await create.click()
	await sheetItem.and(page.locator(':focus')).waitFor()
	await page.screenshot({ path: new URL('overview-new.png', directory).pathname,
		clip: { x: headerBox.x, y: headerBox.y - 6, width: 320, height: 148 }, animations: 'disabled' })
	await page.keyboard.press('Enter')
	await page.locator('.rename-field input:focus').first().waitFor()
	assert.equal(new URL(page.url()).searchParams.has('fileId'), false)
	await page.goBack()
	await overview.waitFor()
	assert.equal(await search.inputValue(), '')
	assert.equal(await chips.count(), 0)
	await search.fill(prefix)
	await link.click()
	await overview.waitFor({ state: 'hidden' })
}

async function checkSidebarTitles(page, openFixture, directory) {
	const prefix = 'Liste ' + Date.now().toString(36)
	const longTitle = prefix + ' · Freigabeprüfung mit einem sehr langen Blattnamen für die Darstellung in der Seitenleiste'
	for (const title of [longTitle, prefix]) {
		const sheet = createDocument()
		sheet.title = title
		if (title === longTitle) {
			sheet.color = 'green'
			sheet.settings.formLocked = true
			setContainerText(sheet.containers[0], '6 * 7 #Bergtour\ntracker("Training"; {}; {"unit":"Tage"})')
		} else {
			sheet.color = 'midnight'
			setContainerText(sheet.containers[0], '6 * 7 #Demo\n2 #Reise\n3 #Sport')
		}
		await openFixture(sheet)
	}
	const nav = page.locator('.app-navigation')
	const toggle = nav.locator('.sheet-search-toggle')
	assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
	await toggle.press('Enter')
	await nav.getByRole('searchbox').fill(prefix)
	const rowFor = title => nav.locator('.sheet-navigation-item').filter({ has: page.getByText(title, { exact: true }) })
	const short = rowFor(prefix).locator('.app-navigation-entry__name')
	const row = rowFor(longTitle)
	const long = row.locator('.app-navigation-entry__name')
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		if (width === 390) await page.locator('.app-navigation-toggle[aria-expanded="false"]').click()
		await short.waitFor()
		await long.waitFor()
		await page.mouse.move(0, 0)
		const size = el => {
			const rect = el.getBoundingClientRect()
			return { width: rect.width, height: rect.height, lines: Math.round(rect.height / parseFloat(getComputedStyle(el).lineHeight)) }
		}
		assert.equal((await short.evaluate(size)).lines, 1)
		const before = await long.evaluate(size)
		assert.equal(before.lines, 2)
		assert.ok(await long.evaluate(el => el.scrollHeight > el.clientHeight && getComputedStyle(el).webkitLineClamp === '2'))
		await long.hover()
		const actions = row.locator('.app-navigation-entry__actions button').first()
		await actions.waitFor()
		assert.deepEqual(await long.evaluate(size), before)
		await row.getByRole('link').focus()
		await page.keyboard.press('Tab')
		assert.ok(await actions.evaluate(el => document.activeElement === el))
		await actions.press('Enter')
		await page.getByRole('menuitem', { name: /^(Blatteinstellungen|Sheet settings)$/ }).waitFor()
		await page.keyboard.press('Escape')
	}
	await checkSheetOverview(page, prefix, longTitle, directory)
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.reload()
	await nav.getByRole('searchbox').waitFor()
	assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'Manual open survives reload')
	assert.equal(await nav.getByRole('searchbox').inputValue(), '')
}

export async function auditResponsive(page, openFixture, directory, record) {
	await checkSidebarTitles(page, openFixture, directory)
	record('All sheets', 'Verified row clicks on folder, date, tag and status, separate menu actions, independent searches, keyboard focus, reload, browser Back and Forward, sorting, favorites, combined filters and mobile layout.')
	record('Sidebar sheet titles', 'Checked single and clamped two-line titles, stable hover geometry and keyboard access to the menu at 1440px and 390px.')
	await page.setViewportSize({ width: 1440, height: 900 })
	const sheet = createDocument()
	sheet.title = 'Freigabeprüfung Scrollleisten ' + Date.now()
	const secondArea = createDocument().containers[0]
	secondArea.alias = 'c2'
	secondArea.title = 'Zweiter Bereich'
	sheet.containers.push(secondArea)
	for (const area of sheet.containers) {
		setContainerText(area, Array.from({ length: 100 }, (_, i) => String(i + 1)).join('\n'))
	}
	sheet.layout = presetLayout(sheet.containers.map(area => area.id), 'row')
	await openFixture(sheet)
	const areas = page.locator('.calculation-container')
	const scrollers = areas.locator('.calc-editor > .cm-editor > .cm-scroller')
	const visibility = () => scrollers.evaluateAll(elements => elements.map(el =>
		getComputedStyle(el).scrollbarColor !== 'rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)'))
	await scrollers.nth(1).waitFor()
	assert.ok(await scrollers.evaluateAll(elements => elements.every(el => el.scrollHeight > el.clientHeight)))
	const widths = await scrollers.evaluateAll(elements => elements.map(el => el.clientWidth))
	await areas.first().locator('.cm-line').first().click()
	await page.mouse.move(0, 0)
	assert.deepEqual(await visibility(), [true, false])
	await scrollers.nth(1).hover()
	assert.deepEqual(await visibility(), [true, true])
	await page.mouse.wheel(0, 200)
	await page.waitForFunction(el => el.scrollTop > 0, await scrollers.nth(1).elementHandle())
	await areas.nth(1).locator('.area-heading button:visible').first().focus()
	await page.mouse.move(0, 0)
	assert.deepEqual(await visibility(), [false, true])
	await page.locator('.new-sheet-button').focus()
	assert.deepEqual(await visibility(), [false, false])
	assert.deepEqual(await scrollers.evaluateAll(elements => elements.map(el => el.clientWidth)), widths)
	record('Area scrollbars', 'Checked hover, focus transfer and wheel scrolling in two overflowing areas without width changes.')
	for (const layout of ['empty', 'column', 'tabs']) {
		const fixture = createDocument()
		fixture.title = 'Freigabeprüfung Mobil ' + layout + ' ' + Date.now()
		if (layout !== 'empty') {
			const first = fixture.containers[0]
			setContainerText(first, 'preis = 20\npreis * 2')
			const second = createDocument().containers[0]
			second.alias = 'c2'
			second.title = 'Module'
			const chart = chartSource({ ...emptyChart(), title: 'Preisvergleich', sources: [{ id: first.lineIds[1] }] })
			const habit = writeHabitSource({ title: 'Stunden', entries: [0, 0, 0], options: { mode: 'count', valueType: 'check' } })
			setContainerText(second, ['tabellenkopf("Posten"; "Betrag"; "Tage"; "Monat")', 'tabellenzeile("Preis"; "20 €"; "4"; "Juni")', 'tabellensumme()', chart, habit].join('\n'))
			fixture.containers.push(second)
			fixture.layout = presetLayout([first.id, second.id], layout)
		}
		await openFixture(fixture)
		if (layout !== 'empty') {
			for (const width of [1440, 390]) {
				await page.setViewportSize({ width, height: 900 })
				if (layout === 'tabs') {
					await page.locator('.area-tab-item.is-active-tab:visible .area-tab-label').dblclick()
				} else {
					await page.getByRole('heading', { name: fixture.title, exact: true }).click()
				}
				const file = page.getByRole('textbox', { name: 'Dateiname', exact: true })
				const folder = page.getByRole('combobox', { name: 'Ordner', exact: true })
				const fileBox = await file.boundingBox()
				const folderBox = await folder.boundingBox()
				const filesHeight = await file.evaluate(el => {
					const style = getComputedStyle(el)
					return parseFloat(style.getPropertyValue('--default-clickable-area')) - 2 * parseFloat(style.getPropertyValue('--border-width-input-focused') || '2')
				})
				assert.equal(fileBox.height, filesHeight, 'File name uses the Nextcloud Files input height')
				assert.equal(folderBox.height, filesHeight, 'Folder matches the file name height')
				if (folderBox.x >= fileBox.x + fileBox.width) assert.equal(folderBox.y, fileBox.y, 'Adjacent title fields align')
				assert.equal(await file.evaluate(el => getComputedStyle(el).padding), '2px 6px', 'File name matches Files padding')
				await file.press('Tab')
				assert.ok(await folder.evaluate(el => document.activeElement === el), 'Tab focuses the labeled folder selector')
				const label = page.locator('.sheet-folder-field:visible > span')
				const coveredBy = await label.evaluate(el => {
					const rect = el.getBoundingClientRect()
					return [rect.top + 1, rect.bottom - 1].map(y => document.elementFromPoint(rect.x + rect.width / 2, y))
						.filter(hit => hit !== el).map(hit => hit?.outerHTML.slice(0, 180))
				})
				assert.deepEqual(coveredBy, [], 'Folder label is fully visible at ' + width + 'px in ' + layout + ': ' + coveredBy.join(', '))
				await folder.press('Shift+Tab')
				assert.ok(await file.evaluate(el => document.activeElement === el), 'Shift+Tab returns to the file name')
				await file.press('Escape')
				await file.waitFor({ state: 'hidden' })
			}
		}
		for (const width of [390, 320]) {
			await page.setViewportSize({ width, height: width === 390 ? 844 : 568 })
			for (const theme of ['light', 'dark']) {
				await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
				await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
				await page.evaluate(() => Promise.all(document.getAnimations().filter(animation =>
					animation.effect?.getComputedTiming().endTime <= 1000).map(animation => animation.finished.catch(() => {}))))
				const geometry = await page.evaluate(() => ({
					pageWidth: document.documentElement.scrollWidth,
					areas: [...document.querySelectorAll('.calculation-container')].filter(el => el.checkVisibility())
						.map(el => { const rect = el.getBoundingClientRect(); return { left: rect.left, right: rect.right } }),
				}))
				assert.ok(geometry.pageWidth <= width, layout + ' page overflow at ' + width)
				assert.ok(geometry.areas.length && geometry.areas.every(area => area.left >= -1 && area.right <= width + 1), layout + ' area bounds at ' + width + ': ' + JSON.stringify(geometry))
				await captureWorkspace(page, new URL('editor-' + layout + '-' + width + '-' + theme + '.png', directory).pathname)
			}
			if (layout === 'tabs') {
				const tabs = page.locator('.calculation-container:visible')
				await selectTab(page, 'Module')
				await tabs.locator('.table-widget').first().waitFor()
				assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
				await selectTab(page, fixture.title)
			}
		}
		record('Responsive layout: ' + layout, 'Verified ' + layout + ' area bounds and document width at 320px and 390px, captured both color schemes.')
	}
	await page.emulateMedia({ colorScheme: null, reducedMotion: null })
}
