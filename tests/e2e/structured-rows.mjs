import { waitForSheetSave } from '../presentation-controls.mjs'
import assert from 'node:assert/strict'
import { guardFixtureWrites } from './fixture-guard.mjs'
import { observeMenuOpening } from './menu-frames.mjs'
import { createDocument, setContainerText } from '../../src/document.js'
import { codeSource, readCodeSource } from '../../src/services/code-rows.js'
import { calloutSource, parseCalloutBlock } from '../../src/services/callout-rows.js'
import { writeTocSource, readTocSource } from '../../src/services/toc.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { writeHabitSource, toISODate } from '../../src/services/habit-rows.js'
import { tableSource, readTableSource } from '../../src/services/table-rows.js'

async function checkCodeAppearance(page) {
	const preview = page.locator('.code-preview')
	const appearance = el => {
		const style = node => {
			const { fontFamily, fontSize, fontWeight, fontStyle, lineHeight, color } = getComputedStyle(node)
			return { fontFamily, fontSize, fontWeight, fontStyle, lineHeight, color }
		}
		return {
			base: style(el),
			tokens: [...el.querySelectorAll('.code-token')].map(node => [node.textContent, node.className, style(node)]),
		}
	}
	const displayed = await preview.evaluate(appearance)
	await preview.press('Enter')
	await page.locator('.code-input .cm-content:focus').waitFor()
	const edited = await page.locator('.code-input .cm-line').first().evaluate(appearance)
	assert.ok(edited.tokens.length > 0)
	assert.deepEqual(displayed, edited, 'Code typography and token colors match in both modes')
	await page.keyboard.press('Escape')
	return displayed.tokens
}

async function checkCalloutColors(page, width) {
	const callout = page.locator('.callout-row')
	const palette = callout.locator('.callout-color-btn')
	await callout.locator('.callout-title').click()
	await palette.click()
	const swatches = callout.locator('.callout-color-swatch')
	const sizes = await swatches.evaluateAll(buttons => buttons.map(button => {
		const { width, height } = button.getBoundingClientRect()
		return [width, height]
	}))
	assert.equal(sizes.length, 6)
	assert.ok(sizes.every(([w, h]) => w === h && w >= 24), 'Square color buttons at ' + width + ': ' + JSON.stringify(sizes))
	const chosen = callout.locator(width === 1440 ? '.row-color-orange' : '.row-color-blue')
	if (width === 1440) await chosen.click()
	else await chosen.press('Space')
	await palette.press('Enter')
	assert.equal(await chosen.getAttribute('aria-pressed'), 'true')
	await chosen.locator('svg').waitFor()
	await palette.click()

	const focusRing = el => {
		const css = getComputedStyle(el)
		return [css.outlineColor, css.outlineWidth, css.outlineStyle, css.outlineOffset, css.boxShadow]
	}
	await callout.locator('.callout-text').click()
	const calloutRing = await callout.locator('.callout-text:focus').evaluate(focusRing)
	await page.locator('.code-preview').press('Enter')
	const codeRing = await page.locator('.code-input.cm-focused').evaluate(focusRing)
	assert.deepEqual(calloutRing, codeRing, 'Matching editor focus rings at ' + width)
	await page.keyboard.press('Escape')
}

async function checkTrackerUnit(page, openFixture, unit, valueType, expected) {
	const fixture = createDocument()
	fixture.title = 'Tracker-Einheiten · ' + unit + ' ' + Date.now()
	const today = toISODate(new Date())
	setContainerText(fixture.containers[0], [
		writeHabitSource({ title: 'test', entries: { [today]: 1 }, options: { unit, valueType } }),
		tableSource('row', ['=test']),
		tableSource('footer', ['']),
	].join('\n'))
	await openFixture(fixture)
	const cell = page.locator('.table-row-row textarea')
	await cell.waitFor()
	assert.equal(await cell.inputValue(), '=test')
	assert.equal(await cell.getAttribute('title'), 'Ergebnis: ' + expected)
	assert.equal(await page.locator('.table-row-footer .result-action').innerText(), expected)
	await page.locator('.habit-calendar-btn').press('Enter')
	await page.locator('.month-kpi-val').and(page.getByText(expected, { exact: true })).waitFor()
	await page.getByRole('dialog').getByRole('button', { name: 'Schließen', exact: true }).last().press('Enter')
	return page.url()
}

async function checkCustomTrackerUnit(page, openFixture) {
	const fixture = createDocument()
	fixture.title = 'Eigene Tracker-Einheit · Runde und Runden ' + Date.now()
	setContainerText(fixture.containers[0], [
		writeHabitSource({ title: 'Ausgangspunkt', options: { unit: 'Runden' } }), tableSource('row', ['=test']), tableSource('footer', ['']),
	].join('\n'))
	await openFixture(fixture)
	const trackers = page.locator('.cocalculator-habit-row')
	const open = async button => {
		await button.press('Enter')
		await page.locator('.cocalculator-habit-modal.modal-mask:not(.fade-enter-active)').waitFor()
	}
	// Editing the singular of a pre-existing, single-label unit retains its stored plural.
	await open(trackers.first().locator('.habit-settings-btn'))
	const legacy = page.getByRole('dialog', { name: 'Tracker bearbeiten' })
	assert.equal(await legacy.locator('#habit-unit-plural').inputValue(), 'Runden')
	await legacy.locator('#habit-unit-singular').fill('Runde')
	await legacy.getByRole('button', { name: 'Speichern', exact: true }).press('Enter')
	await legacy.waitFor({ state: 'hidden' })
	await open(trackers.first().locator('.habit-add-btn'))
	const create = page.getByRole('dialog', { name: 'Tracker hinzufügen' })
	await create.locator('.habit-dialog-title input').fill('test')
	await create.locator('#habit-unit-select').click()
	await page.getByRole('listbox').getByTitle('Freie Eingabe', { exact: true }).click()
	const singular = create.getByRole('textbox', { name: 'Einzahl', exact: true })
	const plural = create.getByRole('textbox', { name: 'Mehrzahl (optional)', exact: true })
	await singular.fill('Runde')
	await singular.press('Tab')
	assert.ok(await plural.evaluate(el => el === document.activeElement))
	await plural.fill('Runden')
	await plural.press('Shift+Tab')
	assert.ok(await singular.evaluate(el => el === document.activeElement))
	await create.getByRole('button', { name: 'Hinzufügen', exact: true }).press('Enter')
	await create.waitFor({ state: 'hidden' })
	const tracker = trackers.nth(1)
	const check = async expected => {
		const cell = page.locator('.table-row-row textarea')
		await page.waitForFunction(title => document.querySelector('.table-row-row textarea')?.title === title, 'Ergebnis: ' + expected, { timeout: 8000 }).catch(async cause => {
			throw new Error('Expected ' + expected + ', got ' + await cell.getAttribute('title') + ' with ' + await tracker.locator('.habit-day-check.is-checked').count() + ' recorded days', { cause })
		})
		assert.equal(await page.locator('.table-row-footer .result-action').innerText(), expected)
	}
	await check('0 Runden')
	await tracker.locator('.habit-day-check.is-today').click()
	await check('1 Runde')
	await waitForSheetSave(page)
	await page.reload()
	await check('1 Runde')
	await page.setViewportSize({ width: 390, height: 900 })
	await open(tracker.locator('.habit-settings-btn'))
	const edit = page.getByRole('dialog', { name: 'Tracker bearbeiten' })
	assert.equal(await edit.locator('#habit-unit-singular').inputValue(), 'Runde')
	assert.equal(await edit.locator('#habit-unit-plural').inputValue(), 'Runden')
	await edit.locator('#habit-unit-singular').fill('Proberunde')
	await edit.locator('#habit-unit-plural').press('Escape')
	await edit.waitFor({ state: 'hidden' })
	await check('1 Runde')
	await tracker.locator('.habit-day-check:not(.is-future):not(.is-today):not(.is-checked)').last().press('Enter')
	await check('2 Runden')
	await open(tracker.locator('.habit-settings-btn'))
	await edit.locator('#habit-unit-plural').fill('')
	await edit.getByRole('button', { name: 'Speichern', exact: true }).press('Enter')
	await edit.waitFor({ state: 'hidden' })
	await check('2 Runde')
	await open(tracker.locator('.habit-settings-btn'))
	await edit.locator('#habit-unit-plural').fill('Runden')
	await edit.getByRole('button', { name: 'Speichern', exact: true }).press('Enter')
	await edit.waitFor({ state: 'hidden' })
	await check('2 Runden')
	await waitForSheetSave(page)
	await page.setViewportSize({ width: 1440, height: 900 })
	return page.url()
}

