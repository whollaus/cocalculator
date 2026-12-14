import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences, formatSourceValue } from '../src/engine.js'
import { createDocument, ENGINE_VERSION, DOCUMENT_VERSION, cloneDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { variableCompletion } from '../src/services/completions.js'
import { referenceCompletion, referenceOccurrences } from '../src/services/line-references.js'
import { compileTemplate } from '../src/services/calculation-templates.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { planRowMove } from '../src/services/row-moves.js'
import { presetLayout } from '../src/services/area-layout.js'

const sheet = (...texts) => calculate(texts.map((text, index) => ({ id: `area${index}`, alias: `c${index + 1}`, text })))
const row = source => sheet(source)[0].rows[0]
const examples = pairs => { for (const [source, expected] of pairs) { const actual = row(source); assert.equal(actual.result, expected, `${source}: ${actual.error || ''}`) } }

test('comparisons preserve decimal precision, assignment and numeric precedence', () => {
	examples([
		['0,1 + 0,2 == 0,3', 'Ja'], ['3 != 3', 'Nein'], ['3 > 2', 'Ja'],
		['3 >= 3', 'Ja'], ['3 < 3', 'Nein'], ['3 <= 3', 'Ja'], ['-2 < -1', 'Ja'],
		['2 + 3 * 4 == 14', 'Ja'], ['1000000000000000001 > 1000000000000000000', 'Ja'],
	])
	const area = sheet('test = 4\ntest == 4\ntest >= 5\ntest != 5')[0]
	assert.equal(area.rows[0].kind, 'definition')
	assert.deepEqual(area.rows.slice(1).map(item => item.result), ['Ja', 'Nein', 'Ja'])
	assert.equal(area.symbols.length, 1)
	assert.equal(area.total, null, 'definitions and booleans are not summed')
})

test('comparison converts compatible quantities and rejects incompatible types', () => {
	examples([
		['500 g < 1 kg', 'Ja'], ['2 h == 120 min', 'Ja'], ['1 m in cm == 100 cm', 'Ja'],
		['20 °C < 77 °F', 'Ja'], ['0 °C == 32 °F', 'Ja'], ['25% > 20%', 'Ja'],
		['2026-10-04<2026-10-05', 'Ja'], ['09:00<=10:00', 'Ja'], ['heute < morgen', 'Ja'],
		['1 MB/s > 500 kB/s', 'Ja'], ['1 Jahr == 12 Monate', 'Ja'],
	])
	for (const source of ['1 EUR < 2 USD', '1 m == 1 s', '1 == 1 m', '20% == 0,2',
		'Heute == 12:00', 'weekday(Heute) < weekday(Morgen)', '1 Monat 2 Tage > 1 Monat',
		'1 < 2 < 3', 'true == 1', '"5" == 5', '"a" < "b"']) assert.ok(row(source).error, source)
})

test('conditional functions and natural forms select live variable branches', () => {
	examples([
		['wenn(12 >= 10; 100 EUR * 90%; 100 EUR)', '90,00 €'],
		['if(5 >= 10; 100 EUR * 90%; 100 EUR)', '100,00 €'],
		['wenn 12 >= 10 dann 10% sonst 0%', '10 %'], ['IF 5 >= 10 THEN 10 ELSE 20', '20'],
		['wenn (5 >= 10) dann 10 sonst 20', '20'], ['wenn -5 < 0 dann 1 sonst 2', '1'],
		['wenn !false dann 1 sonst 2', '1'], ['(wenn true dann 2 sonst 3) * 4', '8'],
		['wenn false dann 1 sonst wenn true dann 2 sonst 3', '2'],
		['if(true; if(false; 1; 2); 3)', '2'], ['wenn(true; wenn false dann 1 sonst 2; 3)', '2'],
	])
	for (const menge of [12, 5]) {
		const area = sheet(`menge = ${menge}\npreis = 100 EUR\nrabatt = wenn menge >= 10 dann 10% sonst 0%\npreis * (1 - rabatt)`)[0]
		assert.equal(area.rows[3].result, menge === 12 ? '90,00 €' : '100,00 €')
	}
	assert.deepEqual(expressionVariableReferences('wenn menge >= grenze dann preis sonst normal').map(ref => ref.name), ['menge', 'grenze', 'preis', 'normal'])
})

test('only selected branches resolve values, but all branches must parse', () => {
	examples([
		['wenn(true; 5; 1 / 0)', '5'], ['wenn(false; unbekannt; 8)', '8'],
		['wenn(true; 0; 1e1001)', '0'], ['false && unbekannt > 1', 'Nein'],
		['true || 1 / 0 > 1', 'Ja'], ['false && 3', 'Nein'], ['true || 3', 'Ja'],
	])
	for (const source of ['wenn(false; 5; 1 / 0)', 'wenn(true; unbekannt; 8)', 'wenn(1; 5; 8)',
		'if(true)', 'if(true; 1; 2; 3)', 'wenn true dann', 'wenn true dann 1 sonst 2 +',
		'true && 3', 'false || 3']) assert.ok(row(source).error, source)
	assert.equal(sheet('x = wenn(true; 5; x)\nx')[0].rows[1].result, '5')
	assert.match(sheet('x = wenn(false; 5; x)\nx')[0].rows[1].error, /Kreisbezug/)
})

test('logical precedence, aliases and negation preserve duration syntax', () => {
	examples([
		['false oder true und false', 'Nein'], ['(false oder true) und true', 'Ja'],
		['1 < 2 && 3 >= 3 || false', 'Ja'], ['true and false or true', 'Ja'],
		['nicht (1 > 2)', 'Ja'], ['!(1 == 1)', 'Nein'], ['not false', 'Ja'],
		['WAHR == true', 'Ja'], ['falsch != true', 'Ja'], ['2 h und 30 min == 150 min', 'Ja'],
	])
	assert.equal(sheet('menge = 5\nnicht menge > 10')[0].rows[1].result, 'Ja')
	assert.equal(sheet('true = 5\nwenn(true == 5; 1; 2)')[0].rows[1].result, '1', 'existing definitions override literals')
	for (const source of ['Wenn du Zeit hast', 'Nicht vergessen', 'Text und noch mehr Text']) assert.equal(row(source).kind, 'note')
})

test('text branches stay literal through tags, comments, labels and copied source', () => {
	const source = 'Status: wenn(true; "Preis: 5 // Hinweis #Todo @{source} form()"; "Nein") // echter Kommentar'
	const result = row(source)
	assert.equal(result.result, 'Preis: 5 // Hinweis #Todo @{source} form()')
	assert.equal(result.commentFrom, source.indexOf('// echter'))
	assert.deepEqual(result.tags, []); assert.deepEqual(result.references, [])
	assert.equal(formatSourceValue(result.value), '"Preis: 5 // Hinweis #Todo @{source} form()"')
	assert.equal(row(formatSourceValue(result.value)).result, result.result)
	examples([
		['wenn(true; ""; "Nein")', ''], ['"a" == "a"', 'Ja'], ['"A" != "a"', 'Ja'],
		['wenn(true; "Er sagt: \\"Ja\\""; "Nein")', 'Er sagt: "Ja"'],
	])
	assert.ok(row('wenn(true; "a\\nb"; "c")').error)
	assert.deepEqual(expressionVariableReferences('wenn(x > 5; "x"; y)').map(ref => ref.name), ['x', 'y'])
	assert.deepEqual(referenceOccurrences('"@{literal}" + @{real}').map(ref => ref.id), ['real'])
})

test('boolean and text values remain typed and never enter numeric operations or totals', () => {
	const area = sheet('2 #T\ntrue #T\nwenn(true; "Status"; "") #T\nwenn(true; 3; 7) #T\nsubtotal()\ntagsum("T")\ntagaverage("T")\ntotal()')[0]
	assert.deepEqual(area.rows.slice(4).map(item => item.result), ['5', '5', '2,5', '5'])
	assert.equal(area.totalText, '5')
	assert.equal(formatSourceValue(row('true').value), 'true')
	assert.equal(formatSourceValue(row('false').value), 'false')
	for (const source of ['true + 1', 'true * 1', 'true / 2', 'true ^ 2', 'true + 10%',
		'"5" + 1', 'sum(true)', 'sum("5")', 'min(true; false)', 'round(true)',
		'roundto(true; 1)', 'true in m', 'true EUR', 'true%', '-true']) assert.ok(row(source).error, source)
})

test('completions work in comparisons and both branches, without touching quoted text', () => {
	const symbols = [{ alias: 'c1', name: 'preis', line: 1, source: 'preis = 4', value: '4' }]
	for (const text of ['wenn pr', 'wenn(true; pr', 'wenn menge > pr', 'wenn true dann pr', 'wenn true dann 1 sonst pr', 'true und pr', 'true || pr', 'if true then 1 elseif pr', 'wenn wahr dann 1 sonstwenn pr', 'if false then 1 else if pr', 'if preis = pr']) {
		assert.equal(variableCompletion(text, text.length, symbols, 'c1')?.options[0].label, 'preis', text)
	}
	assert.equal(variableCompletion('wenn(true; "pr', 14, symbols, 'c1'), null)
	const text = 'wenn(true; "mit // Text"; pr'
	assert.equal(variableCompletion(text, text.length, symbols, 'c1')?.options[0].label, 'preis')
	const targets = [{ id: 'source', label: 'Preis', source: '4', value: '4', alias: 'c1', line: 1 }]
	for (const source of ['wenn @', 'wenn true dann @', 'wenn true dann 1 sonst @', '5 < @', 'if true then 1 elseif @', 'if false then 1 else if @', 'wenn wahr dann 1 sonstwenn @']) assert.equal(referenceCompletion(source, source.length, targets, 'other')?.options[0].insert, '@{source}')
})

test('templates preserve conditional branches and form fields through collisions and edits', () => {
	const compiled = compileTemplate('menge = form("", 12)\npreis = 100 EUR\nwenn menge >= 10 dann preis * 90% sonst preis\nwenn(menge >= 10; "menge: // form()"; "Normalpreis")', 'menge = 2\npreis = 5')
	assert.ok(compiled.text.includes('wenn menge2 >= 10 dann preis2 * 90% sonst preis2'))
	assert.ok(compiled.text.includes('"menge: // form()"'))
	const lines = compiled.text.split('\n'), field = compiled.ranges[0]
	const area = { id: 'area', alias: 'c1', text: compiled.text, lineIds: ['a', 'b', 'c', 'd'], inlineNotes: { a: [field] } }
	assert.deepEqual(calculate([area])[0].rows.slice(2).map(item => item.result), ['90,00 €', 'menge: // form()'])
	field.value = '5'
	assert.deepEqual(calculate([area])[0].rows.slice(2).map(item => item.result), ['100,00 €', 'Normalpreis'])
	assert.equal(lines.length, 4)
	area.inlineNotes.a[0].value = ''
	assert.ok(calculate([area])[0].rows[2].error)
	const optional = compileTemplate('wenn(false; form(); 7)')
	const optionalArea = { id: 'o', alias: 'c1', text: optional.text, lineIds: ['only'], inlineNotes: { only: optional.ranges } }
	assert.equal(calculate([optionalArea])[0].rows[0].result, '7', 'unused empty form field is not evaluated')
})

test('stable references and freeze/clone preserve boolean and text source types', () => {
	for (const literal of ['false', '"Text: // @{source}"']) {
		const doc = createDocument(), area = doc.containers[0]
		setContainerText(area, `${literal}\nwenn(@{source} == ${literal}; 5; 9)`, ['source', 'use'])
		assert.equal(calculate(doc.containers)[0].rows[1].result, '5')
		const copy = cloneDocument(doc)
		assert.ok(copy.containers[0].text.includes(literal))
		assert.equal(calculate(copy.containers)[0].rows[1].result, '5')
		const frozen = planReferenceDeletion(doc, { containerId: area.id, text: area.text.split('\n')[1], lineIds: ['use'] })
		assert.equal(frozen.replaced, 1)
		assert.equal(calculate(frozen.containers)[0].rows[0].result, '5')
	}
})

test('moving conditional rows protects both branches and built-in boolean words', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'x = 5\ny = 8\nwenn(true; x; y)', ['x', 'y', 'use'])
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: 'x = 100\ny = 200', lineIds: ['other-x', 'other-y'] })
	doc.layout = presetLayout(doc.containers.map(container => container.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['use'], beforeLine: 3 })
	assert.deepEqual(moved.issues, [])
	assert.equal(moved.containers[1].text.split('\n')[2], 'wenn(true; c1.x; c1.y)')
	assert.equal(calculate(moved.containers)[1].rows[2].result, '5')
	assert.equal(moved.adjustedReferences, 2)
})

