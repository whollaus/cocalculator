import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, createLineParseCache } from '../src/engine.js'
import { cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { presetLayout } from '../src/services/area-layout.js'
import { readVariableBlock, variableBlockSource, newVariableBlock, variableEntryResult } from '../src/services/variable-blocks.js'
import { planVariableRename } from '../src/services/variable-renames.js'
import { chartSource, emptyChart, readChartSource } from '../src/services/chart-rows.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { survivingReferenceUses } from '../src/services/line-references.js'
import { planRowMove } from '../src/services/row-moves.js'
import { formatRowWithResult } from '../src/services/text-export.js'
import { searchLineMenuCatalog } from '../src/services/editor-catalog.js'
import { variableCompletion } from '../src/services/completions.js'

function block(...pairs) {
	return variableBlockSource({ title: 'Projektwerte', color: 'blue', collapsed: true,
		entries: pairs.map(([name, expression], i) => ({ id: 'key' + i, name, expression })) })
}
function sheet(...texts) {
	const document = createDocument()
	document.containers = texts.map((text, i) => {
		const area = { id: 'area' + i, alias: 'c' + (i + 1), title: '' }
		setContainerText(area, text, text.split('\n').map((_, j) => 'row' + i + '_' + j))
		return area
	})
	document.layout = presetLayout(document.containers.map(area => area.id))
	return document
}
const example = block(['stundensatz', '85 EUR'], ['aufwand', '12'], ['honorar', 'aufwand * stundensatz'], ['rabatt', '10%'])

test('one saved row supplies forward, internal and qualified references without contributing to totals', () => {
	const doc = sheet(['4 * stundensatz', example, 'honorar - rabatt', 'total()'].join('\n'), 'c1.honorar')
	const saved = serializeDocument(doc)
	assert.ok(!saved.includes('1.020'))
	const { containers, settings } = parseDocument(saved)
	assert.equal(containers[0].text, doc.containers[0].text)
	const [area, other] = calculate(containers, settings)
	assert.equal(area.rows.length, 4)
	assert.equal(area.rows[1].block.collapsed, true)
	assert.equal(area.rows[1].definitions[2].result, '1.020,00 €')
	assert.equal(area.rows[0].result, '340,00 €')
	assert.equal(area.rows[2].result, '918,00 €')
	assert.equal(area.rows[3].result, '1.258,00 €')
	assert.equal(area.totalText, '1.258,00 €')
	assert.equal(other.rows[0].result, '1.020,00 €')
	assert.equal(other.rows[0].variableReferences[0].id, 'row0_1:key2')
	assert.deepEqual(area.symbols.map(s => s.line), [2, 2, 2, 2])
	assert.equal(variableCompletion('ho', 2, area.symbols, 'c1').options[0].label, 'honorar')
	assert.equal(formatRowWithResult(area.rows[1]), 'Projektwerte\nstundensatz = 85 EUR\naufwand = 12\nhonorar = aufwand * stundensatz\nrabatt = 10%')
})

test('new variable blocks omit colors and previous colored blocks keep their data on edit', () => {
	const current = variableBlockSource(newVariableBlock())
	assert.deepEqual(readVariableBlock(current).entries, [])
	assert.equal(Object.hasOwn(readVariableBlock(current), 'color'), false)
	const original = readVariableBlock(example)
	assert.equal(original.color, 'blue')
	const edited = variableBlockSource({ ...original, collapsed: false })
	assert.deepEqual(readVariableBlock(edited), { ...original, collapsed: false })
	assert.equal(calculate(sheet(edited).containers)[0].rows[0].definitions[2].result, '1.020,00 €')
})

test('a long collection counts as one row and keeps all entries after a round trip', () => {
	const source = block(...Array.from({ length: 60 }, (_, i) => ['position' + i, String(i + 1)]))
	assert.ok(source.length > 2000)
	const doc = parseDocument(serializeDocument(sheet(source + '\nposition0 + position59')))
	const [area] = calculate(doc.containers)
	assert.equal(area.rows.length, 2)
	assert.equal(area.rows[0].source, source)
	assert.equal(area.symbols.length, 60)
	assert.equal(area.rows[1].result, '61')
})

test('multiple blocks, errors, empty entries and cyclic dependencies are isolated', () => {
	const input = sheet([block(['preis', '2'], ['doppelt', '5'], ['zweiter', 'erster + 3'], ['guterWert', 'preis * menge']),
		block(['menge', '7'], ['erster', 'zweiter'], ['falsch!', '5'], ['leer', ''], ['', ''], ['EUR', '5']),
		'doppelt = 1', 'guterWert'].join('\n'))
	const [area] = calculate(input.containers)
	assert.equal(area.rows[3].result, '14')
	assert.match(area.rows[0].definitions[1].error, /mehrfach/)
	assert.match(area.rows[2].error, /mehrfach/)
	assert.match(area.rows[1].definitions[1].error, /Kreisbezug/)
	assert.ok(area.rows[1].definitions[2].error)
	assert.ok(area.rows[1].definitions[3].error)
	assert.ok(!area.rows[1].definitions[4].error)
	assert.ok(area.rows[1].definitions[5].error)
	assert.equal(area.issueCount, 7)
})

test('block feedback distinguishes literal text, references, formulas and invalid names', () => {
	const doc = sheet(block(['projekt', 'Wert'], ['titel', '"Wert"'], ['antwort', 'Hallo Welt'], ['preis', 'fehlend * 2'],
		['kopie', 'projekt'], ['zahl', '85'], ['summeNetto', 'zahl * 2'], ['falsch!', 'Wert'], ['leer', ''],
		['doppelt', '1'], ['doppelt', '2']))
	const entries = calculate(doc.containers)[0].rows[0].definitions
	const feedback = entries.map(variableEntryResult)
	assert.match(feedback[0].valueError, /Zahl.*Formel.*"Wert" als Text/)
	assert.equal(entries[1].result, 'Wert')
	assert.equal(feedback[1].valueError, undefined)
	assert.match(feedback[2].valueError, /Anführungszeichen.*"Hallo Welt"/)
	assert.equal(feedback[3].valueError, entries[3].error)
	assert.equal(feedback[4].valueError, entries[0].error)
	assert.equal(feedback[5].preview, '')
	assert.equal(feedback[6].preview, '170')
	assert.match(feedback[7].nameError, /Buchstaben/)
	assert.match(feedback[8].valueError, /Zahl.*Formel.*Anführungszeichen/)
	assert.match(feedback[9].nameError, /mehrfach/)
	assert.match(feedback[10].nameError, /mehrfach/)
})

test('F2 updates uses in both directions, including quoted strings and qualified callers', () => {
	const source = block([' preis ', 'basis + 3'], ['brutto', 'preis + 20%'], ['textwert', '"preis"'])
	const doc = sheet(['basis = 10', source, 'preis + brutto'].join('\n'), 'c1.preis')
	const renamed = planVariableRename(doc, { containerId: 'area0', lineId: 'row0_1:key0', name: 'kosten' })
	assert.equal(renamed.referenceCount, 3)
	assert.equal(renamed.containers[0].text, ['basis = 10', block([' kosten ', 'basis + 3'], ['brutto', 'kosten + 20%'], ['textwert', '"preis"']), 'kosten + brutto'].join('\n'))
	assert.equal(renamed.containers[1].text, 'c1.kosten')
	assert.throws(() => planVariableRename(doc, { containerId: 'area0', lineId: 'row0_0', name: 'preis' }))
	const next = planVariableRename(doc, { containerId: 'area0', lineId: 'row0_0', name: 'startwert' })
	assert.match(next.containers[0].text, /startwert \+ 3/)
})
test('moving an entire block preserves its internal and external bindings', () => {
	const doc = sheet('basis = 5\n' + block(['preis', 'basis * 2'], ['wert', 'preis + 1']) + '\nwert * 2', 'basis = 10')
	const move = planRowMove(doc, { sourceId: 'area0', targetId: 'area1', rowIds: ['row0_1'], beforeLine: 2 })
	assert.deepEqual(move.issues, [])
	assert.equal(move.containers[0].text, 'basis = 5\nc2.wert * 2')
	assert.equal(move.containers[1].text, 'basis = 10\n' + block(['preis', 'c1.basis * 2'], ['wert', 'preis + 1']))
	assert.equal(calculate(move.containers)[0].totalText, '22')
})
test('malformed blocks keep their source, and frontmatter is offered only for empty rows', () => {
	const fresh = newVariableBlock()
	assert.deepEqual(readVariableBlock(variableBlockSource(fresh)), fresh)
	for (const source of ['variables({})', example.replace('key1', 'key0'), example.replace('blue', 'bad'), example.replace('key2', '__proto__'), example.replace('85 EUR', '1'.repeat(2001))]) {
		assert.equal(readVariableBlock(source), null)
		const [area] = calculate(sheet(source).containers)
		assert.equal(area.rows[0].source, source)
		assert.ok(area.rows[0].error)
	}
	for (const query of ['frontmatter', 'Variablenblock']) {
		assert.equal(searchLineMenuCatalog(query, { insertionTarget: 'empty' })[0].id, 'variable-block')
		assert.equal(searchLineMenuCatalog(query, { insertionTarget: 'text' }).length, 0)
	}
})
test('cached syntax keeps definition values live after edits in another row', () => {
	const context = { parseCache: createLineParseCache(), literalRows: {} }
	for (const number of [2, 4]) {
		const doc = sheet('preis = ' + number + '\n' + block(['wert', 'preis * 2']) + '\nwert')
		assert.equal(calculate(doc.containers, {}, context)[0].totalText, String(2 * number))
	}
})

test('table formulas follow an entry on rename and move without changing literal cells', () => {
	const table = 'tablerow("Preis"; "=Preis * 3"; "=sum(preis; 4)") // Preis'
	const doc = sheet(block(['preis', '4']) + '\n' + table, 'c1.preis')
	const result = planVariableRename(doc, { containerId: 'area0', lineId: 'row0_0:key0', name: 'betrag' })
	assert.equal(result.referenceCount, 3)
	assert.equal(result.containers[0].text.split('\n')[1], 'tablerow("Preis"; "=betrag * 3"; "=sum(betrag; 4)") // Preis')
	assert.equal(calculate(result.containers)[0].rows[1].result, '20')
	const move = planRowMove(doc, { sourceId: 'area0', targetId: 'area1', rowIds: ['row0_0'], beforeLine: 1 })
	assert.equal(move.containers[0].text, 'tablerow("Preis"; "=c2.preis * 3"; "=sum(c2.preis; 4)") // Preis')
	assert.throws(() => planVariableRename(doc, { containerId: 'area0', lineId: 'row0_0:key0', name: 'x'.repeat(180) }))
})

test('chart sources and entry expressions follow stable line IDs in a copy', () => {
	const chart = chartSource({ ...emptyChart(), sources: [{ id: 'row0_1:key0' }, { id: 'row0_1:key1' }] })
	const original = sheet(['4', block(['preis', '@{row0_0} * 2'], ['wert', 'preis + 5']), chart].join('\n'))
	const copy = cloneDocument(original)
	const { lineIds, text } = copy.containers[0]
	assert.notEqual(lineIds[1], 'row0_1')
	assert.equal(readVariableBlock(text.split('\n')[1]).entries[0].expression, '@{' + lineIds[0] + '} * 2')
	assert.equal(readChartSource(text.split('\n')[2]).sources[0].id, lineIds[1] + ':key0')
	assert.throws(() => chartSource({ ...emptyChart(), sources: [{ id: 'row0_1:__proto__' }] }))
	for (const doc of [original, copy]) {
		const [area] = calculate(doc.containers)
		assert.deepEqual(area.rows[2].chart.items.map(item => [item.label, item.text]), [['preis', '8'], ['wert', '13']])
	}
})

test('deleting a referenced row can freeze a block expression while preserving quoted text', () => {
	const source = block(['betrag', '@{row0_0} * 2'], ['kommentar', '"@{row0_0}"'])
	const doc = sheet('10 EUR\n' + source + '\nbetrag')
	const uses = [{ containerId: 'area0', id: 'row0_1', entryId: 'key0', targetId: 'row0_0' }]
	const next = { containerId: 'area0', text: source + '\nbetrag', lineIds: ['row0_1', 'row0_2'] }
	assert.deepEqual(survivingReferenceUses(uses, ['row0_0'], 'area0', next.text, next.lineIds), uses)
	const plan = planReferenceDeletion(doc, next)
	assert.equal(plan.replaced, 1)
	assert.equal(calculate(plan.containers)[0].rows[1].result, '20,00 €')
	assert.equal(readVariableBlock(plan.containers[0].text.split('\n')[0]).entries[1].expression, '"@{row0_0}"')
})
