import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences } from '../src/engine.js'
import { createDocument, ENGINE_VERSION, setContainerText, parseDocument, serializeDocument } from '../src/document.js'
import { barSource, readBarSource } from '../src/services/bar-rows.js'
import { planVariableRename } from '../src/services/variable-renames.js'
import { planRowMove } from '../src/services/row-moves.js'
import { presetLayout } from '../src/services/area-layout.js'
import { selectionStatistics } from '../src/services/selection-statistics.js'

const area = text => ({ id: 'a', alias: 'c1', text, lineIds: text.split('\n').map((_, index) => `a${index}`) })
const rows = (text, settings) => calculate([area(text)], settings)[0].rows
function sheet(text) {
	const document = createDocument()
	Object.assign(document.containers[0], area(text))
	document.layout = presetLayout(['a'])
	return document
}

test('bars have independent labels/fills, endpoints, colors and no numeric results or totals', () => {
	const result = calculate([area('balken(0; "522 Autos"; "orange")\nbalken(100; "Fertig")\n10\nsubtotal()\ntotal()\ntagsum("Todo")\nbalken(46%; "46 Autos") #Todo')])[0]
	assert.deepEqual(result.rows[0].bar, { label: '522 Autos', fill: 0, color: 'orange' })
	assert.equal(result.rows[1].bar.fill, 100)
	assert.equal(result.rows[6].bar.fill, 46)
	assert.equal(result.rows[0].result, '')
	assert.equal(result.rows[0].sourceValue, '')
	assert.equal(result.totalText, '10')
	assert.equal(result.rows[3].result, '10')
	assert.equal(result.rows[4].result, '10')
	assert.equal(result.rows[5].result, '0')
	assert.equal(selectionStatistics(result.rows, result.rows.slice(0, 3).map(row => ({ id: row.id, source: row.source })))?.sumText, '10')
	assert.equal(calculate([area('balken(50; "Nur ein Balken")')])[0].total, null)
})

test('derived fill/label follow exact live values, areas, fields and stable row references', () => {
	const source = 'autos=522\nkapazitaet=1135\nbalken(autos / kapazitaet * 100; "{autos} Autos / {c2.name}"; "green")\nbalken(@{a0} / @{a1} * 100; "Live")'
	const result = calculate([area(source), { id: 'b', alias: 'c2', text: 'name="Parkplatz"' }])[0]
	assert.equal(result.rows[2].bar.label, '522 Autos / Parkplatz')
	assert.ok(Math.abs(result.rows[2].bar.fill - 45.991189427312776) < 1e-12)
	assert.equal(result.rows[3].bar.fill, result.rows[2].bar.fill)
	assert.equal(result.rows[3].references[0].id, 'a0')
	assert.equal(rows(source.replace('522', '1135'))[3].bar.fill, 100)
	const input = area('autos=?{f}\nbalken(autos; "{autos} Autos")')
	input.inlineNotes = { a0: [{ id: 'f', type: 'input', from: 6, to: 10, title: 'Autos', value: '25' }] }
	assert.equal(calculate([input])[0].rows[1].bar.label, '25 Autos')
})

test('out of range, typed, missing, duplicate and cyclic inputs stay unfilled and excluded', () => {
	for (const expression of ['-1', '100,0000001', '101%', '5 EUR', 'heute', 'true', '"50"', 'fehlend', '1/0']) {
		const result = calculate([area(`balken(${expression}; "Hinweis")\n10`)])[0]
		assert.ok(result.rows[0].error, expression)
		assert.equal(result.rows[0].bar.fill, null)
		assert.equal(result.rows[0].result, '')
		assert.equal(result.totalText, '10')
	}
	for (const source of ['x=20\nx=30\nbalken(x; "Doppelt")', 'x=x+1\nbalken(x; "Kreis")', 'balken(50; "{fehlend} Autos")']) assert.ok(rows(source).at(-1).error)
	for (const source of ['x=balken(50; "Falsch")', '1+balken(50; "Falsch")', 'balken(50; ""; "blue")', 'balken(50; "X"; "css")', 'balken(']) assert.ok(rows(source)[0].error)
	assert.equal(rows('autos=1200\nbalken(autos / 1000 * 100; "{autos} Autos")')[1].bar.label, '1.200 Autos')
	assert.match(rows('balken(50; "X")\n@{a0}')[1].error, /keine Rechnung/)
})

