import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, insertNewline, undo, redo } from '@codemirror/commands'
import { createDocument, setContainerText, serializeDocument, parseDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { lineInsertionChange } from '../src/services/line-clipboard.js'
import { inputLineChange, missingInputLine, toEditorText, toSourceText, useFinalInputLine, lineNumberDigits, lineNumberColumnWidth } from '../src/services/editor-text.js'

test('number columns fit the displayed input row at decimal boundaries', () => {
	for (const [sourceRows, displayedRows, digits] of [[0, 1, 1], [1, 2, 1], [8, 9, 1], [9, 10, 2], [98, 99, 2], [99, 100, 3], [998, 999, 3], [999, 1000, 4]]) {
		const source = Array(sourceRows).fill('1').join('\n')
		const state = EditorState.create({ doc: toEditorText(source) })
		assert.equal(state.doc.lines, displayedRows)
		assert.equal(lineNumberDigits(source), digits)
		assert.equal(lineNumberColumnWidth(lineNumberDigits(source)), `max(var(--cocalculator-min-number-width, 0px), calc(${digits} * 6px + var(--default-grid-baseline, 4px) * 4))`)
	}
	assert.equal(lineNumberDigits('1' + '\n'.repeat(7)), 1, 'user-owned blank rows count')
	assert.equal(lineNumberDigits('1' + '\n'.repeat(8)), 2, 'the input row still follows trailing blanks')
})

function editor(source, ids, readonly = false) {
	const identities = lineIdentityExtension(ids)
	const target = { state: EditorState.create({ doc: toEditorText(source), extensions: [identities.extension, history(), EditorState.readOnly.of(readonly)] }) }
	target.dispatch = spec => {
		const transaction = spec.state ? spec : target.state.update(spec)
		target.state = transaction.state
		const changes = inputLineChange(target.state.doc)
		if (transaction.docChanged && changes) target.state = target.state.update({ changes }).state
	}
	target.enter = () => !target.state.readOnly && (useFinalInputLine(target) || insertNewline(target))
	target.source = () => toSourceText(target.state.doc.toString())
	target.ids = () => target.state.field(identities.field)
	return target
}

test('repeated Enter preserves trailing blank rows through saves and undo without changing live source identities', () => {
	const source = '10\n@{source}+5', target = editor(source, ['source', 'use'])
	target.dispatch({ selection: { anchor: target.state.doc.line(2).to } })
	assert.equal(target.enter(), true)
	assert.equal(target.state.selection.main.head, target.state.doc.length)
	for (let index = 0; index < 3; index++) assert.equal(target.enter(), true)
	assert.equal(target.source(), `${source}\n\n\n`)
	assert.equal(target.state.doc.lines, 6)
	assert.equal(target.state.selection.main.head, target.state.doc.length)
	const ids = [...target.ids()]
	assert.deepEqual(ids.slice(0, 2), ['source', 'use'])
	assert.equal(new Set(ids).size, ids.length)
	const doc = createDocument()
	setContainerText(doc.containers[0], target.source(), ids.slice(0, -1))
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(toEditorText(saved.containers[0].text), target.state.doc.toString())
	assert.deepEqual(saved.containers[0].lineIds, ids.slice(0, -1))
	assert.equal(calculate(saved.containers)[0].rows[1].result, '15')
	for (let count = 2; count >= 0; count--) {
		assert.equal(undo(target), true)
		assert.equal(target.source(), source + '\n'.repeat(count))
	}
	assert.deepEqual(target.ids().slice(0, 2), ['source', 'use'])
	for (let count = 1; count <= 3; count++) {
		assert.equal(redo(target), true)
		assert.equal(target.source(), source + '\n'.repeat(count))
	}
	assert.deepEqual(target.ids(), ids)
})

test('pasted blank rows are preserved while typing on the last row adds only an input separator', () => {
	const target = editor('', ['empty'])
	const pasted = '10\n\n\n20\n\n\n'
	target.dispatch({ changes: { from: 0, insert: pasted }, selection: { anchor: pasted.length }, userEvent: 'input.paste' })
	assert.equal(target.state.doc.toString(), pasted)
	assert.equal(target.source(), '10\n\n\n20\n\n')
	assert.equal(toEditorText(target.source()), pasted)
	target.dispatch({ changes: { from: target.state.doc.length, insert: '30' }, userEvent: 'input' })
	assert.equal(target.state.doc.toString(), `${pasted}30\n`)
	assert.equal(target.source(), `${pasted}30`)
	assert.equal(missingInputLine(target.state.doc.toString()), '')
})

test('Enter advances through blank rows on an empty editor and read-only editors remain unchanged', () => {
	const target = editor('', ['empty'])
	for (let index = 0; index < 3; index++) assert.equal(target.enter(), true)
	assert.equal(target.state.doc.toString(), '\n\n\n')
	assert.equal(target.state.selection.main.head, 3)
	assert.equal(toEditorText(target.source()), target.state.doc.toString())
	const locked = editor('10', ['source'], true), before = locked.state.doc.toString()
	locked.dispatch({ selection: { anchor: 2 } })
	assert.equal(locked.enter(), false)
	assert.equal(locked.state.doc.toString(), before)
})

test('row insertion limits include intentional trailing blank source rows', () => {
	const target = editor(`1${'\n'.repeat(999)}`, ['source'])
	assert.throws(() => lineInsertionChange(target.state.doc, 999, '2', 'above'), /area is full/)
})
