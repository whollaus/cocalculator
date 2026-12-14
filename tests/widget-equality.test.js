import test from 'node:test'
import assert from 'node:assert/strict'
import { sameTablePresentation, sameWidgetSnapshot } from '../src/editor/widget-equality.js'

test('repeated chart comparisons serialize each immutable result at most once', () => {
	let reads = 0
	const chart = value => ({ series: [{ toJSON() { reads++; return { value } } }] })
	const first = chart(42), equal = chart(42), changed = chart(43)
	assert.equal(sameWidgetSnapshot(first, first), true)
	assert.equal(reads, 0)
	assert.equal(sameWidgetSnapshot(first, equal), true)
	assert.equal(sameWidgetSnapshot(equal, first), true)
	assert.equal(reads, 2)
	assert.equal(sameWidgetSnapshot(first, changed), false)
	assert.equal(sameWidgetSnapshot(first, changed), false)
	assert.equal(reads, 3)
})

test('table widgets recognize changes to results, edit state, formatting and footers', () => {
	const table = { id: 'a', role: 'row', kind: null, columns: 1, readonly: false, color: null, border: null, width: null, hasCol0Calc: false, hint: '', warning: '', error: '', activeFooters: ['sum'], cells: [{ source: 'a', result: '17' }] }
	assert.equal(sameTablePresentation(table, { ...table }), true)
	assert.equal(sameTablePresentation(table, structuredClone(table)), true)
	for (const [field, value] of Object.entries({ id: 'b', role: 'footer', kind: 'sum', columns: 2, readonly: true, color: 'red', border: 'grid', width: 'wide', hasCol0Calc: true, hint: 'hint', warning: 'warning', error: 'error', activeFooters: ['count'], cells: [{ source: 'a', result: '18' }] })) {
		assert.equal(sameTablePresentation(table, { ...table, [field]: value }), false, field)
	}
})
