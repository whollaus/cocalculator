import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { tableCellPasteChanges } from '../src/services/table-cell-paste.js'
import { readTableSource, tableSource } from '../src/services/table-rows.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { tableColorsExtension } from '../src/services/table-colors.js'
import { tableBordersExtension } from '../src/services/table-borders.js'
import { createMoveHistory } from '../src/services/row-moves.js'

const source = [tableSource('header', ['Name', 'Wert', 'Notiz']), tableSource('row', ['A', '1', 'bleibt A']), tableSource('row', ['B', '2', 'bleibt B']), 'tabellensumme()', 'Nach der Tabelle'].join('\n')
function editor(text = source) {
	const initialIds = Array.from({ length: text.split('\n').length }, (_, i) => `row-${i}`)
	const ids = lineIdentityExtension(initialIds), colors = tableColorsExtension({ 'row-1': 'blue' }, ids.field), borders = tableBordersExtension({ 'row-1': 'green' }, ids.field)
	const target = { state: EditorState.create({ doc: text, extensions: [ids.extension, colors.extension, borders.extension, history()] }) }
	target.dispatch = tr => { target.state = tr.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.paste = (line, column, rows) => target.apply({ changes: tableCellPasteChanges(target.state.doc, line, column, rows), userEvent: 'input.paste.table-cells', annotations: isolateHistory.of('full') })
	target.snapshot = () => ({ text: target.state.doc.toString(), ids: target.state.field(ids.field), colors: target.state.field(colors.field), borders: target.state.field(borders.field) })
	return target
}

test('multi-cell paste preserves neighbors, row identity and appearance through repeated undo/redo', () => {
	const target = editor(), before = target.snapshot()
	target.paste(2, 0, [['Neu A', '10'], ['Neu B', '20'], ['Neu C', '30']])
	const after = target.snapshot()
	assert.deepEqual(readTableSource(target.state.doc.line(2).text).cells, ['Neu A', '10', 'bleibt A'])
	assert.deepEqual(readTableSource(target.state.doc.line(3).text).cells, ['Neu B', '20', 'bleibt B'])
	assert.deepEqual(readTableSource(target.state.doc.line(4).text).cells, ['Neu C', '30', ''])
	assert.equal(target.state.doc.line(5).text, 'tabellensumme()')
	assert.equal(target.state.doc.line(6).text, 'Nach der Tabelle')
	assert.deepEqual(after.ids.slice(0, 3), before.ids.slice(0, 3))
	assert.deepEqual(after.ids.slice(4), before.ids.slice(3))
	assert.deepEqual(after.colors, before.colors)
	assert.deepEqual(after.borders, before.borders)
	for (let i = 0; i < 3; i++) {
		assert.equal(undo(target), true)
		assert.deepEqual(target.snapshot(), before)
		assert.equal(redo(target), true)
		assert.deepEqual(target.snapshot(), after)
	}
})

test('pasting from a later column grows only affected rows and preserves multiline text', () => {
	const target = editor()
	target.paste(2, 2, [['A\nB', 'extra']])
	assert.deepEqual(readTableSource(target.state.doc.line(2).text).cells, ['A', '1', 'A\nB', 'extra'])
	assert.deepEqual(readTableSource(target.state.doc.line(3).text).cells, ['B', '2', 'bleibt B'])
})

test('new rows cannot overwrite a following header or text, and can append at EOF', () => {
	for (const boundary of ['Text', tableSource('header', ['Andere', 'Tabelle']), '']) {
		const first = tableSource('row', ['A', '1'])
		const target = editor(first + (boundary ? '\n' + boundary : ''))
		target.paste(1, 0, [['B', '2'], ['C', '3']])
		assert.deepEqual(readTableSource(target.state.doc.line(2).text).cells, ['C', '3'])
		if (boundary) assert.equal(target.state.doc.line(3).text, boundary)
	}
})

test('a paste is one history step separate from preceding typing', () => {
	const target = editor()
	const line = target.state.doc.line(2)
	target.apply({ changes: { from: line.from, to: line.to, insert: tableSource('row', ['Getippt', '1', 'bleibt A']) }, userEvent: 'input.type' })
	const typed = target.snapshot()
	target.paste(2, 0, [['Eingefügt', '5'], ['Zweite Zeile', '6']])
	assert.equal(undo(target), true)
	assert.deepEqual(target.snapshot(), typed)
	assert.equal(undo(target), true)
	assert.equal(target.state.doc.toString(), source)
})

test('paste after undoing a row cut invalidates its structural redo branch', () => {
	const moves = createMoveHistory(10, value => value.text)
	moves.record({ before: { text: source }, after: { text: '' } })
	assert.ok(moves.step('undo', { text: '' }))
	const target = editor()
	assert.equal(moves.discardRedo(), true)
	target.paste(2, 0, [['Neu', '10'], ['Neu 2', '20']])
	const pasted = target.snapshot()
	assert.equal(undo(target), true)
	assert.equal(target.state.doc.toString(), source)
	assert.equal(moves.peek('redo', { text: source }), null)
	assert.equal(redo(target), true)
	assert.deepEqual(target.snapshot(), pasted)
	assert.equal(moves.discardRedo(), false)
})

test('invalid and oversized rectangles fail before any changes are applied', () => {
	const target = editor(), before = target.snapshot()
	assert.equal(tableCellPasteChanges(target.state.doc, 4, 0, [['A', '2']]), null)
	for (const [column, rows] of [[99, [['A', '2']]], [0, [['x'.repeat(181)]]], [0, [Array(20).fill('x'.repeat(180))]], [0, Array.from({ length: 1000 }, () => ['A', '2'])]]) {
		assert.throws(() => tableCellPasteChanges(target.state.doc, 2, column, rows))
		assert.deepEqual(target.snapshot(), before)
	}
})