test('move previews detect text changes even when numeric backing values match', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, '10 #T\nwenn(tagsum("T") > 5; "A"; "B")', ['amount', 'use'])
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '1 #T', lineIds: ['other'] })
	doc.layout = presetLayout(doc.containers.map(container => container.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['use'], beforeLine: 2 })
	assert.deepEqual(moved.issues, [])
	const change = moved.changes.find(change => change.id === 'use')
	assert.equal(change.before, 'A'); assert.equal(change.after, 'B')
})

test('conditional bounds and engine migration retain canonical source and identities', () => {
	assert.ok(row('wenn(true; '.repeat(70) + '1' + '; 0)'.repeat(70)).error)
	assert.ok(row('wenn(true; "' + 'x'.repeat(2000) + '"; "")').error)
	const doc = createDocument(), source = 'x = 5\nwenn x > 3 dann "Ja" sonst "Nein"'
	setContainerText(doc.containers[0], source)
	doc.engineVersion = 10
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.engineVersion, ENGINE_VERSION); assert.equal(saved.version, DOCUMENT_VERSION)
	assert.equal(saved.containers[0].text, source)
	assert.deepEqual(saved.containers[0].lineIds, doc.containers[0].lineIds)
	assert.equal(calculate(saved.containers)[0].rows[1].result, 'Ja')
})

