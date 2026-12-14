import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorSelection, Text } from '@codemirror/state'
import { calculate, formatSourceValue, sumValues } from '../src/engine.js'
import { createDocument, serializeDocument, setContainerText } from '../src/document.js'
import { inputFieldToken } from '../src/services/inline-annotations.js'
import { referenceToken } from '../src/services/line-references.js'
import { selectedSourceLines, selectionStatistics } from '../src/services/selection-statistics.js'

function sheet(source, settings = {}, inlineNotes = {}) {
	const lines = source.split('\n'), ids = lines.map((_, index) => `line${index}`)
	const area = { id: 'a', alias: 'c1', text: source, lineIds: ids, inlineNotes }
	const rows = calculate([area], settings)[0].rows
	return { area, rows, ids, doc: Text.of(lines), lines: rows.map((row, index) => ({ id: row.id, source: row.source, number: index + 1 })) }
}
const summary = (source, settings = {}) => { const s = sheet(source, settings); return selectionStatistics(s.rows, s.lines, settings) }

test('selection endpoints, reversed drags and partial boundary lines select whole rows', () => {
	const s = sheet('10+5\n20+5\n30+5')
	const range = EditorSelection.range(1, s.doc.line(3).from)
	const selected = selectedSourceLines(s.doc, [range], s.ids)
	assert.deepEqual(selected.map(line => line.number), [1, 2])
	assert.deepEqual(selectedSourceLines(s.doc, [EditorSelection.range(range.to, range.from)], s.ids), selected)
	const result = selectionStatistics(s.rows, selected)
	assert.equal(result.sumText, '40')
	assert.equal(result.count, 2)
})

test('disjoint and overlapping ranges count each row once and ignore bare cursors', () => {
	const s = sheet('10\n20\n30\n40\n50')
	const lines = selectedSourceLines(s.doc, [EditorSelection.range(0, 4), EditorSelection.range(1, 6), EditorSelection.range(s.doc.line(4).from, s.doc.line(4).to), EditorSelection.cursor(s.doc.length)], s.ids)
	assert.deepEqual(lines.map(line => line.number), [1, 2, 4])
	assert.equal(selectionStatistics(s.rows, lines).sumText, '70')
	assert.equal(selectionStatistics(s.rows, lines).count, 3)
})

test('requires multiple actual source rows and at least one numeric calculation', () => {
	const s = sheet('10\n')
	assert.equal(selectionStatistics(s.rows, selectedSourceLines(s.doc, [EditorSelection.range(0, s.doc.length)], s.ids)), null, 'newline ending does not include the trailing free line')
	assert.equal(selectionStatistics(s.rows, selectedSourceLines(s.doc, [EditorSelection.cursor(1)], s.ids)), null)
	assert.equal(summary('# Notes\nJust text\nsubtotal()'), null)
	assert.equal(summary('a = 10\nb = 20'), null)
})

test('exact decimal sums include zero results', () => {
	const result = summary('0,1\n0,2\n0')
	assert.equal(result.count, 3)
	assert.equal(result.sumText, '0,3')
	const zeros = summary('0\n0')
	assert.equal(zeros.sumText, '0')
})

test('display rounding keeps exact internal sum precision', () => {
	const result = summary('0,1234567890123456789 EUR\n0,2 EUR')
	assert.equal(result.sumText, '0,32 €')
	assert.equal(result.sum.n.toString(), '0.3234567890123456789')
	const english = summary('1.25\n2.5', { numberFormat: 'en-US' })
	assert.equal(english.sumText, '3.75')
})

test('compatible units convert into the first selected unit and preserve durations/percentages', () => {
	const distance = summary('1 km\n500 m\n250 m')
	assert.equal(distance.sumText, '1,75 km')
	assert.equal(summary('2 h\n30 min').sumText, '2,5 h')
	assert.equal(summary('10%\n20%\n30%').sumText, '60 %')
	assert.equal(summary('1 EUR/h\n2 EUR/h').sumText, '3 EUR/h')
})

test('unrelated units/currencies and mixed percentages give no partial sum', () => {
	for (const source of ['10 EUR\n20 USD', '2 kg\n5 m', '1\n20%', '1 EUR/h\n2 EUR']) {
		const result = summary(source)
		assert.ok(result.error)
		assert.equal(result.sum, null)
		assert.equal(result.sumText, '—')
		assert.equal(result.count, 2)
	}
})

test('excludes definitions, subtotals, total and tag summaries to retain counting rules', () => {
	const result = summary('a = 99\n10 #Todo\n20 #Todo\nsubtotal()\nzwischen = subtotal()\ntotal()\ngesamt = total()\ntagsum("Todo")\ntagaverage("Todo")\n# Heading\n// Comment\n')
	assert.equal(result.sumText, '30')
	assert.equal(result.count, 2)
	assert.equal(result.excludedCount, 10)
})

test('omits errors, temporal/text/boolean/temperature results and empty decisions from the sum', () => {
	const result = summary('10\n0\n1 / 0\nif false then 999\n"hello"\ntrue\nheute\njetzt\nweekday(heute)\n1 Monat + 2 Tage\n25 °C')
	assert.equal(result.count, 2)
	assert.equal(result.sumText, '10')
	assert.equal(result.excludedCount, 9)
})

test('uses current full-sheet variables, references and numeric field values instead of reparsing selected text', () => {
	const token = inputFieldToken('field')
	const s = sheet(`preis = ${token}\npreis * 2\n${referenceToken('line1')} + 1`, {}, { line0: [{ id: 'field', type: 'input', from: 8, to: 8 + token.length, title: 'Preis', description: '', value: '12' }] })
	const result = selectionStatistics(s.rows, s.lines.slice(1))
	assert.equal(result.sumText, '49')
	assert.equal(result.count, 2)
	const updated = calculate([{ ...s.area, inlineNotes: { line0: [{ ...s.area.inlineNotes.line0[0], value: '20' }] } }])[0].rows
	assert.equal(selectionStatistics(updated, s.lines.slice(1)).sumText, '81')
})

test('avoids stale values after edits/moves and catches aggregate overflow', () => {
	const previous = sheet('10\n20\n30'), next = sheet('100\n20\n30')
	const result = selectionStatistics(next.rows, previous.lines)
	assert.equal(result.sumText, '50')
	assert.equal(result.excludedCount, 1)
	assert.equal(selectionStatistics(next.rows, previous.lines.map(line => ({ ...line, id: 'missing' }))), null)
	assert.ok(summary('9e999\n9e999').error)
})

test('selection statistics never change source, settings, timestamps, metadata or stored results', () => {
	const document = createDocument()
	setContainerText(document.containers[0], '10\n20\nsubtotal()')
	const serialized = serializeDocument(document), rows = calculate(document.containers, document.settings)[0].rows
	const original = rows.map(row => [row.id, row.source, row.value && formatSourceValue(row.value), row.result])
	selectionStatistics(rows, rows.map((row, index) => ({ id: row.id, source: row.source, number: index + 1 })))
	assert.equal(serializeDocument(document), serialized)
	assert.deepEqual(rows.map(row => [row.id, row.source, row.value && formatSourceValue(row.value), row.result]), original)
	assert.equal(sumValues([]), null)
})