async function checkQuoteAppearance(page, openFixture) {
	const fixture = createDocument()
	fixture.title = 'Zitate und Info-Boxen ' + Date.now()
	setContainerText(fixture.containers[0], [
		calloutSource({ title: 'Hinweis', text: 'Das Protokoll liegt im Projektordner.' }),
		calloutSource({ type: 'quote', color: 'gray', title: 'Aus dem Protokoll', text: 'Die Anreise ist im Budget enthalten.' }),
		'',
		'> Der erste Entwurf ist fertig.',
		'> Die Rückmeldung folgt am Montag.',
	].join('\n'))
	await openFixture(fixture)
	const quotes = page.locator('.callout-row.is-quote')
	const info = page.locator('.callout-row:not(.is-quote)')
	const appearance = el => {
		const css = getComputedStyle(el)
		return [css.backgroundColor, css.borderInlineStartWidth, css.borderInlineStartColor]
	}
	await quotes.nth(1).waitFor()
	assert.equal(await info.count(), 1)
	assert.notEqual((await info.evaluate(appearance))[0], 'rgba(0, 0, 0, 0)')
	for (const quote of await quotes.all()) {
		assert.deepEqual((await quote.evaluate(appearance)).slice(0, 2), ['rgba(0, 0, 0, 0)', '2px'])
	}
	assert.equal(await quotes.nth(1).locator('textarea').inputValue(), 'Der erste Entwurf ist fertig.\nDie Rückmeldung folgt am Montag.')
	const quote = quotes.first()
	const initial = await quote.evaluate(appearance)
	await quote.locator('.callout-title').click()
	await quote.locator('.callout-color-btn').press('Enter')
	await quote.locator('.callout-color-swatch.row-color-orange').press('Space')
	await page.locator('.is-quote.row-color-orange').waitFor()
	await waitForSheetSave(page)
	await page.reload()
	await quote.waitFor()
	const changed = await quote.evaluate(appearance)
	assert.equal(changed[0], initial[0])
	assert.notEqual(changed[2], initial[2])
	return page.url()
}

async function checkTouchLinkIcons(page, sheetUrl, fixturePath, url) {
	const desktop = page.context()
	const mobile = await desktop.browser().newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
	try {
		const phone = await guardFixtureWrites(mobile, new Set([fixturePath]))()
		await mobile.addCookies(await desktop.cookies(new URL(sheetUrl).origin))
		await mobile.route(url, route => route.fulfill({ contentType: 'text/plain', body: 'Linkziel' }))
		await phone.goto(sheetUrl)
		const icons = phone.getByRole('link', { name: 'Link öffnen: ' + url, exact: true })
		await icons.nth(2).waitFor()
		assert.equal(await icons.count(), 3)
		const linkText = phone.locator('.cm-content [data-note-href]').first()
		await linkText.tap()
		await phone.keyboard.type('x')
		await phone.waitForFunction(expected => document.querySelector('.cm-line [data-note-href]')?.dataset.noteHref !== expected, url)
		await phone.keyboard.press('Backspace')
		await icons.nth(2).waitFor()
		assert.equal(mobile.pages().length, 1)
		await phone.keyboard.press('Tab')
		assert.ok(await icons.first().evaluate(el => el === document.activeElement))
		await phone.keyboard.press('Tab')
		assert.ok(await icons.nth(1).evaluate(el => el === document.activeElement))
		await phone.keyboard.press('Shift+Tab')
		assert.ok(await icons.first().evaluate(el => el === document.activeElement))
		for (const [index, icon] of (await icons.all()).entries()) {
			const box = await icon.boundingBox()
			assert.ok(box.width >= 44 && box.height >= 44)
			const [tab] = await Promise.all([mobile.waitForEvent('page', { timeout: 5000 }), index === 2 ? icon.press('Enter') : icon.tap()])
			try {
				await tab.waitForURL(url)
				assert.equal(await tab.evaluate(() => window.opener), null)
			} finally { await tab.close() }
		}
	} finally { await mobile.close() }
}

async function checkSheetLinks(page, openFixture, dav) {
	const context = page.context()
	const url = 'https://apps.nextcloud.com/'
	const fixture = createDocument()
	fixture.title = 'Links im Blatt ' + Date.now()
	setContainerText(fixture.containers[0], ['Ein Link ' + url + ' im Text', 'Auch [zum Beispiel](' + url + ') im Text', 'Mehr im App Store'].join('\n'),
		['url', 'markdown', 'formatted'], {}, { formatted: [
			{ id: 'label-start', from: 8, to: 11, type: 'format', bold: true, href: url },
			{ id: 'label-end', from: 11, to: 17, type: 'format', href: url },
		] })
	await openFixture(fixture)
	const sheetUrl = page.url()
	const links = page.locator('.cm-content [data-note-href]')
	await links.first().waitFor()
	const icons = page.getByRole('link', { name: 'Link öffnen: ' + url, exact: true })
	assert.equal(await icons.count(), 3)
	const shortcut = await page.evaluate(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? 'Meta' : 'Control')
	await context.route(url, route => route.fulfill({ contentType: 'text/plain', body: 'Linkziel' }))
	const open = async action => {
		const [tab] = await Promise.all([context.waitForEvent('page', { timeout: 5000 }), action()])
		try {
			await tab.waitForURL(url)
			assert.equal(await tab.evaluate(() => window.opener), null)
		} finally { await tab.close() }
	}
	try {
		const count = context.pages().length
		await links.first().click()
		await page.keyboard.type('x')
		await page.waitForFunction(href => !document.querySelector(`.cm-line:first-child [data-note-href="${href}"]`), url)
		await page.keyboard.press('Backspace')
		await links.first().and(page.locator('[data-note-href="' + url + '"]')).waitFor()
		assert.equal(context.pages().length, count)
		await open(() => page.keyboard.press(shortcut + '+Enter'))
		await open(() => links.first().click({ modifiers: [shortcut] }))
		await open(() => links.nth(1).click({ modifiers: [shortcut] }))
		for (const icon of await icons.all()) await open(() => icon.click())
		await checkTouchLinkIcons(page, sheetUrl, decodeURIComponent(new URL(dav(fixture.title)).pathname), url)
		fixture.title = 'Links im gesperrten Blatt ' + Date.now()
		fixture.settings.formLocked = true
		await openFixture(fixture)
		await open(() => page.locator('a[data-note-href]').first().click())
		assert.equal(await icons.count(), 0)
	} finally { await context.unroute(url) }
	return sheetUrl
}

