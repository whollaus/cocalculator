import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { DOCUMENT_VERSION, ENGINE_VERSION, cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { changeTableBorder, restoreTableBorders, tableBordersExtension } from '../src/services/table-borders.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { inlineNotesExtension } from '../src/services/inline-notes.js'
import { fillingTransactionAllowed } from '../src/services/input-fields.js'
import { planRowMove } from '../src/services/row-moves.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'

function editor(initial = {}) {
	const ids = lineIdentityExtension(['one', 'two', 'empty']), borders = tableBordersExtension(initial, ids.field)
	const inline = inlineNotesExtension({}, ids.field)
	const target = { state: EditorState.create({ doc: 'tabellenzeile("a"; "1")\n10\n', extensions: [ids.extension, borders.extension, inline.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.borders = () => target.state.field(borders.field)
	return { target, inline }
}

test('a table border is undoable and stays off the fill and the line color', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], 'Notiz\ntabellenzeile("a"; "1")', ['text', 'table'], {}, {}, { text: 'red' }, {}, { table: 'clear' }, { table: 'blue' })
	assert.deepEqual(doc.containers[0].lineColors, { text: 'red' })
	assert.deepEqual(doc.containers[0].tableColors, { table: 'clear' })
	assert.deepEqual(doc.containers[0].tableBorders, { table: 'blue' })
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.version, DOCUMENT_VERSION)
	assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.deepEqual(saved.containers[0].tableBorders, { table: 'blue' })
	const legacy = createDocument()
	delete legacy.containers[0].tableBorders
	assert.deepEqual(parseDocument(serializeDocument(legacy)).containers[0].tableBorders, {})
	const { target } = editor()
	target.apply({ effects: changeTableBorder.of({ id: 'one', border: 'none' }), userEvent: 'input.table-border', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.borders(), { one: 'none' })
	assert.equal(undo(target), true)
	assert.deepEqual(target.borders(), {})
	assert.equal(redo(target), true)
	assert.deepEqual(target.borders(), { one: 'none' })
	target.apply({ effects: changeTableBorder.of({ id: 'one', border: null }), userEvent: 'input.table-border', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.borders(), {})
})

test('palette borders and a hidden frame are stored, and an invalid frame is rejected', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], 'tabellenkopf("a"; "b")\ntabellenzeile("a"; "1")', ['head', 'one'], {}, {}, {}, {}, {}, { head: 'none', one: 'green' })
	assert.deepEqual(doc.containers[0].tableBorders, { head: 'none', one: 'green' })
	assert.deepEqual(parseDocument(serializeDocument(doc)).containers[0].tableBorders, { head: 'none', one: 'green' })
	doc.containers[0].tableBorders = { one: 'white' }
	assert.throws(() => serializeDocument(doc), /Tabellenrahmen/)
	const { target, inline } = editor()
	for (const effect of [changeTableBorder.of({ id: 'one', border: 'red' }), restoreTableBorders.of({ one: 'purple' })]) {
		assert.equal(fillingTransactionAllowed(target.state.update({ effects: effect }), inline.field), false)
	}
	target.apply({ effects: changeTableBorder.of({ id: 'one', border: 'orange' }), userEvent: 'input.table-border', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.borders(), { one: 'orange' })
	assert.throws(() => target.apply({ effects: changeTableBorder.of({ id: 'one', border: 'clear' }) }), /Tabellenrahmen/)
})

test('a row move keeps the table border with the row', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'tabellenzeile("a"; "1")\n10', ['one', 'two'], {}, {}, { one: 'red' }, {}, { one: 'clear' }, { one: 'none' })
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '', lineIds: ['blank'] })
	doc.layout = presetLayout(doc.containers.map(item => item.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['one'], beforeLine: 1 })
	assert.deepEqual(moved.containers[0].tableBorders, {})
	assert.deepEqual(moved.containers[1].tableColors, { one: 'clear' })
	assert.deepEqual(moved.containers[1].tableBorders, { one: 'none' })
	assert.deepEqual(moved.containers[1].lineColors, { one: 'red' })
})


test('duplicating a sheet remaps borders and keeps structural history independent', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'tabellenkopf("Titel"; "Wert")\ntabellenzeile("Test"; "12")\ntabellensumme(""; "")', ['head', 'data', 'sum'], {}, {}, {}, {}, { data: 'red' }, { head: 'none', data: 'blue', sum: 'purple' })
	const before = captureStructure(doc), fingerprint = structureFingerprint(doc)
	const cloned = cloneDocument(doc).containers[0]
	assert.notDeepEqual(cloned.lineIds, area.lineIds)
	assert.deepEqual(cloned.tableBorders, Object.fromEntries(cloned.lineIds.map((id, index) => [id, ['none', 'blue', 'purple'][index]])))
	assert.deepEqual(cloned.tableColors, { [cloned.lineIds[1]]: 'red' })
	area.tableBorders.data = 'none'
	assert.equal(before.containers[0].tableBorders.data, 'blue')
	assert.notEqual(structureFingerprint(doc), fingerprint)
})

test('deleting a table row removes only its border and undo restores it', () => {
	const { target } = editor({ one: 'none', two: 'green' })
	const first = target.state.doc.line(1)
	target.apply({ changes: { from: first.from, to: first.to + 1 }, userEvent: 'delete.line', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.borders(), { two: 'green' })
	assert.equal(undo(target), true)
	assert.deepEqual(target.borders(), { one: 'none', two: 'green' })
	assert.equal(redo(target), true)
	assert.deepEqual(target.borders(), { two: 'green' })
})
