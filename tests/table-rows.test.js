import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { displayHabitUnit } from '../src/services/habit-display.js'
import { getHabitPropertyList, writeHabitSource } from '../src/services/habit-rows.js'
import { calculate } from '../src/engine.js'
import { cloneDocument, createDocument, DOCUMENT_VERSION, ENGINE_VERSION, sheetTitle } from '../src/document.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { selectionStatistics } from '../src/services/selection-statistics.js'
import { invalidTableMessage, readTableSource, resizeTableLine, tableBlockSource, tableColumnsAbove, tableEndOverhang, tableSections, tableSource } from '../src/services/table-rows.js'

const area = text => ({ id: 'a', alias: 'c1', text, lineIds: text.split('\n').map((_, index) => `l${index}`) })
const resultOf = text => calculate([area(text)], {})[0]
const cell = (row, index) => row.table.cells[index]

test('tracker units agree in statistics, table formulas and column totals for zero, one and two', () => {
	const checkboxUnits = [
		['Tage', 'Tag'], ['Workouts', 'Workout'], ['Einheiten', 'Einheit'], ['Aufgaben', 'Aufgabe'],
		['Gläser', 'Glas'], ['Seiten', 'Seite'], ['Mal', 'Mal'],
	]
	const numericUnits = [
		['Stunden', 'Stunde'], ['Minuten', 'Minute'], ['Kilometer', 'Kilometer'], ['Meter', 'Meter'],
		['Liter', 'Liter'], ['Milliliter', 'Milliliter'], ['Kilogramm', 'Kilogramm'], ['Gramm', 'Gramm'],
		['Schritte', 'Schritt'], ['Seiten', 'Seite'], ['Kalorien', 'Kalorie'], ['Euro', 'Euro'],
		['Punkte pro Runde', 'Punkte pro Runde'],
	]
	for (const [valueType, units] of [['check', checkboxUnits], ['number', numericUnits]]) {
		for (const [unit, singular] of units) {
			for (const count of [0, 1, 2]) {
				const entries = Object.fromEntries(['2026-12-01', '2026-12-02'].slice(0, count).map(day => [day, 1]))
				const rows = resultOf([
					writeHabitSource({ title: 'test', entries, options: { valueType, unit } }),
					tableSource('row', ['=test']),
					tableSource('footer', ['']),
				].join('\n')).rows
				const label = count === 1 ? singular : unit
				const expected = count + ' ' + label
				assert.equal(displayHabitUnit(unit, count), label)
				assert.equal(rows[0].result, expected)
				assert.equal(getHabitPropertyList(rows[0].habit).find(item => item.rawName === 'gesamt').valueText, expected)
				assert.equal(cell(rows[1], 0).result, expected)
				assert.equal(cell(rows[2], 0).result, expected)
			}
		}
	}
})

test('custom tracker forms follow the referenced quantity through formulas and table aggregates', () => {
	const tracker = (title, entries, unitSingular) => writeHabitSource({
		title, entries, options: { mode: 'count', unit: 'Runden', unitSingular },
	})
	for (const [entries, expected] of [[[0, 0], '0 Runden'], [[1, 0], '1 Runde'], [[1, 1], '2 Runden']]) {
		const rows = resultOf([
			tracker('test', entries, 'Runde'), tracker('andere', [1], 'Trainingsrunde'),
			tableSource('row', ['=test', '=test.gesamt', '=andere', '=test * 2 / 2', '=test.tage']),
			tableSource('footer', []),
		].join('\n')).rows
		assert.equal(rows[0].result, expected)
		assert.equal(getHabitPropertyList(rows[0].habit).find(item => item.rawName === 'gesamt').valueText, expected)
		for (const row of rows.slice(2)) {
			assert.deepEqual(row.table.cells.slice(0, 4).map(cell => cell.result), [expected, expected, '1 Trainingsrunde', expected])
			assert.match(row.table.cells[4].result, /Kästchen$/)
		}
	}
	const rows = resultOf([tracker('test', [1], 'Runde'), tableSource('row', ['=test']),
		tableSource('row', ['=test']), tableSource('footer', []), 'tabellendurchschnitt()'].join('\n')).rows
	assert.equal(cell(rows[3], 0).result, '2 Runden')
	assert.equal(cell(rows[4], 0).result, '1 Runde')
})