const tableLinkUrls = ['https://apps.nextcloud.com/', 'https://nextcloud.com/']
const tableLinkSource = 'Apps ' + tableLinkUrls[0] + ' und [Nextcloud](' + tableLinkUrls[1] + ')'

function tableLinksFixture(title, locked = false) {
	const fixture = createDocument()
	fixture.title = title + ' ' + Date.now()
	fixture.settings.formLocked = locked
	setContainerText(fixture.containers[0], [
		tableSource('header', ['[Apps](' + tableLinkUrls[0] + ')', 'Anzahl']),
		tableSource('row', [tableLinkSource, '16']),
		'tabellensumme()',
	].join('\n'))
	return fixture
}

async function checkTableLinkInteraction(browserPage, touch, readOnly) {
	const urls = tableLinkUrls
	const source = tableLinkSource
	const context = browserPage.context()
	const fulfill = route => route.fulfill({ contentType: 'text/plain', body: 'Linkziel' })
	for (const url of urls) await context.route(url, fulfill)
	try {
		const open = async (icon, url, keyboard = false) => {
			const [tab] = await Promise.all([context.waitForEvent('page', { timeout: 5000 }),
				keyboard ? browserPage.keyboard.press('Enter') : touch ? icon.tap() : icon.click()])
			try {
				await tab.waitForURL(url)
				assert.equal(await tab.evaluate(() => window.opener), null)
			} finally { await tab.close() }
		}
		const body = browserPage.locator('.table-row-row .table-cell').first()
		const field = body.locator('textarea')
		const icons = body.getByRole('link')
		await icons.nth(1).waitFor()
		const checkReadOnlyLinks = async () => {
			const plain = body.getByRole('link', { name: urls[0], exact: true })
			const named = body.getByRole('link', { name: 'Nextcloud', exact: true })
			const header = browserPage.locator('.table-row-header').getByRole('link', { name: 'Apps', exact: true })
			assert.equal(await body.locator('.cm-note-link-open, textarea').count(), 0)
			assert.equal(await icons.count(), 2)
			await open(header, urls[0])
			await open(plain, urls[0])
			await open(named, urls[1])
			await plain.focus()
			await browserPage.keyboard.press('Tab')
			assert.ok(await named.evaluate(el => el === document.activeElement))
			await browserPage.keyboard.press('Shift+Tab')
			assert.ok(await plain.evaluate(el => el === document.activeElement))
			await open(plain, urls[0], true)
			await plain.press('ArrowUp')
			assert.ok(await header.evaluate(el => el === document.activeElement))
		}
		if (readOnly) {
			await checkReadOnlyLinks()
			return
		}
		const activate = control => touch ? control.tap() : control.click()
		const documentBeforeToggle = await browserPage.evaluateHandle(() => document)
		await activate(browserPage.locator('.area-heading-title h1'))
		await activate(browserPage.getByRole('button', { name: 'Blatt sperren', exact: true }))
		await body.getByRole('link', { name: 'Nextcloud', exact: true }).waitFor()
		await checkReadOnlyLinks()
		await activate(browserPage.getByRole('button', { name: 'Blatt entsperren', exact: true }))
		await body.getByRole('link', { name: 'Link öffnen: ' + urls[1], exact: true }).waitFor()
		assert.ok(await browserPage.evaluate(before => document === before, documentBeforeToggle))
		await documentBeforeToggle.dispose()
		const label = body.locator('.table-link-text').last()
		const count = context.pages().length
		await activate(label)
		await browserPage.waitForFunction(el => el === document.activeElement, await field.elementHandle(), { timeout: 2000 })
		const offset = await field.evaluate(el => el.selectionStart)
		assert.ok(offset >= source.indexOf('Nextcloud') && offset <= source.indexOf(']('), JSON.stringify({ offset, source, touch }))
		await browserPage.keyboard.type('x')
		assert.equal(await field.inputValue(), source.slice(0, offset) + 'x' + source.slice(offset))
		await browserPage.keyboard.press('Backspace')
		assert.equal(await field.inputValue(), source)
		assert.equal(context.pages().length, count)
		await open(icons.last(), urls[1])
		await field.press('Tab')
		assert.ok(await icons.first().evaluate(el => el === document.activeElement))
		await browserPage.keyboard.press('Tab')
		assert.ok(await icons.last().evaluate(el => el === document.activeElement))
		await browserPage.keyboard.press('Shift+Tab')
		await open(icons.first(), urls[0], true)
		await open(icons.last(), urls[1])
		await open(browserPage.locator('.table-row-header').getByRole('link'), urls[0])
		assert.equal(await field.inputValue(), source)
		assert.equal(await body.getByRole('link').count(), 2)
		if (!touch) {
			await field.fill('https://nextcloud.com/changed')
			await body.locator('a[href="https://nextcloud.com/changed"]').waitFor()
			assert.equal(await icons.count(), 1)
			await field.fill('Nur Text')
			await icons.first().waitFor({ state: 'detached' })
			await field.fill(source)
			await icons.nth(1).waitFor()
		}
		assert.equal(await browserPage.locator('.table-row-footer .result-action').textContent().then(s => s.trim()), '16')
	} finally { for (const url of urls) await context.unroute(url, fulfill) }
}

async function checkTableLinks(page, openFixture, dav, locked = false) {
	const fixture = tableLinksFixture(locked ? 'Tabellenlinks im gesperrten Blatt' : 'Links in Tabellenzellen', locked)
	await openFixture(fixture)
	const sheetUrl = page.url()
	await checkTableLinkInteraction(page, false, locked)
	if (!locked) await waitForSheetSave(page)
	const mobile = await page.context().browser().newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
	try {
		const phone = await guardFixtureWrites(mobile, new Set([decodeURIComponent(new URL(dav(fixture.title)).pathname)]))()
		await mobile.addCookies(await page.context().cookies(new URL(sheetUrl).origin))
		await phone.goto(sheetUrl)
		await checkTableLinkInteraction(phone, true, locked)
		if (!locked) await waitForSheetSave(phone)
	} finally { await mobile.close() }
	return sheetUrl
}

