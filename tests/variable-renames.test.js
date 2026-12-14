import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'
import { createMoveHistory } from '../src/services/row-moves.js'
import { planVariableRename } from '../src/services/variable-renames.js'
import { inputFieldToken } from '../src/services/inline-annotations.js'
import { referenceToken } from '../src/services/line-references.js'

function sheet(first, second = '') {
	const document = createDocument()
	document.containers[0].id = 'a'
	setContainerText(document.containers[0], first, first.split('\n').map((_, i) => `a${i}`))
	document.containers.push({ id: 'b', alias: 'c2', title: '', text: second, lineIds: second.split('\n').map((_, i) => `b${i}`) })
	document.layout = presetLayout(document.containers.map(area => area.id))
	return document
}
const rename = (document, name = 'kosten', lineId = 'a0') => planVariableRename(document, { containerId: 'a', lineId, name }, { now: new Date('2026-10-04T10:00:00Z') })
const results = document => calculate(document.containers, document.settings, { now: new Date('2026-10-04T10:00:00Z') }).map(area => area.rows.map(row => [row.kind, row.result, Boolean(row.error)]))

test('renames the stable definition and all local/qualified callers, preserving other scopes', () => {
	const document = sheet('preis * 2\npreis = 12 EUR\npreis2 = 3\npreis + preis2 * 1 EUR', 'preis = 7 EUR\npreis + c1.preis\nc1.preis * 3')
	const before = serializeDocument(document), expected = results(document)
	const plan = rename(document, 'kosten', 'a1')
	assert.equal(plan.referenceCount, 4)
	assert.deepEqual(plan.changedAreas, ['a', 'b'])
	assert.equal(plan.containers[0].text, 'kosten * 2\nkosten = 12 EUR\npreis2 = 3\nkosten + preis2 * 1 EUR')
	assert.equal(plan.containers[1].text, 'preis = 7 EUR\npreis + c1.kosten\nc1.kosten * 3')
	assert.equal(serializeDocument(document), before, 'planning cannot mutate the live sheet')
	document.containers = plan.containers
	assert.deepEqual(results(parseDocument(serializeDocument(document))), expected)
})

test('leaves comments, labels, Markdown, quoted strings, tags and similarly named symbols intact', () => {
	const document = sheet('preis = 12\npreis: preis + 1 // preis bleibt\n# preis\n* preis\n* preis auf Anfrage\n// preis\n"preis"\npreis + 2 #preis\npreis2 = 4\npreis2 * 3')
	const plan = rename(document)
	assert.equal(plan.containers[0].text, 'kosten = 12\npreis: kosten + 1 // preis bleibt\n# preis\n* kosten\n* preis auf Anfrage\n// preis\n"preis"\nkosten + 2 #preis\npreis2 = 4\npreis2 * 3')
	assert.equal(plan.referenceCount, 3)
})

test('updates every conditional branch including inactive elseif and lazy conditions', () => {
	const document = sheet('preis = 12\nif preis = 12 then preis+100 elseif preis / 0 > 1 then preis else preis\nx = if(false; preis; 0)', 'wenn c1.preis > 20 dann c1.preis sonstwenn c1.preis = 12 dann c1.preis sonst 0')
	const expected = results(document), plan = rename(document)
	assert.equal(plan.referenceCount, 10)
	assert.equal(plan.containers[0].text.includes('preis'), false)
	assert.equal(plan.containers[1].text.includes('preis'), false)
	assert.deepEqual(results({ ...document, containers: plan.containers }), expected)
})

test('renames named subtotal, total and tag summaries without changing counting', () => {
	for (const expression of ['subtotal()', 'total()', 'tagsum("Todo")', 'tagaverage("Todo")']) {
		const document = sheet(`10 #Todo\npreis = ${expression}\npreis * 2`, 'c1.preis + 3')
		const expected = results(document), totals = calculate(document.containers).map(area => area.totalText)
		const plan = rename(document, 'kosten', 'a1')
		assert.equal(plan.referenceCount, 2)
		assert.deepEqual(results({ ...document, containers: plan.containers }), expected)
		assert.deepEqual(calculate(plan.containers).map(area => area.totalText), totals)
	}
})

test('preserves fixed line references, typed results and exact precision', () => {
	for (const literal of ['0,1234567890123456789 EUR', 'heute + 5 Tage', 'if(false; 5)', 'true', '"Text preis"', '2 kg', '10%']) {
		const document = sheet(`preis = ${literal}\npreis\n${referenceToken('a0')}`, 'c1.preis')
		const expected = results(document), plan = rename(document)
		assert.ok(plan.containers[0].text.endsWith(referenceToken('a0')))
		assert.deepEqual(results({ ...document, containers: plan.containers }), expected)
	}
})

