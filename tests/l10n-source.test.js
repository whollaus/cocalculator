import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { createDocument, serializeDocument, setContainerText } from '../src/document.js'
import { counterSource } from '../src/services/counter-rows.js'

// A fresh process makes Intl use the requested default locale before the engine loads.
const openSheet = `
import { readFileSync } from 'node:fs'
import { getLanguage, register, setLanguage } from '@nextcloud/l10n'
const language = process.argv[1]
setLanguage(language)
if (language === 'de') register('cocalculator', JSON.parse(readFileSync('l10n/de.json', 'utf8')).translations)
const { parseDocument, serializeDocument } = await import('./src/document.js')
const { calculate } = await import('./src/engine.js')
const sheet = parseDocument(readFileSync(0, 'utf8'))
const rows = calculate(sheet.containers, sheet.settings)[0].rows
process.stdout.write(JSON.stringify({ language: getLanguage(), locale: Intl.NumberFormat().resolvedOptions().locale,
  file: serializeDocument(sheet), results: rows.map(row => row.result) }))
`

for (const [numberFormat, decimal] of [['de-AT', '1,5'], ['en-US', '1.5']]) {
	test(`same .cocalc bytes, formula aliases and line references in both locales (${numberFormat} sheet)`, () => {
		const sheet = createDocument()
		sheet.settings.numberFormat = numberFormat
		sheet.settings.timezone = 'Europe/Vienna'
		sheet.title = 'Preise & Märkte'
		const lines = [
			'preis = ' + decimal,
			'preis * 2',
			'@{double} + 2',
			'summe(1; 2)',
			'sum(1; 2)',
			'if true then 2 else 3',
			'wenn wahr dann 2 sonst 3',
			counterSource({ title: 'Freie Eingabe & Grüße', value: '1.5', step: '0.5' }),
		]
		setContainerText(sheet.containers[0], lines.join('\n'), ['variable', 'double', 'reference', 'de-sum', 'en-sum', 'en-if', 'de-if', 'counter'])
		const source = serializeDocument(sheet)
		for (const [locale, expectedLocale] of [['de_AT.UTF-8', 'de-AT'], ['en_US.UTF-8', 'en-US']]) {
			const child = spawnSync(process.execPath, ['--input-type=module', '-e', openSheet, expectedLocale.slice(0, 2)], {
				cwd: new URL('../', import.meta.url), input: source, encoding: 'utf8', env: { ...process.env, LANG: locale, LC_ALL: locale },
			})
			assert.equal(child.status, 0, child.stderr)
			const opened = JSON.parse(child.stdout)
			assert.equal(opened.locale, expectedLocale)
			assert.equal(opened.language, expectedLocale.slice(0, 2))
			assert.equal(opened.file, source)
			assert.deepEqual(opened.results.slice(0, 7), [decimal, '3', '5', '3', '3', '2', '2'])
		}
	})
}