export async function auditReadOnlyTableShare({ page, context, browser, recipient, signIn, openFixture, dav, folder, token, origin, record }) {
	const fixture = tableLinksFixture('Tabellenlinks mit Lesefreigabe')
	const id = await openFixture(fixture)
	const sheetUrl = page.url()
	const file = dav(fixture.title)
	const original = await (await context.request.get(file)).text()
	assert.equal(JSON.parse(original).settings.formLocked, false)
	await page.locator('.table-row-row .table-cell-input:not([readonly])').first().waitFor()

	const shares = origin + '/ocs/v2.php/apps/files_sharing/api/v1/shares'
	const headers = { requesttoken: token, 'OCS-APIRequest': 'true' }
	const response = await context.request.post(shares + '?format=json', { headers,
		form: { path: folder + '/' + fixture.title + '.cocalc', shareType: '0', shareWith: recipient, permissions: '1' } })
	const share = (await response.json()).ocs
	assert.ok(response.ok() && [100, 200].includes(share.meta.statuscode))
	assert.match(String(share.data.id), /^[1-9]\d*$/)
	try {
		assert.equal(String(share.data.file_source), id)
		assert.equal(Number(share.data.permissions), 1)
		const listing = await context.request.get(origin + '/index.php/apps/cocalculator/api/sheets', { headers, params: { query: fixture.title } })
		assert.ok(listing.ok())
		assert.equal((await listing.json()).sheets.find(sheet => sheet.fileId === id)?.sharedByMe, true, 'Owner can filter outgoing shares')
		for (const touch of [false, true]) {
			const peer = await browser.newContext(touch ? { isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } } : {})
			try {
				const reader = await guardFixtureWrites(peer, new Set())()
				await signIn(reader, recipient, '/index.php/apps/cocalculator/')
				const readerHeaders = { requesttoken: await reader.evaluate(() => document.head.dataset.requesttoken), 'OCS-APIRequest': 'true' }
				const pending = (await (await peer.request.get(shares + '/pending?format=json', { headers: readerHeaders })).json()).ocs
				assert.ok([100, 200].includes(pending.meta.statuscode))
				if (pending.data.some(item => String(item.id) === String(share.data.id) && String(item.file_source) === id)) {
					const accepted = await peer.request.post(shares + '/pending/' + share.data.id + '?format=json', { headers: readerHeaders })
					assert.ok(accepted.ok() && [100, 200].includes((await accepted.json()).ocs.meta.statuscode))
				}
				const info = await peer.request.get(origin + '/index.php/apps/cocalculator/api/sheets/' + id, { headers: readerHeaders })
				assert.ok(info.ok())
				const metadata = await info.json()
				assert.equal(metadata.fileId, id)
				assert.equal(metadata.writable, false)
				assert.equal(metadata.shared, true, 'Recipient sees the incoming share')
				await reader.goto(sheetUrl)
				await reader.locator('.cm-content[contenteditable="false"]').first().waitFor()
				await checkTableLinkInteraction(reader, touch, true)
			} finally { await peer.close() }
		}
		assert.equal(await (await context.request.get(file)).text(), original)
		record('Tabellenlinks mit Lesefreigabe', 'The read-only recipient opened plain and named cell links and a heading link by click, touch and keyboard. Owner sheet bytes were unchanged. ' + sheetUrl)
	} finally {
		const revoked = await context.request.delete(shares + '/' + share.data.id + '?format=json', { headers })
		assert.ok(revoked.ok() && [100, 200].includes((await revoked.json()).ocs.meta.statuscode))
	}
}

async function checkTableFields(page, openFixture) {
	const fixture = createDocument()
	fixture.title = 'Tabellenfelder ' + Date.now()
	setContainerText(fixture.containers[0], 'tracker("test"; {}; {"unit":"Tage"})\n')
	await openFixture(fixture)
	await page.locator('.cm-content .cm-line').last().click()
	await page.keyboard.type('/')
	const menu = page.locator('.cocalculator-slash-line-menu')
	await menu.locator('.line-menu-search-input').fill('Ganze Tabelle')
	await menu.getByRole('option').filter({ has: page.getByText('Ganze Tabelle', { exact: true }) }).click()

	const headers = page.locator('.table-row-header textarea')
	const cells = page.locator('.table-row-row textarea')
	const totals = page.locator('.table-row-footer .result-action')
	await cells.first().waitFor()
	assert.equal(await headers.count(), 3)
	assert.deepEqual(await cells.evaluateAll(items => items.map(el => el.value)), ['', '', ''])
	assert.equal(await totals.count(), 0)
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		for (const [field, label] of [[headers.first(), 'Spaltenüberschrift'], [cells.first(), 'Zelleninhalt']]) {
			// Inserting the table focuses its first heading. Measure hover separately from editing.
			await field.evaluate(input => input.blur())
			await field.hover()
			const spacing = await field.evaluate(input => {
				const box = input.getBoundingClientRect()
				const row = input.closest('.table-row').getBoundingClientRect()
				const style = getComputedStyle(input)
				return { above: box.top - row.top, below: row.bottom - box.bottom, top: style.paddingTop, bottom: style.paddingBottom }
			})
			assert.ok(Math.abs(spacing.above - spacing.below) <= 1, JSON.stringify(spacing))
			assert.equal(spacing.top, spacing.bottom)
			await field.click()
			await page.waitForFunction(expected => {
				const input = document.activeElement
				const label = input.labels?.[0]
				if (label?.textContent !== expected) return false
				const style = getComputedStyle(input)
				return style.boxShadow.includes(style.color) && getComputedStyle(label).opacity === '1'
					&& label.getBoundingClientRect().top >= input.closest('.table-row').getBoundingClientRect().top
			}, label)
		}
	}
	await page.setViewportSize({ width: 1440, height: 900 })
	await cells.first().fill('Zeile')
	await cells.first().press('End')
	await cells.first().press('Shift+Enter')
	await page.keyboard.type('zwei')
	assert.equal(await cells.first().inputValue(), 'Zeile\nzwei')
	await cells.first().press('Tab')
	assert.ok(await cells.nth(1).evaluate(el => el === document.activeElement))
	await cells.nth(0).fill('test')
	await cells.nth(1).focus()
	const bodyLine = await cells.nth(1).evaluate(input => [...input.closest('.cm-content').querySelectorAll(':scope > .cm-line')].indexOf(input.closest('.cm-line')) + 1)
	const gutter = page.locator('.line-number-action').filter({ hasText: new RegExp('^' + bodyLine + '$') })
	await gutter.press('Enter')
	const rowMenu = page.locator('.cocalculator-line-menu:visible')
	await rowMenu.locator('.line-menu-search-input').fill('test')
	await rowMenu.getByRole('option').filter({ has: page.getByText('test', { exact: true }) }).click()
	await rowMenu.waitFor({ state: 'hidden' })
	assert.equal(await cells.nth(1).inputValue(), '=test')
	await cells.nth(2).click()
	await cells.nth(2).pressSequentially('16')
	assert.equal(await cells.nth(2).inputValue(), '16')
	await cells.nth(2).press('Tab')
	const checkTotals = (days = '0 Tage') => page.waitForFunction(expected => {
		const footer = [...document.querySelectorAll('.table-row-footer .table-cell')]
		const total = index => footer[index]?.querySelector('.result-action')?.textContent.trim()
		return footer.length === 3 && !total(0) && total(1) === expected && total(2) === '16'
	}, days, { timeout: 5000 }).catch(async error => {
		throw new Error('Unexpected footer: ' + JSON.stringify(await page.locator('.table-row-footer .table-cell').allTextContents()) + ' for ' + JSON.stringify(await cells.evaluateAll(items => items.map(el => el.value))), { cause: error })
	})
	await checkTotals()
	assert.equal(await cells.first().getAttribute('title'), null)
	await cells.nth(1).fill('=8+8')
	await page.waitForFunction(() => document.querySelectorAll('.table-row-footer .result-action')[0]?.textContent.trim() === '16')
	await cells.nth(1).fill('=test')
	await checkTotals()
	await page.locator('.habit-day-check.is-today').click()
	await checkTotals('1 Tag')
	assert.equal(await cells.nth(1).getAttribute('title'), 'Ergebnis: 1 Tag')
	await page.locator('.habit-calendar-btn').press('Enter')
	await page.locator('.month-kpi-val').filter({ hasText: /^1 Tag$/ }).waitFor()
	await page.getByRole('dialog').getByRole('button', { name: 'Schließen', exact: true }).last().press('Enter')
	await page.locator('.month-kpi-val').first().waitFor({ state: 'hidden' })
	await page.locator('.habit-day-check:not(.is-future):not(.is-today):not(.is-checked)').last().click()
	await checkTotals('2 Tage')
	await waitForSheetSave(page)
	await page.reload()
	await cells.first().waitFor()
	assert.deepEqual(await cells.evaluateAll(items => items.map(el => el.value)), ['test', '=test', '16'])
	await checkTotals('2 Tage')
	return page.url()
}