test('table cell references resolve forward and within a row without reporting a false cycle', () => {
	const result = resultOf([
		tableSource('row', ['Forward', '=@{l1_c2} * 2']),
		tableSource('row', ['Base', '10', '=@{l1_c2} + 5']),
		'tabellensumme()',
	].join('\n'))
	assert.equal(cell(result.rows[0], 1).result, '20')
	assert.equal(cell(result.rows[1], 2).result, '15')
	assert.equal(cell(result.rows[2], 1).result, '30')
	const circular = resultOf([tableSource('row', ['A', '=@{l1_c2} + 1']), tableSource('row', ['B', '=@{l0_c2} + 1'])].join('\n'))
	assert.match(cell(circular.rows[0], 1).error, /Kreisbezug/)
	assert.match(cell(circular.rows[1], 1).error, /Kreisbezug/)
})

test('only explicit table formulas resolve names and operators, while amounts total directly', () => {
	const { rows } = resultOf(['tracker("test")', 'preis = 8+8',
		tableSource('header', ['=test', 'Wert']),
		tableSource('row', ['test', '=test', 'preis', '=preis', '8+8', '=8+8', '-2,5', '12,5 %']),
		tableSource('row', ['', '', '', '', '', '', '3,5', '7,5 %']),
		'tabellensumme()', 'preis * 2', 'test'].join('\n'))
	const cells = rows[3].table.cells
	assert.deepEqual(cells.slice(0, 6).map(c => c.result), ['test', '0 Tage', 'preis', '16', '8+8', '16'])
	assert.equal(rows[2].table.cells[0].value, undefined)
	assert.deepEqual(rows[5].table.cells.slice(0, 7).map(c => c.result), ['', '0 Tage', '', '16', '', '16', '1'])
	assert.equal(rows[5].table.cells[7].value.percent, true)
	assert.equal(rows[6].result, '32')
	assert.equal(rows[7].result, '0 Tage')
	const invalid = resultOf(tableSource('row', ['=unbekannt', '=8+', '8+', ' =8+1 '])).rows[0].table.cells
	assert.match(invalid[0].error, /nicht definiert/)
	assert.ok(invalid[1].error)
	assert.equal(invalid[2].value, null)
	assert.equal(invalid[3].result, '9')
})

test('document and engine versions stay put for source-only tables', () => {
	assert.equal(DOCUMENT_VERSION, 12)
	assert.equal(ENGINE_VERSION, 13)
})

