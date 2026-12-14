import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { presetLayout, captureStructure, structureFingerprint } from '../src/services/area-layout.js'
import { referenceToken } from '../src/services/line-references.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { createMoveHistory } from '../src/services/row-moves.js'

function sheet(first, second, numberFormat = 'de-AT') {
	const doc = createDocument()
	doc.settings.numberFormat = numberFormat
	doc.containers[0].id = 'a'
	setContainerText(doc.containers[0], first, first.split('\n').map((_, index) => `a${index}`))
	if (second !== undefined) doc.containers.push({ id: 'b', alias: 'c2', title: '', text: second, lineIds: second.split('\n').map((_, index) => `b${index}`) })
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	return doc
}
const deleteFirst = doc => ({ containerId: 'a', text: doc.containers[0].text.split('\n').slice(1).join('\n'), lineIds: doc.containers[0].lineIds.slice(1) })
const values = doc => new Map(calculate(doc.containers, doc.settings).flatMap(area => area.rows.map(row => [row.id,
	row.error || (row.value ? `${row.value.n}|${row.value.unit}|${row.value.percent}` : '')])))

test('source deletion freezes repeated surviving references across areas at exact values', () => {
	const doc = sheet(`Hotel: 10,12345 EUR\n${referenceToken('a0')} * 2`, `${referenceToken('a0')} / 2 + ${referenceToken('a0')}`)
	const original = serializeDocument(doc), before = values(doc)
	const plan = planReferenceDeletion(doc, deleteFirst(doc))
	assert.equal(plan.replaced, 3)
	assert.equal(serializeDocument(doc), original)
	assert.equal(plan.containers[0].text, '(10,12345 €) * 2')
	assert.deepEqual(plan.containers.map(area => area.lineIds), [['a1'], ['b0']])
	doc.containers = plan.containers
	const saved = parseDocument(serializeDocument(doc)), after = values(saved)
	assert.equal(after.get('a1'), before.get('a1'))
	assert.equal(after.get('b0'), before.get('b0'))
})

test('frozen literals preserve negative powers, percentages, zero and locale precision', () => {
	for (const [source, expression, numberFormat] of [
		['-2', `${referenceToken('a0')}^2`, 'de-AT'],
		['-25%', `100 EUR + ${referenceToken('a0')}`, 'de-AT'],
		['0', `${referenceToken('a0')} + 2`, 'de-AT'],
		['1 / 3', `${referenceToken('a0')} * 3`, 'de-AT'],
		['-1234.56789 USD', `${referenceToken('a0')} * 2`, 'en-US'],
		['0,0000000000001', `${referenceToken('a0')} * 10`, 'de-AT'],
	]) {
		const doc = sheet(source, expression, numberFormat), before = values(doc)
		const plan = planReferenceDeletion(doc, { containerId: 'a', text: '', lineIds: ['empty'] })
		doc.containers = plan.containers
		assert.equal(values(doc).get('b0'), before.get('b0'), source)
		assert.ok(!doc.containers[1].text.includes('@{'))
	}
})

test('freezing multiple deleted sources leaves notes, comments and other live references untouched', () => {
	const doc = sheet(`10 EUR\n20 EUR\n5 EUR`, `# ${referenceToken('a0')}\nKosten: ${referenceToken('a0')} + ${referenceToken('a1')} + ${referenceToken('a2')} // ${referenceToken('a0')}`)
	const before = values(doc)
	const plan = planReferenceDeletion(doc, { containerId: 'a', text: '5 EUR', lineIds: ['a2'] })
	assert.equal(plan.replaced, 2)
	assert.equal(plan.containers[1].text, `# ${referenceToken('a0')}\nKosten: (10 €) + (20 €) + ${referenceToken('a2')} // ${referenceToken('a0')}`)
	doc.containers = plan.containers
	assert.equal(values(doc).get('b1'), before.get('b1'))
})

test('freezing a deleted sum retains currency and existing sum-counting rules', () => {
	const doc = sheet('10 EUR\n20 EUR\nsubtotal()', `${referenceToken('a2')} * 2\ntotal()`)
	const plan = planReferenceDeletion(doc, { containerId: 'a', text: '10 EUR\n20 EUR', lineIds: ['a0', 'a1'] })
	doc.containers = plan.containers
	const result = calculate(doc.containers, doc.settings)
	assert.equal(result[0].totalText, '30,00 €')
	assert.equal(result[1].totalText, '60,00 €')
	assert.equal(result[1].rows[1].result, '60,00 €')
})

test('invalid or empty source values are not replaced with fabricated constants', () => {
	for (const source of ['1 / 0', 'subtotal()', `${referenceToken('b0')} + 1`]) {
		const doc = sheet(source, referenceToken('a0'))
		assert.throws(() => planReferenceDeletion(doc, { containerId: 'a', text: '', lineIds: ['empty'] }), /kein gültiges Ergebnis/)
	}
})

test('source removal and frozen dependents share one reversible sheet-history entry', () => {
	const doc = sheet(`10 EUR\n${referenceToken('a0')} * 2`, referenceToken('a1'))
	const before = captureStructure(doc)
	const plan = planReferenceDeletion(doc, deleteFirst(doc))
	doc.containers = plan.containers
	const after = captureStructure(doc)
	const history = createMoveHistory(10, structureFingerprint)
	history.record({ kind: 'references', before, after })
	Object.assign(doc, history.step('undo', doc).before)
	assert.deepEqual(captureStructure(doc), before)
	assert.equal(calculate(doc.containers)[1].rows[0].result, '20,00 €')
	Object.assign(doc, history.step('redo', doc).after)
	assert.deepEqual(captureStructure(doc), after)
	assert.equal(calculate(doc.containers)[1].rows[0].result, '20,00 €')
	assert.ok(doc.containers[1].text.includes(referenceToken('a1')))
})
