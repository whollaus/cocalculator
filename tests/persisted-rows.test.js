import test from 'node:test'
import assert from 'node:assert/strict'
import { persistedRowIds, persistedRowMetadata } from '../src/editor/persisted-rows.js'
import { notesForIds, sameNotes } from '../src/services/annotations.js'
import { inlineNotesForIds, sameInlineNotes } from '../src/services/inline-annotations.js'

test('keeping, inserting, removing and reordering rows preserves the committed identity sequence', () => {
	const previous = ['a', 'b']
	assert.equal(persistedRowIds(['a', 'b', 'tail'], 2, previous), previous)
	assert.deepEqual(persistedRowIds(['a', 'new', 'b', 'tail'], 3, previous), ['a', 'new', 'b'])
	assert.deepEqual(persistedRowIds(['a', 'tail'], 1, previous), ['a'])
	assert.deepEqual(persistedRowIds(['b', 'a', 'tail'], 2, previous), ['b', 'a'])
})

test('ordinary edits reuse committed metadata while property and structural changes project the current row order', () => {
	const previous = { a: 'one', b: 'two' }
	const changed = { a: 'edited', b: 'two', tail: 'temporary' }
	assert.equal(persistedRowMetadata({ ...previous }, previous, true, ['a', 'b'], [], sameNotes, () => assert.fail('unchanged metadata was normalized')), previous)
	assert.deepEqual(persistedRowMetadata(changed, previous, true, ['a','b'], [], sameNotes, notesForIds), { a: 'edited', b: 'two' })
	assert.deepEqual(Object.keys(persistedRowMetadata(previous, previous, false, ['b','a'], [], sameNotes, notesForIds)), ['b','a'])
	assert.deepEqual(persistedRowMetadata(previous, previous, false, ['a'], [], sameNotes, notesForIds), { a: 'one' })
	const note = { id: 'n', type: 'note', title: 'N', description: '', from: 0, to: 1 }
	const before = { a: [note] }, shifted = { a: [{ ...note, from: 1, to: 2 }] }
	const after = persistedRowMetadata(shifted, before, true, ['a'], ['za'], sameInlineNotes, inlineNotesForIds)
	assert.deepEqual(after, shifted)
	assert.deepEqual(persistedRowMetadata({}, before, true, ['a'], ['z'], sameInlineNotes, inlineNotesForIds), {})
})
