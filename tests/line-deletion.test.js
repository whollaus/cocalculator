import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, undo, redo, isolateHistory } from '@codemirror/commands'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { lineDeletionChange } from '../src/services/line-deletion.js'

test('row deletion removes the selected row and newline while preserving surrounding identities', () => {
	for (const [number, expectedText, expectedIds] of [
		[1, '20\n30\n', ['b', 'c']],
		[2, '10\n30\n', ['a', 'c']],
		[3, '10\n20\n', ['a', 'b']],
	]) {
		const identity = lineIdentityExtension(['a', 'b', 'c', 'input'])
		let state = EditorState.create({ doc: '10\n20\n30\n', extensions: [identity.extension, history()] })
		const editor = { get state() { return state }, dispatch: transaction => { state = transaction.state } }
		state = state.update({ changes: lineDeletionChange(state.doc, number), userEvent: 'delete.line', annotations: isolateHistory.of('full') }).state
		assert.equal(state.doc.toString(), expectedText)
		const deletedIds = state.field(identity.field)
		// The virtual input row may get a new identity; surviving source rows must not.
		assert.deepEqual(deletedIds.slice(0, -1), expectedIds)
		assert.equal(undo(editor), true)
		assert.equal(state.doc.toString(), '10\n20\n30\n')
		assert.deepEqual(state.field(identity.field), ['a', 'b', 'c', 'input'])
		assert.equal(redo(editor), true)
		assert.deepEqual(state.field(identity.field), deletedIds)
	}
})

test('row deletion handles blank and sole source rows but preserves the final input row', () => {
	let state = EditorState.create({ doc: '10\n\n20\n' })
	state = state.update({ changes: lineDeletionChange(state.doc, 2) }).state
	assert.equal(state.doc.toString(), '10\n20\n')
	assert.equal(lineDeletionChange(state.doc, 3), null)
	assert.equal(lineDeletionChange(state.doc, 0), null)
	assert.equal(lineDeletionChange(state.doc, 4), null)
	assert.equal(lineDeletionChange(EditorState.create({ doc: '' }).doc, 1), null)
	state = EditorState.create({ doc: '10\n' })
	assert.equal(state.update({ changes: lineDeletionChange(state.doc, 1) }).newDoc.toString(), '')
	state = EditorState.create({ doc: '10\n20' })
	assert.equal(state.update({ changes: lineDeletionChange(state.doc, 2) }).newDoc.toString(), '10')
})