async function checkElementHeaders(page) {
	const callout = page.locator('.callout-row')
	const fold = callout.locator('.callout-fold-btn')
	const body = callout.locator('.callout-body')
	const code = page.locator('.code-row')
	for (const width of [1440, 390]) {
		await page.setViewportSize({ width, height: 900 })
		await checkCalloutColors(page, width)
		for (const [header, field, firstAction, lastAction] of [
			['.callout-header', '.callout-title', '.callout-color-btn', '.callout-fold-btn'],
			['.code-toolbar', '.code-language', '.code-add-btn', '.code-copy'],
		]) {
			await page.locator(field).focus()
			const bounds = await page.locator(header).evaluate((el, selectors) => {
				const [field, first, last] = selectors.map(selector => el.querySelector(selector).getBoundingClientRect())
				const box = el.getBoundingClientRect()
				return {
					trailingInset: box.right - last.right,
					actionGap: first.left - field.right,
					onNextLine: first.top >= field.bottom,
					startInset: first.left - box.left,
				}
			}, [field, firstAction, lastAction])
			assert.ok(Math.abs(bounds.trailingInset) <= 1, header + ' trailing control at ' + width)
			assert.ok(bounds.onNextLine ? width === 390 && Math.abs(bounds.startInset) <= 1 : bounds.actionGap >= 0 && bounds.actionGap <= 8,
				header + ' editing actions at ' + width + ': ' + JSON.stringify(bounds))
			await page.keyboard.press('Tab')
			assert.ok(await page.locator(firstAction).evaluate(el => el === document.activeElement))
		}
		await callout.locator('.callout-title').click()
		await body.waitFor()
		await callout.locator('.callout-text').click()
		await body.waitFor()
		if (width === 1440) {
			const header = callout.locator('.callout-header')
			const box = await header.boundingBox()
			await header.click({ position: { x: box.width - 45, y: box.height / 2 } })
			await body.waitFor()
		}
		await fold.click()
		await body.waitFor({ state: 'hidden' })
		await callout.locator('.callout-title').click()
		assert.equal(await fold.getAttribute('aria-expanded'), 'false')
		await fold.press('Enter')
		await body.waitFor()
		await fold.press('Space')
		await body.waitFor({ state: 'hidden' })
		await fold.click()
		await body.waitFor()
		await code.locator('.code-copy').waitFor()
	}
	await page.setViewportSize({ width: 1440, height: 900 })
}

async function checkContentsAndListValue(page, openFixture) {
	const fixture = createDocument()
	fixture.title = 'Inhaltsverzeichnis und Aufzählung ' + Date.now()
	setContainerText(fixture.containers[0], [writeTocSource({}), '# Reiseplanung', '## Anreise', '### Zugverbindungen', '# Reisekosten', 'tracker("test")', '* test', ''].join('\n'))
	await openFixture(fixture)
	const items = page.locator('.toc-list .toc-item')
	await items.nth(1).waitFor()
	for (const width of [390, 1440]) {
		await page.setViewportSize({ width, height: 900 })
		assert.deepEqual(await items.allInnerTexts(), ['Reiseplanung', 'Anreise', 'Zugverbindungen', 'Reisekosten'])
		assert.equal(await items.locator('.toc-item-line:visible').count(), 0)
		assert.equal(await items.nth(1).getAttribute('aria-label'), 'Zu Abschnitt Anreise (Zeile 3) springen')
		const layout = await page.locator('.cocalculator-toc-card').evaluate(card => {
			const midpoint = el => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2
			const title = card.querySelector('.toc-title')
			const style = getComputedStyle(title)
			return {
				headerIcon: midpoint(card.querySelector('.toc-icon-btn svg')),
				headerText: title.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
				rows: [...card.querySelectorAll('.toc-item')].map(button => {
					const marker = button.querySelector('.toc-item-marker')
					const shape = getComputedStyle(marker)
					return { marker: midpoint(marker), text: button.querySelector('.toc-item-title').getBoundingClientRect().left,
						filled: shape.backgroundColor === shape.color, round: shape.borderRadius === '50%' }
				}),
			}
		})
		for (const [index, depth] of [0, 1, 2, 0].entries()) {
			const row = layout.rows[index]
			const markerOffset = depth === 0 ? 1 : 16 * depth
			assert.ok(Math.abs(row.marker - layout.headerIcon - markerOffset) < 0.5, 'Icon alignment at ' + width + ': ' + JSON.stringify(layout))
			assert.ok(Math.abs(row.text - layout.headerText - 16 * depth) <= 1, 'Caption alignment at ' + width + ': ' + JSON.stringify(layout))
			assert.equal(row.filled, depth !== 1)
			assert.equal(row.round, depth < 2)
		}
	}
	await items.first().press('ArrowDown')
	assert.ok(await items.nth(1).evaluate(el => el === document.activeElement))
	await items.nth(1).press('ArrowUp')
	assert.ok(await items.first().evaluate(el => el === document.activeElement))
	assert.equal(await items.locator('.toc-item-line:visible').count(), 0)
	await items.first().hover()
	assert.deepEqual(await items.locator('.toc-item-line:visible').allInnerTexts(), ['Zeile 2'])
	assert.ok(await items.first().evaluate(button => {
		const hint = button.querySelector('.toc-item-line').getBoundingClientRect()
		return Math.abs(button.getBoundingClientRect().right - hint.right - parseFloat(getComputedStyle(button).paddingRight)) < 1
	}))
	await page.waitForFunction(() => {
		const button = document.querySelector('.toc-item:hover')
		if (!button) return false
		const sample = document.createElement('span')
		sample.style.backgroundColor = 'var(--color-background-hover)'
		button.append(sample)
		const matches = getComputedStyle(button).backgroundColor === getComputedStyle(sample).backgroundColor
		sample.remove()
		return matches
	})
	await page.locator('.calc-editor .cm-content > .cm-line').last().click()
	assert.equal(await items.locator('.toc-item-line:visible').count(), 0)
	await page.keyboard.type('- test')
	await items.first().press('Enter')
	const bulletValues = page.locator('.cm-line.line-note-list:has(.cm-note-bullet) .line-reference-value')
	await bulletValues.nth(1).waitFor()
	assert.deepEqual(await bulletValues.allTextContents(), ['0 Tage', '0 Tage'])
	await page.locator('.habit-day-check.is-today').click()
	await page.waitForFunction(() => [...document.querySelectorAll('.line-note-list .variable-reference')].filter(el => el.textContent === '1 Tag').length === 2)
	await waitForSheetSave(page)
	await page.reload()
	await bulletValues.nth(1).waitFor()
	assert.deepEqual(await bulletValues.allTextContents(), ['1 Tag', '1 Tag'])
	return page.url()
}

