import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { chartColors, CHART_PALETTE } from '../src/services/chart-colors.js'
function luminance(hex) {
 const rgb = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
 return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722
}
test('chart colors survive reordering, renaming, value changes and reconstruction', () => {
 const items = [{id:'timer-a', label:'Arbeit', value:10}, {id:'table-c2', label:'Kosten', value:20}, {id:'habit', label:'Sport', value:0}]
 const original = chartColors(items)
 const reordered = chartColors([...items].reverse().map(item => ({...item, label:'Neu', value:100})))
 for (const item of items) assert.deepEqual(original.get(item.id), reordered.get(item.id))
 assert.equal(chartColors([]).size, 0)
 assert.equal(chartColors(Array.from({length:30}, (_, i) => ({id:`timer-${i}`}))).size, 30)
})
test('24 explicit sources have distinct fills and contrasting boundaries in both themes', () => {
 for (const theme of [0, 1]) {
  assert.equal(new Set(CHART_PALETTE.map(pair => pair[theme])).size, 24)
  for (const pair of CHART_PALETTE) {
   const contrast = (luminance(pair[theme]) + .05) / (luminance('#111111') + .05)
   assert(contrast >= 3, `${pair[theme]} must contrast with segment boundaries: ${contrast}`)
  }
 }
 for (const [light, dark] of CHART_PALETTE) assert(luminance(dark) > luminance(light))
})

test('adding, removing and restoring sources never reallocates a reserved color', async () => {
 const { extendChartColors } = await import('../src/services/chart-colors.js')
 const initial = [{id:'b'}, {id:'d'}]
 const assignments = extendChartColors(initial)
 const before = chartColors(initial, assignments)
 const added = [{id:'a'}, ...initial, {id:'c'}]
 const extended = extendChartColors(added, assignments)
 for (const {id} of initial) assert.deepEqual(chartColors(added, extended).get(id), before.get(id))
 assert.equal(new Set(Object.values(extended)).size, 4)
 const removed = extendChartColors([{id:'c'}], extended)
 assert.deepEqual(removed, extended, 'removed sources reserve their slots')
 const reopened = JSON.parse(JSON.stringify(removed))
 assert.deepEqual(chartColors(added, reopened), chartColors(added, extended))
 assert.deepEqual(assignments, {b:0,d:1}, 'allocation must not mutate caller/draft state')
})

test('automatic timer groups preserve colors through adding/deleting rows and saving', async () => {
 const { calculate } = await import('../src/engine.js')
 const { createDocument, serializeDocument, parseDocument } = await import('../src/document.js')
 const { chartSource, emptyChart } = await import('../src/services/chart-rows.js')
 const doc = createDocument(), area = doc.containers[0]
 area.lineIds = ['b','d','chart']
 area.text = ['timer("B")','timer("D")',chartSource({...emptyChart(), selection:'timers', mode:'share', appearance:'donut'})].join('\n')
 const result = value => calculate(value.containers, value.settings, {chartColors:value.chartColors})[0].rows.find(row=>row.kind==='chart').chart
 const first = result(doc)
 doc.chartColors = {chart:first.colorAssignments}
 area.lineIds.unshift('a');area.text='timer("A")\n'+area.text
 const second = result(doc)
 assert.equal(second.colorAssignments.b,first.colorAssignments.b)
 assert.equal(second.colorAssignments.d,first.colorAssignments.d)
 doc.chartColors.chart=second.colorAssignments
 area.lineIds.splice(1,1);area.text=area.text.split('\n').filter((_,i)=>i!==1).join('\n')
 const reopened=parseDocument(serializeDocument(doc))
 assert.deepEqual(result(reopened).colorAssignments,second.colorAssignments)
 assert.deepEqual(reopened.containers[0].text,area.text,'metadata must not rewrite formulas')
})

test('copying a sheet remaps chart, column and period identities without changing colors', async () => {
 const { createDocument, cloneDocument, serializeDocument, parseDocument } = await import('../src/document.js')
 const doc=createDocument(), area=doc.containers[0]
 area.lineIds=['source','chart'];area.text='1\n2'
 doc.chartColors={chart:{source:0,source_c2:1,'source:woche':2,'source:monat:2026-10':3}}
 const copy=cloneDocument(doc), [source, chart]=copy.containers[0].lineIds
 assert.deepEqual(copy.chartColors[chart],{[source]:0,[`${source}_c2`]:1,[`${source}:woche`]:2,[`${source}:monat:2026-10`]:3})
 assert.deepEqual(parseDocument(serializeDocument(copy)).chartColors,copy.chartColors)
})