test('source strings remain escaped text and placeholder positions support safe renaming', () => {
	const source = barSource({ expression: 'autos', label: 'Zitat "X" \\ {autos} <img src=x> {c2.autos}', color: 'red' })
	assert.equal(readBarSource(source).label, 'Zitat "X" \\ {autos} <img src=x> {c2.autos}')
	const references = expressionVariableReferences(source)
	assert.deepEqual(references.map(ref => source.slice(ref.from, ref.to)), ['autos', 'autos', 'c2.autos'])
	assert.equal(expressionVariableReferences('balken(50; "\\u007bautos}")').length, 0)
	const document = sheet('autos=46\n'+barSource({ expression: 'autos', label: '{autos} Autos', color: 'green' }))
	const renamed = planVariableRename(document, { containerId: 'a', lineId: 'a0', name: 'anzahl' })
	assert.equal(renamed.referenceCount, 2)
	assert.match(renamed.containers[0].text, /balken\(anzahl; "\{anzahl\} Autos"/)
	assert.equal(calculate(renamed.containers)[0].rows[1].bar.label, '46 Autos')
	assert.throws(() => planVariableRename(sheet('autos=46\nbalken(50; "{autos}";'), { containerId: 'a', lineId: 'a0', name: 'anzahl' }), /Zeile 2 enthält eine unvollständige Rechnung/)
})

test('moving a bar qualifies its width and label bindings and retains source through engine migration', () => {
	const document = sheet('autos=46\nbalken(autos; "{autos} Autos"; "green")')
	document.containers.push({ ...area('autos=20'), title: '', id: 'b', alias: 'c2', lineIds: ['b0'] })
	document.layout = presetLayout(['a', 'b'])
	const moved = planRowMove(document, { sourceId: 'a', targetId: 'b', rowIds: ['a1'], beforeLine: 2 })
	assert.deepEqual(moved.issues, [])
	assert.match(moved.containers[1].text, /balken\(c1.autos; "\{c1.autos\} Autos"/)
	const saved = serializeDocument({ ...document, containers: moved.containers })
	assert.equal(calculate(parseDocument(saved).containers)[1].rows[1].bar.fill, 46)
	const legacy = JSON.parse(saved); legacy.engineVersion = 11
	assert.equal(parseDocument(JSON.stringify(legacy)).engineVersion, ENGINE_VERSION)
	assert.equal(parseDocument(JSON.stringify(legacy)).containers[1].text, moved.containers[1].text)
})

test('bars support optional values displayed in result column and tracked in variable renames', () => {
	const source1 = 'autos=46\nbalken(50; "Fortschritt"; "blue"; 46 %)\nbalken(autos; "Bestand"; "green"; autos)\nbalken(75; "Kosten"; "red"; 150 €)\nbalken(100; "Status"; "gray"; "{autos} Autos")\nbalken(20; "Freitext"; "orange"; "522 Autos")'
	const calc1 = calculate([area(source1)])[0]
	assert.equal(calc1.rows[1].result, '46 %')
	assert.equal(calc1.rows[1].sourceValue, '46 %')
	assert.equal(calc1.rows[2].result, '46')
	assert.equal(calc1.rows[2].sourceValue, '46')
	assert.equal(calc1.rows[3].result, '150,00 €')
	assert.equal(calc1.rows[3].sourceValue, '150 €')
	assert.equal(calc1.rows[4].result, '46 Autos')
	assert.equal(calc1.rows[4].sourceValue, '46 Autos')
	assert.equal(calc1.rows[5].result, '522 Autos')
	assert.equal(calc1.rows[5].sourceValue, '522 Autos')

	// Round-trip through barSource and readBarSource
	const built = barSource({ expression: 'autos', label: 'Titel', color: 'purple', value: 'autos * 2' })
	assert.equal(built, 'balken(autos; "Titel"; "purple"; autos * 2)')
	assert.deepEqual(readBarSource(built), { expression: 'autos', label: 'Titel', color: 'purple', value: 'autos * 2', prefix: '', suffix: '' })

	const builtTemplate = barSource({ expression: '50', label: 'Titel', color: 'blue', value: '{autos} Autos' })
	assert.equal(builtTemplate, 'balken(50; "Titel"; "blue"; "{autos} Autos")')
	assert.deepEqual(readBarSource(builtTemplate), { expression: '50', label: 'Titel', color: 'blue', value: '{autos} Autos', prefix: '', suffix: '' })

	// Variable rename inside value
	const doc = sheet('autos=46\nbalken(50; "Titel"; "blue"; autos)\nbalken(50; "Titel"; "blue"; "{autos} Autos")')
	const renamed = planVariableRename(doc, { containerId: 'a', lineId: 'a0', name: 'bestand' })
	assert.equal(renamed.referenceCount, 2)
	assert.match(renamed.containers[0].text, /balken\(50; "Titel"; "blue"; bestand\)/)
	assert.match(renamed.containers[0].text, /balken\(50; "Titel"; "blue"; "\{bestand\} Autos"\)/)

	// Invalid value expressions set error and exclude from total
	const errorCalc = calculate([area('balken(50; "Titel"; "blue"; 1/0)\n10')])[0]
	assert.ok(errorCalc.rows[0].error)
	assert.equal(errorCalc.rows[0].result, '')
	assert.equal(errorCalc.totalText, '10')
})