async function checkListCaret(page, openFixture) {
	const fixture = createDocument()
	fixture.title = 'Eingabeposition in Listen ' + Date.now()
	setContainerText(fixture.containers[0], 'Listen\n')
	await openFixture(fixture)
	const editor = page.locator('.calc-editor .cm-content').first()
	await editor.locator('.cm-line').last().click()
	for (const label of ['Checkliste', 'Aufzählung (Punkte)', 'Nummerierte Liste']) {
		await page.keyboard.type('/')
		const menu = page.locator('.cocalculator-slash-line-menu')
		await menu.locator('.line-menu-search-input').fill(label)
		await menu.getByRole('option').filter({ has: page.getByText(label, { exact: true }) }).first().click()
		for (const entry of ['Erster', 'Zweiter']) {
			// Compare what is painted before typing with the first glyph of the new entry.
			await editor.locator('.cm-line.line-note-list').last().waitFor()
			const caret = await page.locator('.calc-editor .cm-focused .cm-cursor-primary').first().evaluate(async el => {
				await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
				const { left, top, bottom } = el.getBoundingClientRect()
				return { left, top, bottom }
			})
			await page.keyboard.type(entry)
			const typedLine = editor.locator('.line-note-list').filter({ hasText: entry }).last()
			const glyph = await typedLine.evaluate((el, text) => {
				const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
				while (walker.nextNode()) {
					const node = walker.currentNode, start = node.nodeValue.indexOf(text)
					if (start < 0) continue
					const range = document.createRange()
					range.setStart(node, start)
					range.setEnd(node, start + 1)
					const { left, top, bottom } = range.getBoundingClientRect()
					return { left, top, bottom }
				}
			}, entry)
			assert.ok(glyph && Math.abs(caret.left - glyph.left) <= 1 && caret.bottom > glyph.top && caret.top < glyph.bottom,
				label + ' ' + entry + ' ' + JSON.stringify({ caret, glyph }))
			await page.keyboard.press('Enter')
		}
		await page.keyboard.press('Enter')
	}
	await waitForSheetSave(page)
	return page.url()
}

export async function auditStructuredRows({ page, context, openFixture, dav, waitForTitle, record }) {
	const caretUrl = await checkListCaret(page, openFixture)
	record('Cursor bei leeren Listeneinträgen', 'Compared the painted caret with the first typed character after slash-menu insertion and Enter for checklists, bullet points and numbered lists. ' + caretUrl)
	const quoteUrl = await checkQuoteAppearance(page, openFixture)
	record('Zitate und Info-Boxen', 'Verified single-line and multiline quotations next to a filled callout. The quote retained its transparent background after changing the rule color and reloading. ' + quoteUrl)
	const linkUrl = await checkSheetLinks(page, openFixture, dav)
	record('Links im Blatt', 'Verified single-tap link icons, a tappable editable label and keyboard activation on a 390px touchscreen. Clicked the icons for a plain URL, a Markdown link and a formatted link on desktop, and checked shortcuts and read-only links. ' + linkUrl)

	const tableLinkUrl = await checkTableLinks(page, openFixture, dav)
	record('Sperrwechsel bei Tabellenlinks', 'Locked and unlocked the open sheet on desktop and touch. Opened the locked link text, then edited the unlocked cell and opened its link icon, all in the same document. ' + tableLinkUrl)
	const lockedTableUrl = await checkTableLinks(page, openFixture, dav, true)
	record('Tabellenlinks im gesperrten Blatt', 'Opened plain and named links directly from their text in table cells and headings using desktop clicks, touch and Enter. ' + lockedTableUrl)
	const listUrl = await checkContentsAndListValue(page, openFixture)
	record('Inhaltsverzeichnis und Aufzählung', 'Verified aligned bullets and captions, nesting at desktop and mobile widths and keyboard focus, destination lines on hover and in accessible names, and a typed hyphen bullet alongside a star bullet before and after a tracker check-in and reload. ' + listUrl)
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Strukturzeilen ' + Date.now()
	const sample = 'const price = "EUR" + 3 // total'
	const lines = [writeTocSource({ title: 'Übersicht' }), '# Kosten',
		calloutSource({ title: 'Hinweis', text: 'Erster Entwurf' }), codeSource('plain', sample),
		tableSource('header', ['Posten', 'Betrag']), tableSource('row', ['Reise', '4']), 'tabellensumme()']
	setContainerText(fixture.containers[0], lines.join('\n'))
	const id = await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	await checkElementHeaders(page)
	await page.locator('.toc-title').fill('Reiseplanung')
	await page.locator('.callout-text').fill('Belege beilegen')
	const standard = await checkCodeAppearance(page)
	await page.locator('.code-language').selectOption('js')
	const javascript = await checkCodeAppearance(page)
	assert.notDeepEqual(standard, javascript, 'Changing the code type changes its syntax highlighting')
	// Exercise the real copy action without writing to the desktop clipboard.
	await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
		configurable: true, value: { writeText: async text => { window.ccCopiedCode = text } },
	}))
	try {
		await page.locator('.code-copy').press('Enter')
		assert.equal(await page.evaluate(() => window.ccCopiedCode), sample)
	} finally { await page.evaluate(() => { delete navigator.clipboard; delete window.ccCopiedCode }) }
	const amount = page.locator('.table-cell-input').nth(3)
	const write = page.waitForResponse(r => r.url() === fileUrl && r.request().method() === 'PUT' && r.ok()
		&& r.request().postData()?.includes('=25 * 2'))
	await amount.fill('=25 * 2')
	await amount.press('Tab')
	await write
	const saved = (await (await context.request.get(fileUrl)).json()).containers[0]
	const source = saved.text.split('\n')
	assert.equal(readTocSource(source[0]).title, 'Reiseplanung')
	assert.equal(parseCalloutBlock(source, 2).text, 'Belege beilegen')
	const codeLine = source.find(line => readCodeSource(line))
	assert.equal(readCodeSource(codeLine).language, 'js')
	assert.equal(readCodeSource(codeLine).text, sample)
	assert.ok(source.some(line => readTableSource(line)?.cells.includes('=25 * 2')))
	await page.reload()
	await waitForTitle(page, fixture.title)
	assert.equal(new URL(page.url()).searchParams.get('fileId'), id)
	assert.equal(await page.locator('.toc-title').inputValue(), 'Reiseplanung')
	assert.equal(await page.locator('.callout-text').inputValue(), 'Belege beilegen')
	assert.equal(await page.locator('.code-language').inputValue(), 'js')
	assert.equal(await amount.inputValue(), '=25 * 2')
	await page.locator('.toc-item-title').filter({ hasText: 'Kosten' }).click()
	record('Structured rows', 'Edited the contents title, callout text, code language and table expression. The copy action returned the original code. Source and widgets agreed after reload and the contents entry remained clickable.')
	const table = page.locator('.table-line')
	const body = table.nth(1)
	await body.locator('.table-cell-input').first().focus()
	await body.locator('.table-add-row').press('Enter')
	await table.nth(3).waitFor()
	const added = table.nth(2)
	await added.locator('.table-cell-input').first().focus()
	await added.locator('.table-cell-input').first().evaluate(element => {
		const clipboard = new DataTransfer()
		clipboard.setData('text/plain', 'Taxi\t18')
		element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }))
	})
	assert.equal(await added.locator('.table-cell-input').nth(1).inputValue(), '18')
	const menu = page.locator('.cocalculator-table-menu')
	async function chooseTableStyle(group, choice) {
		const checkOpening = await observeMenuOpening(page, '.cocalculator-table-menu')
		await added.locator('.table-row-menu').press('Enter')
		await menu.waitFor()
		await checkOpening()
		await menu.getByRole('menuitem', { name: group }).click()
		await menu.getByRole('button', { name: choice, exact: true }).click()
	}
	await chooseTableStyle('Zeilenfarbe ändern', 'Zeilenfarbe: Blau')
	const saveWidth = page.waitForResponse(r => r.url() === fileUrl && r.request().method() === 'PUT' && r.ok()
		&& Object.values(JSON.parse(r.request().postData()).containers[0].tableWidths || {}).includes('wide'))
	await chooseTableStyle('Zeilenbreite ändern', 'Breit')
	await saveWidth
	const stored = (await (await context.request.get(fileUrl)).json()).containers[0]
	const index = stored.text.split('\n').findIndex(line => readTableSource(line)?.cells[0] === 'Taxi')
	assert.ok(index >= 0)
	assert.equal(stored.tableColors[stored.lineIds[index]], 'blue')
	assert.equal(stored.tableWidths[stored.lineIds[index]], 'wide')
	await page.reload()
	await waitForTitle(page, fixture.title)
	assert.equal(await added.locator('.table-cell-input').first().inputValue(), 'Taxi')
	assert.equal(await added.locator('.table-cell-input').nth(1).inputValue(), '18')
	assert.ok((await table.last().locator('.table-sum').allTextContents()).some(value => value.trim() === '68'))
	record('Table', 'Added a row, pasted two cells, changed its color and width and verified its row ID, persisted presentation and the recalculated column total after reload.')

	const lockedFixture = createDocument()
	lockedFixture.title = 'Gesperrte Info-Box ' + Date.now()
	lockedFixture.settings.formLocked = true
	setContainerText(lockedFixture.containers[0], calloutSource({ title: 'Hinweis', text: 'Nur zur Ansicht' }))
	await openFixture(lockedFixture)
	const locked = page.locator('.callout-row.is-readonly')
	await locked.locator('.callout-fold-btn').press('Enter')
	await locked.locator('.callout-body').waitFor({ state: 'hidden' })
	await page.reload()
	await waitForTitle(page, lockedFixture.title)
	await locked.locator('.callout-body').waitFor()
	record('Callout and code tools', 'Verified controls beside the fields and trailing fold/copy controls at 1440 and 390 pixels. Click, Enter and Space toggled the callout on the arrow. Folding on a locked sheet left its saved view intact.')
	const sheetUrl = await checkTableFields(page, openFixture)
	record('Sheet table fields', 'Verified text, a tracker formula from the variable menu, and a numeric literal after two tracker check-ins and reload. ' + sheetUrl)

	for (const [unit, valueType, expected] of [['Stunden', 'number', '1 Stunde'], ['Aufgaben', 'check', '1 Aufgabe']]) {
		const url = await checkTrackerUnit(page, openFixture, unit, valueType, expected)
		record('Tracker units: ' + unit, expected + ' in the month view, =test cell and footer. ' + url)
	}
	const customUnitUrl = await checkCustomTrackerUnit(page, openFixture)
	record('Custom tracker units', 'Created Runde/Runden, verified =test and its footer for zero, one and two, and reopened the stored forms on mobile. ' + customUnitUrl)
}

