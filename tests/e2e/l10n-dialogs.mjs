import assert from 'node:assert/strict'

const labels = {
	en: { button: 'Edit counter', dialog: 'Edit counter', value: 'Counter value', step: 'Step', cancel: 'Cancel', save: 'Save', error: 'Enter a valid number without thousands separators.' },
	de: { button: 'Zähler bearbeiten', dialog: 'Zähler bearbeiten', value: 'Zählerstand', step: 'Schrittweite', cancel: 'Abbrechen', save: 'Speichern', error: 'Bitte eine gültige Zahl ohne Tausendertrennzeichen eingeben.' },
}

export async function verifyCounterDialogLanguage(page, language) {
	const text = labels[language]
	const counter = page.locator('.counter-row')
	await counter.locator('.counter-title').focus()
	await counter.getByRole('button', { name: text.button, exact: true }).click()
	const dialog = page.getByRole('dialog', { name: text.dialog, exact: true })
	const value = dialog.getByLabel(text.value, { exact: true })
	const step = dialog.getByLabel(text.step, { exact: true })
	assert.equal(await value.inputValue(), '0')
	assert.equal(await step.inputValue(), '1')
	for (const name of [text.cancel, text.save]) {
		const action = dialog.getByRole('button', { name, exact: true })
		await action.waitFor()
		assert.ok(await action.evaluate(button => {
			const range = document.createRange()
			range.selectNodeContents(button.querySelector('.button-vue__text') || button)
			const label = range.getBoundingClientRect()
			const box = button.getBoundingClientRect()
			return label.width > 0 && label.left >= box.left - 1 && label.right <= box.right + 1
		}), 'Clipped dialog action: ' + name)
	}
	await value.fill('x')
	const error = dialog.getByRole('alert').filter({ hasText: text.error })
	await error.waitFor()
	assert.equal(await error.innerText(), text.error)
	assert.ok(await dialog.getByRole('button', { name: text.save, exact: true }).isDisabled())
	await dialog.getByRole('button', { name: text.cancel, exact: true }).click()
	await dialog.waitFor({ state: 'hidden' })
}

export async function verifyTemplateLabels(page, language, { origin, user, headers }) {
	const { defaultTemplates, parseTemplates, updatedDefaultTemplates } = await import('../../src/services/calculation-templates.js')
	const defaults = defaultTemplates()
	const englishTitles = ['Direct proportion', 'Inverse proportion', 'Percentage of a value', 'Discount', 'VAT: net to gross', 'VAT: gross to net']
	const api = page.context().request
	const settings = await api.get(origin + '/index.php/apps/cocalculator/api/settings', { headers })
	assert.ok(settings.ok())
	const folder = (await settings.json()).storage_folder || '/CoCalculator'
	const path = [user, ...folder.split('/').filter(Boolean), 'Vorlagen.cocalc-templates.json'].map(encodeURIComponent).join('/')
	const libraryUrl = origin + '/remote.php/dav/files/' + path
	const library = await api.get(libraryUrl, { headers })
	assert.ok(library.ok() || library.status() === 404)
	const stored = library.ok() ? await library.text() : null
	const sourceTemplates = stored === null ? defaults : updatedDefaultTemplates(parseTemplates(stored))
	const list = page.locator('.cocalculator-templates-table')
	await list.waitFor()
	const rows = list.locator('.cocalculator-template-row')
	assert.equal(await rows.count(), sourceTemplates.length)
	let example
	for (const [index, template] of sourceTemplates.entries()) {
		const match = defaults.findIndex(supplied => ['id', 'title', 'description', 'source'].every(key => supplied[key] === template[key]))
		const title = language === 'en' && match !== -1 ? englishTitles[match] : template.title
		assert.equal(await rows.nth(index).locator('.cocalculator-template-title').innerText(), title)
		if (match !== -1 && !example) example = { index, title, source: template.source }
	}
	if (example) {
		await rows.nth(example.index).getByRole('button').click()
		const dialog = page.getByRole('dialog', { name: language === 'en' ? 'Edit template' : 'Vorlage bearbeiten', exact: true })
		assert.equal(await dialog.locator('#template-editor-title').inputValue(), example.title)
		assert.equal(await dialog.locator('#template-editor-source').inputValue(), example.source)
		await dialog.getByRole('button', { name: language === 'en' ? 'Cancel' : 'Abbrechen', exact: true }).click()
		await dialog.waitFor({ state: 'hidden' })
	}
	const after = await api.get(libraryUrl, { headers })
	assert.equal(after.status(), library.status())
	if (stored !== null) assert.equal(await after.text(), stored)
}

