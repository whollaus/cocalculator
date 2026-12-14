import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, moveLineDown, redo, undo } from '@codemirror/commands'
import { DOCUMENT_VERSION, ENGINE_VERSION, cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText, snapshotDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { changeLineColor, lineColorsExtension, lineColorClass, restoreLineColors } from '../src/services/line-colors.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { lineInsertionChange } from '../src/services/line-clipboard.js'
import { lineDeletionChange } from '../src/services/line-deletion.js'
import { captureContents, planRowMove } from '../src/services/row-moves.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { clearedFormContents, fillingTransactionAllowed } from '../src/services/input-fields.js'
import { inlineNotesExtension } from '../src/services/inline-notes.js'

function editor(initialColors = {}) {
	const ids = lineIdentityExtension(['one', 'two', 'empty']), colors = lineColorsExtension(initialColors, ids.field)
	const inline = inlineNotesExtension({}, ids.field)
	const target = { state: EditorState.create({ doc: '10\n20\n', extensions: [ids.extension, colors.extension, inline.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.ids = () => target.state.field(ids.field)
	target.colors = () => target.state.field(colors.field)
	return { target, inline }
}

test('row color changes and removal are independently undoable without changing source or values', () => {
	const { target } = editor()
	target.apply({ effects: changeLineColor.of({ id: 'one', color: 'green' }), userEvent: 'input.line-color', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.colors(), { one: 'green' })
	assert.equal(target.state.doc.toString(), '10\n20\n')
	assert.deepEqual(target.ids(), ['one', 'two', 'empty'])
	assert.equal(undo(target), true); assert.deepEqual(target.colors(), {})
	assert.equal(redo(target), true); assert.deepEqual(target.colors(), { one: 'green' })
	target.apply({ effects: changeLineColor.of({ id: 'one', color: null }), userEvent: 'input.line-color', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.colors(), {})
	assert.equal(undo(target), true); assert.deepEqual(target.colors(), { one: 'green' })
})

test('row colors follow real moves and copied rows receive independent identities', () => {
	const { target } = editor({ one: 'blue', two: 'red' })
	assert.equal(moveLineDown(target), true)
	assert.deepEqual(target.ids(), ['two', 'one', 'empty'])
	assert.deepEqual(target.colors(), { two: 'red', one: 'blue' })
	assert.equal(undo(target), true)
	const edit = lineInsertionChange(target.state.doc, 2, '10', 'below')
	target.apply({ changes: edit.changes, effects: changeLineColor.of({ position: edit.anchor, color: 'blue' }), userEvent: 'input.paste.line', annotations: isolateHistory.of('full') })
	const copied = target.ids()[2]
	assert.notEqual(copied, 'one'); assert.equal(target.colors()[copied], 'blue')
	assert.equal(undo(target), true); assert.deepEqual(target.colors(), { one: 'blue', two: 'red' })
	assert.equal(redo(target), true); assert.equal(target.colors()[copied], 'blue')
})

test('deletion or clearing retires colors with the original row and undo restores them', () => {
	for (const changes of [lineDeletionChange(editor().target.state.doc, 1), { from: 0, to: 2 }]) {
		const { target } = editor({ one: 'orange', two: 'purple' })
		target.apply({ changes, userEvent: 'delete.line', annotations: isolateHistory.of('full') })
		assert.equal(target.colors().one, undefined); assert.equal(target.colors().two, 'purple')
		assert.equal(undo(target), true); assert.deepEqual(target.colors(), { one: 'orange', two: 'purple' })
		assert.equal(redo(target), true); assert.equal(target.colors().one, undefined)
	}
})

test('saved, recovery and duplicate sheets preserve colors, exact results and remapped row IDs', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, '0,1+0,2 #Todo\n@{one}*2', ['one', 'two'], {}, {}, { one: 'blue', two: 'green' })
	for (const saved of [parseDocument(serializeDocument(doc)), snapshotDocument(doc)]) {
		assert.equal(saved.version, DOCUMENT_VERSION); assert.equal(saved.engineVersion, ENGINE_VERSION)
		assert.deepEqual(saved.containers[0].lineColors, area.lineColors)
		assert.equal(calculate(saved.containers)[0].totalText, '0,9')
	}
	const copy = cloneDocument(doc).containers[0]
	assert.notEqual(copy.lineIds[0], 'one')
	assert.equal(copy.lineColors[copy.lineIds[0]], 'blue'); assert.equal(copy.lineColors[copy.lineIds[1]], 'green')
	assert.equal(copy.lineColors.one, undefined)
	setContainerText(area, '')
	assert.deepEqual(area.lineColors, {})
	const legacy = createDocument(); legacy.version = 7
	delete legacy.containers[0].lineColors
	const migrated = parseDocument(JSON.stringify(legacy))
	assert.equal(migrated.version, DOCUMENT_VERSION); assert.deepEqual(migrated.containers[0].lineColors, {})
	assert.equal(legacy.version, 7); assert.equal(legacy.containers[0].lineColors, undefined)
})

test('cross-area moves, structural snapshots, reference freezing and form reset retain row colors', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, '10\n@{one}*2', ['one', 'two'], {}, {}, { one: 'blue', two: 'green' })
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '', lineIds: ['blank'] })
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['one'], beforeLine: 1 })
	assert.deepEqual(moved.containers[0].lineColors, { two: 'green' }); assert.deepEqual(moved.containers[1].lineColors, { one: 'blue' })
	assert.equal(calculate(moved.containers)[0].rows[0].result, '20')
	const frozen = planReferenceDeletion(doc, { containerId: area.id, text: '@{one}*2', lineIds: ['two'] })
	assert.deepEqual(frozen.containers[0].lineColors, { two: 'green' })
	const contents = captureContents(doc.containers), structure = captureStructure(doc), fingerprint = structureFingerprint(doc)
	area.lineColors.one = 'red'
	assert.equal(contents[0].lineColors.one, 'blue'); assert.equal(structure.containers[0].lineColors.one, 'blue')
	assert.notEqual(structureFingerprint(doc), fingerprint)
	const cleared = clearedFormContents(doc.containers)
	assert.deepEqual(cleared[0].lineColors, area.lineColors)
	cleared[0].lineColors.one = 'purple'; assert.equal(area.lineColors.one, 'red')
})