export async function auditReferenceActions({ page, context, openFixture, dav, waitForTitle, record }) {
	const inline = createDocument()
	inline.title = 'Freigabeprüfung Bezug an der Cursorposition ' + Date.now()
	const lines = ['Basis: 8', '5+*2', 'Heute sind es  Stück', '- [ ] Noch  Stück']
	setContainerText(inline.containers[0], lines.join('\n'), ['basis', 'formula', 'note', 'checklist'])
	await openFixture(inline)
	const editorRows = page.locator('.cm-content .cm-line')
	const picker = page.getByRole('listbox', { name: 'Zeilenbezüge' })
	for (const [index, prefix] of [[1, '5+'], [2, 'Heute sind es '], [3, '- [ ] Noch ']]) {
		await editorRows.nth(index).click()
		await page.keyboard.press('End')
		for (let i = prefix.length; i < lines[index].length; i++) await page.keyboard.press('ArrowLeft')
		if (index === 1) {
			await page.locator('.line-number-action').nth(index).press('Enter')
			const menu = page.locator('.cocalculator-line-menu:visible')
			await menu.locator('input').fill('Zeilenbezug')
			await menu.getByRole('option', { name: /Zeilenbezug \(@\)/ }).click()
		} else {
			await page.keyboard.type('@')
		}
		await picker.getByRole('option').filter({ hasText: 'Basis: 8' }).waitFor()
		await page.keyboard.type('Basis')
		await page.keyboard.press('Enter')
		lines[index] = prefix + '@{basis}' + lines[index].slice(prefix.length)
	}
	await waitForSheetSave(page)
	const savedInline = await (await context.request.get(dav(inline.title))).json()
	assert.equal(savedInline.containers[0].text, lines.join('\n'))
	for (const index of [1, 2, 3]) assert.equal(await editorRows.nth(index).locator('.line-reference-value').innerText(), '8')
	await editorRows.first().click()
	await page.keyboard.press('End')
	await page.keyboard.press('Backspace')
	await page.keyboard.type('9')
	await page.waitForFunction(() => {
		const chips = [...document.querySelectorAll('.cm-content .line-reference-value')]
		return chips.length === 3 && chips.every(chip => chip.textContent === '9')
	})
	await waitForSheetSave(page)
	record('Inline row references', 'Inserted a reference between operators using the row menu and typed @ within a sentence and checklist. Verified all three saved source rows and displayed values.')

	const moveFixture = createDocument()
	moveFixture.title = 'Freigabeprüfung Zeilen verschieben ' + Date.now()
	setContainerText(moveFixture.containers[0], '6 + 4')
	const target = { ...createDocument().containers[0], alias: 'c2', title: 'Zielbereich' }
	moveFixture.containers.push(target)
	moveFixture.layout = presetLayout([moveFixture.containers[0].id, target.id], 'column')
	await openFixture(moveFixture)
	await page.locator('.line-number-action').first().press('Enter')
	await page.getByRole('menuitem', { name: 'In anderen Bereich verschieben', exact: true }).press('Enter')
	const move = page.getByRole('dialog', { name: 'Zeilen verschieben', exact: true })
	const destination = move.getByRole('combobox', { name: 'Zielbereich', exact: true })
	const position = move.getByRole('spinbutton', { name: 'Einfügen vor Zeile', exact: true })
	await page.waitForFunction(dialog => dialog.contains(document.activeElement) && !dialog.classList.contains('fade-enter-active'), await move.elementHandle())
	await destination.press('Tab')
	assert.ok(await position.evaluate(el => el === document.activeElement))
	await position.press('Shift+Tab')
	assert.ok(await destination.evaluate(el => el === document.activeElement))
	await move.getByRole('button', { name: 'Abbrechen', exact: true }).press('Enter')
	await move.waitFor({ state: 'hidden' })
	record('Row move fields', 'Traversed the destination and insertion position in both directions and cancelled the move.')

	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Zeilenbezüge ' + Date.now()
	const area = fixture.containers[0]
	setContainerText(area, 'preis = 5\npreis * 2\n0')
	const [definitionId, valueId, dependentId] = area.lineIds
	setContainerText(area, 'preis = 5\npreis * 2\n@{' + valueId + '} + 3', area.lineIds)
	await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const read = async () => (await (await context.request.get(fileUrl)).json()).containers[0]
	const save = () => page.waitForResponse(r => r.url() === fileUrl && r.request().method() === 'PUT' && r.ok())
	await page.locator('.cm-content .cm-line').first().click()
	const result = page.locator('.line-result.result-calculation').first()
	const copyButton = result.locator('..').locator('.result-copy-action')
	const originalButton = await copyButton.elementHandle()
	await page.keyboard.press('End')
	await page.keyboard.press('1')
	await page.waitForFunction(() => document.querySelector('.line-result.result-calculation')?.textContent === '102')
	assert.ok(await originalButton.evaluate(element => element.isConnected && element.getAttribute('aria-label').includes('102')))
	await page.keyboard.press('Backspace')
	await page.waitForFunction(() => document.querySelector('.line-result.result-calculation')?.textContent === '10')
	assert.ok(await originalButton.evaluate(element => element.isConnected && element.getAttribute('aria-label').includes('10')))
	await originalButton.dispose()
	await page.keyboard.press('Home')
	await page.keyboard.press('F2')
	const rename = page.getByRole('dialog', { name: 'Variable umbenennen' })
	await rename.getByRole('textbox', { name: 'Neuer Name', exact: true }).fill('kosten')
	await Promise.all([save(), rename.getByRole('button', { name: 'Umbenennen', exact: true }).press('Enter')])
	const renamed = await read()
	assert.equal(renamed.text, 'kosten = 5\nkosten * 2\n@{' + valueId + '} + 3')
	assert.deepEqual(renamed.lineIds, [definitionId, valueId, dependentId])
	const deletion = page.getByRole('dialog', { name: 'Zeile löschen?' })
	async function openWarning() {
		await page.locator('.line-number-action').nth(1).press('Enter')
		await page.getByRole('menuitem', { name: 'Zeile löschen', exact: true }).press('Enter')
		await deletion.locator('.reference-deletion-uses li').getByText(/Zeile 3/).waitFor()
		await page.waitForFunction(dialog => dialog.contains(document.activeElement) && !dialog.classList.contains('fade-enter-active'), await deletion.elementHandle())
	}
	await openWarning()
	await deletion.getByRole('button', { name: 'Abbrechen' }).press('Enter')
	await deletion.waitFor({ state: 'detached' })
	assert.deepEqual(await read(), renamed)
	await openWarning()
	await Promise.all([save(), deletion.getByRole('button', { name: 'Werte behalten' }).press('Enter')])
	const frozen = await read()
	assert.deepEqual(frozen.lineIds, [definitionId, dependentId])
	assert.match(frozen.text, /^kosten = 5\n\(?10\)? \+ 3$/)
	await page.reload()
	await waitForTitle(page, fixture.title)
	assert.ok((await page.locator('.cm-content').first().innerText()).includes('10'))
	// Typing above a definition shifts its document position. Its name and
	// hover target should survive both the edit and the results refresh.
	const content = page.locator('.cm-content').first()
	await content.locator('.cm-line').first().click()
	await page.keyboard.press('Home')
	await page.keyboard.press('Enter')
	await page.keyboard.press('ArrowUp')
	await page.keyboard.type('// ')
	const name = content.locator('.cm-variable-definition').first()
	const original = await name.elementHandle()
	await page.keyboard.type('Text')
	assert.ok(await original.evaluate(node => node.isConnected))
	await name.hover()
	const preview = page.locator('.cocalculator-reference-preview')
	await preview.waitFor()
	assert.match(await preview.innerText(), /kosten/)
	assert.match(await preview.innerText(), /5/)
	await original.dispose()
	await waitForSheetSave(page)
	assert.ok((await read()).text.startsWith('// Text\nkosten = 5'))
	record('Variable and reference actions', 'F2 renamed a variable and its use while preserving row IDs. Cancelling deletion kept the sheet intact. Confirming it replaced the dependent reference with its value, which survived reload.')

}