test('table source keeps JSON cells, empty cells and a comment suffix', () => {
	assert.deepEqual(readTableSource('tabellenkopf("Pos"; "Betrag"; "Notiz")'), { role: 'header', cells: ['Pos', 'Betrag', 'Notiz'], prefix: '', suffix: '' })
	assert.deepEqual(readTableSource('  tabellenzeile("Hotel"; "=2 * 90 EUR"; "") // intern'), { role: 'row', cells: ['Hotel', '=2 * 90 EUR', ''], prefix: '  ', suffix: ' // intern' })
	assert.deepEqual(readTableSource('tabellensumme()'), { role: 'footer', kind: 'sum', cells: [], prefix: '', suffix: '' })
	assert.deepEqual(readTableSource('tabellensumme(""; "")'), { role: 'footer', kind: 'sum', cells: ['', ''], prefix: '', suffix: '' })
	assert.deepEqual(readTableSource('tabellensumme("x")').cells, ['x'])
	assert.equal(readTableSource('tableheader("A"; "B")').role, 'header')
	assert.equal(readTableSource('tablerow("a"; "b")').role, 'row')
	assert.equal(readTableSource('tablefooter()').role, 'footer')
	assert.equal(readTableSource('tablefooter()').kind, 'sum')
	assert.equal(readTableSource('tabellendurchschnitt()').kind, 'average')
	assert.equal(readTableSource('tableaverage()').kind, 'average')
	assert.equal(readTableSource('tabellenmedian()').kind, 'median')
	assert.equal(readTableSource('tabellenminimum()').kind, 'min')
	assert.equal(readTableSource('tabellenmaximum()').kind, 'max')
	assert.equal(readTableSource('tabellenanzahl()').kind, 'count')
	assert.deepEqual(readTableSource('tabellenzeile("a";; "b")').cells, ['a', '', 'b'])
	assert.equal(tableSource('row', ['Hotel', '=2 * 90 EUR']), 'tabellenzeile("Hotel"; "=2 * 90 EUR")')
	assert.equal(tableSource('footer'), 'tabellensumme()')
	assert.equal(tableSource('footer', ['', '']), 'tabellensumme(""; "")')
	const block = tableBlockSource(2).split('\n')
	assert.equal(block.length, 3)
	assert.equal(block[2], 'tabellensumme(""; "")')
	for (const source of ['tabellenkopf()', 'tabellensumme(1)', 'tabellenzeile(1; 2)', 'tabellenzeile("a", "b")', 'tabellenzeile("a"', 'Kosten: tabellenzeile("a"; "b")', `tabellenzeile(${Array(101).fill('"a"').join('; ')})`, `tabellensumme(${Array(101).fill('""').join('; ')})`, `tabellenzeile(${JSON.stringify('a'.repeat(181))})`]) {
		assert.equal(readTableSource(source), null, source)
	}
	assert.equal(readTableSource(`tabellenzeile(${Array(100).fill('"a"').join('; ')})`)?.cells.length, 100)
})

test('a footer sums only the contiguous data rows and ignores the header', () => {
	const result = resultOf([
		'tabellenkopf("Pos"; "Betrag"; "Notiz")',
		'tabellenzeile("Hotel"; "=2 * 90 EUR"; "inkl.")',
		'tabellenzeile("Taxi"; "15 EUR"; "")',
		'tabellensumme()',
	].join('\n'))
	assert.equal(result.rows[0].kind, 'table-header')
	assert.equal(result.rows[1].kind, 'table-row')
	assert.equal(result.rows[3].kind, 'table-footer')
	assert.equal(cell(result.rows[1], 1).result, '180,00 €')
	assert.equal(cell(result.rows[1], 1).sourceValue, '180 €')
	assert.equal(cell(result.rows[3], 0).result, '')
	assert.equal(cell(result.rows[3], 0).sourceValue, '')
	assert.equal(cell(result.rows[3], 0).isLabel, true)
	assert.equal(cell(result.rows[3], 0).label, 'Summe')
	assert.equal(cell(result.rows[3], 1).result, '195,00 €')
	assert.equal(cell(result.rows[3], 1).sourceValue, '195 €')
	assert.equal(cell(result.rows[3], 2).result, '')
	assert.equal(cell(result.rows[3], 2).sourceValue, '')
	assert.equal(result.rows[3].result, '195,00 €')
	assert.equal(result.rows[3].error, undefined)
	assert.equal(result.totalText, '—')
	assert.equal(result.error, null)
})