test('single equals comparisons and omitted else handle the user example without redefining variables', () => {
	const text = 'menge = 12\nif menge = 12 then menge+100\nwenn(menge = 12; menge + 100)\nmenge'
	const area = sheet(text)[0]
	assert.deepEqual(area.rows.slice(1).map(item => item.result), ['112', '112', '12'])
	assert.equal(area.symbols[0].value, '12')
	assert.equal(area.symbols.length, 1, 'comparison never assigns or mutates a variable')
	const english = calculate([{ id: 'a', alias: 'c1', text: 'if 1.5 = 1.5 then 2.5' }], { numberFormat: 'en-US' })[0]
	assert.equal(english.rows[0].result, '2.5')
	examples([['if (12 = 12) then 112', '112'], ['wenn -2 = -2 dann 0', '0'], ['5 = 5', 'Ja'], ['if("A" = "A"; "OK")', 'OK']])
})

test('unmatched decisions stay empty, do not count as zero and retain their type when frozen', () => {
	const area = sheet('10 #T\nif false then 50 #T\n20 #T\ntagsum("T")\ntagaverage("T")\nsubtotal()\ntotal()')[0]
	assert.equal(area.rows[1].result, ''); assert.equal(area.rows[1].error, undefined)
	assert.equal(area.rows[1].value.kind, 'empty')
	assert.deepEqual(area.rows.slice(3).map(item => item.result), ['30', '15', '30', '30'])
	assert.equal(area.totalText, '30')
	assert.equal(sheet('if false then 2')[0].total, null)
	const source = formatSourceValue(area.rows[1].value)
	assert.equal(row(source).value.kind, 'empty')
	for (const expression of ['(if false then 2) + 5', '5 * if(false; 2)', 'min(if(false; 2); 5)', 'sum(if(false; 2))', 'if(false; 2) == 0']) assert.ok(row(expression).error, expression)
	examples([['if true then 0', '0'], ['if(false; 2)', ''], ['if false then "Hinweis"', ''], ['if false then 1 elseif false then 2', '']])
})

