import test from 'node:test'
import assert from 'node:assert/strict'
import Decimal from 'decimal.js'
import { sortChartSources } from '../src/services/chart-source-sort.js'

const source = (id, label, typeLabel, number, text = number) => ({ id, label, typeLabel, text, value: number === null ? null : { n: new Decimal(number) } })
const ids = rows => rows.map(row => row.id)
test('source sorting uses natural titles and types without mutating sheet order', () => {
	const rows = [source('a', 'Tracker 10', 'Tracker', 10), source('b', 'Äpfel', 'Variable', 2), source('c', 'Tracker 2', 'Tracker', 3)]
	assert.deepEqual(ids(sortChartSources(rows, 'title', 1)), ['b', 'c', 'a'])
	assert.deepEqual(ids(sortChartSources(rows, 'title', -1)), ['a', 'c', 'b'])
	assert.deepEqual(ids(sortChartSources(rows, 'type', 1)), ['c', 'a', 'b'])
	assert.deepEqual(ids(sortChartSources(rows, 'type', -1)), ['b', 'c', 'a'])
	assert.deepEqual(ids(rows), ['a', 'b', 'c'])
	assert.equal(sortChartSources(rows, '', 1), rows)
})
test('values sort numerically with Decimal precision and missing/error values last', () => {
	const rows = [source('large', 'A', 'Variable', '1000.5', '1.000,50 €'), source('small', 'B', 'Variable', '9.5', '9,50 €'), source('negative', 'C', 'Variable', -2), source('timer', 'D', 'Timer', 60, '1:00:00'), source('missing', 'E', 'Variable', null), { ...source('error', 'F', 'Variable', 10000), error: 'Fehler' }]
	assert.deepEqual(ids(sortChartSources(rows, 'value', 1)), ['negative', 'small', 'timer', 'large', 'missing', 'error'])
	assert.deepEqual(ids(sortChartSources(rows, 'value', -1)), ['large', 'timer', 'small', 'negative', 'missing', 'error'])
	const precise = [source('b', 'B', 'Variable', '9007199254740992.0001'), source('a', 'A', 'Variable', '9007199254740992.0002')]
	assert.deepEqual(ids(sortChartSources(precise, 'value', 1)), ['b', 'a'])
})

test('line sorting uses row numbers rather than their textual order', () => {
 const rows = [{ ...source('ten', 'A', 'Tabelle', 1), lineNumber: 10 }, { ...source('two', 'B', 'Tracker', 2), lineNumber: 2 }]
 assert.deepEqual(ids(sortChartSources(rows, 'line', 1)), ['two', 'ten'])
 assert.deepEqual(ids(sortChartSources(rows, 'line', -1)), ['ten', 'two'])
})

test('column sorting orders table column numbers and keeps other source types last', () => {
 const rows = [{ ...source('row', 'A', 'Tabellensumme', 1), type: 'table-row' }, { ...source('ten', 'B', 'Tabellenspaltensumme', 2), type: 'table', column: 10 }, { ...source('two', 'C', 'Tabellenspaltensumme', 3), type: 'table', column: 2 }]
 assert.deepEqual(ids(sortChartSources(rows, 'column', 1)), ['two', 'ten', 'row'])
 assert.deepEqual(ids(sortChartSources(rows, 'column', -1)), ['ten', 'two', 'row'])
})
