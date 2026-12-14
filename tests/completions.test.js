import test from 'node:test'
import assert from 'node:assert/strict'
import { variableCompletion } from '../src/services/completions.js'

const symbols = [
	{ alias: 'c1', name: 'preis', line: 2, source: 'preis = 90 EUR', value: '90,00 €' },
	{ alias: 'c1', name: 'reise', line: 5, source: 'reise = subtotal()', value: '270,00 €' },
	{ alias: 'c2', name: 'preis', line: 3, source: 'preis = 80 EUR', value: '80,00 €' },
]

test('variable suggestions include their source and keep other areas qualified', () => {
	const local = variableCompletion('Hotel: 3 * pr', 'Hotel: 3 * pr'.length, symbols, 'c1')
	assert.deepEqual(local.options.map(option => option.label), ['preis'])
	assert.match(local.options[0].source, /c1 · row 2: preis = 90 EUR/)
	assert.deepEqual([local.options[0].line, local.options[0].alias], [2, 'c1'])
	assert.equal(local.from, 'Hotel: 3 * '.length)
	const other = variableCompletion('c2.pr', 5, symbols, 'c1')
	assert.deepEqual(other.options.map(option => option.label), ['c2.preis'])
	assert.deepEqual([other.options[0].line, other.options[0].alias], [3, 'c2'])
	assert.equal(other.from, 0)
	assert.deepEqual(variableCompletion('c1.', 3, symbols, 'c1').options.map(option => option.label), ['c1.preis', 'c1.reise'])
})

test('suggestions stay out of definition names, notes and comments', () => {
	for (const source of ['pr = 1', '# pr', '// pr', 'Notiz mit pr', 'Hotel: 3 // pr']) {
		assert.equal(variableCompletion(source, source === 'pr = 1' ? 2 : source.length, symbols, 'c1'), null, source)
	}
})

test('ordinary edits can skip loading the sheet symbol index', () => {
	for (const source of ['// note', 'price = 20', '5 + 2']) {
		assert.equal(variableCompletion(source, source.length, () => assert.fail(source), 'c1'), null)
	}
	assert.equal(variableCompletion('3 * pr', 6, () => symbols, 'c1').options[0].label, 'preis')
})

test('exact variable names remain visible alongside longer matching names', () => {
	const names = [
		{ alias: 'c2', name: 'test', line: 3, source: 'test=4', value: '4' },
		{ alias: 'c2', name: 'test5', line: 4, source: 'test5=4', value: '4' },
	]
	const local = variableCompletion('5+test', 6, names, 'c2')
	assert.deepEqual(local.options.map(option => option.label), ['test', 'test5'])
	assert.equal(local.options[0].value, '4')
	assert.equal(local.options[0].source, 'c2 · row 3: test=4')
	assert.deepEqual([local.from, local.to], [2, 6])
	const qualified = variableCompletion('5+c2.test', 9, names, 'c1')
	assert.deepEqual(qualified.options.map(option => option.label), ['c2.test', 'c2.test5'])
	assert.deepEqual(variableCompletion('preis', 5, symbols, 'c1').options.map(option => option.label), ['preis'])
})

test('word operators allow variable suggestions without offering them in ordinary prose', () => {
	const duration = [{ alias: 'c1', name: 'dauer', line: 1, source: 'dauer = 5 h', value: '5 h' }, ...symbols]
	for (const source of ['Jetzt vor da', 'Heute in da', '09:00 nach da', 'in da', 'vor da', 'von da', 'preis plus pr', 'x = Jetzt vor da', 'Dauer: Jetzt vor da']) {
		assert.ok(variableCompletion(source, source.length, duration, 'c1'), source)
	}
	for (const source of ['Notiz vor da', 'Notiz in da', 'Text pro pr', '# Jetzt vor da', 'Jetzt vor 5 h // da']) assert.equal(variableCompletion(source, source.length, duration, 'c1'), null, source)
})

test('percentage and calendar questions offer source-aware variables in operand positions', () => {
	for (const source of ['20 sind wie viel Prozent von pr', 'preis nach pr', 'von preis auf pr', 'preis mit pr', '100 sind pr', 'Tage seit pr', 'Tage zwischen pr', 'Wochentag von pr', 'Kalenderwoche am pr']) {
		assert.equal(variableCompletion(source, source.length, symbols, 'c1')?.options[0].label, 'preis', source)
	}
	for (const source of ['Notiz ist pr', 'Text nach pr', 'Notiz seit pr', 'Text mit pr']) assert.equal(variableCompletion(source, source.length, symbols, 'c1'), null, source)
})
