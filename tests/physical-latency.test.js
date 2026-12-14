import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeCapture } from './physical-latency.mjs'

const header = 'kind,key_frame,visible_frame\n'
test('physical capture reports separate nearest-rank P95s and accounts for both frame boundaries', () => {
	const rows = ['text,0,20', ...Array(19).fill('text,2,16'), 'formula,0,16']
	const { trials } = summarizeCapture(header + rows.join('\r\n'), 1000)
	assert.deepEqual(trials.text, { count: 20, p95Ms: 14, lowerMs: 13, upperMs: 15, observation: 'below target' })
	assert.equal(trials.formula.observation, 'unresolved at this frame rate')
	assert.equal(summarizeCapture(header + 'text,3,3\nformula,1,18', 1000).trials.formula.observation, 'at or above target')
})
test('unobserved endpoints, reversed frames and missing measurement types cannot yield a result', () => {
	for (const row of ['text,4,', 'text,4,3', 'text,4,6']) assert.throws(() => summarizeCapture(header + row, 240))
	assert.throws(() => summarizeCapture(header + 'text,1,2\nformula,1,2', 0))
})