test('a blank line or header splits the sum, and contiguous footers evaluate together', () => {
	const gap = resultOf('tabellenzeile("a"; "10 EUR")\n\ntabellenzeile("b"; "7 EUR")\ntabellensumme()')
	assert.equal(cell(gap.rows[3], 1).result, '7,00 €')
	const split = resultOf('tabellenzeile("a"; "10 EUR")\ntabellenkopf("Pos"; "Betrag")\ntabellenzeile("b"; "5 EUR")\ntabellensumme()')
	assert.equal(cell(split.rows[3], 1).result, '5,00 €')
	const multi = resultOf([
		'tabellenkopf("Pos"; "Wert")',
		'tabellenzeile("Alpha"; "10 EUR")',
		'tabellenzeile("Beta"; "20 EUR")',
		'tabellenzeile("Gamma"; "30 EUR")',
		'tabellensumme()',
		'tabellendurchschnitt()',
		'tabellenmedian()',
		'tabellenminimum()',
		'tabellenmaximum()',
		'tabellenanzahl()',
	].join('\n'))
	assert.equal(cell(multi.rows[4], 0).label, 'Summe')
	assert.equal(cell(multi.rows[4], 1).result, '60,00 €')
	assert.equal(multi.rows[4].result, '60,00 €')

	assert.equal(cell(multi.rows[5], 0).label, 'Durchschnitt')
	assert.equal(cell(multi.rows[5], 1).result, '20,00 €')
	assert.equal(multi.rows[5].result, '20,00 €')

	assert.equal(cell(multi.rows[6], 0).label, 'Median')
	assert.equal(cell(multi.rows[6], 1).result, '20,00 €')
	assert.equal(multi.rows[6].result, '20,00 €')

	assert.equal(cell(multi.rows[7], 0).label, 'Minimum')
	assert.equal(cell(multi.rows[7], 1).result, '10,00 €')
	assert.equal(multi.rows[7].result, '10,00 €')

	assert.equal(cell(multi.rows[8], 0).label, 'Maximum')
	assert.equal(cell(multi.rows[8], 1).result, '30,00 €')
	assert.equal(multi.rows[8].result, '30,00 €')

	assert.equal(cell(multi.rows[9], 0).label, 'Anzahl')
	assert.equal(cell(multi.rows[9], 1).result, '3')
	assert.equal(multi.rows[9].result, '3')

	const emptyFooter = resultOf('tabellensumme()')
	assert.equal(emptyFooter.rows[0].table.hint, 'Keine Zeilen zum Summieren.')
})

test('a wider row rounds only the right corner that extends past its neighbor', () => {
	const lines = [
		'tabellenkopf("A"; "B"; "C")',
		'tabellenzeile("1"; "2"; "3"; "4"; "5")',
		'tabellenzeile("1"; "2"; "3"; "4"; "5")',
		'tabellensumme(""; ""; "")',
	]
	const overhang = tableEndOverhang(lines)
	assert.equal(overhang.has(0), false)
	assert.deepEqual(overhang.get(1), { top: true, bottom: false })
	assert.deepEqual(overhang.get(2), { top: false, bottom: true })
	assert.equal(overhang.has(3), false)
	assert.equal(tableEndOverhang(['tabellenzeile("a"; "b")', 'tabellenzeile("c"; "d")']).size, 0)
	assert.deepEqual(tableEndOverhang(['tabellenkopf("A"; "B"; "C"; "D"; "E")', 'tabellenzeile("1"; "2")']).get(0), { top: false, bottom: true })
})

test('a row directly under a footer starts a new sum and keeps the width', () => {
	const lines = ['tabellenkopf("A"; "B")', 'tabellenzeile("x"; "10 EUR")', 'tabellensumme()', 'tabellenzeile("y"; "3 EUR")', 'tabellensumme()']
	const result = resultOf(lines.join('\n'))
	assert.equal(cell(result.rows[2], 1).result, '10,00 €')
	assert.equal(cell(result.rows[4], 1).result, '3,00 €')
	assert.equal(tableColumnsAbove(lines, 4), 2)
	assert.equal(tableColumnsAbove(['tabellenzeile("a"; "b")', '', ''], 3), null)
	assert.equal(tableColumnsAbove(['Hallo'], 1), null)
})

test('text stays text, variables resolve, and a broken column does not become a partial sum', () => {
	const named = resultOf('preis = 10 EUR\ntabellenzeile("Hotel"; "=preis * 2")\ntabellensumme()')
	assert.equal(cell(named.rows[2], 1).result, '20,00 €')
	assert.equal(named.totalText, '—')
	const broken = resultOf('tabellenzeile("Hotel"; "=1 / 0")\ntabellenzeile("Taxi"; "5 EUR")\ntabellensumme()\n8 EUR')
	assert.equal(cell(broken.rows[0], 0).result, 'Hotel')
	assert.match(cell(broken.rows[2], 1).error, /Division durch null/)
	assert.equal(broken.rows[0].error, undefined)
	assert.equal(broken.totalText, '8,00 €')
	assert.equal(broken.error, null)
})