test('elseif chains select the first match with lazy later conditions and branch evaluation', () => {
	for (const [menge, expected] of [[20, '20 %'], [12, '10 %'], [5, '0 %']]) {
		const text = `menge = ${menge}\nif menge >= 20 then 20% elseif menge >= 10 then 10% else 0%`
		assert.equal(sheet(text)[0].rows[1].result, expected)
	}
	examples([
		['if true then 1 elseif true then 2 else 3', '1'],
		['if false then 1 elseif false then 2 elseif true then 3 else 4', '3'],
		['if true then 0 elseif missing > 0 then 1 / 0 else 2', '0'],
		['if false then 1 / 0 elseif true then 5 else missing', '5'],
		['IF false THEN 1 ELSEIF true THEN 2 ELSE 3', '2'],
		['if false then 1 else if true then 2 else 3', '2'],
		['wenn falsch dann 1 sonstwenn wahr dann 2 sonst 3', '2'],
		['wenn falsch dann 1 sonst wenn wahr dann 2 sonst 3', '2'],
		['if true then (if false then 1 else 2) elseif true then 3 else 4', '2'],
		['if(false; if true then 1 elseif true then 2; 3)', '3'],
		['if false then 1 elseif (500 g = 0,5 kg) then 2', '2'],
	])
	for (const expression of ['if false then 1 elseif 5 then 2', 'if true then 1 elseif false 2',
		'if true then 1 elseif', 'if true then 1 elseif true then', 'if true then 1 else',
		'if true then 1 else 2 elseif true then 3', 'if true then 1 else 2 else 3']) assert.ok(row(expression).error, expression)
	assert.ok(row('if false then 0 ' + 'elseif false then 0 '.repeat(65) + 'else 1').error, 'chain depth is bounded')
})