test('invalid stored color assignments are rejected when opening a sheet', async () => {
	const { createDocument, validateDocument }=await import('../src/document.js')
	for(const colors of [[], {chart:{a:-1}}, {chart:{a:1.2}}, {chart:{a:'red'}}, {chart:{a:1,b:1}}, {chart:{'bad key':0}}]) {
		const doc=createDocument();doc.chartColors=colors
		assert.throws(()=>validateDocument(doc),/Diagrammfarben/)
	}
})

test('all chart palettes contain 24 distinct color pairs and valid sample colors', async () => {
	const { CHART_PALETTES, CHART_PALETTE_IDS, getChartPalette } = await import('../src/services/chart-colors.js')
	assert.deepEqual(CHART_PALETTE_IDS, ['default', 'blue', 'pastel', 'status'])
	for (const pal of CHART_PALETTES) {
		assert.equal(pal.colors.length, 24, `${pal.id} must have 24 color pairs`)
		assert.equal(pal.sampleColors.length, 4, `${pal.id} must have 4 sample colors`)
		for (const [light, dark] of pal.colors) {
			assert(/^#[0-9a-fA-F]{6}$/.test(light), `${light} in ${pal.id} must be valid hex`)
			assert(/^#[0-9a-fA-F]{6}$/.test(dark), `${dark} in ${pal.id} must be valid hex`)
			assert(luminance(dark) > luminance(light), `dark shade ${dark} must be brighter than ${light} in ${pal.id}`)
		}
		assert.equal(new Set(pal.colors.map(([l]) => l)).size, 24, `${pal.id} light shades must be distinct`)
	}
	assert.equal(getChartPalette('blue').id, 'blue')
	assert.equal(getChartPalette('unknown').id, 'default')
})

test('chart colors apply the selected palette correctly', async () => {
	const { chartColors, getChartPalette } = await import('../src/services/chart-colors.js')
	const items = [{ id: 'item-1' }, { id: 'item-2' }]
	const defaultColors = chartColors(items, { 'item-1': 0, 'item-2': 1 }, 'default')
	const blueColors = chartColors(items, { 'item-1': 0, 'item-2': 1 }, 'blue')
	const pastelColors = chartColors(items, { 'item-1': 0, 'item-2': 1 }, 'pastel')
	const statusColors = chartColors(items, { 'item-1': 0, 'item-2': 1 }, 'status')

	assert.equal(defaultColors.get('item-1')['--chart-light-color'], getChartPalette('default').colors[0][0])
	assert.equal(blueColors.get('item-1')['--chart-light-color'], getChartPalette('blue').colors[0][0])
	assert.equal(pastelColors.get('item-1')['--chart-light-color'], getChartPalette('pastel').colors[0][0])
	assert.equal(statusColors.get('item-1')['--chart-light-color'], getChartPalette('status').colors[0][0])

	assert.notEqual(blueColors.get('item-1')['--chart-light-color'], defaultColors.get('item-1')['--chart-light-color'])
})

test('chart serialization and evaluation round-trips palette choice', async () => {
	const { chartSource, readChartSource, evaluateChart, emptyChart } = await import('../src/services/chart-rows.js')
	const sourceTracker = { id: 't1', type: 'tracker', label: 'Stunden', value: { n: 10 }, tags: [] }

	// Default palette is omitted from serialized formula
	const defaultSrc = chartSource({ ...emptyChart(), palette: 'default', sources: [{ id: 't1' }] })
	assert(!defaultSrc.includes('"palette"'), 'default palette is omitted for brevity')

	// Custom palette is preserved in serialized formula
	const blueSrc = chartSource({ ...emptyChart(), palette: 'blue', sources: [{ id: 't1' }] })
	assert(blueSrc.includes('"palette":"blue"'))
	const parsed = readChartSource(blueSrc)
	assert.equal(parsed.palette, 'blue')

	// Evaluation carries palette to the chart object
	const evaluated = evaluateChart(parsed, [sourceTracker], { colorAssignments: {}, format: v => String(v), parseValue: () => null })
	assert.equal(evaluated.palette, 'blue')
})

test('compare mode calculates overhang when items exceed reference line', async () => {
	const { evaluateChart, emptyChart } = await import('../src/services/chart-rows.js')
	const Decimal = (await import('decimal.js')).default
	const sources = [
		{ id: 't1', type: 'row', label: 'Essen', value: { n: new Decimal(150), unit: 'EUR' }, tags: [] },
		{ id: 't2', type: 'row', label: 'Miete', value: { n: new Decimal(80), unit: 'EUR' }, tags: [] }
	]
	const config = {
		...emptyChart(),
		mode: 'compare',
		reference: { value: '100 EUR', label: 'Maximalwert' },
		sources: [{ id: 't1' }, { id: 't2' }]
	}
	const chart = evaluateChart(config, sources, {
		colorAssignments: {},
		format: v => `${v.n.toNumber()} €`,
		parseValue: text => ({ n: new Decimal(parseInt(text, 10)), unit: 'EUR' })
	})

	assert.ok(chart.reference, 'reference is evaluated')
	assert.equal(chart.reference.number.toNumber(), 100)
	assert.equal(chart.items[0].exceedsReference, true, 'first item exceeds 100')
	assert.ok(chart.items[0].overhangWidth > 0, 'first item has overhang width')
	assert.equal(chart.items[0].overhangDeltaText, '50 €')
	assert.equal(chart.items[1].exceedsReference, false, 'second item is within limit')
	assert.equal(chart.items[1].overhangWidth, 0)
})

test('share mode supports budget limits with overhang and remaining calculation', async () => {
	const { evaluateChart, emptyChart } = await import('../src/services/chart-rows.js')
	const Decimal = (await import('decimal.js')).default
	const sources = [
		{ id: 's1', type: 'row', label: 'Software', value: { n: new Decimal(800), unit: 'EUR' }, tags: [] },
		{ id: 's2', type: 'row', label: 'Hosting', value: { n: new Decimal(550), unit: 'EUR' }, tags: [] }
	]
	// Over-budget scenario: Total = 1350 €, Budget = 1200 €
	const overBudgetConfig = {
		...emptyChart(),
		mode: 'share',
		reference: { value: '1200 EUR', label: 'Maximalbudget' },
		sources: [{ id: 's1' }, { id: 's2' }]
	}
	const overChart = evaluateChart(overBudgetConfig, sources, {
		colorAssignments: {},
		format: v => `${v.n.toNumber()} €`,
		parseValue: text => ({ n: new Decimal(parseInt(text, 10)), unit: 'EUR' })
	})

	assert.ok(overChart.reference, 'budget reference is created in share mode')
	assert.equal(overChart.reference.isExceeded, true)
	assert.equal(overChart.reference.diffText, '150 €')
	assert.ok(overChart.reference.overhangPercent > 0)
	assert.ok(overChart.reference.statusText.includes('über Budget'))

	// Under-budget scenario: Total = 1350 €, Budget = 1500 €
	const underBudgetConfig = {
		...emptyChart(),
		mode: 'share',
		reference: { value: '1500 EUR', label: 'Maximalbudget' },
		sources: [{ id: 's1' }, { id: 's2' }]
	}
	const underChart = evaluateChart(underBudgetConfig, sources, {
		colorAssignments: {},
		format: v => `${v.n.toNumber()} €`,
		parseValue: text => ({ n: new Decimal(parseInt(text, 10)), unit: 'EUR' })
	})

	assert.equal(underChart.reference.isExceeded, false)
	assert.equal(underChart.reference.remainingText, '150 €')
	assert.ok(underChart.reference.statusText.includes('frei'))
})

test('chartToSvg includes overhang and budget markings in exports', async () => {
	const { chartToSvg } = await import('../src/services/chart-export.js')
	const Decimal = (await import('decimal.js')).default
	const chart = {
		title: 'Budgettest',
		mode: 'compare',
		appearance: 'bars',
		zero: 0,
		reference: { position: 50, label: 'Ziel', text: '100 €' },
		items: [
			{ id: '1', label: 'Item 1', text: '150 €', width: 75, baseWidth: 50, overhangWidth: 25, exceedsReference: true }
		]
	}
	const svg = chartToSvg(chart)
	assert.ok(svg.includes('#d32f2f'), 'contains red overhang color')
	assert.ok(svg.includes('stroke-dasharray="3 3"'), 'contains dashed reference line')
})

test('automatic statistical reference lines: average, median, min, max', async () => {
	const { evaluateChart, chartSource, readChartSource, emptyChart } = await import('../src/services/chart-rows.js')
	const Decimal = (await import('decimal.js')).default

	const sources = [
		{ id: '1', type: 'row', label: 'Item 1', value: { n: new Decimal(10), unit: 'EUR' } },
		{ id: '2', type: 'row', label: 'Item 2', value: { n: new Decimal(20), unit: 'EUR' } },
		{ id: '3', type: 'row', label: 'Item 3', value: { n: new Decimal(60), unit: 'EUR' } }
	]

	// 1. Average (arithmetic mean: (10 + 20 + 60) / 3 = 30)
	const avgConfig = readChartSource(chartSource({
		...emptyChart(),
		title: 'Avg Test',
		mode: 'compare',
		selection: 'selected',
		sources: [{ id: '1' }, { id: '2' }, { id: '3' }],
		reference: { statistic: 'average' }
	}))
	assert.equal(avgConfig.reference.statistic, 'average')
	const avgChart = evaluateChart(avgConfig, sources, {
		format: v => `${v.n.toString()} €`,
		parseValue: str => ({ n: new Decimal(parseFloat(str) || 0) })
	})
	assert.equal(avgChart.reference.number.toNumber(), 30)
	assert.equal(avgChart.reference.label, 'Durchschnitt')
	assert.equal(avgChart.reference.text, '30 €')
	assert.equal(avgChart.items[2].exceedsReference, false)

	// 2. Median (odd count [10, 20, 60] -> 20)
	const medianConfig = readChartSource(chartSource({
		...emptyChart(),
		title: 'Median Test',
		mode: 'compare',
		selection: 'selected',
		sources: [{ id: '1' }, { id: '2' }, { id: '3' }],
		reference: { statistic: 'median', label: 'Zentralwert' }
	}))
	assert.equal(medianConfig.reference.statistic, 'median')
	assert.equal(medianConfig.reference.label, 'Zentralwert')
	const medianChart = evaluateChart(medianConfig, sources, {
		format: v => `${v.n.toString()} €`,
		parseValue: str => ({ n: new Decimal(parseFloat(str) || 0) })
	})
	assert.equal(medianChart.reference.number.toNumber(), 20)
	assert.equal(medianChart.reference.label, 'Zentralwert')
	assert.equal(medianChart.reference.text, '20 €')
	assert.equal(medianChart.items[2].exceedsReference, false)

	// 3. Minimum (min of [10, 20, 60] -> 10)
	const minConfig = readChartSource(chartSource({
		...emptyChart(),
		title: 'Min Test',
		mode: 'compare',
		selection: 'selected',
		sources: [{ id: '1' }, { id: '2' }, { id: '3' }],
		reference: { statistic: 'min' }
	}))
	const minChart = evaluateChart(minConfig, sources, {
		format: v => `${v.n.toString()} €`,
		parseValue: str => ({ n: new Decimal(parseFloat(str) || 0) })
	})
	assert.equal(minChart.reference.number.toNumber(), 10)
	assert.equal(minChart.reference.label, 'Minimum')
	assert.equal(minChart.reference.text, '10 €')

	// 4. Maximum (max of [10, 20, 60] -> 60)
	const maxConfig = readChartSource(chartSource({
		...emptyChart(),
		title: 'Max Test',
		mode: 'compare',
		selection: 'selected',
		sources: [{ id: '1' }, { id: '2' }, { id: '3' }],
		reference: { statistic: 'max' }
	}))
	const maxChart = evaluateChart(maxConfig, sources, {
		format: v => `${v.n.toString()} €`,
		parseValue: str => ({ n: new Decimal(parseFloat(str) || 0) })
	})
	assert.equal(maxChart.reference.number.toNumber(), 60)
	assert.equal(maxChart.reference.label, 'Maximum')
	assert.equal(maxChart.reference.text, '60 €')

	// 5. Even count median ([10, 20, 40, 60] -> (20 + 40)/2 = 30)
	const evenSources = [
		...sources,
		{ id: '4', type: 'row', label: 'Item 4', value: { n: new Decimal(40), unit: 'EUR' } }
	]
	const evenMedianConfig = readChartSource(chartSource({
		...emptyChart(),
		title: 'Even Median',
		mode: 'compare',
		selection: 'selected',
		sources: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }],
		reference: { statistic: 'median' }
	}))
	const evenMedianChart = evaluateChart(evenMedianConfig, evenSources, {
		format: v => `${v.n.toString()} €`,
		parseValue: str => ({ n: new Decimal(parseFloat(str) || 0) })
	})
	assert.equal(evenMedianChart.reference.number.toNumber(), 30)
	assert.equal(evenMedianChart.reference.label, 'Median')
})