export async function auditHeadingAndFootnote({ page, context, openFixture, dav, waitForTitle, record }) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Abschnitt ' + Date.now()
	const area = fixture.containers[0]
	const text = '# Belege\nSiehe Beleg [^a]\n[^a]: Reisekosten\n# Ergebnis\n5 + 6'
	setContainerText(area, text)
	area.collapsedSections = { [area.lineIds[0]]: true }
	await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const change = collapsed => page.waitForResponse(r => r.url() === fileUrl && r.request().method() === 'PUT' && r.ok()
		&& Boolean(JSON.parse(r.request().postData()).containers[0].collapsedSections?.[area.lineIds[0]]) === collapsed)
	const placeholder = page.locator('.heading-fold-placeholder').first()
	await Promise.all([change(false), placeholder.press('Enter')])
	const ref = page.locator('.cm-note-footnote-ref[data-footnote-id="a"]').first()
	assert.match(await ref.getAttribute('aria-label'), /Reisekosten/)
	await ref.press('Enter')
	await page.waitForFunction(() => window.getSelection()?.focusNode?.parentElement?.closest('.cm-line')?.textContent.includes('Reisekosten'))
	const fold = page.locator('.heading-fold-btn').first()
	await Promise.all([change(true), fold.press('Enter')])
	await page.reload()
	await waitForTitle(page, fixture.title)
	await placeholder.waitFor()
	assert.equal(await ref.count(), 0)
	const saved = (await (await context.request.get(fileUrl)).json()).containers[0]
	assert.equal(saved.text, text)
	assert.deepEqual(saved.lineIds, area.lineIds)
	record('Headings and footnotes', 'Expanded a saved section, followed the rendered footnote by keyboard and folded the section again. Reload retained the fold, source text and stable row IDs.')
	await page.locator('.cm-content .cm-line').last().click()
	await page.keyboard.press('End')
	await page.keyboard.type('/')
	const menu = page.locator('.cocalculator-slash-line-menu')
	await menu.locator('.line-menu-search-input').fill('Fußnote')
	await menu.getByRole('option').filter({ has: page.getByText('Fußnote', { exact: true }) }).click()
	const dialog = page.getByRole('dialog', { name: /Fußnote .* hinzufügen/ })
	await dialog.locator('legend label').click()
	const field = dialog.getByRole('textbox', { name: 'Inhalt der Fußnote', exact: true })
	assert.ok(await field.evaluate(el => el === document.activeElement))
	await dialog.getByRole('button', { name: 'Hinzufügen', exact: true }).waitFor()
	await field.fill('Quelle zur Prüfung')
	await Promise.all([
		page.waitForResponse(r => r.url() === fileUrl && r.request().method() === 'PUT' && r.ok() && r.request().postData().includes('Quelle zur Prüfung')),
		field.press('Enter'),
	])
	assert.match((await (await context.request.get(fileUrl)).json()).containers[0].text, /\[\^\d+\]: Quelle zur Prüfung/)
	record('Footnote dialog', 'Opened the footnote dialog from the slash menu and activated the input through its visible label. Enter saved the new definition.')
}
