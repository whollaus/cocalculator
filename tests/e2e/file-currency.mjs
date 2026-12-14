import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { fileReferenceLine } from '../../src/services/file-references.js'
import { validCurrencyRate } from '../../src/services/currency-rates.js'

export async function auditFileCurrency({ page, context, openFixture, dav, origin, waitForTitle, record }) {
	const suffix = crypto.randomUUID()
	const target = createDocument()
	target.title = 'Freigabeprüfung Verweisziel ' + suffix
	setContainerText(target.containers[0], '6 * 7')
	const targetId = await openFixture(target)

	const sheet = createDocument()
	sheet.title = 'Freigabeprüfung Datei und Währung ' + suffix
	sheet.settings.numberFormat = 'de-AT'
	const area = sheet.containers[0]
	const source = '40 EUR to USD'
	setContainerText(area, source + '\n')
	const rateId = area.lineIds[0], pair = 'EUR/USD'
	// An existing stored rate avoids fetching live market data or altering the instance cache.
	sheet.currencyRates[rateId] = { [pair]: { base: 'EUR', quote: 'USD', rate: '1.25',
		source: 'manual', providers: [], stale: false, date: '2026-01-05', fetchedAt: '2026-01-05T12:00:00Z' } }
	const sheetId = await openFixture(sheet)
	const fileUrl = dav(sheet.title)
	const read = async () => {
		const response = await context.request.get(fileUrl)
		assert.ok(response.ok())
		return response.json()
	}
	const saved = predicate => page.waitForResponse(response => response.url() === fileUrl
		&& response.request().method() === 'PUT' && response.ok()
		&& predicate(JSON.parse(response.request().postData())))

	const editor = page.locator('.calc-editor > .cm-editor .cm-content').first()
	await editor.focus()
	await editor.press('ControlOrMeta+End')
	const targetUrl = origin + '/index.php/f/' + targetId
	const label = target.title + '.cocalc'
	const reference = fileReferenceLine(label, targetId)
	const writeLink = saved(doc => doc.containers[0].text.includes('/index.php/f/' + targetId))
	const lookup = page.waitForResponse(response => response.request().method() === 'SEARCH'
		&& response.request().postData()?.includes('>' + targetId + '<'))
	// Use a paste event to exercise the editor's internal-link handler without touching the system clipboard.
	await editor.evaluate((content, url) => {
		const data = new DataTransfer()
		data.setData('text/plain', url)
		content.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
	}, targetUrl)
	const [resolved] = await Promise.all([lookup, writeLink])
	assert.equal(resolved.status(), 207, 'Nextcloud resolves the fixture ID with a DAV multistatus')
	const pasted = (await read()).containers[0].text.split('\n')
	assert.ok(pasted.includes(reference), 'The pasted file reference retains its resolved name and stable ID')
	const chip = page.locator('.file-reference-chip').filter({ hasText: label })
	await chip.waitFor()
	assert.ok(await chip.isEnabled())

	const anchor = page.locator('[data-currency-pair="EUR/USD"]').first()
	const conversion = page.locator('.line-result-wrap').filter({ hasText: /50,00/ }).first()
	await conversion.waitFor()
	await anchor.click()
	const dialog = page.getByRole('dialog').filter({ has: page.locator('.currency-rate-form') })
	const input = dialog.locator('input[inputmode="decimal"]')
	const save = dialog.getByRole('button', { name: /^(Save|Speichern)$/ })
	assert.equal(await input.inputValue(), '1,25')
	await input.fill('0')
	assert.ok(await save.isDisabled())
	await input.fill('1,5')
	await dialog.getByRole('button', { name: /^(Cancel|Abbrechen)$/ }).click()
	await dialog.waitFor({ state: 'hidden' })
	assert.equal((await read()).currencyRates[rateId][pair].rate, '1.25')
	await anchor.click()
	assert.equal(await input.inputValue(), '1,25')
	await input.fill('1,5')
	const writeRate = saved(doc => doc.currencyRates[rateId]?.[pair]?.rate === '1.5')
	await save.click()
	await writeRate
	const stored = await read()
	assert.ok(validCurrencyRate(stored.currencyRates[rateId][pair], pair))
	assert.equal(stored.currencyRates[rateId][pair].source, 'manual')
	assert.equal(stored.containers[0].lineIds[0], rateId)
	assert.equal(stored.containers[0].text.split('\n')[0], source)
	await page.reload()
	await waitForTitle(page, sheet.title)
	assert.equal(new URL(page.url()).searchParams.get('fileId'), sheetId)
	await page.locator('.line-result-wrap').filter({ hasText: /60,00/ }).first().waitFor()
	await anchor.click()
	assert.equal(await input.inputValue(), '1,5')
	await dialog.getByRole('button', { name: /^(Cancel|Abbrechen)$/ }).click()
	record('Currency', 'Validated a seeded manual rate, rejected zero, canceled an edit, saved a new rate by stable row ID and verified 40 EUR converted to 60 USD after reload.')

	// Nextcloud resolves the stable ID via /f/ and then redirects to its own file viewer.
	const navigation = context.waitForEvent('response', response => {
		const url = new URL(response.url())
		return response.request().isNavigationRequest() && url.origin === origin
			&& (url.pathname === '/f/' + targetId || url.pathname === '/index.php/f/' + targetId)
	})
	const opened = context.waitForEvent('page')
	await chip.click()
	const [popup, response] = await Promise.all([opened, navigation])
	try {
		assert.ok(response.status() >= 200 && response.status() < 400, 'File target returned ' + response.status())
		await popup.waitForURL(url => url.origin === origin && (url.pathname.endsWith('/' + targetId)
			|| ['fileId', 'fileid', 'openfile'].some(key => url.searchParams.get(key) === targetId)))
		assert.equal(new URL(page.url()).searchParams.get('fileId'), sheetId)
	} finally {
		await popup.close()
	}
	record('File reference', 'Pasted a real internal link, resolved its separate fixture by file ID, checked its saved filename and canonical path, reloaded and opened the same target in another browser tab.')
}
