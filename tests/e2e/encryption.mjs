import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { ENCRYPTED_FORMAT, MIN_PASSWORD_LENGTH } from '../../src/services/encryption.js'

export async function auditEncryption({ page, browser, context, openFixture, dav, origin, folder, token, recipient, signIn, guardFixtureWrites, browserDiagnostics, waitForTitle, directory }) {
	const fixture = createDocument()
	fixture.title = 'Freigabeprüfung Verschlüsselung ' + Date.now()
	const marker = 'Prüftext ' + fixture.id
	setContainerText(fixture.containers[0], '// ' + marker + '\n20 * 2')
	const id = await openFixture(fixture)
	const fileUrl = dav(fixture.title)
	const password = crypto.randomUUID().slice(0, MIN_PASSWORD_LENGTH)
	const rotated = process.env.COCALC_FIXTURE_PASSWORD || crypto.randomUUID()
	const dialog = target => target.locator('[role="dialog"]').filter({ has: target.locator('.encryption-form') })
	async function submit(target, value, confirm = false) {
		const form = dialog(target)
		await form.locator('input[type=password]').first().fill(value)
		if (confirm) await form.locator('input[type=password]').nth(1).fill(value)
		await form.locator('button[type=submit]').click()
	}
	async function rejectShortPassword() {
		await submit(page, password.slice(0, -1), true)
		const alert = dialog(page).getByRole('alert')
		await alert.waitFor()
		assert.match(await alert.innerText(), new RegExp('\\b' + MIN_PASSWORD_LENGTH + '\\b'))
	}
	async function titleAction(name) {
		await page.locator('.area-heading-title h1').first().click()
		await page.locator('.sheet-title-editor').getByRole('button', { name, exact: true }).click()
		await dialog(page).getByRole('note').getByText('Ohne Kennwort kann der Inhalt nicht wiederhergestellt werden.', { exact: true }).waitFor()
	}
	const successfulWrite = () => page.waitForResponse(response => response.url() === fileUrl && response.request().method() === 'PUT' && response.ok())
	await titleAction('Blatt verschlüsseln')
	await rejectShortPassword()
	const initialWrite = successfulWrite()
	await submit(page, password, true)
	await initialWrite
	await dialog(page).waitFor({ state: 'hidden' })
	const encrypted = await (await context.request.get(fileUrl)).json()
	assert.equal(encrypted.format, ENCRYPTED_FORMAT)
	assert.ok(!JSON.stringify(encrypted).includes(marker))
	const shareEndpoint = origin + '/ocs/v2.php/apps/files_sharing/api/v1/shares'
	const headers = { requesttoken: token, 'OCS-APIRequest': 'true' }
	const share = await context.request.post(shareEndpoint + '?format=json', { headers, form: { path: folder + '/' + fixture.title + '.cocalc', shareType: '0', shareWith: recipient, permissions: '1' } })
	const shareData = (await share.json()).ocs
	assert.ok(share.ok() && [100, 200].includes(shareData.meta.statuscode))
	assert.match(String(shareData.data.id), /^[1-9]\d*$/)
	const peer = await browser.newContext()
	const errors = browserDiagnostics(peer)
	try {
		assert.equal(String(shareData.data.file_source), id, 'The share must point to the encrypted file created by this run')
		const newGuardedPage = guardFixtureWrites(peer, new Set())
		const reader = await newGuardedPage()
		const path = '/index.php/apps/cocalculator/?fileId=' + id
		await signIn(reader, recipient, '/index.php/apps/cocalculator/')
		const recipientHeaders = { requesttoken: await reader.evaluate(() => document.head.dataset.requesttoken), 'OCS-APIRequest': 'true' }
		const received = await peer.request.get(shareEndpoint + '/pending?format=json', { headers: recipientHeaders })
		const pending = (await received.json()).ocs
		assert.ok(received.ok() && [100, 200].includes(pending.meta.statuscode))
		if (pending.data.some(item => String(item.id) === String(shareData.data.id) && String(item.file_source) === id)) {
			const accepted = await peer.request.post(shareEndpoint + '/pending/' + shareData.data.id + '?format=json', { headers: recipientHeaders })
			assert.ok(accepted.ok() && [100, 200].includes((await accepted.json()).ocs.meta.statuscode))
		}
		const metadataResponse = await peer.request.get(origin + '/index.php/apps/cocalculator/api/sheets/' + id, { headers: recipientHeaders })
		if (!metadataResponse.ok()) {
			const target = shareData.data.file_target.split('/').map(encodeURIComponent).join('/')
			const davResponse = await peer.request.head(origin + '/remote.php/dav/files/' + encodeURIComponent(recipient) + target)
			assert.fail('Recipient lookup by ID returned ' + metadataResponse.status() + ', WebDAV at the shared path returned ' + davResponse.status())
		}
		assert.equal((await metadataResponse.json()).fileId, id)
		await reader.goto(origin + path)
		await dialog(reader).waitFor()
		await dialog(reader).getByRole('button', { name: /Abbrechen|Cancel/ }).click()
		const locked = reader.locator('.encrypted-sheet-locked.empty-content')
		await locked.getByText(fixture.title, { exact: true }).waitFor()
		for (const theme of ['light', 'dark']) {
			await reader.emulateMedia({ colorScheme: theme })
			await locked.screenshot({ path: new URL('locked-sheet-' + theme + '.png', directory).pathname })
		}
		await locked.getByRole('button', { name: /Kennwort eingeben|Enter password/ }).press('Enter')
		await submit(reader, password)
		await waitForTitle(reader, fixture.title)
		await reader.getByText(marker, { exact: false }).filter({ visible: true }).first().waitFor()
		const edited = 'Entwurfsnachweis ' + id
		const write = successfulWrite()
		const editor = page.locator('.cm-content').first()
		await editor.click()
		await page.keyboard.press('ControlOrMeta+End')
		await page.keyboard.insertText('// ' + edited)
		await page.waitForFunction(({ id, edited, filename }) => Object.entries(localStorage).some(([key, source]) => {
			if (!key.startsWith('cocalculator.draft.v2:admin:')) return false
			const draft = JSON.parse(source)
			return draft.fileId === id && draft.document?.format === 'cocalculator-encrypted' && !source.includes(edited) && !source.includes(filename) && !draft.path && !draft.pendingPath
		}), { id, edited, filename: fixture.title })
		assert.equal(await reader.evaluate(id => Object.keys(localStorage).some(key => key.includes(':file:' + id + ':')), id), false)
		await write
		await titleAction('Kennwort ändern')
		await rejectShortPassword()
		const rekeyed = successfulWrite()
		await submit(page, rotated, true)
		await rekeyed
		await dialog(page).waitFor({ state: 'hidden' })
		const latest = await (await context.request.get(fileUrl)).json()
		assert.notEqual(latest.salt, encrypted.salt)
		await reader.reload()
		await dialog(reader).waitFor()
		await submit(reader, password)
		await dialog(reader).getByRole('alert').and(reader.locator('.notecard--error'))
			.getByText(/^(Das Kennwort passt nicht oder die Datei ist beschädigt|The password is incorrect or the file is damaged)\.$/).waitFor()
		assert.equal(await reader.locator('.cm-content').count(), 0)
		await submit(reader, rotated)
		await waitForTitle(reader, fixture.title)
		assert.ok((await reader.locator('.cm-content').first().innerText()).includes(edited))
		assert.deepEqual(errors, [])
		await page.goto(origin + '/index.php/apps/cocalculator/?view=all')
		await page.locator('.sheet-overview').getByRole('searchbox').fill(fixture.title)
		const link = page.locator('.sheet-overview-link[data-file-id="' + id + '"]')
		const row = page.locator('.sheet-overview-table tbody tr').filter({ has: link })
		await row.locator('th .share-variant-outline-icon').waitFor()
		await row.locator('th .shield-lock-outline-icon').waitFor()
		assert.equal(await link.getAttribute('aria-description'), 'Geteilt, Verschlüsselt')
		assert.equal(await row.locator('.lock-outline-icon').count(), 0)
	} finally {
		await peer.close()
		const revoked = await context.request.delete(shareEndpoint + '/' + shareData.data.id + '?format=json', { headers })
		assert.ok(revoked.ok() && [100, 200].includes((await revoked.json()).ocs.meta.statuscode))
	}
}
