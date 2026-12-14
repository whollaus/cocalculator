import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences, formatSourceValue } from '../src/engine.js'
import { createDocument, ENGINE_VERSION, DOCUMENT_VERSION, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { lineTags } from '../src/services/tags.js'
import { variableCompletion } from '../src/services/completions.js'
import { referenceCompletion } from '../src/services/line-references.js'
import { compileTemplate } from '../src/services/calculation-templates.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { planRowMove } from '../src/services/row-moves.js'
import { presetLayout } from '../src/services/area-layout.js'

const sheet = (...texts) => calculate(texts.map((text, index) => ({ id: `area${index}`, alias: `c${index + 1}`, text })))
const row = text => sheet(text)[0].rows[0]
const examples = pairs => { for (const [source, expected] of pairs) { const result = row(source); assert.equal(result.result, expected, `${source}: ${result.error || ''}`) } }

test('rounding steps use exact multiples and half-away-from-zero ties', () => {
	examples([
		['roundto(1,025; 0,05)', '1,05'], ['roundto(-1,025; 0,05)', '-1,05'],
		['roundto(1,024999999999; 0,05)', '1'], ['roundto(1,025000000001; 0,05)', '1,05'],
		['roundto(37; 10)', '40'], ['rundenauf(37; 10)', '40'],
		['ceilto(-1,02; 0,05)', '-1'], ['floorto(-1,02; 0,05)', '-1,05'],
		['aufrundenauf(83; 15)', '90'], ['abrundenauf(37; 10)', '30'],
		['roundto(0,1 + 0,2; 0,1)', '0,3'], ['roundto(0; 0,05)', '0'],
	])
})

test('natural rounding binds the complete amount and leaves percentage change syntax intact', () => {
	examples([
		['1,03 EUR auf 0,05 EUR runden', '1,05 €'], ['83 min auf 15 min aufrunden', '90 min'],
		['37 auf 10 abrunden', '30'], ['5 + 5 auf 3 runden', '9'],
		['von 80 auf 100 in Prozent', '25 %'],
	])
	const area = sheet('betrag = 1,03 EUR\nschritt = 0,05 EUR\nbetrag auf schritt runden')[0]
	assert.equal(area.rows[2].result, '1,05 €')
	assert.deepEqual(expressionVariableReferences('betrag auf schritt runden').map(ref => ref.name), ['betrag', 'schritt'])
	for (const source of ['Rundung auf Wunsch', 'Bitte auf nächste Woche verschieben']) assert.equal(row(source).kind, 'note')
})

test('step quantities convert compatible units while pure steps use the displayed unit', () => {
	examples([
		['roundto(1,03 EUR; 0,05)', '1,05 €'], ['ceilto(1,38 h; 15 min)', '1,5 h'],
		['floorto(152 cm; 0,1 m)', '150 cm'], ['roundto(20,3 °C; 0,5)', '20,5 °C'],
		['roundto(10 MB/s; 3 MB/s)', '9 MB/s'],
	])
	for (const source of ['roundto(10 EUR; 5 USD)', 'roundto(5; 2 m)', 'roundto(10 m; 1 s)',
		'roundto(20 °C; 1 °C)', 'roundto(Heute; 1)', 'roundto(1 Monat; 1)', 'roundto(1; Heute)',
		'roundto(1; 0)', 'roundto(1; -1)', 'roundto(1)', 'roundto(1; 2; 3)']) assert.ok(row(source).error, source)
})

test('percentage rounding uses percentage points for both precision and fixed steps', () => {
	examples([
		['round(12,345%; 2)', '12,35 %'], ['round(-12,345%; 2)', '-12,35 %'],
		['roundto(12,345%; 0,1)', '12,3 %'], ['roundto(12,345%; 0,1%)', '12,3 %'],
		['ceilto(12,345%; 0,5%)', '12,5 %'], ['floorto(-12,345%; 0,5)', '-12,5 %'],
	])
	for (const source of ['roundto(12%; 1 m)', 'roundto(12; 1%)', 'round(1; -1)', 'round(1; 13)']) assert.ok(row(source).error, source)
})

test('tag totals and averages select each calculation once across sections and forward rows', () => {
	const text = 'tagsum("Reise")\nHotel: 100 EUR #Reise #reise\n--- Unterwegs\nTaxi: 20 EUR #REISE\nEssen: 15 EUR #Essen\ntagaverage("#Reise")\nreisekosten = tagsum("Reise")\nsubtotal()\ntotal()'
	const area = sheet(text)[0]
	assert.equal(area.rows[0].result, '120,00 €')
	assert.equal(area.rows[5].result, '60,00 €')
	assert.equal(area.rows[6].result, '120,00 €')
	assert.equal(area.rows[7].result, '35,00 €')
	assert.equal(area.rows[8].result, '135,00 €')
	assert.equal(area.totalText, '135,00 €')
	assert.deepEqual([0, 5, 6].map(index => area.rows[index].kind), ['tag-summary', 'tag-summary', 'tag-summary'])
	assert.ok(area.symbols.some(symbol => symbol.name === 'reisekosten' && symbol.value === '120,00 €'))
	assert.equal(sheet(text.replace('100 EUR', '200 EUR'))[0].rows[0].result, '220,00 €')
})

test('tag selectors are case/Unicode insensitive and explicit areas remain isolated', () => {
	const [a, b] = sheet('10 #Gro\u0308ße\ntagsum("GRÖẞE")\ntagsum("Reise"; "c2")', '20 #Reise\n30 #Reise\ntagaverage("Reise")\ntagsum("Größe"; "c1")')
	assert.equal(a.rows[1].result, '10')
	assert.equal(a.rows[2].result, '50')
	assert.equal(b.rows[2].result, '25')
	assert.equal(b.rows[3].result, '10')
	assert.deepEqual(expressionVariableReferences('tagsum("Reise"; "c2")'), [])
	assert.equal(row('tagsum("NichtDa")').result, '0')
	assert.ok(row('tagaverage("NichtDa")').error)
	for (const source of ['tagsum()', 'tagsum(Reise)', 'tagsum("A"; 2)', 'tagsum("A"; "c99")',
		'tagsum("A B")', 'tagsum("")', 'tagsum("A"; "c1"; "extra")', 'sum("5")']) assert.ok(row(source).error, source)
})

test('tag selection omits notes, definitions, summaries and non-summable date/temperature results', () => {
	const area = sheet('x = 100 #T\n# Titel #T\nNotiz #T\n* 10 #T\n- [ ] 10 #T\nHeute #T\n20 °C #T\n2 kg #T\n500 g #T\nsubtotal() #T\ntagsum("T") #T\ntagaverage("T") #T')[0]
	assert.equal(area.rows[10].result, '2,5 kg')
	assert.equal(area.rows[11].result, '1,25 kg')
	assert.equal(area.totalText, '2,5 kg')
	const converted = sheet('2 kg #T\n500 g #T\ntagsum("T") in g')[0]
	assert.equal(converted.rows[2].result, '2.500 g')
	assert.equal(converted.totalText, '2,5 kg')
	assert.equal(sheet('0 #T\ntagaverage("T")')[0].rows[1].result, '0')
})

test('invalid tagged sources and cyclic dependencies never yield partial totals', () => {
	const area = sheet('10 #T\n1 / 0 #T\ntagsum("T")\ntagaverage("T")')[0]
	for (const index of [2, 3]) { assert.equal(area.rows[index].value, undefined); assert.match(area.rows[index].error, /#t.*Zeile 2/) }
	assert.match(sheet('1 EUR #T\n1 USD #T\ntagsum("T")')[0].rows[2].error, /Einheiten/)
	for (const text of ['x = tagsum("T")\nx #T', 'tagsum("T") + 1 #T\n2 #T']) {
		const result = sheet(text)[0]
		if (text.startsWith('x')) assert.ok(result.rows.every(item => /Kreisbezug/.test(item.error)))
		else assert.equal(result.rows[0].result, '3', 'a query excludes its own row')
	}
	const [a, b] = sheet('x = tagsum("T"; "c2")\nx #T', 'y = tagsum("T"; "c1")\ny #T')
	assert.match(a.rows[0].error, /Kreisbezug/); assert.match(b.rows[0].error, /Kreisbezug/)
})

test('quoted tag selectors stay literal source rather than badges or variable suggestions', () => {
	const source = 'tagsum("#Reise") #Review'
	assert.deepEqual(lineTags(source).map(tag => tag.name), ['Review'])
	assert.deepEqual(lineTags('"#Literal" #Real').map(tag => tag.name), ['Real'])
	const symbols = [{ alias: 'c1', name: 'Reise', line: 1, source: 'Reise = 4', value: '4' }]
	assert.equal(variableCompletion('tagsum("Re', 10, symbols, 'c1'), null)
	assert.equal(referenceCompletion('tagsum("@Re', 11, [{ id: 'x', value: '4' }], 'other'), null)
	assert.equal(variableCompletion('roundto(Re', 10, symbols, 'c1').options[0].label, 'Reise')
})

test('tag results and rounding remain typed exact values for live and frozen references', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, '0,1 #T\n0,2 #T\ntagsum("T")\n@{summary} * 2', ['a', 'b', 'summary', 'use'])
	assert.equal(calculate(doc.containers, doc.settings)[0].rows[3].result, '0,6')
	const deletion = planReferenceDeletion(doc, { containerId: area.id, text: '0,1 #T\n0,2 #T\n@{summary} * 2', lineIds: ['a', 'b', 'use'] })
	assert.equal(deletion.replaced, 1)
	assert.equal(calculate(deletion.containers, doc.settings)[0].rows[2].result, '0,6')
	assert.equal(formatSourceValue(row('roundto(1,025 EUR; 0,05 EUR)').value), '1,05 €')
	const english = calculate([{ id: 'a', alias: 'c1', text: 'roundto(1.025 EUR; 0.05 EUR)' }], { numberFormat: 'en-US' })[0]
	assert.equal(formatSourceValue(english.rows[0].value, { numberFormat: 'en-US' }), '1.05 €')
})

test('form fields, template collisions and moves retain tag queries and calculation bindings', () => {
	const compiled = compileTemplate('preis = form("", 10) EUR\npreis #Reise\nreise = tagsum("Reise")\nroundto(reise; 5 EUR)', 'preis = 99\nreise = 88')
	const area = { id: 'a', alias: 'c1', text: compiled.text, lineIds: compiled.text.split('\n').map((_, i) => `line${i}`), inlineNotes: {} }
	for (const range of compiled.ranges) {
		const before = compiled.text.slice(0, range.from), line = before.split('\n').length - 1, offset = before.lastIndexOf('\n') + 1
		;(area.inlineNotes[area.lineIds[line]] ||= []).push({ ...range, from: range.from - offset, to: range.to - offset })
	}
	const results = calculate([area])[0]
	assert.ok(compiled.text.includes('tagsum("Reise")'))
	assert.ok(compiled.text.includes('roundto(reise2; 5 EUR)'))
	assert.equal(results.rows.at(-1).result, '10,00 €')
	area.inlineNotes.line0[0].value = '17'
	assert.equal(calculate([area])[0].rows[2].result, '17,00 €')
	assert.equal(calculate([area])[0].rows.at(-1).result, '15,00 €')
	assert.deepEqual(expressionVariableReferences('tagsum("preis") + preis').map(ref => ref.name), ['preis'])
	const doc = createDocument(); setContainerText(doc.containers[0], '10 #T\ntagsum("T")', ['value', 'query'])
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '20 #T', lineIds: ['other-value'] })
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	const moved = planRowMove(doc, { sourceId: doc.containers[0].id, targetId: 'other', rowIds: ['query'], beforeLine: 2 })
	assert.deepEqual(moved.issues, [])
	assert.equal(calculate(moved.containers)[1].rows[1].result, '20')
	assert.ok(moved.changes.some(change => change.id === 'query'), 'moving a local query exposes its changed scope in the move preview')
})

test('engine migration retains source, row IDs and appearance while migrating to the current document format', () => {
	const doc = createDocument(), text = '10 #T\ntagsum("T")\n1,03 EUR auf 0,05 EUR runden'
	setContainerText(doc.containers[0], text)
	doc.engineVersion = 8
	const restored = parseDocument(serializeDocument(doc))
	assert.equal(restored.engineVersion, ENGINE_VERSION)
	assert.equal(restored.version, DOCUMENT_VERSION)
	assert.equal(restored.containers[0].text, text)
	assert.deepEqual(restored.containers[0].lineIds, doc.containers[0].lineIds)
	assert.equal(calculate(restored.containers)[0].rows[1].result, '10')
})
