import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Compartment, EditorState } from '@codemirror/state'
import { history, undo, redo } from '@codemirror/commands'
import { calculate, expressionVariableReferences } from '../src/engine.js'
import { createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { presetLayout } from '../src/services/area-layout.js'
import { lineIdentityExtension, restoreLineIds } from '../src/services/line-identities.js'
import { referenceToken } from '../src/services/line-references.js'
import { captureContents, createMoveHistory, planRowMove, selectedRowIds } from '../src/services/row-moves.js'

function sheet(first, second = '') {
	const document = createDocument()
	document.containers[0].id = 'a'
	setContainerText(document.containers[0], first, first.split('\n').map((_, i) => `a${i}`))
	document.containers.push({ id: 'b', alias: 'c2', title: '', text: second, lineIds: second.split('\n').map((_, i) => `b${i}`) })
	document.layout = presetLayout(document.containers.map(area => area.id))
	return document
}
const move = (document, indexes, beforeLine = 1) => planRowMove(document, {
	sourceId: 'a', targetId: 'b', rowIds: indexes.map(index => document.containers[0].lineIds[index]), beforeLine,
})

test('moving rows across areas preserves live identities, source and counting after saving', () => {
	const document = sheet(`Hotel: 30 EUR\nAnzahlung: ${referenceToken('a0')} * 30%`, '10 EUR')
	const plan = move(document, [0])
	assert.deepEqual(plan.issues, [])
	assert.deepEqual(plan.containers.map(area => area.lineIds), [['a1'], ['a0', 'b0']])
	assert.ok(document.containers[0].text.startsWith('Hotel:'))
	document.containers = plan.containers
	const saved = parseDocument(serializeDocument(document))
	assert.equal(calculate(saved.containers)[0].rows[0].result, '9,00 €')
	assert.equal(calculate(saved.containers)[1].totalText, '40,00 €')
})

test('moved calculations keep their variable sources even when the destination has the same name', () => {
	const document = sheet('preis = 90 EUR\nReise: preis * 3 // preis bleibt\npreis: preis\n// preis in Notiz', 'preis = 5 EUR')
	const plan = move(document, [1, 2], 2)
	assert.deepEqual(plan.issues, [])
	assert.equal(plan.adjustedReferences, 2)
	assert.equal(plan.containers[1].text, 'preis = 5 EUR\nReise: c1.preis * 3 // preis bleibt\npreis: c1.preis')
	assert.match(plan.containers[0].text, /\/\/ preis in Notiz/)
	assert.equal(calculate(plan.containers)[1].rows[1].result, '270,00 €')
})

test('moving definitions adjusts remaining and qualified callers, while a group keeps local names', () => {
	const document = sheet('preis = 90 EUR\npreis * 3')
	document.containers.push({ id: 'c', alias: 'c3', title: '', text: 'c1.preis * 2', lineIds: ['c0'] })
	document.layout = presetLayout(document.containers.map(area => area.id))
	const plan = move(document, [0])
	assert.deepEqual(plan.issues, [])
	assert.equal(plan.containers[0].text, 'c2.preis * 3')
	assert.equal(plan.containers[2].text, 'c2.preis * 2')
	assert.equal(calculate(plan.containers)[2].rows[0].result, '180,00 €')
	const group = move(document, [0, 1])
	assert.equal(group.containers[1].text, 'preis = 90 EUR\npreis * 3')
	assert.equal(group.containers[0].text, '')
	assert.notEqual(group.containers[0].lineIds[0], 'a0')
})

test('move previews block new name conflicts, sum cycles and incompatible units', () => {
	assert.ok(move(sheet('preis = 90 EUR', 'preis = 5 EUR'), [0]).issues.some(issue => /mehrfach definiert/.test(issue)))
	const sums = sheet(`10\nsubtotal()`, `${referenceToken('a1')} * 2`)
	assert.ok(move(sums, [1], 2).issues.some(issue => /Kreisbezug/.test(issue)))
	assert.ok(move(sheet('10 USD', '5 EUR'), [0]).issues.some(issue => /Einheiten/.test(issue)))
})

test('sum context follows the new arrangement and reports changed derived values', () => {
	const plan = move(sheet('10\n20\nsubtotal()', '5\nsubtotal()'), [1], 2)
	assert.deepEqual(plan.issues, [])
	assert.equal(plan.changes.find(change => change.id === 'a2').before, '30')
	assert.equal(plan.changes.find(change => change.id === 'a2').after, '10')
	assert.equal(plan.changes.find(change => change.id === 'b1').after, '25')
	assert.equal(calculate(plan.containers)[1].totalText, '25')
})

test('unrelated existing errors and area limits do not block an otherwise valid move', () => {
	const document = sheet('10', '20')
	document.containers.push({ id: 'c', alias: 'c3', title: '', text: '1/0', lineIds: ['c0'] })
	document.layout = presetLayout(document.containers.map(area => area.id))
	assert.deepEqual(move(document, [0]).issues, [])
	setContainerText(document.containers[2], Array(1001).fill('1').join('\n'))
	assert.deepEqual(move(document, [0]).issues, [])
	assert.throws(() => move(sheet('10', Array(1000).fill('1').join('\n')), [0]), /1.000 Zeilen/)
})

test('variable analysis identifies only expression references at exact source offsets', () => {
	const source = 'sqrt(preis) + round(c1.preis; 2) + 1e3 EUR'
	const refs = expressionVariableReferences(source)
	assert.deepEqual(refs.map(ref => source.slice(ref.from, ref.to)), ['preis', 'c1.preis'])
	const same = sheet('preis = 10\npreis = preis', '30')
	const plan = move(same, [1])
	assert.ok(plan.containers[1].text.includes('preis = preis'))
})

test('line selections include whole rows and exclude the next row and virtual trailing line', () => {
	const doc = EditorState.create({ doc: 'one\ntwo\nthree\n' }).doc
	const ids = ['one', 'two', 'three']
	assert.deepEqual(selectedRowIds(doc, [{ from: 1, to: 8 }], ids), ['one', 'two'])
	assert.deepEqual(selectedRowIds(doc, [{ from: 2, to: 2 }], ids), ['one'])
	assert.deepEqual(selectedRowIds(doc, [{ from: doc.length, to: doc.length }], ids), [])
	assert.deepEqual(selectedRowIds(doc, [{ from: 0, to: 0 }, { from: 9, to: 9 }], ids), ['one', 'three'])
	assert.throws(() => move(sheet('10'), [0], 0), /Einfügeposition/)
	assert.throws(() => planRowMove(sheet('10'), { sourceId: 'a', targetId: 'b', rowIds: ['missing'], beforeLine: 1 }), /nicht mehr vorhanden/)
})

test('sheet move history protects later edits and branches without mutating its snapshots', () => {
	const document = sheet('10\n20', '30')
	const before = captureContents(document.containers)
	const after = captureContents(move(document, [0]).containers)
	const moves = createMoveHistory()
	moves.record({ before, after })
	assert.ok(moves.peek('undo', after))
	const edited = structuredClone(after)
	edited[1].text += ' + 5'
	assert.equal(moves.step('undo', edited), null)
	assert.ok(moves.step('undo', after))
	assert.ok(moves.step('redo', before))
	assert.ok(moves.step('undo', after))
	moves.record({ before, after: edited })
	assert.equal(moves.peek('redo', before), null)
	moves.clear()
	assert.equal(moves.peek('undo', edited), null)
})

test('resetting area histories at a move retains the original undo state for atomic restoration', () => {
	const identity = lineIdentityExtension(['source'])
	const compartment = new Compartment()
	let state = EditorState.create({ doc: '10', extensions: [identity.extension, compartment.of(history())] })
	state = state.update({ changes: { from: 0, to: 2, insert: '20' }, userEvent: 'input.type' }).state
	const beforeMove = state
	state = state.update({ changes: { from: 0, to: 2, insert: '' }, effects: [restoreLineIds.of(['blank']), compartment.reconfigure([])] }).state
	state = state.update({ effects: compartment.reconfigure(history()) }).state
	const editor = { get state() { return state }, dispatch(transaction) { state = transaction.state } }
	assert.equal(undo(editor), false)
	state = beforeMove
	assert.equal(undo(editor), true)
	assert.equal(state.doc.toString(), '10')
	assert.deepEqual(state.field(identity.field), ['source'])
	assert.equal(redo(editor), true)
	assert.equal(state.doc.toString(), '20')
})
