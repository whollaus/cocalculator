import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, undo, redo, isolateHistory } from '@codemirror/commands'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { copiedLineText, lineInsertionChange } from '../src/services/line-clipboard.js'
import { lineDeletionChange } from '../src/services/line-deletion.js'

test('copy reads complete raw source, including references and blank rows, but excludes the input row', () => {
	const doc = EditorState.create({ doc: '# Heading\n@{source} * 2 // note\n\n10\n' }).doc
	assert.equal(copiedLineText(doc, 1), '# Heading')
	assert.equal(copiedLineText(doc, 2), '@{source} * 2 // note')
	assert.equal(copiedLineText(doc, 3), '')
	for (const number of [0, 5, 6, 1.5]) assert.equal(copiedLineText(doc, number), null)
})

test('inserting above or below preserves all existing row identities and gives copies new identities', () => {
	for (const [number, position, expected, insertedAt] of [
		[1, 'above', '40\n10\n20\n30\n', 0],
		[1, 'below', '10\n40\n20\n30\n', 1],
		[2, 'above', '10\n40\n20\n30\n', 1],
		[2, 'below', '10\n20\n40\n30\n', 2],
		[3, 'below', '10\n20\n30\n40\n', 3],
		[4, 'above', '10\n20\n30\n40\n', 3],
		[4, 'below', '10\n20\n30\n40\n', 3],
	]) {
		const originalIds = ['a', 'b', 'c', 'input']
		const identity = lineIdentityExtension(originalIds)
		let state = EditorState.create({ doc: '10\n20\n30\n', extensions: [identity.extension, history()] })
		const editor = { get state() { return state }, dispatch: transaction => { state = transaction.state } }
		const edit = lineInsertionChange(state.doc, number, '40', position)
		state = state.update({ changes: edit.changes, selection: { anchor: edit.anchor }, userEvent: 'input.paste.line', annotations: isolateHistory.of('full') }).state
		assert.equal(state.doc.toString(), expected)
		const ids = state.field(identity.field)
		assert.ok(!originalIds.includes(ids[insertedAt]))
		assert.deepEqual(ids.filter((_, index) => index !== insertedAt), originalIds)
		assert.equal(new Set(ids).size, ids.length)
		assert.equal(undo(editor), true)
		assert.equal(state.doc.toString(), '10\n20\n30\n')
		assert.deepEqual(state.field(identity.field), originalIds)
		assert.equal(redo(editor), true)
		assert.deepEqual(state.field(identity.field), ids)
	}
})

test('repeated pastes retain source-reference tokens and have independent undo steps', () => {
	const identity = lineIdentityExtension(['source', 'dependent', 'input'])
	let state = EditorState.create({ doc: '10\n@{source} * 2\n', extensions: [identity.extension, history()] })
	const editor = { get state() { return state }, dispatch: transaction => { state = transaction.state } }
	const text = copiedLineText(state.doc, 2)
	for (let i = 0; i < 2; i++) {
		const edit = lineInsertionChange(state.doc, 2, text, 'below')
		state = state.update({ changes: edit.changes, userEvent: 'input.paste.line', annotations: isolateHistory.of('full') }).state
	}
	assert.equal(state.doc.toString(), '10\n@{source} * 2\n@{source} * 2\n@{source} * 2\n')
	assert.equal(new Set(state.field(identity.field)).size, state.doc.lines)
	assert.equal(undo(editor), true)
	assert.equal(state.doc.lines, 4)
	assert.equal(undo(editor), true)
	assert.equal(state.doc.toString(), '10\n@{source} * 2\n')
})

test('cut followed by insertion stays independently undoable without adopting the deleted source identity', () => {
	const identity = lineIdentityExtension(['a', 'b', 'input'])
	let state = EditorState.create({ doc: '10\n20\n', extensions: [identity.extension, history()] })
	const editor = { get state() { return state }, dispatch: transaction => { state = transaction.state } }
	const text = copiedLineText(state.doc, 1)
	state = state.update({ changes: lineDeletionChange(state.doc, 1), userEvent: 'delete.cut.line', annotations: isolateHistory.of('full') }).state
	const edit = lineInsertionChange(state.doc, 1, text, 'below')
	state = state.update({ changes: edit.changes, userEvent: 'input.paste.line', annotations: isolateHistory.of('full') }).state
	assert.equal(state.doc.toString(), '20\n10\n')
	assert.equal(state.field(identity.field)[0], 'b')
	assert.notEqual(state.field(identity.field)[1], 'a')
	assert.equal(undo(editor), true)
	assert.equal(state.doc.toString(), '20\n')
	assert.equal(undo(editor), true)
	assert.equal(state.doc.toString(), '10\n20\n')
	assert.deepEqual(state.field(identity.field), ['a', 'b', 'input'])
})

test('insertion supports empty areas, blank source rows and a last row without a newline, and rejects invalid or oversized edits', () => {
	for (const position of ['above', 'below']) {
		const state = EditorState.create({ doc: '' })
		assert.equal(state.update({ changes: lineInsertionChange(state.doc, 1, '10', position).changes }).newDoc.toString(), '10\n')
	}
	const state = EditorState.create({ doc: '10\n20' })
	assert.equal(state.update({ changes: lineInsertionChange(state.doc, 1, '', 'below').changes }).newDoc.toString(), '10\n\n20')
	assert.equal(state.update({ changes: lineInsertionChange(state.doc, 2, '30', 'below').changes }).newDoc.toString(), '10\n20\n30')
	for (const [number, text, position] of [[0, '10', 'above'], [3, '10', 'below'], [1, 'a\nb', 'above'], [1, 'a\rb', 'below'], [1, null, 'above'], [1, '10', 'invalid']]) assert.equal(lineInsertionChange(state.doc, number, text, position), null)
	const full = EditorState.create({ doc: `${'10\n'.repeat(1000)}` }).doc
	assert.throws(() => lineInsertionChange(full, 1, '20', 'above'), /Bereich ist voll/)
	assert.throws(() => lineInsertionChange(state.doc, 1, 'x'.repeat(100001), 'above'), /Bereich ist voll/)
})
