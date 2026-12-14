import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { calculate, createLineParseCache } from '../src/engine.js'
import { createDocument, setContainerText } from '../src/document.js'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { useSheetCalculation } from '../src/services/sheet-calculation.js'

test('area calculation reuses independent areas and follows cross-area edits, names and chart sources', () => {
	const document = ref(createDocument())
	const a = document.value.containers[0]
	document.value.containers.push({ ...createDocument().containers[0], alias: 'c2', title: 'Kosten' })
	const b = document.value.containers[1]
	setContainerText(a, 'preis = 2\npreis * 5')
	setContainerText(b, 'preis = 3\npreis * 2')
	const context = { parseCache: createLineParseCache(), sheetTitle: 'Plan', now: new Date('2026-01-03T10:00:00Z') }
	const results = useSheetCalculation(document, () => context)
	const compare = () => assert.deepEqual(results.value, calculate(document.value.containers, document.value.settings, context))
	compare()
	const independent = results.value[1]
	a.text = 'preis = 4\npreis * 5'
	compare()
	assert.equal(results.value[1], independent)
	for (const source of ['Kosten.preis', '@{' + b.lineIds[1] + '}', chartSource({ ...emptyChart(), sources: [{ id: b.lineIds[1] }] }), chartSource({ ...emptyChart(), selection: 'tags' })]) {
		a.text = 'preis = 4\n' + source
		compare()
		b.text = b.text.includes('= 7') ? 'preis = 3\npreis * 2' : 'preis = 7\npreis * 2'
		compare()
	}
	b.title = 'Neu'
	a.text = 'Kosten.preis\nNeu.preis'
	compare()
	document.value.containers.reverse()
	compare()
})

test('unchanged literal rows preserve their value across edits and invalidate on identity, syntax and locale changes', () => {
	const document = ref(createDocument())
	const a = document.value.containers[0]
	const context = { parseCache: createLineParseCache(), sheetTitle: 'Plan' }
	setContainerText(a, '1,2 * 4\nn = 5\nn * 2')
	const results = useSheetCalculation(document, () => context)
	const original = results.value[0].rows[0]
	a.text = '1,2 * 4\nn = 7\nn * 2'
	assert.equal(results.value[0].rows[0], original)
	assert.equal(results.value[0].rows[2].result, '14')
	a.lineIds[0] = 'new-row-id'
	assert.notEqual(results.value[0].rows[0], original)
	document.value.settings.numberFormat = 'en-US'
	assert.deepEqual(results.value, calculate(document.value.containers, document.value.settings, context))
	a.text = '1.2 * 4\nn = 7\nn * 2'
	assert.equal(results.value[0].rows[0].result, '4.8')
	assert.deepEqual(results.value, calculate(document.value.containers, document.value.settings, context))
})

test('module indexes follow row edits, preserve color assignments and count chart errors once', () => {
	const document = ref(createDocument())
	const area = document.value.containers[0]
	setContainerText(area, '10\n10 EUR to USD\nchart()')
	const [valueId, , chartId] = area.lineIds
	const selected = chartSource({ ...emptyChart(), sources: [{ id: valueId }] })
	const context = { chartColors: { [chartId]: { [valueId]: 7 } } }
	const calculated = useSheetCalculation(document, () => context)
	area.text = '10\n10 EUR to USD\n' + selected
	const valid = calculated.value[0]
	assert.deepEqual(valid.currencyRows, [valid.rows[1]])
	assert.deepEqual(valid.chartRows, [valid.rows[2]])
	assert.equal(valid.chartRows[0].chart.colorAssignments, context.chartColors[chartId])
	assert.equal(valid.issueCount, valid.rows.filter(row => row.error).length)
	assert.ok(!Object.keys(valid).includes('chartRows') && !Object.keys(valid).includes('currencyRows'))

	area.text = '10\n20\n' + chartSource({ ...emptyChart(), sources: [{ id: 'missing-row' }] })
	const broken = calculated.value[0]
	assert.deepEqual(broken.currencyRows, [])
	assert.ok(broken.chartRows[0].error)
	assert.equal(broken.issueCount, 1)
	area.text = '10\n20\n30'
	assert.deepEqual(calculated.value[0].chartRows, [])
	assert.equal(calculated.value[0].issueCount, 0)
})
