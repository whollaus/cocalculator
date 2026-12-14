import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getLanguage, register, setLanguage, unregister } from '@nextcloud/l10n'
import { calculate, createLineParseCache } from '../src/engine.js'

test('localized diagnostics preserve cycle propagation and literal table cells in both accounts', () => {
	const language = getLanguage()
	const catalog = JSON.parse(readFileSync(new URL('../l10n/de.json', import.meta.url))).translations
	const area = { id: 'area', alias: 'c1', text: 'a = b\nb = a\n1 / 0\nmissing + 1\ntabellenzeile("hello"; "=1 / 0")' }
	const parseCache = createLineParseCache()
	try {
		for (const [locale, cycle, zero, undefinedVar] of [
			['de', 'Kreisbezug bei c1.a', 'Division durch null', 'Variable „missing“ ist nicht definiert'],
			['en', 'Circular reference at c1.a', 'Division by zero', 'Undefined variable “missing”'],
		]) {
			unregister('cocalculator')
			setLanguage(locale)
			if (locale === 'de') register('cocalculator', catalog)
			const [{ rows }] = calculate([area], {}, { parseCache })
			assert.deepEqual(rows.slice(0, 4).map(row => row.error), [cycle, cycle, zero, undefinedVar])
			assert.equal(rows[4].table.cells[0].result, 'hello')
			assert.equal(rows[4].table.cells[1].error, zero)
		}
	} finally {
		unregister('cocalculator')
		setLanguage(language)
	}
})
