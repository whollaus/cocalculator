import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createDocument, serializeDocument, setContainerText } from '../../src/document.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'
import { tableSource } from '../../src/services/table-rows.js'
import { counterSource } from '../../src/services/counter-rows.js'
import { browserDiagnostics } from './diagnostics.mjs'
import { guardFixtureWrites } from './fixture-guard.mjs'
import { verifyCounterDialogLanguage, verifyEditorLanguage, verifyRowMenuLanguage, verifyTemplateLabels } from './l10n-dialogs.mjs'

const labels = {
	en: { sheet: 'New sheet', settings: 'Settings', appearance: 'Appearance', rates: 'Reload exchange rates', invalid: 'Invalid folder ID.', conflict: 'This sheet was changed elsewhere. Your version is kept here.', copy: 'Keep own version as new sheet', restore: 'Download own version and open server version' },
	de: { sheet: 'Neues Blatt', settings: 'Einstellungen', appearance: 'Darstellung', rates: 'Wechselkurse neu laden', invalid: 'Ungültige Ordner-ID.', conflict: 'Das Blatt wurde an einer anderen Stelle geändert. Deine Fassung bleibt hier erhalten.', copy: 'Eigene Fassung als neues Blatt', restore: 'Eigene Fassung laden und Serverstand öffnen' },
}