test('mixed units fail one footer cell, and table values stay out of the other sums', () => {
	const mixed = resultOf('tabellenzeile("Hotel"; "10 EUR")\ntabellenzeile("Taxi"; "2 h")\ntabellensumme()')
	assert.match(cell(mixed.rows[2], 1).error, /Unterschiedliche Einheiten/)
	assert.equal(cell(mixed.rows[2], 0).result, '')
	assert.equal(mixed.error, null)
	const outside = resultOf('tabellenzeile("a"; "10 EUR")\nsubtotal()\n5 EUR\n6 EUR\ntotal()')
	assert.equal(outside.rows[1].result, '—')
	assert.equal(outside.rows[4].result, '11,00 €')
	assert.equal(outside.totalText, '11,00 €')
	const selected = selectionStatistics(outside.rows, outside.rows.slice(0, 4).map(row => ({ id: row.id, source: row.source })))
	assert.equal(selected.sumText, '11,00 €')
	assert.equal(selected.count, 2)
	const tagged = resultOf('tabellenzeile("a"; "10 EUR") #Reise\n5 EUR #Reise\ntagsum("Reise")')
	assert.equal(tagged.rows[2].result, '5,00 €')
	const reference = resultOf('tabellenzeile("a"; "10 EUR")\n@{l0}')
	assert.equal(reference.rows[0].result, '10,00 €')
	assert.equal(reference.rows[1].result, '10,00 €')
})

test('table rows calculate and display row sums in the result column', () => {
	const result = resultOf([
		'tabellenkopf("Pos"; "Betrag"; "Zusatz")',
		'tabellenzeile("Pos 1"; "1000"; "=2*3")',
		'tabellenzeile("Hotel"; "180 EUR"; "20 EUR")',
		'tabellenzeile("Text"; "Nur Text"; "")',
		'tabellensumme()',
		'Summe Zeile 2: @{l1}',
		'Hotel einzeln: @{l2_c2}',
	].join('\n'))
	assert.equal(result.rows[1].result, '1.006')
	assert.equal(result.rows[1].sourceValue, '1006')
	assert.equal(result.rows[2].result, '200,00 €')
	assert.equal(result.rows[2].sourceValue, '200 €')
	assert.equal(result.rows[3].result, '')
	assert.equal(result.rows[4].result, '')
	assert.equal(result.rows[5].result, '1.006')
	assert.equal(result.rows[6].result, '180,00 €')
})

