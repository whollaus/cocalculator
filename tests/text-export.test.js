import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { createDocument, setContainerText } from '../src/document.js'
import { barSource } from '../src/services/bar-rows.js'
import { calloutSource } from '../src/services/callout-rows.js'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { codeSource } from '../src/services/code-rows.js'
import { counterSource } from '../src/services/counter-rows.js'
import { inputFieldToken } from '../src/services/inline-annotations.js'
import { referenceLabel, referenceToken } from '../src/services/line-references.js'
import { tableSource } from '../src/services/table-rows.js'
import { timerSource } from '../src/services/timer-rows.js'
import {
	formatAreaWithResults,
	formatRowWithResult,
	formatRowsWithResults,
	formatSheetWithResults,
	resolveTokens,
	selectedLineRangeCoversContent,
} from '../src/services/text-export.js'

test('single lines and full sheet export match Variant A with rounded results and total', () => {
	const doc = createDocument()
	doc.title = 'Rechner – Kopie'
	doc.containers[0].showTotal = true
	setContainerText(doc.containers[0], 'Katzenfutter: 84,98 / 3\nORF Gebühr: 15,30\n\n')
	const [area] = calculate(doc.containers, doc.settings)

	assert.equal(formatRowsWithResults([area.rows[0]]), 'Katzenfutter: 84,98 / 3 = 28,3267')
	assert.equal(formatRowsWithResults([area.rows[1]]), 'ORF Gebühr: 15,30 = 15,3')
	assert.equal(
		formatAreaWithResults(doc.containers[0], area, { totalText: area.totalText }),
		'Katzenfutter: 84,98 / 3 = 28,3267\nORF Gebühr: 15,30 = 15,3\nGesamtsumme: 43,6267',
	)
})

test('definitions, comments, notes, headings, sections, errors and empty subtotals format cleanly', () => {
	const doc = createDocument()
	doc.containers[0].showTotal = true
	setContainerText(doc.containers[0], [
		'# Urlaubskosten',
		'preis = 100 EUR',
		'Hotel: preis * 3 // 3 Nächte',
		'--- Ausflüge',
		'Notiz ohne Rechnung',
		'1 / 0',
		'subtotal()',
	].join('\n'))
	const [area] = calculate(doc.containers, doc.settings)

	assert.equal(
		formatRowsWithResults(area.rows, { totalText: area.totalText, includeTotal: false }),
		[
			'# Urlaubskosten',
			'preis = 100 EUR',
			'Hotel: preis * 3 = 300,00 € // 3 Nächte',
			'--- Ausflüge',
			'Notiz ohne Rechnung',
			'1 / 0',
			'subtotal()',
		].join('\n'),
	)
})

test('selectedLineRangeCoversContent distinguishes partial selection from Ctrl+A with trailing empty lines', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], '\n10 + 5\n20 + 5\n\n')
	const [area] = calculate(doc.containers, doc.settings)

	assert.equal(selectedLineRangeCoversContent(area.rows, 0, 0), false)
	assert.equal(selectedLineRangeCoversContent(area.rows, 1, 1), false)
	assert.equal(selectedLineRangeCoversContent(area.rows, 1, 2), true)
	assert.equal(selectedLineRangeCoversContent(area.rows, 0, 4), true)
})

test('multi-area sheet export includes non-empty area titles and totals separated by blank lines', () => {
	const doc = createDocument()
	doc.title = 'Haushalt'
	doc.containers[0].title = 'Einnahmen'
	doc.containers[0].showTotal = true
	setContainerText(doc.containers[0], 'Gehalt: 2000 EUR\nBonus: 500 EUR')

	const second = { ...createDocument().containers[0], id: 'area-2', alias: 'c2', title: 'Ausgaben', showTotal: true }
	setContainerText(second, 'Miete: 900 EUR\nStrom: 80 EUR')
	const empty = { ...createDocument().containers[0], id: 'area-3', alias: 'c3', title: 'Leer', showTotal: true }
	setContainerText(empty, '   \n')
	doc.containers.push(second, empty)

	const areas = calculate(doc.containers, doc.settings)
	const exported = formatSheetWithResults(doc.containers, areas, {
		sheetTitle: doc.title,
		areaTotalText: (container, area) => (container.showTotal && area?.total ? area.totalText : ''),
	})

	assert.equal(exported, [
		'Einnahmen\nGehalt: 2000 EUR = 2.000,00 €\nBonus: 500 EUR = 500,00 €\nGesamtsumme: 2.500,00 €',
		'Ausgaben\nMiete: 900 EUR = 900,00 €\nStrom: 80 EUR = 80,00 €\nGesamtsumme: 980,00 €',
	].join('\n\n'))
})