test('keeps field identities, annotations, formatting offsets, notes and colors through save/reload', () => {
	const token = inputFieldToken('field'), document = sheet(`preis = ${token} // preis\npreis * 2`)
	const area = document.containers[0]
	area.lineNotes = { a0: '# preis bleibt\nDetails' }
	area.lineColors = { a0: 'green', a1: 'blue' }
	area.inlineNotes = {
		a0: [{ id: 'field', from: 8, to: 8 + token.length, type: 'input', title: 'preis', description: 'preis bleibt', value: '12' }],
		a1: [{ id: 'note', from: 0, to: 5, title: 'preis', description: 'Details', color: 'orange' }],
	}
	const plan = rename(document, 'stundenpreis')
	const saved = parseDocument(serializeDocument({ ...document, containers: plan.containers }))
	const next = saved.containers[0]
	assert.deepEqual(next.lineIds, area.lineIds)
	assert.deepEqual(next.lineNotes, area.lineNotes)
	assert.deepEqual(next.lineColors, area.lineColors)
	assert.deepEqual(next.inlineNotes.a0[0], { ...area.inlineNotes.a0[0], from: 15, to: 15 + token.length })
	assert.deepEqual(next.inlineNotes.a1[0], { ...area.inlineNotes.a1[0], to: 12 })
	assert.equal(calculate(saved.containers)[0].rows[1].result, '24')
})

test('validates Unicode names, case sensitivity and definition identity', () => {
	const document = sheet('preis = 12\nPreis = 3\npreis + Preis')
	assert.equal(rename(document, 'größe_2').containers[0].text, 'größe_2 = 12\nPreis = 3\ngröße_2 + Preis')
	assert.equal(rename(document, ' preis_neu ').name, 'preis_neu')
	for (const name of ['', ' ', '12preis', 'zwei Worte', 'c1.preis', 'x\ny', 'x-y']) assert.throws(() => rename(document, name), /Start with a letter/)
	assert.throws(() => rename(document, 'preis'), /new name/)
	assert.throws(() => rename(document, 'kosten', 'missing'), /no longer exists/)
})

test('rejects duplicate origins, occupied destinations and reserved grammar/unit names', () => {
	assert.throws(() => rename(sheet('preis = 12\npreis = 12\npreis+4')), /defined more than once/)
	assert.throws(() => rename(sheet('preis = 12\nkosten = 12')), /already used/)
	for (const name of ['EUR', 'if', 'then', 'elseif', 'sonst', 'and', 'heute', 'true', 'kg', 'h']) assert.throws(() => rename(sheet('preis = 12'), name), /function or unit/)
})

test('blocks capturing previously unknown uses, even in inactive branches with equal values', () => {
	assert.throws(() => rename(sheet('preis = 12\n1 + kosten')), /would change/)
	assert.throws(() => rename(sheet('preis = 12', 'if true then 12 else c1.kosten')), /another reference/)
	// This similarly named use belongs to another area and must remain unresolved.
	assert.equal(rename(sheet('preis = 12', '1 + kosten')).containers[1].text, '1 + kosten')
})

test('blocks changing ordinary prose and Markdown list interpretation into calculations', () => {
	assert.throws(() => rename(sheet('preis = 12\nkosten')), /would change/)
	assert.throws(() => rename(sheet('preis = 12\n- kosten')), /would change/)
	assert.throws(() => rename(sheet('preis = 12\n* kosten')), /would change/)
})

test('refuses unfinished affected expressions without blocking unrelated input', () => {
	for (const expression of ['preis +', 'if true then 0 else preis +', '1 + kosten +']) assert.throws(() => rename(sheet(`preis = 12\n${expression}`)), /incomplete calculation/)
	assert.throws(() => rename(sheet('preis = 12', 'c1.preis +')), /incomplete calculation/)
	assert.equal(rename(sheet('preis = 12\n1 + andere +', 'preis +')).referenceCount, 0)
	assert.equal(rename(sheet('preis = 12\n1 + "preis" +')).referenceCount, 0)
})

test('allows existing missing input and circular reference errors without dropping callers', () => {
	for (const first of ['preis =\npreis + 2', 'preis = preis+1\npreis * 2']) {
		const document = sheet(first, 'c1.preis')
		const plan = rename(document)
		assert.equal(plan.containers.flatMap(area => area.text.includes('preis')).some(Boolean), false)
		assert.deepEqual(results({ ...document, containers: plan.containers }), results(document))
	}
})

test('does not rename function calls when an identically named variable is renamed', () => {
	const plan = rename(sheet('min = 12\nmin + min(1; 2)'), 'klein', 'a0')
	assert.equal(plan.containers[0].text, 'klein = 12\nklein + min(1; 2)')
	assert.equal(plan.referenceCount, 1)
})

test('records cross-area rename as one undo/redo entry and refuses stale history', () => {
	const document = sheet('preis = 12\npreis * 2', 'c1.preis * 3')
	const history = createMoveHistory(10, structureFingerprint), before = captureStructure(document)
	document.containers = rename(document).containers
	const after = captureStructure(document)
	history.record({ kind: 'rename', before, after })
	assert.equal(history.step('undo', document).kind, 'rename')
	document.containers = before.containers
	assert.equal(history.step('redo', document).kind, 'rename')
	document.containers = captureStructure(after).containers
	setContainerText(document.containers[0], 'kosten = 20')
	assert.equal(history.peek('undo', document), null)
})