export async function verifyEditorLanguage(page, language) {
	const english = language === 'en'
	const area = page.locator('.calc-editor').first()
	const output = area.getByRole('button', { name: english ? 'Copy, insert or drag 40 into the area' : '40 kopieren, einfügen oder in den Rechenbereich ziehen', exact: true })
	await output.first().waitFor()
	const hint = await page.locator('.calc-editor + .sr-only').first().innerText()
	assert.ok(hint.includes(english ? 'Enter calculations and notes one row at a time.' : 'Rechnungen und Notizen zeilenweise eingeben.'))
	const first = area.locator('.cm-content .cm-line').first()
	await first.click()
	await page.keyboard.press('Home')
	await page.keyboard.press('Shift+End')
	const toolbar = page.getByRole('toolbar', { name: english ? 'Format selection' : 'Auswahl formatieren', exact: true })
	await toolbar.getByRole('button', { name: english ? 'Bold' : 'Fett', exact: true }).waitFor()
	await toolbar.getByRole('button', { name: english ? 'Text color' : 'Textfarbe', exact: true }).click()
	const palette = page.getByRole('group', { name: english ? 'Text color' : 'Textfarbe', exact: true })
	await palette.getByRole('button', { name: english ? 'Text color: Blue' : 'Textfarbe: Blau', exact: true }).waitFor()
	await first.click()
	await toolbar.waitFor({ state: 'hidden' })
}

export async function verifyRowMenuLanguage(page, language) {
	const english = language === 'en'
	const areaActions = page.getByRole('button', { name: english ? 'Actions for c1' : 'Aktionen für c1', exact: true }).first()
	await areaActions.press('Enter')
	const deleteLabel = english ? 'Delete sheet' : 'Blatt löschen'
	const remove = page.getByRole('menuitem', { name: deleteLabel, exact: true })
	await remove.waitFor()
	if (await remove.isEnabled()) {
		await remove.press('Enter')
		const dialog = page.getByRole('dialog', { name: deleteLabel, exact: true })
		await dialog.locator(':focus').waitFor()
		await dialog.getByRole('button', { name: english ? 'Cancel' : 'Abbrechen', exact: true }).press('Enter')
		await dialog.waitFor({ state: 'hidden' })
		await areaActions.press('Enter')
	}
	await page.getByRole('menuitem', { name: english ? 'Sheet settings' : 'Blatteinstellungen', exact: true }).press('Enter')
	await page.getByRole('menuitem', { name: english ? 'Move' : 'Verschieben', exact: true }).waitFor()
	await page.keyboard.press('Escape')
	const label = english ? 'Actions for row 1' : 'Aktionen für Zeile 1'
	await page.getByRole('button', { name: label, exact: true }).press('Enter')
	const menu = page.getByRole('menu', { name: label, exact: true })
	const field = menu.getByRole('textbox', { name: english ? 'Search the insert menu…' : 'Einfügemenü durchsuchen …', exact: true })
	const cut = english ? 'Cut row' : 'Zeile ausschneiden'
	await field.fill(cut)
	const results = menu.getByRole('listbox', { name: english ? 'Search results' : 'Suchergebnisse' })
	await results.getByText(cut, { exact: true }).waitFor()
	const query = 'xyz-<&>-123'
	await field.fill(query)
	await menu.getByText(english ? `No results for “${query}”` : `Keine Treffer für „${query}“`, { exact: true }).waitFor()
	await field.press('Escape')
	assert.equal(await field.inputValue(), '')
	await menu.getByRole('menuitem', { name: english ? 'Variables & values' : 'Variablen & Werte', exact: true }).waitFor()
	await field.press('Escape')
	await menu.waitFor({ state: 'hidden' })
}
