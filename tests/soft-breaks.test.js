import test from 'node:test'
import assert from 'node:assert/strict'
import { getSublinesForLine, getSublineAtOffset, computeSublineMove } from '../src/services/soft-breaks.js'

test('getSublinesForLine correctly identifies single and multiple sublines including empty sublines', () => {
	// Single line without breaks
	assert.deepEqual(getSublinesForLine('hello world'), [
		{ index: 0, start: 0, end: 11, text: 'hello world' },
	])

	// Two sublines with text
	assert.deepEqual(getSublinesForLine('foo\u2028bar'), [
		{ index: 0, start: 0, end: 3, text: 'foo' },
		{ index: 1, start: 4, end: 7, text: 'bar' },
	])

	// Trailing empty subline (Shift+Enter at line end)
	assert.deepEqual(getSublinesForLine('foo\u2028'), [
		{ index: 0, start: 0, end: 3, text: 'foo' },
		{ index: 1, start: 4, end: 4, text: '' },
	])

	// Leading empty subline
	assert.deepEqual(getSublinesForLine('\u2028bar'), [
		{ index: 0, start: 0, end: 0, text: '' },
		{ index: 1, start: 1, end: 4, text: 'bar' },
	])

	// Multiple consecutive empty sublines
	assert.deepEqual(getSublinesForLine('foo\u2028\u2028\u2028bar'), [
		{ index: 0, start: 0, end: 3, text: 'foo' },
		{ index: 1, start: 4, end: 4, text: '' },
		{ index: 2, start: 5, end: 5, text: '' },
		{ index: 3, start: 6, end: 9, text: 'bar' },
	])

	// Entire line composed only of soft breaks
	assert.deepEqual(getSublinesForLine('\u2028\u2028'), [
		{ index: 0, start: 0, end: 0, text: '' },
		{ index: 1, start: 1, end: 1, text: '' },
		{ index: 2, start: 2, end: 2, text: '' },
	])
})

test('getSublineAtOffset maps character offsets accurately to sublines without ambiguity', () => {
	const sublines = getSublinesForLine('foo\u2028\u2028bar')
	// sublines: 0: 0..3 'foo', 1: 4..4 '', 2: 5..8 'bar'
	assert.equal(getSublineAtOffset(sublines, 0), 0)
	assert.equal(getSublineAtOffset(sublines, 1), 0)
	assert.equal(getSublineAtOffset(sublines, 2), 0)
	assert.equal(getSublineAtOffset(sublines, 3), 0) // at boundary before break
	assert.equal(getSublineAtOffset(sublines, 4), 1) // empty subline
	assert.equal(getSublineAtOffset(sublines, 5), 2) // start of 'bar'
	assert.equal(getSublineAtOffset(sublines, 8), 2) // end of 'bar'
})

test('computeSublineMove visits every empty subline in both directions without skipping', () => {
	const text1 = 'foo\u2028\u2028' // 3 sublines: 'foo', '', ''
	const text2 = 'baz'            // 1 subline: 'baz'
	const sub1 = getSublinesForLine(text1)
	const sub2 = getSublinesForLine(text2)

	// Start at 'foo', col 1 ('f|oo')
	// ArrowDown: should move to subline 1 (empty)
	const m1 = computeSublineMove({ dir: 1, curIdx: 0, curSublines: sub1, destSublines: sub2, goalCol: 1 })
	assert.equal(m1.isCrossLine, false)
	assert.equal(m1.subline.index, 1)
	assert.equal(m1.offsetInLine, 4) // subline 1 start (4) + col 0
	assert.equal(m1.assoc, 1)

	// ArrowDown again: should move to subline 2 (empty)
	const m2 = computeSublineMove({ dir: 1, curIdx: 1, curSublines: sub1, destSublines: sub2, goalCol: 1 })
	assert.equal(m2.isCrossLine, false)
	assert.equal(m2.subline.index, 2)
	assert.equal(m2.offsetInLine, 5) // subline 2 start (5) + col 0
	assert.equal(m2.assoc, 1)

	// ArrowDown again: should cross to next line ('baz') with goalCol 1 ('b|az')
	const m3 = computeSublineMove({ dir: 1, curIdx: 2, curSublines: sub1, destSublines: sub2, goalCol: 1 })
	assert.equal(m3.isCrossLine, true)
	assert.equal(m3.subline.index, 0)
	assert.equal(m3.offsetInLine, 1)
	assert.equal(m3.targetCol, 1)
	assert.equal(m3.assoc, -1)

	// NOW REVERSE: ArrowUp from 'baz' (col 1)
	// Should enter line 1 at its LAST subline (subline 2, empty)
	const u1 = computeSublineMove({ dir: -1, curIdx: 0, curSublines: sub2, destSublines: sub1, goalCol: 1 })
	assert.equal(u1.isCrossLine, true)
	assert.equal(u1.subline.index, 2)
	assert.equal(u1.offsetInLine, 5)
	assert.equal(u1.assoc, 1)

	// ArrowUp again: should move to subline 1 (empty)
	const u2 = computeSublineMove({ dir: -1, curIdx: 2, curSublines: sub1, destSublines: null, goalCol: 1 })
	assert.equal(u2.isCrossLine, false)
	assert.equal(u2.subline.index, 1)
	assert.equal(u2.offsetInLine, 4)
	assert.equal(u2.assoc, 1)

	// ArrowUp again: should move to subline 0 ('foo') with goalCol 1 ('f|oo')
	const u3 = computeSublineMove({ dir: -1, curIdx: 1, curSublines: sub1, destSublines: null, goalCol: 1 })
	assert.equal(u3.isCrossLine, false)
	assert.equal(u3.subline.index, 0)
	assert.equal(u3.offsetInLine, 1)
	assert.equal(u3.targetCol, 1)
	assert.equal(u3.assoc, -1)
})