test('templates and protected row moves include variables in every elseif arm', () => {
	const compiled = compileTemplate('a = form("", 7)\nx = 5\ny = 8\nif a = 12 then x elseif a = 7 then y', 'a = 1\nx = 2\ny = 3')
	assert.ok(compiled.text.includes('if a2 = 12 then x2 elseif a2 = 7 then y2'))
	assert.deepEqual(expressionVariableReferences('if a = 12 then x elseif a = 7 then y').map(ref => ref.name), ['a', 'x', 'a', 'y'])
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'a = 7\nx = 5\ny = 8\nif a = 12 then x elseif a = 7 then y', ['a', 'x', 'y', 'use'])
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: 'a = 12\nx = 50\ny = 80', lineIds: ['other-a', 'other-x', 'other-y'] })
	doc.layout = presetLayout(doc.containers.map(container => container.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['use'], beforeLine: 4 })
	assert.deepEqual(moved.issues, [])
	assert.equal(moved.containers[1].text.split('\n')[3], 'if c1.a = 12 then c1.x elseif c1.a = 7 then c1.y')
	assert.equal(calculate(moved.containers)[1].rows[3].result, '8')
	assert.equal(moved.adjustedReferences, 4)
	const frozen = planReferenceDeletion(doc, { containerId: area.id, text: 'a = 7\nx = 5\nif a = 12 then x elseif a = 7 then @{y}', lineIds: ['a', 'x', 'use'] })
	assert.equal(calculate(frozen.containers)[0].rows[2].result, '8')
})
