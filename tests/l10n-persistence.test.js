import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getLanguage, register, setLanguage, unregister } from '@nextcloud/l10n'
import { createEncryptionContext } from '../src/services/encryption.js'
import { validateSurfaceColor } from '../src/services/surface-colors.js'
import { invalidTableMessage } from '../src/services/table-rows.js'

test('encryption and sheet validation report errors in the current account language', async () => {
	const previousLanguage = getLanguage()
	const translations = JSON.parse(readFileSync(new URL('../l10n/de.json', import.meta.url))).translations
	try {
		for (const [language, password, color, header] of [
			['en', 'The password must contain at least 6 characters.', 'Invalid sheet color.', 'Invalid table header.'],
			['de', 'Das Kennwort muss mindestens 6 Zeichen haben.', 'Die Blattfarbe ist ungültig.', 'Der Tabellenkopf ist ungültig.'],
		]) {
			unregister('cocalculator')
			setLanguage(language)
			if (language === 'de') register('cocalculator', translations)
			await assert.rejects(createEncryptionContext('abcde'), { message: password })
			assert.throws(() => validateSurfaceColor('invalid'), { message: color })
			assert.equal(invalidTableMessage('header'), header)
		}
	} finally {
		unregister('cocalculator')
		setLanguage(previousLanguage)
	}
})