test('each line keeps its own columns and the footer sums only the columns it has', () => {
	const lines = [
		'tabellenkopf("A"; "B"; "C"; "D"; "E")',
		'tabellenzeile("Hotel"; "10 EUR"; "inkl.")',
		'tabellenzeile("Taxi"; "5 EUR"; "bar"; "99 EUR")',
		'tabellensumme(""; "")',
	]
	const mixed = resultOf(lines.join('\n'))
	assert.deepEqual(mixed.rows.map(row => row.table.cells.length), [5, 3, 4, 2])
	assert.equal(mixed.rows[0].table.columns, 5)
	assert.equal(mixed.rows[1].table.columns, 3)
	assert.equal(mixed.rows[2].table.columns, 4)
	assert.equal(mixed.rows[3].table.columns, 2)
	assert.equal(cell(mixed.rows[3], 1).result, '15,00 €')
	assert.equal(mixed.rows[1].table.warning, '')
	assert.equal(mixed.rows[2].table.warning, '')
	assert.equal(tableColumnsAbove(lines, 2), 5)
	assert.equal(tableColumnsAbove(lines, 3), 3)
	assert.equal(tableColumnsAbove(lines, 4), 4)
	const added = resizeTableLine(lines, 1, 4)
	assert.deepEqual(added.changes, [{ index: 1, text: 'tabellenzeile("Hotel"; "10 EUR"; "inkl."; "")' }])
	const removed = resizeTableLine(lines, 0, 4)
	assert.deepEqual(removed.changes, [{ index: 0, text: 'tabellenkopf("A"; "B"; "C"; "D")' }])
	const short = resultOf('tabellenkopf("A"; "B"; "C")\ntabellenzeile("a"; "10 EUR"; "ok"; "99 EUR")\ntabellenzeile("b"; "5 EUR")\ntabellensumme(""; "")')
	assert.equal(short.rows[1].table.columns, 4)
	assert.equal(short.rows[1].table.cells.length, 4)
	assert.equal(short.rows[2].table.cells.length, 2)
	assert.equal(cell(short.rows[3], 1).result, '15,00 €')
	assert.equal(short.rows[3].table.cells.length, 2)
	const stored = short.rows.map(row => row.source)
	const grownRow = resizeTableLine(stored, 2, 3)
	assert.deepEqual(grownRow.changes, [{ index: 2, text: 'tabellenzeile("b"; "5 EUR"; "")' }])
	const grownFooter = resizeTableLine(stored, 3, 4)
	assert.deepEqual(grownFooter.changes, [{ index: 3, text: 'tabellensumme(""; ""; ""; "")' }])
	const shown = resultOf(stored.map((line, index) => grownFooter.changes.find(change => change.index === index)?.text || line).join('\n'))
	assert.equal(cell(shown.rows[3], 3).result, '99,00 €')
	assert.equal(resizeTableLine(stored, 0, 5).changes[0].text, 'tabellenkopf("A"; "B"; "C"; ""; "")')
	assert.equal(resizeTableLine(stored, 0, 5).changes.length, 1)
	assert.equal(resizeTableLine(stored, 0, 1), null)
	assert.equal(resizeTableLine(stored, 0, 101), null)
	assert.equal(resizeTableLine(stored, 0, 3), null)
	assert.equal(resizeTableLine(['tabellenzeile("nur")'], 0, 2).changes[0].text, 'tabellenzeile("nur"; "")')
	const uneven = resultOf('tabellenzeile("a"; "1"; "2")\ntabellenzeile("b"; "3"; "4"; "5")')
	assert.equal(uneven.rows[1].table.warning, '')
	assert.equal(uneven.rows[0].table.cells.length, 3)
	assert.equal(uneven.rows[1].table.cells.length, 4)
	assert.equal(uneven.rows[0].table.columns, 3)
	assert.equal(uneven.rows[1].table.columns, 4)
})

test('a sum without its own columns follows the widest data row', () => {
	const legacy = resultOf('tabellenkopf("A"; "B"; "C")\ntabellenzeile("a"; "10 EUR"; "ok"; "99 EUR")\ntabellenzeile("b"; "5 EUR")\ntabellensumme()')
	assert.equal(legacy.rows[3].table.cells.length, 4)
	assert.equal(cell(legacy.rows[3], 1).result, '15,00 €')
	assert.equal(cell(legacy.rows[3], 3).result, '99,00 €')
	assert.equal(legacy.rows[2].table.cells.length, 2)
	assert.equal(legacy.rows[0].table.columns, 3)
	assert.equal(legacy.rows[3].table.columns, 4)
	assert.equal(legacy.rows[1].table.warning, '')
	assert.equal(resizeTableLine(legacy.rows.map(row => row.source), 3, 2).changes[0].text, 'tabellensumme(""; "")')
})