test('tokens, soft breaks, tables, bars, timers, counters, habits, charts, code, callouts and toc export readably', () => {
	const doc = createDocument()
	const area = doc.containers[0]
	const lineIds = ['ref1', 'inp1', 'use1', 'th', 'tr1', 'tr2', 'tf', 'bar1', 'tim1', 'cnt1', 'hab1', 'cht1', 'cod1', 'cal1', 'toc1']
	const text = [
		'Basis: 50 EUR',
		`Menge: ${inputFieldToken('f1')} * 2 EUR`,
		`Summe: ${referenceToken('ref1')} + ${referenceToken('inp1')}`,
		tableSource('header', ['Posten', 'Preis', 'Bonus']),
		tableSource('row', ['Posten A', '10 EUR', '5 EUR']),
		tableSource('row', ['Posten B', '20 EUR', '']),
		tableSource('footer', ['', '', ''], 'sum'),
		barSource({ expression: '50', label: 'Fortschritt', value: '50 EUR' }),
		timerSource('Projektzeit'),
		counterSource({ title: 'Schritte', value: '42', step: '1' }),
		'habit("Sport")',
		chartSource({ ...emptyChart(), title: 'Übersicht', sources: [{ id: 'ref1' }, { id: 'inp1' }] }),
		codeSource('js', 'const x = 1\nconsole.log(x)'),
		calloutSource({ type: 'info', title: 'Hinweis', text: 'Wichtige Info' }),
		'inhaltsverzeichnis()',
	].join('\n')

	setContainerText(area, text, lineIds)
	area.inlineNotes = {
		inp1: [{ id: 'f1', type: 'input', from: 7, to: 7 + inputFieldToken('f1').length, title: 'Anzahl', value: '3' }],
	}
	area.timers = {
		tim1: { elapsedMs: 5400000, running: false, startedAt: null },
	}

	const [calculated] = calculate(doc.containers, doc.settings)
	const referenceTargets = calculated.rows.map(row => ({
		id: row.id,
		label: referenceLabel(row.source, row.index + 1),
	}))

	assert.equal(resolveTokens(`Test\u2028${inputFieldToken('f1')}`, area.inlineNotes.inp1, []), 'Test\n3')
	assert.equal(
		resolveTokens(`${inputFieldToken('empty')}`, [{ id: 'empty', type: 'input', from: 0, to: 8, title: 'Faktor', value: '' }], []),
		'[Faktor]',
	)

	const exported = formatAreaWithResults(area, calculated, { referenceTargets })
	assert.equal(exported, [
		'Basis: 50 EUR = 50,00 €',
		'Menge: 3 * 2 EUR = 6,00 €',
		'Summe: [Basis] + [Menge] = 56,00 €',
		'Posten | Preis | Bonus',
		'Posten A | 10,00 € | 5,00 € = 15,00 €',
		'Posten B | 20,00 € | ',
		'Summe | 30,00 € | 5,00 € = 35,00 €',
		'Fortschritt = 50,00 €',
		'Projektzeit = 90 min',
		'Schritte = 42',
		'Sport = 0 Tage',
		'Übersicht\n- Basis: 50,00 €\n- Menge: 6,00 €',
		'const x = 1\nconsole.log(x)',
		'Hinweis: Wichtige Info',
	].join('\n'))

	// Single-line toc selection keeps a readable label.
	assert.equal(formatRowWithResult(calculated.rows.at(-1), { singleLine: true }), 'Inhaltsverzeichnis')
})
