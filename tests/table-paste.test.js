import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsvTable, parseMarkdownTable, parseTableClipboardToBlock, parseTableCellClipboard, parseTableData, parseTsvTable, tableDataToBlockSource } from '../src/services/table-paste.js'
import { readTableSource, tableSections } from '../src/services/table-rows.js'

test('TSV preserves quoted newlines, doubled quotes, spaces and empty rows', () => {
	assert.deepEqual(parseTsvTable('Name\tWert\r\n" A\r\nB "\t"say ""hi"""\r\n\t\r\nEnde\t\r\n'), [
		['Name', 'Wert'], [' A\nB ', 'say "hi"'], ['', ''], ['Ende', ''],
	])
})

test('CSV identifies separators outside quotes and preserves multiline and empty records', () => {
	assert.deepEqual(parseCsvTable('"Name; Zusatz",Wert\n"A\nB",10\n\nC,20\n'), [
		['Name; Zusatz', 'Wert'], ['A\nB', '10'], ['', ''], ['C', '20'],
	])
	assert.equal(parseCsvTable('A,B\n"nicht abgeschlossen,2'), null)
})

test('cell paste recognizes one TSV row but leaves plain multiline text and decimal numbers intact', () => {
	assert.deepEqual(parseTableCellClipboard('A\tB\t'), [['A', 'B', '']])
	assert.equal(parseTableCellClipboard('A\nB'), null)
	assert.equal(parseTableCellClipboard('1,25'), null)
	assert.equal(parseTableCellClipboard('1,25\n2,50'), null)
	assert.equal(parseTableCellClipboard('Notiz; A\nNotiz; B'), null)
	assert.throws(() => parseTableCellClipboard('"A\tB'), /invalid/)
})

test('paste rejects oversized cells and columns instead of silently dropping data', () => {
	assert.throws(() => parseTsvTable(`A\tB\n${'x'.repeat(181)}\t2`), /180/)
	assert.throws(() => parseTableCellClipboard(Array(101).fill('x').join('\t')), /100/)
	assert.throws(() => parseTsvTable(Array(1001).fill('A\tB').join('\n')), /rows/)
	assert.throws(() => parseTableCellClipboard('"A\tB"\t2'), /control characters/)
})

test('literal leading apostrophes and escaped markdown pipes are retained', () => {
	assert.deepEqual(parseTableCellClipboard("'=-2\t'@Text"), [["'=-2", "'@Text"]])
	assert.deepEqual(parseMarkdownTable('| Name | Wert |\n| --- | --- |\n| A\\|B | 2 |'), [['Name', 'Wert'], ['A|B', '2']])
})

test('native table source copied across rows is never mistaken for CSV', () => {
	const source = 'tabellenzeile("A"; "1")\ntabellenzeile("B"; "2")'
	assert.equal(parseTableClipboardToBlock(source), null)
})

test('parseTsvTable parses tab-separated rows and columns', () => {
	const tsv = 'Bezeichnung\tWert\tAnteil\nEssen\t600 €\t60.0 %\nFreizeit\t400 €\t40.0 %\nGesamt\t1.000 €\t100.0 %'
	const parsed = parseTsvTable(tsv)
	assert.ok(parsed)
	assert.equal(parsed.length, 4)
	assert.deepEqual(parsed[0], ['Bezeichnung', 'Wert', 'Anteil'])
	assert.deepEqual(parsed[1], ['Essen', '600 €', '60.0 %'])
	assert.deepEqual(parsed[2], ['Freizeit', '400 €', '40.0 %'])
	assert.deepEqual(parsed[3], ['Gesamt', '1.000 €', '100.0 %'])
})

test('parseTsvTable rejects code with only indentation tabs', () => {
	const code = 'function test() {\n\tconst a = 1\n\tconst b = 2\n}'
	assert.equal(parseTsvTable(code), null)
})

test('parseTsvTable rejects single lines and 1-column input', () => {
	assert.equal(parseTsvTable('nur eine zeile'), null)
	assert.equal(parseTsvTable('zeile 1\nzeile 2'), null)
	assert.equal(parseTsvTable(''), null)
	assert.equal(parseTsvTable(null), null)
})

test('parseMarkdownTable parses standard markdown tables and ignores separator row', () => {
	const md = '| Kategorie | Betrag |\n| :--- | ---: |\n| Miete | 850 € |\n| Strom | 90 € |'
	const parsed = parseMarkdownTable(md)
	assert.ok(parsed)
	assert.equal(parsed.length, 3)
	assert.deepEqual(parsed[0], ['Kategorie', 'Betrag'])
	assert.deepEqual(parsed[1], ['Miete', '850 €'])
	assert.deepEqual(parsed[2], ['Strom', '90 €'])
})

test('parseCsvTable parses semicolon-delimited CSV with quotes and removes BOM', () => {
	const csv = '\uFEFF"Artikel";"Menge";"Preis"\r\n"Kaffee; mild";"2";"12,50 €"\r\n"Tee";"1";"4,00 €"'
	const parsed = parseCsvTable(csv)
	assert.ok(parsed)
	assert.equal(parsed.length, 3)
	assert.deepEqual(parsed[0], ['Artikel', 'Menge', 'Preis'])
	assert.deepEqual(parsed[1], ['Kaffee; mild', '2', '12,50 €'])
	assert.deepEqual(parsed[2], ['Tee', '1', '4,00 €'])
})