test('currency conversion, inputs and an invalid table stay on that row', () => {
	const currency = resultOf('tabellenzeile("a"; "=10 EUR in USD")\ntabellensumme()\n4 EUR')
	assert.equal(cell(currency.rows[0], 1).error, 'Währungsumrechnung bitte als eigene Zeile schreiben.')
	assert.equal(currency.totalText, '4,00 €')
	const converted = resultOf('tabellenzeile("a"; "=1000 m in cm")\ntabellensumme()')
	assert.match(cell(converted.rows[0], 1).result, /cm/)
	assert.equal(cell(converted.rows[0], 1).error, '')
	const invalid = resultOf('tabellenzeile(\n10 EUR')
	assert.equal(invalid.rows[0].kind, 'table-row')
	assert.equal(invalid.rows[0].error, invalidTableMessage('row'))
	assert.equal(invalid.totalText, '10,00 €')
	assert.equal(resultOf('tabellenkopf(').rows[0].error, invalidTableMessage('header'))
	assert.equal(resultOf('tabellensumme(1)').rows[0].error, invalidTableMessage('footer'))
	assert.equal(resultOf('tabellensumme("x")').rows[0].error, undefined)
	assert.equal(resultOf('tabellensumme("x")').rows[0].table.hint, 'Keine Zeilen zum Summieren.')
	const lone = resultOf('tabellensumme()')
	assert.equal(lone.rows[0].table.hint, 'Keine Zeilen zum Summieren.')
	assert.equal(lone.rows[0].result, '')
})

test('the first header label can name the sheet, and data cells cannot', () => {
	const header = createDocument()
	header.containers[0].text = 'tabellenkopf("Hotel"; "Betrag")\ntabellenzeile("Zimmer"; "1 EUR")'
	assert.equal(sheetTitle(header), 'Hotel')
	const row = createDocument()
	row.containers[0].text = 'tabellenzeile("Hotel"; "1 EUR")'
	assert.equal(sheetTitle(row), 'Neues Blatt')
})

test('table sum live references resolve column values and update dynamically', () => {
	const initialText = [
		'tabellenkopf("Posten"; "Betrag")',
		'tabellenzeile("Hotel"; "10 EUR")',
		'tabellenzeile("Taxi"; "5 EUR")',
		'tabellensumme()',
		'Gesamt: @{l3_c2} * 2',
	].join('\n')
	const initial = resultOf(initialText)
	assert.equal(cell(initial.rows[3], 1).result, '15,00 €')
	assert.equal(initial.rows[4].result, '30,00 €')

	// Updating table values automatically adjusts the table sum and any referenced calculations
	const updatedText = [
		'tabellenkopf("Posten"; "Betrag")',
		'tabellenzeile("Hotel"; "10 EUR")',
		'tabellenzeile("Taxi"; "=5 EUR + 5 EUR")',
		'tabellensumme()',
		'Gesamt: @{l3_c2} * 2',
	].join('\n')
	const updated = resultOf(updatedText)
	assert.equal(cell(updated.rows[3], 1).result, '20,00 €')
	assert.equal(updated.rows[4].result, '40,00 €')
})

test('table sum references handle multi-column tables, single-column fallback and circular references', () => {
	const multi = resultOf([
		'tabellenkopf("A"; "B")',
		'tabellenzeile("10 EUR"; "20 USD")',
		'tabellensumme()',
		'Spalte A: @{l2_c1}',
		'Spalte B: @{l2_c2}',
	].join('\n'))
	assert.equal(multi.rows[3].result, '10,00 €')
	assert.equal(multi.rows[4].result, '20,00 USD')

	const singleCol = resultOf([
		'tabellenzeile("15 EUR")',
		'tabellensumme()',
		'Summe: @{l1}',
	].join('\n'))
	assert.equal(singleCol.rows[2].result, '15,00 €')

	const invalidCol = resultOf('tabellenzeile("10 EUR")\ntabellensumme()\n@{l1_c5}')
	assert.match(invalidCol.rows[2].error, /Tabellenspalte ist nicht vorhanden/)

	const tableCellRef = resultOf([
		'tabellenzeile("5 EUR")',
		'tabellensumme()',
		'tabellenzeile("=@{l1_c1} + 10 EUR")',
		'tabellensumme()',
	].join('\n'))
	assert.equal(cell(tableCellRef.rows[1], 0).result, '5,00 €')
	assert.equal(cell(tableCellRef.rows[2], 0).result, '15,00 €')
	assert.equal(cell(tableCellRef.rows[3], 0).result, '15,00 €')

	const cycle = resultOf([
		'tabellenzeile("=@{l3_c1}")',
		'tabellensumme()',
		'tabellenzeile("=@{l1_c1}")',
		'tabellensumme()',
	].join('\n'))
	assert.match(cell(cycle.rows[0], 0).error, /Kreisbezug/)
})

