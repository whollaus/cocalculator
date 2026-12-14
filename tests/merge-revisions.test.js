import test from 'node:test'
import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../src/document.js'
import { mergeSheetRevisions } from '../src/services/merge-revisions.js'

function setup() {
	const base = createDocument()
	setContainerText(base.containers[0], 'x = 10\n2\n3')
	return [base, structuredClone(base), structuredClone(base)]
}

test('disjoint edits merge source, row annotations and independent sheet metadata', () => {
	const [base, local, remote] = setup()
	const [a, b] = [local.containers[0], remote.containers[0]]
	a.text = 'x = 11\n2\n3'
	b.lineNotes[b.lineIds[2]] = 'remote note'
	remote.title = 'New title'
	const { document } = mergeSheetRevisions(base, local, remote)
	assert.equal(document.title, remote.title)
	assert.equal(document.containers[0].text, a.text)
	assert.deepEqual(document.containers[0].lineNotes, b.lineNotes)
})

test('insertion and deletion on distinct lines preserve their relative order', () => {
	const [base, local, remote] = setup()
	const a = local.containers[0], b = remote.containers[0]
	a.text = 'x = 10\n5\n2\n3'
	a.lineIds.splice(1, 0, 'new-line')
	b.text = 'x = 10\n2'
	b.lineIds.pop()
	assert.equal(mergeSheetRevisions(base, local, remote).document.containers[0].text, 'x = 10\n5\n2')
})

test('a same-row metadata/text collision, missing base, and changed document identity cannot merge', () => {
	const [base, local, remote] = setup()
	local.containers[0].text += '0'
	const row = remote.containers[0]
	row.lineNotes[row.lineIds[2]] = 'annotation'
	assert.equal(mergeSheetRevisions(base, local, remote).merged, false)
	assert.equal(mergeSheetRevisions(null, local, remote).merged, false)
	assert.equal(mergeSheetRevisions(base, local, createDocument()).merged, false)
})

test('deleting a definition concurrently with adding its use requires manual resolution', () => {
	const [base, local, remote] = setup()
	const a = local.containers[0], b = remote.containers[0]
	a.text = '2\n3'
	a.lineIds.shift()
	b.text += '\nx * 2'
	b.lineIds.push('added-line')
	assert.equal(mergeSheetRevisions(base, local, remote).merged, false)
})