test('invalid color metadata cannot inject CSS and locked sheets reject color changes or template history', () => {
	for (const bad of [null, [], { foreign: 'blue' }, { one: '#fff' }, { one: 'blue; background:url(x)' }, { one: 1 }, { one: '' }]) {
		const doc = createDocument(); setContainerText(doc.containers[0], '10', ['one'])
		doc.containers[0].lineColors = bad
		assert.throws(() => serializeDocument(doc), /Zeilenfarben/)
	}
	assert.equal(lineColorClass('blue; color:red'), '')
	const { target, inline } = editor({ one: 'blue' })
	for (const effect of [changeLineColor.of({ id: 'one', color: 'green' }), restoreLineColors.of({ one: 'red' })]) {
		assert.equal(fillingTransactionAllowed(target.state.update({ effects: effect }), inline.field), false)
	}
	assert.throws(() => target.apply({ effects: changeLineColor.of({ id: 'one', color: 'invalid' }) }), /Zeilenfarbe/)
})

test('a stored clear line color is dropped and does not tint the row', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], 'tabellenzeile("a"; "1")\nNotiz', ['one', 'two'])
	doc.containers[0].lineColors = { one: 'clear', two: 'red' }
	const saved = parseDocument(serializeDocument(doc))
	assert.deepEqual(saved.containers[0].lineColors, { two: 'red' })
	assert.deepEqual(saved.containers[0].tableColors, {})
	assert.equal(lineColorClass('clear'), '')
	const { target } = editor()
	assert.throws(() => target.apply({ effects: changeLineColor.of({ id: 'one', color: 'clear' }) }), /Zeilenfarbe/)
	assert.throws(() => target.apply({ effects: changeLineColor.of({ id: 'one', color: 'clear;color:red' }) }), /Zeilenfarbe/)
})