export async function auditLanguages({ browser, page, context, expectedFailures, openFixture, dav, directory, origin, folder, token, accountId, recipient, signIn, waitForTitle, record }) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Sprachen ' + Date.now()
	const lines = ['preis = 20', 'preis * 2', 'subtotal()', counterSource({ title: 'Prüfbestand & Vorrat' }),
		tableSource('header', ['Artikel', 'Wert']), tableSource('row', ['Beispiel', '4']), 'tabellensumme()',
		chartSource({ ...emptyChart(), mode: 'share', appearance: 'donut', legendVisible: true, sources: [{ id: 'language-double' }] })]
	setContainerText(fixture.containers[0], lines.join('\n'), ['language-price', 'language-double', 'language-subtotal', 'language-counter', 'language-header', 'language-row', 'language-footer', 'language-chart'])
	const id = await openFixture(fixture)
	const file = dav(fixture.title)
	const source = await (await context.request.get(file)).body()
	const sheetPath = '/index.php/apps/cocalculator/?fileId=' + id
	const shareHeaders = { requesttoken: token, 'OCS-APIRequest': 'true' }
	const shares = origin + '/ocs/v2.php/apps/files_sharing/api/v1/shares'
	const response = await context.request.post(shares + '?format=json', {
		headers: shareHeaders, form: { path: folder + '/' + fixture.title + '.cocalc', shareType: '0', shareWith: recipient, permissions: '3' },
	})
	assert.ok(response.ok())
	const share = (await response.json()).ocs
	assert.ok([100, 200].includes(share.meta.statuscode))
	assert.match(String(share.data.id), /^[1-9]\d*$/)
	const second = await browser.newContext({ viewport: page.viewportSize() })
	try {
		const secondFailures = new Set()
		const secondErrors = browserDiagnostics(second, secondFailures)
		const secondPaths = new Set()
		const other = await guardFixtureWrites(second, secondPaths)()
		assert.equal(String(share.data.file_source), id)
		await signIn(other, recipient, '/index.php/apps/cocalculator/')
		const recipientHeaders = { requesttoken: await other.evaluate(() => document.head.dataset.requesttoken), 'OCS-APIRequest': 'true' }
		const pendingResponse = await second.request.get(shares + '/pending?format=json', { headers: recipientHeaders })
		const pending = (await pendingResponse.json()).ocs
		assert.ok(pendingResponse.ok() && [100, 200].includes(pending.meta.statuscode))
		if (pending.data.some(item => String(item.id) === String(share.data.id) && String(item.file_source) === id)) {
			const accepted = await second.request.post(shares + '/pending/' + share.data.id + '?format=json', { headers: recipientHeaders })
			assert.ok(accepted.ok() && [100, 200].includes((await accepted.json()).ocs.meta.statuscode))
		}
		const recipientMetadata = await second.request.get(origin + '/index.php/apps/cocalculator/api/sheets/' + id, { headers: recipientHeaders })
		assert.equal(recipientMetadata.status(), 200, 'Recipient lookup of shared fixture')
		const users = [{ language: 'en', target: page, failures: expectedFailures }, { language: 'de', target: other, failures: secondFailures }]
		let catalogEvidence = ''
		for (const { language, target, failures } of users) {
			// Use the requested language only for this session, preserving both account preferences.
			await target.goto(origin + sheetPath + '&forceLanguage=' + language)
			await waitForTitle(target, fixture.title)
			assert.match(await target.locator('html').getAttribute('lang'), new RegExp('^' + language))
			const headers = { requesttoken: await target.evaluate(() => document.head.dataset.requesttoken) }
			const request = target.context().request
			const text = labels[language]
			const invalid = await request.get(origin + '/index.php/apps/cocalculator/api/folders/invalid', { headers, params: { forceLanguage: language } })
			assert.equal(invalid.status(), 400)
			assert.equal((await invalid.json()).error, text.invalid)
			const metadata = await request.get(origin + '/index.php/apps/cocalculator/api/sheets/' + id, { headers })
			assert.ok(metadata.ok())
			const sheet = await metadata.json()
			assert.equal(sheet.fileId, id)
			assert.equal(sheet.writable, true)
			const path = language === 'en' ? decodeURIComponent(new URL(file).pathname) : '/remote.php/dav/files/' + recipient + sheet.path
			if (language === 'de') secondPaths.add(path)
			failures.add('412 ' + new URL(path, origin).pathname)
			assert.equal((await target.locator('.new-sheet-button').innerText()).trim(), text.sheet)
			await target.locator('.result-action').filter({ hasText: '40' }).first().waitFor()
			assert.equal((await target.locator('.table-sum-label').innerText()).trim(), language === 'en' ? 'Sum' : 'Summe')
			await target.locator('.chart-share-legend').getByText(language === 'en' ? 'Row 2' : 'Zeile 2', { exact: true }).waitFor()
			await verifyEditorLanguage(target, language)
			await verifyRowMenuLanguage(target, language)
			await verifyCounterDialogLanguage(target, language)
			await target.locator('.app-navigation-entry__settings').getByText(text.settings, { exact: true }).click()
			await target.getByRole('heading', { name: text.settings, exact: true }).waitFor()
			await target.getByText(text.appearance, { exact: true }).first().waitFor()
			assert.ok(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
			await target.getByRole('button', { name: text.rates }).waitFor()
			await verifyTemplateLabels(target, language, { origin, user: language === 'en' ? accountId : recipient, headers })
			if (language === 'de') {
				const catalog = await readFile(process.env.COCALC_TEST_CATALOG || new URL('../../l10n/de.json', import.meta.url))
				const entries = await target.evaluate(() => globalThis._oc_l10n_registry_translations?.cocalculator)
				assert.deepEqual(entries, JSON.parse(catalog).translations, 'Browser must use the current German catalog')
				catalogEvidence = `${Object.keys(entries).length} entries, de.json SHA-256 ${createHash('sha256').update(catalog).digest('hex')}`
			}
			await target.locator('.cocalculator-settings-grid').screenshot({ path: new URL('settings-' + language + '.png', directory).pathname })
			assert.deepEqual(await (await context.request.get(file)).body(), source)
		}
		record('Language-independent calculation', 'Two NC35 accounts opened the same shared sheet in English and German. Both calculated 40 and the WebDAV source bytes stayed identical.')
		for (const { language, target } of users) {
			const text = labels[language]
			await target.goto(origin + sheetPath + '&forceLanguage=' + language)
			await waitForTitle(target, fixture.title)
			const live = await context.request.get(file)
			const concurrent = await live.json()
			const before = concurrent.containers[0].text.split('\n')[0]
			const updated = language === 'en' ? 'preis = 21' : 'preis = 22'
			concurrent.containers[0].text = concurrent.containers[0].text.replace(before, updated)
			// The other account can briefly hold a shared DAV read lock while opening
			// the fixture. The competing writer must keep the original precondition.
			const write = () => context.request.put(file, { headers: { requesttoken: token, 'If-Match': live.headers().etag }, data: serializeDocument(concurrent) })
			let external = await write()
			for (const delay of [250, 500, 1000]) {
				if (external.status() !== 423) break
				await external.dispose()
				await new Promise(resolve => setTimeout(resolve, delay))
				external = await write()
			}
			assert.ok(external.ok(), 'Concurrent fixture write returned HTTP ' + external.status())
			await target.locator('.cm-content .cm-line').first().click()
			await target.keyboard.press('End')
			await target.keyboard.type('9')
			const banner = target.locator('.save-warning')
			await banner.getByText(text.conflict, { exact: true }).waitFor()
			for (const name of [text.copy, text.restore]) {
				const button = banner.getByRole('button', { name, exact: true })
				await button.waitFor()
				assert.ok(await button.evaluate(element => element.scrollWidth <= element.clientWidth + 1), name)
			}
			assert.ok((await target.locator('.cm-content').first().innerText()).includes(before + '9'))
			assert.equal((await (await context.request.get(file)).json()).containers[0].text.split('\n')[0], updated)
			await banner.getByRole('button', { name: text.restore, exact: true }).click()
			await banner.waitFor({ state: 'hidden' })
		}
		assert.deepEqual(secondErrors, [], 'German account browser errors')
		record('Bilingual editing and conflicts', `English and German accounts exercised navigation, editor hints, the selection and color toolbar, row menu search and empty states, counter settings, input validation, Settings, template labels and same-row save conflicts. The tested dialog and conflict actions fit and both accounts recovered the server version. Verified ${new Date().toISOString()} against the browser catalog (${catalogEvidence}).`)
	} finally {
		await second.close()
		const revoked = await context.request.delete(shares + '/' + share.data.id + '?format=json', { headers: shareHeaders })
		assert.ok(revoked.ok() && [100, 200].includes((await revoked.json()).ocs.meta.statuscode))
	}
}