test('duplicating a sheet remaps table column references', () => {
	const doc = createDocument()
	doc.containers[0].text = 'tabellenzeile("10 EUR")\ntabellensumme()\nsumme = @{l1_c1}'
	doc.containers[0].lineIds = ['l0', 'l1', 'l2']
	const copy = cloneDocument(doc)
	assert.notEqual(copy.containers[0].lineIds[1], 'l1')
	assert.ok(copy.containers[0].text.includes(`@{${copy.containers[0].lineIds[1]}_c1}`))
})

test('deleting a table footer freezes references into literals', () => {
	const doc = createDocument()
	doc.containers[0].text = 'tabellenzeile("10 EUR")\ntabellensumme()\nsumme = @{l1_c1} * 2'
	doc.containers[0].lineIds = ['l0', 'l1', 'l2']
	const plan = planReferenceDeletion(doc, {
		containerId: doc.containers[0].id,
		text: 'tabellenzeile("10 EUR")\nsumme = @{l1_c1} * 2',
		lineIds: ['l0', 'l2'],
	})
	assert.equal(plan.containers[0].text, 'tabellenzeile("10 EUR")\nsumme = (10 €) * 2')
})

test('tableSections identifies blocks with and without headers', () => {
	const headerless = [
		'tabellenzeile("A"; "10 EUR")',
		'tabellenzeile("B"; "20 EUR")',
		'tabellensumme()',
	]
	const s1 = tableSections(headerless)
	assert.equal(s1.length, 1)
	assert.equal(s1[0].header, null)
	assert.equal(s1[0].start, 0)
	assert.equal(s1[0].end, 2)

	const withHeader = [
		'tabellenkopf("Titel"; "Betrag")',
		...headerless,
	]
	const s2 = tableSections(withHeader)
	assert.equal(s2.length, 1)
	assert.equal(s2[0].header, 0)
	assert.equal(s2[0].start, 0)
	assert.equal(s2[0].end, 3)

	const calc = resultOf(withHeader.join('\n'))
	assert.equal(calc.rows[0].kind, 'table-header')
	assert.equal(cell(calc.rows[3], 1).result, '30,00 €')
})

test('table cells with hyphenated words, prose or punctuation remain plain text without variable errors', () => {
	const text = [
		'tabellenkopf("Von / an"; "Betrag (EUR)")',
		'tabellenzeile("Online-Shops"; "1000 EUR")',
		'tabellenzeile("E-Commerce"; "500 EUR")',
		'tabellenzeile("Montag - Freitag"; "250 EUR")',
		'tabellenzeile("Ja / Nein"; "100 EUR")',
		'tabellensumme()',
	].join('\n')
	const calc = resultOf(text)
	assert.equal(cell(calc.rows[1], 0).result, 'Online-Shops')
	assert.equal(cell(calc.rows[1], 0).error, '')
	assert.equal(cell(calc.rows[1], 0).value, null)

	assert.equal(cell(calc.rows[2], 0).result, 'E-Commerce')
	assert.equal(cell(calc.rows[2], 0).error, '')

	assert.equal(cell(calc.rows[3], 0).result, 'Montag - Freitag')
	assert.equal(cell(calc.rows[3], 0).error, '')

	assert.equal(cell(calc.rows[4], 0).result, 'Ja / Nein')
	assert.equal(cell(calc.rows[4], 0).error, '')

	assert.equal(cell(calc.rows[5], 1).result, '1.850,00 €')
})

