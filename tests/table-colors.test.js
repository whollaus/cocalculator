import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { DOCUMENT_VERSION, ENGINE_VERSION, createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { changeTableColor, restoreTableColors, tableColorsExtension } from '../src/services/table-colors.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { inlineNotesExtension } from '../src/services/inline-notes.js'
import { fillingTransactionAllowed } from '../src/services/input-fields.js'
import { planRowMove } from '../src/services/row-moves.js'
import { presetLayout } from '../src/services/area-layout.js'

function editor(initial = {}) {
	const ids = lineIdentityExtension(['one', 'two', 'empty']), colors = tableColorsExtension(initial, ids.field)
	const inline = inlineNotesExtension({}, ids.field)
	const target = { state: EditorState.create({ doc: 'tabellenzeile("a"; "1")\n10\n', extensions: [ids.extension, colors.extension, inline.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.colors = () => target.state.field(colors.field)
	return { target, inline }
}

test('a table color is undoable and stays off the line-color map', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], 'Notiz\ntabellenzeile("a"; "1")', ['text', 'table'], {}, {}, { text: 'red' }, {}, { table: 'blue' })
	assert.deepEqual(doc.containers[0].lineColors, { text: 'red' })
	assert.deepEqual(doc.containers[0].tableColors, { table: 'blue' })
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.version, DOCUMENT_VERSION)
	assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.deepEqual(saved.containers[0].lineColors, { text: 'red' })
	assert.deepEqual(saved.containers[0].tableColors, { table: 'blue' })
	const { target } = editor()
	target.apply({ effects: changeTableColor.of({ id: 'one', color: 'blue' }), userEvent: 'input.table-color', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.colors(), { one: 'blue' })
	assert.equal(undo(target), true)
	assert.deepEqual(target.colors(), {})
	assert.equal(redo(target), true)
	assert.deepEqual(target.colors(), { one: 'blue' })
	target.apply({ effects: changeTableColor.of({ id: 'one', color: null }), userEvent: 'input.table-color', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.colors(), {})
})

test('white and the header gray are stored, and invalid table colors are rejected on a locked sheet', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], 'tabellenkopf("a"; "b")\ntabellenzeile("a"; "1")', ['head', 'one'], {}, {}, {}, {}, { head: 'white', one: 'header' })
	assert.deepEqual(doc.containers[0].tableColors, { head: 'white', one: 'header' })
	const saved = parseDocument(serializeDocument(doc))
	assert.deepEqual(saved.containers[0].tableColors, { head: 'white', one: 'header' })
	setContainerText(doc.containers[0], 'tabellenzeile("a"; "1")', ['one'], {}, {}, {}, {}, { one: 'clear' })
	assert.deepEqual(doc.containers[0].tableColors, { one: 'clear' })
	assert.deepEqual(parseDocument(serializeDocument(doc)).containers[0].tableColors, { one: 'clear' })
	doc.containers[0].tableColors = { one: 'nope' }
	assert.throws(() => serializeDocument(doc), /Tabellenfarben/)
	const { target, inline } = editor()
	for (const effect of [changeTableColor.of({ id: 'one', color: 'green' }), restoreTableColors.of({ one: 'red' })]) {
		assert.equal(fillingTransactionAllowed(target.state.update({ effects: effect }), inline.field), false)
	}
	target.apply({ effects: changeTableColor.of({ id: 'one', color: 'clear' }), userEvent: 'input.table-color', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.colors(), { one: 'clear' })
	assert.throws(() => target.apply({ effects: changeTableColor.of({ id: 'one', color: 'nope' }) }), /Tabellenfarbe/)
})

test('a row move keeps the table color apart from the line color', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'tabellenzeile("a"; "1")\n10', ['one', 'two'], {}, {}, { one: 'red' }, {}, { one: 'blue' })
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '', lineIds: ['blank'] })
	doc.layout = presetLayout(doc.containers.map(item => item.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['one'], beforeLine: 1 })
	assert.deepEqual(moved.containers[0].lineColors, {})
	assert.deepEqual(moved.containers[0].tableColors, {})
	assert.deepEqual(moved.containers[1].lineColors, { one: 'red' })
	assert.deepEqual(moved.containers[1].tableColors, { one: 'blue' })
})