test('tableDataToBlockSource creates valid CoCalculator table lines with header, rows and footer', () => {
	const rows = [
		['Projekt', 'Stunden'],
		['Website', '25 h'],
		['App', '40 h']
	]
	const block = tableDataToBlockSource(rows)
	assert.ok(block.includes('tabellenkopf("Projekt"; "Stunden")'))
	assert.ok(block.includes('tabellenzeile("Website"; "25 h")'))
	assert.ok(block.includes('tabellenzeile("App"; "40 h")'))
	assert.ok(block.includes('tabellensumme('))

	const lines = block.split('\n')
	const sections = tableSections(lines)
	assert.equal(sections.length, 1)
	assert.equal(sections[0].rows.length, 2)
	assert.ok(sections[0].header !== null)
	assert.ok(sections[0].footer !== null)
})

test('tableDataToBlockSource replaces static "Gesamt" summary row with dynamic sum footer', () => {
	const rows = [
		['Bezeichnung', 'Wert', 'Anteil'],
		['Essen', '600 €', '60.0 %'],
		['Freizeit', '400 €', '40.0 %'],
		['Gesamt', '1.000 €', '100.0 %']
	]
	const block = tableDataToBlockSource(rows)
	// The static "Gesamt" row should not be a data row
	assert.ok(!block.includes('tabellenzeile("Gesamt"'))
	// But the header and data rows should be present
	assert.ok(block.includes('tabellenkopf("Bezeichnung"; "Wert"; "Anteil")'))
	assert.ok(block.includes('tabellenzeile("Essen"; "600 €"; "60.0 %")'))
	assert.ok(block.includes('tabellenzeile("Freizeit"; "400 €"; "40.0 %")'))
	assert.ok(block.includes('tabellensumme('))

	const lines = block.split('\n')
	const sections = tableSections(lines)
	assert.equal(sections[0].rows.length, 2)
})

test('parseTableClipboardToBlock converts chart export TSV directly to executable table block', () => {
	const chartTsv = 'Bezeichnung\tWert\nMarketing\t6.000 €\nEntwicklung\t4.000 €'
	const block = parseTableClipboardToBlock(chartTsv)
	assert.ok(block)
	const lines = block.split('\n')
	assert.equal(lines.length, 4) // header + 2 rows + summe
	assert.equal(readTableSource(lines[0])?.role, 'header')
	assert.equal(readTableSource(lines[1])?.role, 'row')
	assert.equal(readTableSource(lines[2])?.role, 'row')
	assert.equal(readTableSource(lines[3])?.role, 'footer')
})

test('parseTsvTable correctly parses rows with empty middle and trailing cells', () => {
	const trendTsv = 'Datum\tTageswert\tKumuliert\n' +
		'2026-10-01\t34\t34\n' +
		'2026-10-02\t\t34\n' +
		'2026-10-03\t42\t76\n' +
		'2026-10-12\t54\t297\n' +
		'2026-10-13\t\t\n' +
		'2026-10-14\t\t'
	const parsed = parseTsvTable(trendTsv)
	assert.ok(parsed)
	assert.equal(parsed.length, 7)
	assert.deepEqual(parsed[0], ['Datum', 'Tageswert', 'Kumuliert'])
	assert.deepEqual(parsed[2], ['2026-10-02', '', '34'])
	assert.deepEqual(parsed[5], ['2026-10-13', '', ''])
	assert.deepEqual(parsed[6], ['2026-10-14', '', ''])

	const block = parseTableClipboardToBlock(trendTsv)
	assert.ok(block)
	assert.ok(block.includes('tabellenkopf("Datum"; "Tageswert"; "Kumuliert")'))
	assert.ok(block.includes('tabellenzeile("2026-10-02"; ""; "34")'))
	assert.ok(block.includes('tabellenzeile("2026-10-13"; ""; "")'))
})

test('parseCsvTable parses comma-delimited CSV when no semicolons exist', () => {
	const csv = 'Datum,Tageswert,Kumuliert\n2026-10-01,34,34\n2026-10-02,,34\n2026-10-03,42,76'
	const parsed = parseCsvTable(csv)
	assert.ok(parsed)
	assert.equal(parsed.length, 4)
	assert.deepEqual(parsed[0], ['Datum', 'Tageswert', 'Kumuliert'])
	assert.deepEqual(parsed[2], ['2026-10-02', '', '34'])
})

test('parseTsvTable supports wide tables like CoBudget weekly overviews with 54 columns', () => {
	const headerCols = ['Kategorie', ...Array.from({ length: 53 }, (_, i) => `KW ${i + 1}`)]
	const rowCols = ['Essen', ...Array.from({ length: 53 }, (_, i) => `${(i + 1) * 10} €`)]
	const tsv = `${headerCols.join('\t')}\n${rowCols.join('\t')}`
	const parsed = parseTsvTable(tsv)
	assert.ok(parsed)
	assert.equal(parsed[0].length, 54)
	assert.equal(parsed[1].length, 54)
	assert.equal(parsed[0][53], 'KW 53')
	assert.equal(parsed[1][53], '530 €')

	const block = parseTableClipboardToBlock(tsv)
	assert.ok(block)
	const lines = block.split('\n')
	assert.equal(lines.length, 3)
	assert.equal(readTableSource(lines[0])?.cells.length, 54)
	assert.equal(readTableSource(lines[1])?.cells.length, 54)
	assert.equal(readTableSource(lines[2])?.cells.length, 54)
})


