import assert from 'node:assert/strict'
import { serializeDocument, setContainerText } from '../../src/document.js'
import { draftKey, encodeDraft } from '../../src/services/drafts.js'
import { contentFingerprint } from '../../src/services/revisions.js'
import { checkGrid } from './layout.mjs'
import { browserDiagnostics } from './diagnostics.mjs'

function seedDraft({ origin, key, source }) {
	if (window === window.top && location.origin === origin && location.pathname === '/index.php/apps/cocalculator/') {
		localStorage.setItem(key, source)
	}
}

export async function auditDraftRecovery({ browser, context, fixture, id, fileUrl, origin, accountId, directory, waitForTitle, guardFixtureWrites, record }) {
	const server = await context.request.get(fileUrl)
	const serverBytes = await server.body()
	const baseContentHash = await contentFingerprint(serializeDocument(fixture))
	assert.notEqual(baseContentHash, await contentFingerprint(serverBytes.toString()))
	const local = structuredClone(fixture)
	setContainerText(local.containers[0], '// Abweichender lokaler Entwurf\n// Basis')
	const key = draftKey(accountId, 'file:' + id, 'stale-recovery')
	const stored = encodeDraft(local, { fileId: id, baseContentHash, baseEtag: server.headers().etag.replaceAll('"', ''), sessionId: 'stale-recovery' })
	for (const language of ['de', 'en']) {
		const isolated = await browser.newContext()
		try {
			const recoveryErrors = browserDiagnostics(isolated)
			const newGuardedPage = guardFixtureWrites(isolated, new Set())
			await isolated.addCookies(await context.cookies(origin))
			await isolated.addInitScript(seedDraft, { origin, key, source: stored })
			const recovery = await newGuardedPage()
			await recovery.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id + '&forceLanguage=' + language)
			await waitForTitle(recovery, fixture.title)
			await recovery.locator('.draft-recovery-notice button').click()
			const item = recovery.locator('.cocalculator-recovery-item').filter({ has: recovery.locator('[data-discard-key="' + key + '"]') })
			const discardTrigger = item.locator('[data-discard-key]')
			await discardTrigger.press('Enter')
			const confirmation = recovery.getByRole('dialog', { name: language === 'en' ? 'Discard draft' : 'Entwurf verwerfen' })
			await confirmation.getByRole('button', { name: language === 'en' ? 'Discard draft' : 'Entwurf verwerfen', exact: true }).waitFor()
			await confirmation.getByRole('button', { name: language === 'en' ? 'Cancel' : 'Abbrechen', exact: true }).press('Enter')
			await item.locator('[data-discard-key]:focus').waitFor()
			assert.equal(await recovery.evaluate(key => localStorage.getItem(key), key), stored)
			if (language === 'de') {
				const dialog = recovery.getByRole('dialog').filter({ has: item })
				for (const theme of ['light', 'dark']) {
					await recovery.emulateMedia({ colorScheme: theme })
					await dialog.locator('.modal-container').screenshot({ path: new URL('recovery-dialog-' + theme + '.png', directory).pathname })
				}
			}
			await item.getByRole('button', { name: language === 'en' ? 'Restore' : 'Wiederherstellen', exact: true }).click()
			const banner = recovery.locator('.save-warning[role=alert]')
			await banner.getByRole('button', { name: language === 'en' ? 'Keep own version as new sheet' : 'Eigene Fassung als neues Blatt', exact: true }).waitFor()
			await banner.getByRole('button', { name: language === 'en' ? 'Download own version and open server version' : 'Eigene Fassung laden und Serverstand öffnen', exact: true }).waitFor()
			for (const theme of ['light', 'dark']) {
				await recovery.emulateMedia({ colorScheme: theme })
				await banner.screenshot({ path: new URL('conflict-' + language + '-' + theme + '.png', directory).pathname })
				if (language === 'de') {
					for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
						await recovery.setViewportSize({ width, height })
						await recovery.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
						await checkGrid(recovery, directory, 'layout-conflict-' + width + '-' + theme, { probe: 'save-warning' })
						for (const button of await banner.getByRole('button').all()) {
							const rect = await button.boundingBox()
							assert.ok(rect && rect.x >= -1 && rect.x + rect.width <= width + 1, 'Conflict action overflows at ' + width)
						}
					}
					await recovery.setViewportSize({ width: 1280, height: 720 })
				}
			}
			assert.deepEqual(recoveryErrors, [])
		} finally { await isolated.close() }
	}
	assert.deepEqual(await (await context.request.get(fileUrl)).body(), serverBytes)
	record('Draft recovery', 'A reused ETag with different server bytes preserved the draft and the original. Both recovery actions were visible in English and German in each color scheme.')
	const mergeContext = await browser.newContext()
	try {
		const errors = browserDiagnostics(mergeContext)
		const newGuardedPage = guardFixtureWrites(mergeContext, new Set([decodeURIComponent(new URL(fileUrl).pathname)]))
		await mergeContext.addCookies(await context.cookies(origin))
		const disjoint = structuredClone(fixture)
		setContainerText(disjoint.containers[0], '// Eingabe\n// Lokale Änderung', fixture.containers[0].lineIds)
		const source = encodeDraft(disjoint, { fileId: id, baseContentHash, baseEtag: 'previous', sessionId: 'stale-recovery', baseDocument: fixture })
		await mergeContext.addInitScript(seedDraft, { origin, key, source })
		const page = await newGuardedPage()
		await page.goto(origin + '/index.php/apps/cocalculator/?fileId=' + id)
		await waitForTitle(page, fixture.title)
		await page.locator('.draft-recovery-notice button').click()
		const item = page.locator('.cocalculator-recovery-item').filter({ has: page.locator('[data-discard-key="' + key + '"]') })
		const saved = page.waitForResponse(response => response.url() === fileUrl && response.request().method() === 'PUT' && response.ok())
		await item.getByRole('button', { name: /Wiederherstellen|^Restore$/ }).click()
		assert.ok((await saved).request().headers()['if-match'])
		const result = await (await context.request.get(fileUrl)).json()
		assert.equal(result.containers[0].text, JSON.parse(serverBytes).containers[0].text.replace('// Basis', '// Lokale Änderung'))
		assert.equal(await page.locator('.save-warning').count(), 0)
		assert.deepEqual(errors, [])
		record('Draft merge', 'Restoring a bounded stored base merged an independent local edit with the current server version in a conditional PUT.')
	} finally { await mergeContext.close() }
}
