import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { Decoration } from '@codemirror/view'
import { viewportDecorations } from '../src/editor/decorations.js'

test('inline decorations reuse untouched visible rows and rebuild moved widget positions', () => {
	const built = []
	const plugin = viewportDecorations((state, index) => {
		built.push(index)
		return [Decoration.line({ class: 'test-row' }).range(state.doc.line(index + 1).from)]
	}, () => false, (old, current, index) => old.doc.line(index + 1).text === current.doc.line(index + 1).text)
	let state = EditorState.create({ doc: 'aa\nbb\ncc\ndd' })
	const view = () => ({ state, visibleRanges: [{ from: 0, to: state.doc.line(3).to }] })
	const instance = plugin.create(view())
	assert.deepEqual(built, [0, 1, 2])
	const entry = instance.cache.get(2)
	function edit(changes) {
		built.length = 0
		const transaction = state.update({ changes })
		state = transaction.state
		instance.update({ view: view(), docChanged: true, transactions: [transaction] })
	}
	edit({ from: 0, to: 2, insert: 'ee' })
	assert.deepEqual(built, [0])
	assert.equal(instance.cache.get(2), entry)
	edit({ from: 1, insert: 'f' })
	assert.deepEqual(built, [0, 1, 2])
	assert.equal(instance.cache.get(2).ranges[0].from, state.doc.line(2).from)
	assert.equal(instance.cache.has(4), false)
})

test('the first input row can have decorations before any text exists', () => {
	const plugin = viewportDecorations((state, index) => [
		Decoration.line({ class: 'empty-row' }).range(state.doc.line(index + 1).from),
	], () => false, () => false)
	const view = { state: EditorState.create(), visibleRanges: [] }
	assert.equal(plugin.create(view).decorations.size, 1)
})
