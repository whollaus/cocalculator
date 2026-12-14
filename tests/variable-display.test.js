import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'

const sheet = (...texts) => calculate(texts.map((text, index) => ({ id: `area${index}`, alias: `c${index + 1}`, text,
	lineIds: text.split('\n').map((_line, line) => `row${index}-${line}`) })))

test('duplicate variable definitions report all affected rows and never display an ambiguous value', () => {
	const [area] = sheet('test=4\ntest=4\ntest+4')
	assert.equal(area.issueCount, 3)
	for (const row of area.rows) assert.equal(row.error, 'Variable „test“ ist mehrfach definiert')
	assert.equal(area.rows[0].result, '')
	assert.equal(area.rows[1].result, '')
	assert.equal(area.rows[2].variableReferences[0].value, '')
	assert.equal(area.rows[2].variableReferences[0].error, area.rows[2].error)
	assert.equal(area.totalText, '—')
	assert.deepEqual(area.symbols, [])
	const [fixed] = sheet('test=4\nandererName=4\ntest+4')
	assert.equal(fixed.issueCount, 0)
	assert.equal(fixed.rows[2].result, '8')
	assert.equal(fixed.rows[2].variableReferences[0].value, '4')
})

test('variable display resolves forward/cross-area sources and marks only AST names at source offsets', () => {
	const sources = ['  preis = c2.basis * 2 // preis bleibt Name\n  Hotel: min(preis; c2.basis) EUR // preis\n# preis\n* preis', 'basis=12,50']
	const [a] = sheet(...sources)
	assert.equal(a.rows[0].nameFrom, 2)
	assert.equal(a.rows[0].variableReferences[0].value, '12,5')
	assert.equal(a.rows[0].variableReferences[0].id, 'row1-0')
	assert.equal(a.rows[0].variableReferences[0].source, 'basis=12,50')
	assert.deepEqual(a.rows[1].variableReferences.map(ref => [ref.name, ref.value, ref.alias, ref.line]), [['preis', '25', 'c1', 1], ['c2.basis', '12,5', 'c2', 1]])
	for (const row of a.rows) for (const ref of row.variableReferences) {
		assert.equal(row.source.slice(ref.sourceFrom, ref.sourceTo), ref.name)
		if (row.commentFrom >= 0) assert.ok(ref.sourceTo <= row.commentFrom)
	}
	assert.deepEqual(a.rows[2].variableReferences, [])
	assert.deepEqual(a.rows[3].variableReferences.map(ref => [ref.name, ref.value]), [['preis', '25']])
	assert.equal(a.rows[1].result, '12,50 €')
	assert.equal(a.totalText, '12,50 €')
	assert.equal(a.rows[0].source, sources[0].split('\n')[0])
})

test('formatted variable chips preserve exact arithmetic, zero, percentages and live values', () => {
	const calculatePrice = price => calculate([{ id: 'a', alias: 'c1', text: `preis=${price} EUR\npreis*3\nrabatt=10%\n100 EUR - rabatt\nnullwert=0\nnullwert*preis` }], { numberFormat: 'en-US' })[0]
	const result = calculatePrice('0.005')
	assert.equal(result.rows[1].variableReferences[0].value, '0.01 €')
	assert.equal(result.rows[1].value.n.toString(), '0.015')
	assert.equal(result.rows[1].result, '0.02 €')
	assert.equal(result.rows[3].variableReferences[0].value, '10 %')
	assert.equal(result.rows[5].variableReferences[0].value, '0')
	assert.equal(result.rows[5].variableReferences[0].error, '')
	assert.equal(result.total.n.toString(), '90.015')
	const changed = calculatePrice('2.5')
	assert.equal(changed.rows[1].variableReferences[0].value, '2.50 €')
	assert.equal(changed.rows[1].result, '7.50 €')
})

test('invalid, missing, cyclic and empty variable sources expose errors without numeric chips', () => {
	for (const texts of [
		['x=1/0\nx+4'], ['x=y\ny=x\nx+4'], ['x=subtotal()\nx+4'],
		['missing+4'], ['c2.x+4'], ['c2.x+4', 'x=4\nx=4'],
	]) {
		const [area] = sheet(...texts)
		const ref = area.rows.at(-1).variableReferences[0]
		assert.ok(ref.error, texts.join(' | '))
		assert.equal(ref.value, '')
	}
	const [area] = sheet('10\nsumme=subtotal()\n2*summe')
	assert.equal(area.rows[2].variableReferences[0].value, '10')
	assert.equal(area.totalText, '30')
})
