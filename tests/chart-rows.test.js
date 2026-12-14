import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { createDocument, cloneDocument, serializeDocument, parseDocument } from '../src/document.js'
import Decimal from 'decimal.js'
import { chartSource, readChartSource, emptyChart, chartTemplates, areSourcesCompatible } from '../src/services/chart-rows.js'
import { referenceOccurrences } from '../src/services/line-references.js'
import { writeHabitSource } from '../src/services/habit-rows.js'
import { swapChartPeriods } from '../src/services/chart-periods.js'
const now = new Date('2026-10-17T12:00:00Z')
const area = (lines, alias = 'c1') => ({ id: alias, alias, text: lines.join('\n'), lineIds: lines.map((_, i) => `${alias}-${i}`) })
function chartFor(lines, config, extra = {}) {
	const container = { ...area([...lines, chartSource({ ...emptyChart(), ...config })]), ...extra }
	const result = calculate([container], {}, { now })[0]
	return { ...result.rows.at(-1).chart, area: result }
}
test('chart info names sources in sheet order without exposing internal area aliases', () => {
	const tracker = writeHabitSource({ title: 'Tracker 1', entries: { '2026-10-16': 2 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), sources: [{ id: 'c1-0' }, { id: 'c2-0' }, { id: 'c3-0' }] }
	const containers = [{ ...area([tracker, chartSource(config)]), title: 'Alter Abschnittstitel' }, { ...area([tracker], 'c2'), title: 'Training' }, area([tracker], 'c3')]
	const calculateInfo = title => calculate(containers, {}, { now, sheetTitle: title })[0].rows[1].chart.infoSources.map(source => source.description)
	assert.deepEqual(calculateInfo('Mein Blatt'), ['Mein Blatt · Tracker: Zeile 1 - Tracker 1', 'Training · Tracker: Zeile 1 - Tracker 1', 'Bereich 3 · Tracker: Zeile 1 - Tracker 1'])
	assert.equal(calculateInfo('Neuer Blatttitel')[0], 'Neuer Blatttitel · Tracker: Zeile 1 - Tracker 1')
	assert.equal(chartFor([tracker], { sources: [{ id: 'c1-0' }] }).infoSources[0].description, 'Tracker: Zeile 1 - Tracker 1')
})
test('chart source preserves literal text and exposes only actual ID references', () => {
	const config = { ...emptyChart(), title: 'Titel @{ignore} "id":"ignore" #test', sources: [{ id: 'actual', target: { id: 'goal' } }] }
	const source = chartSource(config)
	assert.deepEqual(readChartSource(source), config)
	assert.deepEqual(referenceOccurrences(source).map(ref => ref.id), ['actual', 'goal'])
	assert.equal(readChartSource('diagramm({"mode":"unknown"})'), null)
	assert.equal(readChartSource('diagramm(null)'), null)
	assert.throws(() => chartSource({ ...emptyChart(), sources: [{ id: 'a' }, { id: 'a' }] }))
})
test('comparison normalizes compatible units with negatives on a common zero axis', () => {
	const chart = chartFor(['klein = -500 m', 'groß = 1 km'], { sources: [{ id: 'c1-0' }, { id: 'c1-1' }] })
	assert.equal(chart.error, '')
	assert.ok(Math.abs(chart.zero - 100 / 3) < 1e-10)
	assert.equal(chart.items[0].start, 0)
	assert.ok(Math.abs(chart.items[1].width - 200 / 3) < 1e-10)
	assert.equal(chart.items[1].text, '1 km')
})
test('shares use exact seconds while timer calculation results keep rounding to minutes', () => {
	const chart = chartFor(['timer("Planung")', 'timer("Umsetzung")'], { mode: 'share', selection: 'timers' }, {
		timers: { 'c1-0': { elapsedMs: 1000, startedAt: null }, 'c1-1': { elapsedMs: 3000, startedAt: null } },
	})
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.percent), [25, 75])
	assert.equal(chart.area.rows[0].result, '1 min')
	assert.equal(chart.area.totalText, '2 min')
	assert.equal(chart.items[0].text, '0:00:01')
})
test('running timers update live and dynamic selection discovers timers across areas', () => {
	const first = area(['timer("Arbeit")', chartSource({ ...emptyChart(), mode: 'share', selection: 'timers' })])
	first.timers = { 'c1-0': { elapsedMs: 0, startedAt: '2026-10-17T11:59:00Z' } }
	const second = area(['timer("Pause")'], 'c2')
	second.timers = { 'c2-0': { elapsedMs: 60000, startedAt: null } }
	let result = calculate([first, second], {}, { now })
	assert.deepEqual(result[0].rows[1].chart.items.map(item => item.percent), [50, 50])
	result = calculate([first, second], {}, { now: new Date('2026-10-17T12:01:00Z') })
	assert.ok(Math.abs(result[0].rows[1].chart.items[0].percent - 200 / 3) < 1e-10)
	assert.equal(result[0].rows[1].chart.items[0].running, true)
})
test('table column totals and row sums are selectable and update without double-counting', () => {
	const lines = ['tabellenkopf("Position"; "Kosten"; "Budget")', 'tabellenzeile("Hotel"; "200 €"; "400 €")', 'tabellenzeile("Reise"; "100 €"; "200 €")', 'tabellensumme()']
	let chart = chartFor(lines, { mode: 'share', sources: [{ id: 'c1-3_c2' }, { id: 'c1-3_c3' }] })
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.label), ['Kosten', 'Budget'])
	assert.deepEqual(chart.infoSources.map(source => source.description), ['Tabellenspaltensumme: Zeile 4 in Spalte 2 - Kosten', 'Tabellenspaltensumme: Zeile 4 in Spalte 3 - Budget'])
	assert.equal(chart.total, '900,00 €')
	assert.equal(chart.area.totalText, '—')
	assert.ok(chart.area.chartSources.some(source => source.id === 'c1-1' && source.type === 'table-row'))
	assert.ok(chartTemplates(chart.area.chartSources).some(template => template.label.startsWith('Tabellensummen')))
	lines[1] = 'tabellenzeile("Hotel"; "500 €"; "400 €")'
	chart = chartFor(lines, { mode: 'share', sources: [{ id: 'c1-3_c2' }, { id: 'c1-3_c3' }] })
	assert.deepEqual(chart.items.map(item => item.percent), [50, 50])
	lines[0] = 'tabellenkopf("Position"; "test"; "")'
	chart = chartFor(lines, { mode: 'share', sources: [{ id: 'c1-3_c2' }, { id: 'c1-3_c3' }] })
	assert.deepEqual(chart.items.map(item => item.label), ['test', 'Spalte 3'])
	assert.deepEqual(chart.infoSources.map(source => source.description), ['Tabellenspaltensumme: Zeile 4 in Spalte 2 - test', 'Tabellenspaltensumme: Zeile 4 in Spalte 3'])
	assert.deepEqual(chart.infoSources.map(source => source.location), ['Zeile 4 in Spalte 2', 'Zeile 4 in Spalte 3'])
	assert.deepEqual(chart.items.map(item => item.percent), [50, 50])
	const rowSum = chartFor(lines, { sources: [{ id: 'c1-1' }] })
	assert.equal(rowSum.items[0].label, 'Hotel')
	assert.equal(rowSum.infoSources[0].description, 'Tabellensumme: Zeile 2 - Hotel')
	lines[1] = 'tabellenzeile(""; "500 €"; "400 €")'
	const unnamedRow = chartFor(lines, { sources: [{ id: 'c1-1' }] })
	assert.equal(unnamedRow.items[0].label, 'Zeile 2')
	assert.equal(unnamedRow.items[0].labelLine, 2)
	const namedLikeFallback = chartFor([lines[0], 'tabellenzeile("Zeile 2"; "500 €"; "400 €")'], { sources: [{ id: 'c1-1' }] })
	assert.equal(namedLikeFallback.items[0].label, 'Zeile 2')
	assert.equal(namedLikeFallback.items[0].labelLine, undefined, 'User-supplied chart labels remain literal in every language')
	assert.equal(unnamedRow.area.chartSources.find(source => source.id === 'c1-1').title, '')
	assert.equal(rowSum.area.chartSources.find(source => source.id === 'c1-1').title, 'Hotel')
	assert.equal(unnamedRow.infoSources[0].description, 'Tabellensumme: Zeile 2')
})
test('chart source descriptions distinguish types with and without editable titles', () => {
	const lines = ['timer("")', 'timer("Planung")', writeHabitSource({ entries: { '2026-10-16': 1 } }), writeHabitSource({ title: 'Lesen', entries: { '2026-10-16': 1 } }), 'budget = 10', 'Fahrt: 20', '30', 'subtotal()', 'total()']
	const chart = chartFor(lines, { sources: [{ id: 'c1-0' }] })
	assert.deepEqual(chart.area.chartSources.map(source => source.title), ['', 'Planung', '', 'Lesen', 'budget', 'Fahrt', '', '', ''])
	assert.deepEqual(chart.area.chartSources.map(source => source.description), [
		'Timer: Zeile 1', 'Timer: Zeile 2 - Planung', 'Tracker: Zeile 3', 'Tracker: Zeile 4 - Lesen',
		'Variable: Zeile 5 - budget', 'Rechnung: Zeile 6 - Fahrt', 'Rechnung: Zeile 7', 'Zwischensumme: Zeile 8', 'Bereichssumme: Zeile 9',
	])
})
test('progress accepts live or explicit targets and retains overfulfillment', () => {
	let chart = chartFor(['Arbeit = 12 h', 'Budget = 600 min'], { mode: 'progress', sources: [{ id: 'c1-0', target: { id: 'c1-1' } }] })
	assert.equal(chart.error, '')
	assert.equal(chart.items[0].percent, 120)
	assert.equal(chart.items[0].width, 100)
	chart = chartFor(['Arbeit = 5 h'], { mode: 'progress', sources: [{ id: 'c1-0', target: { value: '10 h' } }] })
	assert.equal(chart.items[0].percent, 50)
	assert.match(chartFor(['10'], { mode: 'progress', sources: [{ id: 'c1-0', target: { value: '0' } }] }).error, /größer als 0/)
})
test('tracker periods and goal progress respect metrics and different units', () => {
	const lines = [
		writeHabitSource({ title: 'Laufen', entries: { '2026-10-16': 5, '2026-10-01': 10 }, options: { valueType: 'number', unit: 'km', target: 10, targetPeriod: 'week' } }),
		writeHabitSource({ title: 'Trinken', entries: { '2026-10-16': 2 }, options: { valueType: 'number', unit: 'l', target: 4, targetPeriod: 'week' } }),
	]
	let chart = chartFor(lines, { selection: 'goals', mode: 'progress' })
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.percent), [50, 50])
	chart = chartFor(lines, { metric: 'monat', sources: [{ id: 'c1-0' }] })
	assert.equal(chart.items[0].value.n.toString(), '15')
	assert.equal(chart.subtitle, 'Oktober 2026')
})
test('missing and broken sources never become zero or partial totals', () => {
	assert.match(chartFor(['10'], { sources: [{ id: 'missing' }] }).error, /Quelle fehlt/)
	const broken = chartFor(['10', '1 / 0'], { mode: 'share', sources: [{ id: 'c1-0' }, { id: 'c1-1' }] })
	assert.ok(broken.error)
	assert.deepEqual(broken.items, [])
	assert.equal(broken.total, '')
	assert.match(chartFor(['// removed'], { sources: [{ id: 'c1-0' }] }).error, /Quelle fehlt/)
})
test('incompatible units, negative shares and percentages report errors; zeros stay valid', () => {
	assert.match(chartFor(['10 km', '2 l'], { sources: [{ id: 'c1-0' }, { id: 'c1-1' }] }).error, /Einheiten/)
	assert.match(chartFor(['-1', '2'], { mode: 'share', sources: [{ id: 'c1-0' }, { id: 'c1-1' }] }).error, /negative Werte/)
	assert.match(chartFor(['50 %'], { mode: 'share', sources: [{ id: 'c1-0' }] }).error, /Prozentwerte/)
	const zero = chartFor(['0'], { mode: 'share', sources: [{ id: 'c1-0' }] })
	assert.equal(zero.error, '')
	assert.ok(zero.empty)
	assert.equal(zero.items[0].width, 0)
})
test('references survive rename/move and sheet copies remap chart sources and table goals', () => {
	const document = createDocument()
	const lines = ['budget = 100 €', 'tabellenkopf("Kosten")', 'tabellenzeile("40 €")', 'tabellensumme()', chartSource({ ...emptyChart(), mode: 'progress', sources: [{ id: 'c1-3_c1', target: { id: 'c1-0' } }] })]
	Object.assign(document.containers[0], { ...area(lines), id: document.containers[0].id })
	const copy = cloneDocument(document)
	const config = readChartSource(copy.containers[0].text.split('\n').at(-1))
	assert.equal(config.sources[0].id, copy.containers[0].lineIds[3] + '_c1')
	assert.equal(config.sources[0].target.id, copy.containers[0].lineIds[0])
	assert.equal(calculate(copy.containers)[0].rows.at(-1).chart.items[0].percent, 40)
	assert.equal(parseDocument(serializeDocument(document)).containers[0].text, document.containers[0].text)
	assert.ok(!serializeDocument(document).includes('chartSources'))
	const moved = area([lines[4], 'anderer_name = 200 €', ...lines.slice(1, 4)])
	moved.lineIds = ['chart', 'c1-0', 'c1-1', 'c1-2', 'c1-3']
	assert.equal(calculate([moved])[0].rows[0].chart.items[0].percent, 20)
})
test('trend points and summaries use the custom singular of their own tracker', () => {
	const lines = ['Trainingsrunde', 'Runde'].map(unitSingular => writeHabitSource({
		title: unitSingular, entries: { '2026-10-16': 1, '2026-10-17': 1 },
		options: { valueType: 'number', unit: 'Runden', unitSingular },
	}))
	const chart = chartFor(lines, { mode: 'trend', metric: 'gesamt', cumulative: true, sources: [{ id: 'c1-0' }, { id: 'c1-1' }] })
	assert.equal(chart.error, '')
	for (const series of chart.trend.series) {
		const singular = '1 ' + series.label
		assert.equal(series.avgText, singular)
		assert.equal(series.minText, singular)
		assert.equal(series.maxText, singular)
		assert.equal(series.sumText, '2 Runden')
		assert.deepEqual(series.points.map(p => [p.text, p.cumText, p.deltaText]), [[singular, singular, singular], [singular, '2 Runden', singular]])
	}
})

test('day trackers compare across periods, including zero values and unit aliases', () => {
	const lines = [
		writeHabitSource({ title: 'Lesen', entries: { '2026-10-16': 1, '2026-10-01': 1 }, options: { unit: 'Tage' } }),
		writeHabitSource({ title: 'Bewegung', entries: { '2026-10-16': 1 }, options: { unit: 'Tag' } }),
	]
	for (const metric of ['woche', 'monat', 'gesamt']) {
		const chart = chartFor(lines, { selection: 'trackers', metric })
		assert.equal(chart.error, '')
		assert.deepEqual(chart.items.map(item => item.value.n.toNumber()), metric === 'woche' ? [1, 1] : [2, 1])
	}
	const empty = chartFor(['tracker("Lesen")', 'tracker("Bewegung")'], { selection: 'trackers' })
	assert.equal(empty.error, '')
	assert.deepEqual(empty.items.map(item => item.width), [0, 0])
})
test('tracker preset selects only the compatible trackers it advertises', () => {
	const lines = ['tracker("Lesen")', 'tracker("Bewegung")']
	const result = calculate([area(lines)], {}, { now })[0]
	const sources = result.chartSources
	const template = chartTemplates(sources)[0]
	assert.equal(template.config.selection, 'trackers')
	// A broken tracker must not sneak into a preset for two valid day trackers.
	const withBroken = [...sources, { ...sources[0], id: 'broken', error: 'Ungültiger Tracker' }]
	const limited = chartTemplates(withBroken)[0]
	assert.equal(limited.config.selection, 'selected')
	assert.deepEqual(limited.config.sources.map(source => source.id), ['c1-0', 'c1-1'])
	assert.equal(chartFor(lines, limited.config).error, '')
})

test('manual goals inherit tracker units instead of reporting unlike sources', () => {
	const lines = [
		writeHabitSource({ title: 'Lesen', entries: { '2026-10-01': 1, '2026-10-02': 1 } }),
		writeHabitSource({ title: 'Bewegung', entries: { '2026-10-03': 1, '2026-10-04': 1, '2026-10-05': 1 } }),
	]
	const config = { mode: 'progress', metric: 'monat', sources: [{ id: 'c1-0', target: { value: '10' } }, { id: 'c1-1', target: { value: '10' } }] }
	const chart = chartFor(lines, config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.percent), [20, 30])
	assert.deepEqual(chart.items.map(item => item.targetText), ['10 Tage', '10 Tage'])
	assert.equal(chartFor(['5 h'], { mode: 'progress', sources: [{ id: 'c1-0', target: { value: '10' } }] }).items[0].percent, 50)
	assert.equal(chartFor(['40 %'], { mode: 'progress', sources: [{ id: 'c1-0', target: { value: '80' } }] }).items[0].percent, 50)
	assert.match(chartFor(lines, { ...config, sources: [{ id: 'c1-0', target: { value: '10 km' } }] }).error, /Ziel für „Lesen“.*10 km.*2 Tage/)
})

test('period comparison uses one tracker, distinct bars and four complete weeks including empty weeks', () => {
	const source = writeHabitSource({ title: 'Laufen', entries: {
		'2026-10-16': 7, '2026-10-11': 8, '2026-09-28': 4, '2026-09-14': 12,
		'2026-09-13': 100, '2026-10-19': 200,
	}, options: { valueType: 'number', unit: 'km' } })
	const config = { sources: [{ id: 'c1-0' }], periods: ['woche', 'vorwoche', 'wochenschnitt'] }
	const chart = chartFor([source], config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.value.n.toNumber()), [7, 8, 6])
	assert.equal(new Set(chart.items.map(item => item.id)).size, 3)
	assert.deepEqual(chart.items.map(item => item.label), ['Aktuelle Woche', 'Letzte Woche', 'Wochendurchschnitt (4 Wochen)'])
	assert.match(chart.items[2].basis, /4 abgeschlossenen Wochen.*Wochen ohne Einträge zählen mit/)
	assert.match(chart.items[0].period, /2026/)
	assert.equal(chart.total, '')
	assert.equal(chartFor([source], { ...config, periods: ['woche', 'vorwoche'] }).items.length, 2)
})

test('month comparison and previous-period selection use complete calendar boundaries', () => {
	const source = writeHabitSource({ title: 'Lesen', entries: { '2026-10-01': 1, '2026-10-16': 1, '2026-09-30': 1, '2026-08-31': 1 } })
	const config = { metric: 'monat', sources: [{ id: 'c1-0' }], periods: ['monat', 'vormonat'] }
	const chart = chartFor([source], config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.value.n.toNumber()), [2, 1])
	assert.deepEqual(chart.items.map(item => item.period), ['Oktober 2026', 'September 2026'])
	const previous = chartFor([source], { metric: 'vormonat', sources: [{ id: 'c1-0' }] })
	assert.equal(previous.subtitle, 'September 2026')
	assert.equal(previous.items[0].text, '1 Tag')
})

test('period dates handle year changes, leap months and calendar weeks across DST', async () => {
	const { chartPeriods } = await import('../src/services/chart-periods.js')
	let periods = chartPeriods(new Date(2027, 0, 1, 12))
	assert.equal(periods.woche.start, '2026-12-28')
	assert.equal(periods.woche.end, '2027-01-03')
	assert.match(periods.woche.label, /2026.*2027/)
	assert.equal(periods.vormonat.label, 'Dezember 2026')
	periods = chartPeriods(new Date(2028, 2, 1, 12))
	assert.equal(periods.vormonat.end, '2028-02-29')
	periods = chartPeriods(new Date(2026, 2, 29, 12))
	assert.equal(periods.woche.start, '2026-03-23')
	assert.equal(periods.woche.end, '2026-03-29')
	assert.equal(periods.wochenschnitt.start, '2026-02-23')
	assert.equal(periods.wochenschnitt.end, '2026-03-22')
})

test('charts reevaluate relative periods using the same clock as trackers', () => {
	const source = writeHabitSource({ title: 'Lesen', entries: { '2026-10-18': 1, '2026-10-19': 1 } })
	const container = area([source, chartSource({ ...emptyChart(), sources: [{ id: 'c1-0' }], periods: ['woche', 'vorwoche'] })])
	const before = calculate([container], {}, { now: new Date(2026, 9, 18, 12) })[0].rows[1].chart
	const after = calculate([container], {}, { now: new Date(2026, 9, 19, 12) })[0].rows[1].chart
	assert.deepEqual(before.items.map(item => item.value.n.toNumber()), [1, 0])
	assert.deepEqual(after.items.map(item => item.value.n.toNumber()), [1, 1])
	assert.notEqual(before.items[0].period, after.items[0].period)
})

test('undated trackers keep totals and cannot enter period comparisons', () => {
	const source = writeHabitSource({ title: 'Aufgaben', entries: [1, 0, 1], options: { mode: 'count', unit: 'Tage' } })
	const chart = chartFor([source], { selection: 'trackers' })
	assert.equal(chart.error, '')
	assert.equal(chart.items[0].value.n.toNumber(), 2)
	assert.equal(chart.subtitle, 'Gesamter Zeitraum')
	assert.deepEqual(chart.periodOptions.map(option => option.id), ['gesamt'])
	assert.ok(!chartTemplates(chart.area.chartSources).some(template => template.config.periods))
	assert.match(chartFor([source], { sources: [{ id: 'c1-0' }], periods: ['woche', 'vorwoche'] }).error, /datierten Einträgen/)
	const mixed = [source, 'tracker("Lesen")']
	assert.match(chartFor(mixed, { selection: 'trackers' }).error, /keine datierten Einträge/)
	assert.equal(chartFor(mixed, { selection: 'trackers', metric: 'gesamt' }).error, '')
})

test('period comparison configuration round trips and copies its stable tracker reference', () => {
	const config = { ...emptyChart(), sources: [{ id: 'c1-0' }], periods: ['woche', 'vorwoche', 'wochenschnitt'] }
	assert.deepEqual(readChartSource(chartSource(config)), config)
	for (const change of [{ mode: 'share' }, { mode: 'progress' }, { selection: 'trackers' }, { periods: ['woche', 'woche'] }, { periods: ['woche', 'vormonat'] }, { sources: [{ id: 'c1-0' }, { id: 'c1-1' }] }]) {
		assert.throws(() => chartSource({ ...config, ...change }))
	}
	const document = createDocument()
	document.containers[0].text = ['tracker("Lesen")', chartSource(config)].join('\n')
	document.containers[0].lineIds = ['c1-0', 'c1-1']
	const copy = cloneDocument(document)
	const copied = readChartSource(copy.containers[0].text.split('\n')[1])
	assert.equal(copied.sources[0].id, copy.containers[0].lineIds[0])
	assert.deepEqual(copied.periods, config.periods)
	assert.equal(calculate(copy.containers, {}, { now })[0].rows[1].chart.error, '')
})

test('headers omit generic hints and retain concrete periods plus share totals', () => {
	for (const config of [{ sources: [{ id: 'c1-0' }] }, { mode: 'progress', sources: [{ id: 'c1-0', target: { value: '20' } }] }, { mode: 'share', sources: [{ id: 'c1-0' }] }]) {
		const chart = chartFor(['10 €'], config)
		assert.equal(chart.subtitle, '')
		assert.equal(chart.periodOptions, undefined)
		assert.equal(chart.total, config.mode === 'share' ? '10,00 €' : '')
	}
	assert.equal(chartFor(['timer("Arbeit")'], { selection: 'timers' }).subtitle, '')
	const source = writeHabitSource({ title: 'Lesen', entries: { '2026-10-01': 1 } })
	const chart = chartFor([source], { selection: 'trackers', mode: 'share', metric: 'monat' })
	assert.equal(chart.subtitle, 'Oktober 2026')
	assert.equal(chart.total, '1 Tag')
	assert.deepEqual(chart.periodOptions.map(option => option.label), ['Aktuelle Woche', 'Aktueller Monat', 'Aktuelles Quartal', 'Aktuelles Jahr', 'Gesamter Zeitraum', 'Eigener Zeitraum', 'Kalenderzeitraum auswählen'])
})

test('custom date ranges include both endpoints and reject impossible or reversed dates', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2025-07-09': 100, '2025-07-10': 2, '2025-07-20': 3, '2025-07-21': 100 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), metric: 'eigen', range: { start: '2025-07-10', end: '2025-07-20' }, sources: [{ id: 'c1-0' }] }
	assert.deepEqual(readChartSource(chartSource(config)), config)
	const chart = chartFor([source], config)
	assert.equal(chart.error, '')
	assert.equal(chart.items[0].text, '5 km')
	assert.match(chart.subtitle, /10.*20.*2025/)
	assert.equal(chartFor([source], { ...config, mode: 'share' }).total, '5 km')
	assert.equal(chartFor([source], { ...config, range: { start: '2025-07-10', end: '2025-07-10' } }).items[0].text, '2 km')
	for (const range of [{ start: '2025-02-29', end: '2025-03-01' }, { start: '', end: '2025-07-20' }, { start: '2025-07-21', end: '2025-07-10' }]) assert.throws(() => chartSource({ ...config, range }))
})

test('year and quarter metrics select exact calendar boundaries', () => {
	const source = writeHabitSource({ title: 'Arbeit', entries: { '2024-12-31': 50, '2025-01-01': 2, '2025-12-31': 3, '2026-01-01': 4, '2026-09-30': 5, '2026-10-01': 6 }, options: { valueType: 'number', unit: 'h' } })
	for (const [metric, expected] of [['jahr', 15], ['vorjahr', 5], ['quartal', 6], ['vorquartal', 5], ['monat:2025-12-01', 3], ['quartal:2026-07-01', 5]]) {
		const chart = chartFor([source], { metric, sources: [{ id: 'c1-0' }] })
		assert.equal(chart.error, '', metric)
		assert.equal(chart.items[0].value.n.toNumber(), expected, metric)
	}
	assert.throws(() => chartSource({ ...emptyChart(), metric: 'quartal:2026-08-01' }))
})

test('history drives comparison availability while current year and custom range remain available', async () => {
	const { comparisonKinds, availableChartPeriods, defaultComparison } = await import('../src/services/chart-periods.js')
	const single = chartFor([writeHabitSource({ title: 'Neu', entries: { '2026-10-16': 1 } })], { selection: 'trackers' })
	const src = single.area.chartSources[0]
	assert.deepEqual(comparisonKinds(src), [])
	assert.ok(!chartTemplates([src]).some(template => template.config.periods && template.config.metric !== 'eigen'))
	assert.ok(chartTemplates([src]).some(template => template.config.metric === 'eigen'))
	const options = availableChartPeriods([src]).map(option => option.id)
	assert.ok(options.includes('jahr') && options.includes('eigen'))
	assert.ok(!options.includes('vorjahr') && !options.includes('vormonat') && !options.includes('vorwoche'))
	const data = chartFor([writeHabitSource({ title: 'Historie', entries: { '2026-01-01': 1, '2026-10-16': 1 } })], { selection: 'trackers' }).area.chartSources[0]
	assert.deepEqual(comparisonKinds(data), ['woche', 'monat', 'quartal'])
	assert.ok(defaultComparison(data, 'monat').includes('monat:2026-01-01'))
	const years = chartFor([writeHabitSource({ title: 'Historie', entries: { '2024-01-01': 1, '2026-10-16': 1 } })], { selection: 'trackers' }).area.chartSources[0]
	assert.ok(comparisonKinds(years).includes('jahr'))
	assert.ok(!availableChartPeriods([years]).some(option => option.id === 'vorjahr'))
})

test('chosen historical months and their average stay anchored to the comparison, not today', () => {
	const source = writeHabitSource({ title: 'Lesen', entries: { '2025-01-15': 6, '2025-03-02': 12, '2026-09-01': 1000 }, options: { valueType: 'number', unit: 'h' } })
	const config = { metric: 'monat', sources: [{ id: 'c1-0' }], periods: ['monat:2025-01-01', 'monat:2025-03-01', 'monatschnitt'] }
	const chart = chartFor([source], config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.value.n.toNumber()), [6, 12, 6])
	assert.equal(chart.items[2].label, 'Monatsdurchschnitt (3 Monate)')
	assert.match(chart.items[2].period, /2025/)
	assert.ok(!chart.notes.join(' ').includes('läuft noch'))
	assert.deepEqual(readChartSource(chartSource({ ...emptyChart(), ...config })).periods, config.periods)
})

test('quarter and year averages include internal gaps but never invent history before first entry', () => {
	const source = writeHabitSource({ title: 'Energie', entries: { '2024-01-02': 8, '2026-01-02': 4, '2026-07-03': 8, '2026-10-16': 9 }, options: { valueType: 'number', unit: 'kWh' } })
	const quarter = chartFor([source], { metric: 'quartal', sources: [{ id: 'c1-0' }], periods: ['quartal:2026-01-01', 'quartal:2026-07-01', 'quartalschnitt'] })
	assert.equal(quarter.error, '')
	assert.deepEqual(quarter.items.map(item => item.value.n.toNumber()), [4, 8, 3])
	assert.equal(quarter.items[2].label, 'Quartalsdurchschnitt (4 Quartale)')
})

test('year averages exclude the unfinished year and support sparse multi-year history', () => {
	const source = writeHabitSource({ title: 'Jahre', entries: { '2024-01-02': 8, '2026-10-16': 9 }, options: { valueType: 'number', unit: 'h' } })
	const chart = chartFor([source], { metric: 'jahr', sources: [{ id: 'c1-0' }], periods: ['jahr:2024-01-01', 'jahr:2026-01-01', 'jahrschnitt'] })
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.value.n.toNumber()), [8, 9, 4])
	assert.equal(chart.items[2].label, 'Jahresdurchschnitt (2 Jahre)')
	assert.match(chart.notes.join(' '), /läuft noch/)
})

test('zero numeric entries retain period availability, future entries do not create history', async () => {
	const { comparisonKinds } = await import('../src/services/chart-periods.js')
	const source = 'tracker("Werte"; {"2025-01-01":0,"2026-10-16":1,"2030-01-01":20}; {"valueType":"number"})' 
	const chart = chartFor([source], { selection: 'trackers' })
	assert.ok(comparisonKinds(chart.area.chartSources[0]).includes('jahr'))
	assert.deepEqual(chart.area.chartSources[0].calendar.dates, ['2025-01-01', '2026-10-16'])
	const duplicate = chartFor([source], { metric: 'monat', sources: [{ id: 'c1-0' }], periods: ['monat', 'monat:2026-10-01'] })
	assert.match(duplicate.error, /unterschiedliche Zeiträume/)
})

test('average captions stay compact without rounding the calculated quantity or duplicating dates', () => {
	const source = writeHabitSource({ title: 'Jahre', entries: { '2023-01-02': 4, '2024-01-02': 8, '2025-10-16': 40 }, options: { valueType: 'number', unit: 'km' } })
	const chart = chartFor([source], { metric: 'jahr', sources: [{ id: 'c1-0' }], periods: ['jahr:2023-01-01', 'jahr:2025-01-01', 'jahrschnitt'] })
	assert.equal(chart.items[0].period, '')
	assert.equal(chart.items[2].text, '≈ 17,33 km')
	assert.ok(chart.items[2].value.n.gt('17.333333333'))
	assert.match(chart.items[2].period, /2023.*2025/)
})


test('custom comparison includes both endpoints independently and reports unequal lengths', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2025-07-09': 100, '2025-07-10': 2, '2025-07-20': 3, '2025-07-21': 100, '2026-08-01': 7, '2026-08-05': 4 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), title: 'Urlaub', metric: 'eigen', periods: ['erster', 'zweiter'], ranges: [{ start: '2026-08-01', end: '2026-08-05' }, { start: '2025-07-10', end: '2025-07-20' }], sources: [{ id: 'c1-0' }] }
	assert.deepEqual(readChartSource(chartSource(config)), config)
	const chart = chartFor([source], config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.text), ['11 km', '5 km'])
	assert.deepEqual(chart.items.map(item => item.label), ['Erster Zeitraum', 'Zweiter Zeitraum'])
	assert.match(chart.items[0].period, /5 Tage/)
	assert.match(chart.items[1].period, /11 Tage/)
	assert.match(chart.notes.join(' '), /unterschiedlich lang/)
	const overlap = chartFor([source], { ...config, ranges: [{ start: '2025-07-10', end: '2025-07-10' }, config.ranges[1]] })
	assert.equal(overlap.error, '')
	assert.deepEqual(overlap.items.map(item => item.text), ['2 km', '5 km'])
	assert.match(overlap.items[0].period, /1 Tag$/)
	for (const change of [{ mode: 'share' }, { mode: 'progress' }, { selection: 'trackers' }, { periods: ['erster', 'zweiter', 'jahrschnitt'] }, { ranges: [config.ranges[0], config.ranges[0]] }, { ranges: [{ start: '2025-02-29', end: '2025-03-01' }, config.ranges[1]] }, { ranges: [{ start: '2025-08-01', end: '2025-07-01' }, config.ranges[1]] }, { sources: [{ id: 'c1-0' }, { id: 'c1-1' }] }]) assert.throws(() => chartSource({ ...config, ...change }))
	assert.match(chartFor(['10 km'], config).error, /datierten Einträgen/)
	const document = createDocument()
	document.containers[0].text = [source, chartSource(config)].join('\n')
	document.containers[0].lineIds = ['c1-0', 'c1-1']
	const copy = cloneDocument(parseDocument(serializeDocument(document)))
	const copied = readChartSource(copy.containers[0].text.split('\n')[1])
	assert.deepEqual(copied.ranges, config.ranges)
	assert.equal(copied.sources[0].id, copy.containers[0].lineIds[0])
	assert.deepEqual(calculate(copy.containers, {}, { now })[0].rows[1].chart.items.map(item => item.text), ['11 km', '5 km'])
})

test('custom comparison defaults preserve selected calendar pairs and clamp leap years', async () => {
	const { customComparisonRanges, chartRangeDays } = await import('../src/services/chart-periods.js')
	const src = chartFor([writeHabitSource({ title: 'Reisen', entries: { '2024-02-29': 1, '2025-07-01': 2 } })], { selection: 'trackers' }).area.chartSources[0]
	assert.deepEqual(customComparisonRanges(src, { metric: 'eigen', range: { start: '2024-02-29', end: '2024-03-02' } }), [{ start: '2024-02-29', end: '2024-03-02' }, { start: '2023-02-28', end: '2023-03-02' }])
	assert.deepEqual(customComparisonRanges(src, { metric: 'monat', periods: ['monat:2024-02-01', 'monat:2025-07-01', 'monatschnitt'] }), [{ start: '2024-02-01', end: '2024-02-29' }, { start: '2025-07-01', end: '2025-07-31' }])
	assert.equal(chartRangeDays({ start: '2026-03-28', end: '2026-03-30' }), 3)
	assert.equal(chartRangeDays({ start: '2026-10-24', end: '2026-10-26' }), 3)
})

test('period menus group concise options without losing retained or custom selections', async () => {
	const { availableChartPeriods, groupedChartPeriods } = await import('../src/services/chart-periods.js')
	const src = chartFor([writeHabitSource({ title: 'Reisen', entries: { '2025-01-01': 1, '2026-09-01': 2, '2026-10-16': 1 } })], { selection: 'trackers' }).area.chartSources[0]
	const groups = groupedChartPeriods(availableChartPeriods([src], 'monat:2024-06-01'))
	assert.deepEqual(groups.map(group => group.label), ['Aktuell', 'Vergangen', 'Gezielt auswählen'])
	assert.deepEqual(groups[0].options.map(option => option.id), ['woche', 'monat', 'quartal', 'jahr'])
	assert.ok(groups[1].options.some(option => option.id === 'vorjahr'))
	assert.ok(groups[2].options.some(option => option.id === 'monat:2024-06-01'))
	const sparse = groupedChartPeriods(availableChartPeriods([]))
	assert.deepEqual(sparse.map(group => group.label), ['Gezielt auswählen'])
	assert.deepEqual(groupedChartPeriods([{ id: 'monat' }, { id: 'jahr' }, { id: 'eigen' }, { id: 'auswahl' }], true).map(group => group.options.map(option => option.id)), [['monat', 'jahr'], ['eigen', 'auswahl']])
})

test('custom range names round trip as literal text with independent optional fallbacks', () => {
	const source = writeHabitSource({ title: 'Reisen', entries: { '2025-07-10': 2, '2026-08-01': 7 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), metric: 'eigen', periods: ['erster', 'zweiter'], ranges: [{ start: '2026-08-01', end: '2026-08-05', label: 'Urlaub 2026' }, { start: '2025-07-10', end: '2025-07-20', label: 'Urlaub 2025' }], sources: [{ id: 'c1-0' }] }
	assert.deepEqual(readChartSource(chartSource(config)), config)
	const chart = chartFor([source], config)
	assert.deepEqual(chart.items.map(item => item.label), ['Urlaub 2026', 'Urlaub 2025'])
	assert.deepEqual(chart.items.map(item => item.text), ['7 km', '2 km'])
	assert.match(chart.items[0].period, /2026.*5 Tage/)
	const literal = 'Urlaub <b> & "id":"literal" @{ignore}'
	const changed = { ...config, ranges: [{ ...config.ranges[0], label: `  ${literal}  ` }, { ...config.ranges[1], label: '   ' }] }
	const saved = readChartSource(chartSource(changed))
	assert.equal(saved.ranges[0].label, literal)
	assert.equal(saved.ranges[1].label, undefined)
	assert.deepEqual(referenceOccurrences(chartSource(changed)).map(ref => ref.id), ['c1-0'])
	assert.deepEqual(chartFor([source], changed).items.map(item => item.label), [literal, 'Zweiter Zeitraum'])
	for (const label of [null, 42, 'a'.repeat(81), 'line\nbreak']) assert.throws(() => chartSource({ ...config, ranges: [{ ...config.ranges[0], label }, config.ranges[1]] }))
	const document = createDocument()
	document.containers[0].text = [source, chartSource(config)].join('\n')
	document.containers[0].lineIds = ['c1-0', 'c1-1']
	const copy = cloneDocument(parseDocument(serializeDocument(document)))
	assert.deepEqual(calculate(copy.containers, {}, { now })[0].rows[1].chart.items.map(item => item.label), ['Urlaub 2026', 'Urlaub 2025'])
})

test('custom daily averages divide by inclusive calendar days and scale bars using unrounded values', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2025-07-10': 2, '2025-07-20': 3, '2026-08-01': 7, '2026-08-05': 4 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), metric: 'eigen', aggregation: 'daily', periods: ['erster', 'zweiter'], ranges: [{ start: '2026-08-01', end: '2026-08-05', label: 'Urlaub 2026' }, { start: '2025-07-10', end: '2025-07-20', label: 'Urlaub 2025' }], sources: [{ id: 'c1-0' }] }
	assert.deepEqual(readChartSource(chartSource(config)), config)
	const chart = chartFor([source], config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.text), ['2,2 km pro Tag', '≈ 0,455 km pro Tag'])
	assert.deepEqual(chart.items.map(item => item.label), ['Urlaub 2026', 'Urlaub 2025'])
	assert.equal(chart.items[0].value.n.toString(), '2.2')
	assert.ok(chart.items[1].value.n.gt('0.4545454545'))
	assert.ok(Math.abs(chart.items[1].width - (5 / 11) / (11 / 5) * 100) < 1e-10)
	assert.match(chart.items[1].period, /11 Tage/)
	assert.match(chart.notes.join(' '), /Tage ohne Eintrag/)
	assert.ok(!chart.notes.join(' ').includes('unterschiedlich lang'))
	for (const aggregation of [undefined, 'total']) assert.deepEqual(chartFor([source], { ...config, aggregation }).items.map(item => item.text), ['11 km', '5 km'])
	for (const aggregation of ['weekly', null, true]) assert.throws(() => chartSource({ ...config, aggregation }))
	const document = createDocument()
	document.containers[0].text = [source, chartSource(config)].join('\n')
	document.containers[0].lineIds = ['c1-0', 'c1-1']
	const copy = cloneDocument(parseDocument(serializeDocument(document)))
	assert.equal(readChartSource(copy.containers[0].text.split('\n')[1]).aggregation, 'daily')
	assert.deepEqual(calculate(copy.containers, {}, { now })[0].rows[1].chart.items.map(item => item.text), chart.items.map(item => item.text))
})

test('daily averages handle one day, empty ranges, leap days, DST and negative totals', () => {
	const source = writeHabitSource({ title: 'Werte', entries: { '2024-02-29': 9, '2026-03-29': -6, '2026-08-01': 7 }, options: { valueType: 'number', unit: 'km' } })
	const base = { metric: 'eigen', aggregation: 'daily', periods: ['erster', 'zweiter'], sources: [{ id: 'c1-0' }] }
	const single = chartFor([source], { ...base, ranges: [{ start: '2026-08-01', end: '2026-08-01' }, { start: '2026-09-01', end: '2026-09-03' }] })
	assert.deepEqual(single.items.map(item => item.text), ['7 km pro Tag', '0 km pro Tag'])
	const boundaries = chartFor([source], { ...base, ranges: [{ start: '2024-02-28', end: '2024-03-01' }, { start: '2026-03-28', end: '2026-03-30' }] })
	assert.deepEqual(boundaries.items.map(item => item.text), ['3 km pro Tag', '-2 km pro Tag'])
	assert.ok(boundaries.items.every(item => item.period.endsWith('3 Tage')))
	assert.equal(boundaries.zero, 40)
	const days = chartFor([writeHabitSource({ title: 'Lesen', entries: { '2026-08-01': true } })], { ...base, ranges: [{ start: '2026-08-01', end: '2026-08-02' }, { start: '2026-09-01', end: '2026-09-01' }] })
	assert.deepEqual(days.items.map(item => item.value.n.toNumber()), [0.5, 0])
})

test('calendar daily comparisons use exact week, month, quarter and year lengths with weighted baselines', () => {
	const cases = [
		{ metric: 'woche', entries: { '2024-03-25': 14, '2024-04-01': 21 }, periods: ['woche:2024-03-25', 'woche:2024-04-01', 'wochenschnitt'], divisors: [7, 7, 14], values: [2, 3, 2.5] },
		{ metric: 'monat', entries: { '2024-01-01': 31, '2024-02-29': 58 }, periods: ['monat:2024-01-01', 'monat:2024-02-01', 'monatschnitt'], divisors: [31, 29, 60], values: [1, 2, 89 / 60] },
		{ metric: 'quartal', entries: { '2023-01-01': 90, '2023-04-01': 182 }, periods: ['quartal:2023-01-01', 'quartal:2023-04-01', 'quartalschnitt'], divisors: [90, 91, 181], values: [1, 2, 272 / 181] },
		{ metric: 'jahr', entries: { '2024-02-29': 366, '2025-01-01': 730 }, periods: ['jahr:2024-01-01', 'jahr:2025-01-01', 'jahrschnitt'], divisors: [366, 365, 731], values: [1, 2, 1096 / 731] },
	]
	for (const item of cases) {
		const source = writeHabitSource({ title: 'Kalender', entries: item.entries, options: { valueType: 'number', unit: 'km' } })
		const config = { ...emptyChart(), metric: item.metric, periods: item.periods, aggregation: 'daily', sources: [{ id: 'c1-0' }] }
		assert.deepEqual(readChartSource(chartSource(config)), config)
		const chart = chartFor([source], config)
		assert.equal(chart.error, '', item.metric)
		for (const [index, bar] of chart.items.entries()) {
			assert.ok(Math.abs(bar.value.n.toNumber() - item.values[index]) < 1e-12, `${item.metric}: value ${index}`)
			assert.ok(bar.text.endsWith('km pro Tag'))
			assert.ok(bar.period.endsWith(`${item.divisors[index]} Tage`))
		}
		assert.match(chart.items[2].label, /^Tagesdurchschnitt \(2 /)
		assert.match(chart.items[2].basis, /^Tagesdurchschnitt aus 2 abgeschlossenen/)
		const total = chartFor([source], { ...config, aggregation: 'total' })
		assert.deepEqual(total.items.slice(0, 2).map(bar => bar.value.n.toNumber()), Object.values(item.entries))
		assert.ok(total.items.every(bar => !bar.text.includes('pro Tag')))
		assert.ok(!total.items[2].label.startsWith('Tagesdurchschnitt'))
	}
})

test('calendar daily baselines include empty intervening days and exclude unfinished periods', () => {
	const source = writeHabitSource({ title: 'Lesen', entries: { '2026-08-01': 31, '2026-10-01': 62 }, options: { valueType: 'number', unit: 'h' } })
	const config = { ...emptyChart(), metric: 'monat', periods: ['monat', 'monat:2026-08-01', 'monatschnitt'], aggregation: 'daily', sources: [{ id: 'c1-0' }] }
	const chart = chartFor([source], config)
	assert.deepEqual(chart.items.slice(0, 2).map(bar => bar.text), ['≈ 3,65 h pro Tag', '1 h pro Tag'])
	assert.ok(Math.abs(chart.items[2].value.n.toNumber() - 31 / 61) < 1e-12)
	assert.match(chart.items[2].period, /61 Tage$/)
	assert.match(chart.notes.join(' '), /läuft noch bis .*2026/)
	assert.match(chart.items[2].basis, /Tagesdurchschnitt aus 2 abgeschlossenen Monaten/)
	const document = createDocument()
	document.containers[0].text = [source, chartSource(config)].join('\n')
	document.containers[0].lineIds = ['c1-0', 'c1-1']
	const copy = cloneDocument(parseDocument(serializeDocument(document)))
	assert.equal(readChartSource(copy.containers[0].text.split('\n')[1]).aggregation, 'daily')
	assert.deepEqual(calculate(copy.containers, {}, { now })[0].rows[1].chart.items.map(bar => bar.text), chart.items.map(bar => bar.text))
	const unavailable = chartFor([writeHabitSource({ title: 'Neu', entries: { '2026-10-01': 31 } })], config)
	assert.equal(unavailable.items.length, 2)
	assert.match(unavailable.notes.join(' '), /keinen abgeschlossenen Zeitraum/)
})

test('ongoing calendar daily averages cap entries and day counts at the tracker clock', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2025-10-01': 31, '2026-10-12': 12, '2026-10-17': 22, '2026-10-18': 600, '2026-10-31': 1000 }, options: { valueType: 'number', unit: 'km' } })
	for (const [metric, prior, days] of [['woche', 'vorwoche', 6], ['monat', 'vormonat', 17], ['quartal', 'vorquartal', 17], ['jahr', 'vorjahr', 290]]) {
		const config = { ...emptyChart(), metric, aggregation: 'daily', periods: [metric, prior], sources: [{ id: 'c1-0' }] }
		const chart = chartFor([source], config)
		assert.equal(chart.error, '', metric)
		assert.ok(Math.abs(chart.items[0].value.n.toNumber() - 34 / days) < 1e-12, metric)
		assert.match(chart.items[0].period, /^Berechnet: .*17.*Okt.*2026/)
		assert.ok(chart.items[0].period.endsWith(`${days} Tage`))
		assert.ok(chart.notes.some(note => note.startsWith(`${{ woche: 'Die aktuelle Woche', monat: 'Der aktuelle Monat', quartal: 'Das aktuelle Quartal', jahr: 'Das aktuelle Jahr' }[metric]} läuft noch bis `)))
		assert.equal(chartFor([source], { ...config, aggregation: 'total' }).items[0].value.n.toNumber(), metric === 'woche' ? 634 : 1634)
		const nextDay = calculate([area([source, chartSource(config)])], {}, { now: new Date('2026-10-18T12:00:00Z') })[0].rows[1].chart
		assert.ok(Math.abs(nextDay.items[0].value.n.toNumber() - 634 / (days + 1)) < 1e-12, `${metric}: next day`)
		assert.match(nextDay.items[0].period, /18.*Okt.*2026/)
	}
})

test('custom daily cutoffs preserve chosen names and dates and explain future-only periods', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2025-07-10': 2, '2026-10-16': 6, '2026-10-17': 10, '2026-10-18': 1000 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), metric: 'eigen', aggregation: 'daily', periods: ['erster', 'zweiter'], ranges: [{ start: '2026-10-16', end: '2026-10-31', label: 'Urlaub 2026' }, { start: '2025-07-10', end: '2025-07-11', label: 'Urlaub 2025' }], sources: [{ id: 'c1-0' }] }
	const original = chartSource(config), chart = chartFor([source], config)
	assert.deepEqual(chart.items.map(item => item.text), ['8 km pro Tag', '1 km pro Tag'])
	assert.deepEqual(chart.items.map(item => item.label), ['Urlaub 2026', 'Urlaub 2025'])
	assert.match(chart.items[0].period, /^Berechnet: .*16.*17.*Okt.*2026.*2 Tage$/)
	assert.ok(!chart.items[1].period.includes('Berechnet:'))
	assert.equal(chartSource(config), original)
	assert.equal(readChartSource(original).ranges[0].end, '2026-10-31')
	const today = chartFor([source], { ...config, ranges: [{ ...config.ranges[0], start: '2026-10-17' }, config.ranges[1]] })
	assert.equal(today.items[0].text, '10 km pro Tag')
	assert.match(today.items[0].period, /1 Tag$/)
	const future = chartFor([source], { ...config, ranges: [{ ...config.ranges[0], start: '2026-10-18' }, config.ranges[1]] })
	assert.match(future.error, /Urlaub 2026.*beginnt erst am 18.*Okt.*2026/)
	assert.match(future.error, /Tagesdurchschnitt ist erst ab diesem Tag verfügbar/)
})

test('daily cutoffs count the first day, leap day and DST calendar days inclusively', async () => {
	const { dailyChartRange } = await import('../src/services/chart-periods.js')
	for (const [start, end, today, count] of [['2026-10-01', '2026-10-31', '2026-10-01', 1], ['2024-02-01', '2024-03-31', '2024-02-29', 29], ['2026-03-28', '2026-04-02', '2026-03-30', 3], ['2026-10-24', '2026-10-31', '2026-10-26', 3]]) {
		assert.deepEqual(dailyChartRange({ start, end }, today), { start, end: today, count })
	}
	assert.equal(dailyChartRange({ start: '2026-10-18', end: '2026-10-31' }, '2026-10-17'), null)
	assert.deepEqual(dailyChartRange({ start: '2026-09-01', end: '2026-09-30' }, '2026-10-17'), { start: '2026-09-01', end: '2026-09-30', count: 30 })
})

test('matching sections compare current and previous totals and baseline slices without later entries', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2026-07-01': 10, '2026-07-18': 100, '2026-08-01': 20, '2026-08-18': 100, '2026-09-01': 30, '2026-09-18': 100, '2026-10-01': 40, '2026-10-17': 5, '2026-10-18': 1000 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), metric: 'monat', periods: ['monat', 'vormonat', 'monatschnitt'], sameSection: true, sources: [{ id: 'c1-0' }] }
	const serialized = chartSource(config), chart = chartFor([source], config)
	assert.deepEqual(readChartSource(serialized), config)
	assert.equal(chart.error, '')
	assert.deepEqual(chart.items.map(item => item.value.n.toNumber()), [45, 30, 20])
	assert.match(chart.items[0].period, /Berechnet: 1.*17.*Okt.*17 Tage$/)
	assert.match(chart.items[1].period, /Berechnet: 1.*17.*Sept.*17 Tage$/)
	assert.match(chart.items[2].period, /Juli.*Aug.*Sept.*51 Tage$/)
	assert.match(chart.notes.join(' '), /jeweils die ersten 17 Tage/)
	assert.equal(chartSource(config), serialized)
	const full = chartFor([source], { ...config, sameSection: false })
	assert.deepEqual(full.items.map(item => item.value.n.toNumber()), [1045, 130, 120])
	const reversed = chartFor([source], { ...config, periods: ['vormonat', 'monat', 'monatschnitt'] })
	assert.deepEqual(reversed.items.map(item => item.value.n.toNumber()), [30, 45, 20])
	const daily = chartFor([source], { ...config, aggregation: 'daily' })
	for (const [index, expected] of [45 / 17, 30 / 17, 60 / 51].entries()) assert.ok(Math.abs(daily.items[index].value.n.toNumber() - expected) < 1e-12)
	assert.match(daily.items[2].basis, /Tagesdurchschnitt aus 3 abgeschlossenen Monaten/)
	const document = createDocument()
	document.containers[0].text = [source, serialized].join('\n')
	document.containers[0].lineIds = ['c1-0', 'c1-1']
	const copy = cloneDocument(parseDocument(serializeDocument(document)))
	assert.equal(readChartSource(copy.containers[0].text.split('\n')[1]).sameSection, true)
	assert.deepEqual(calculate(copy.containers, {}, { now })[0].rows[1].chart.items.map(item => item.text), chart.items.map(item => item.text))
	for (const sameSection of ['true', 1, null]) assert.throws(() => chartSource({ ...config, sameSection }))
})

test('matching sections use calendar-day offsets for weeks, quarters and leap years and cap short months', async () => {
	const { matchingSectionDays, matchingChartSection, chartPeriods, trackerChartMetrics } = await import('../src/services/chart-periods.js')
	const { readHabitSource } = await import('../src/services/habit-rows.js')
	const spec = readHabitSource('tracker("Strecke")')
	const cases = [
		{ date: '2026-10-17', metric: 'woche', previous: 'vorwoche', days: 6, ends: ['2026-10-17', '2026-10-10'] },
		{ date: '2026-10-17', metric: 'quartal', previous: 'vorquartal', days: 17, ends: ['2026-10-17', '2026-07-17'] },
		{ date: '2024-03-01', metric: 'jahr', previous: 'vorjahr', days: 61, ends: ['2024-03-01', '2023-03-02'] },
		{ date: '2026-03-31', metric: 'monat', previous: 'vormonat', days: 28, ends: ['2026-03-28', '2026-02-28'] },
		{ date: '2026-03-30', metric: 'woche', previous: 'vorwoche', days: 1, ends: ['2026-03-30', '2026-03-23'] },
	]
	for (const item of cases) {
		const today = new Date(`${item.date}T12:00:00Z`), periods = chartPeriods(today)
		const source = trackerChartMetrics(spec, { value: 0 }, periods, today)
		const days = matchingSectionDays(source, item.metric, [item.metric, item.previous])
		assert.equal(days, item.days)
		assert.deepEqual([item.metric, item.previous].map(key => matchingChartSection(periods[key], days, item.metric).end), item.ends)
	}
})

test('matching sections advance with today and stay inactive for historical or custom pairs', () => {
	const source = writeHabitSource({ title: 'Werte', entries: { '2026-08-18': 8, '2026-09-17': 3, '2026-09-18': 4, '2026-10-17': 10, '2026-10-18': 20 }, options: { valueType: 'number' } })
	const config = { ...emptyChart(), metric: 'monat', periods: ['monat', 'vormonat'], sameSection: true, sources: [{ id: 'c1-0' }] }
	assert.deepEqual(chartFor([source], config).items.map(item => item.value.n.toNumber()), [10, 3])
	const nextDay = calculate([area([source, chartSource(config)])], {}, { now: new Date('2026-10-18T12:00:00Z') })[0].rows[1].chart
	assert.deepEqual(nextDay.items.map(item => item.value.n.toNumber()), [30, 7])
	const historical = chartFor([source], { ...config, periods: ['monat:2026-08-01', 'monat:2026-09-01'] })
	assert.deepEqual(historical.items.map(item => item.value.n.toNumber()), [8, 7])
	assert.match(historical.notes.join(' '), /vollständigen Zeiträume/)
	const custom = { ...config, metric: 'eigen', periods: ['erster', 'zweiter'], ranges: [{ start: '2026-09-01', end: '2026-09-30' }, { start: '2026-10-01', end: '2026-10-31' }] }
	assert.equal(readChartSource(chartSource(custom)).sameSection, undefined)
	assert.deepEqual(chartFor([source], custom).items.map(item => item.value.n.toNumber()), [7, 30])
})

test('matching baselines cap each shorter period and use the included days for daily weighting', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2026-01-01': 29, '2026-01-30': 100, '2026-02-01': 56, '2026-03-01': 58, '2026-03-29': 1, '2026-03-30': 100 }, options: { valueType: 'number', unit: 'km' } })
	const config = { ...emptyChart(), metric: 'monat', periods: ['monat', 'monat:2026-01-01', 'monatschnitt'], sameSection: true, sources: [{ id: 'c1-0' }] }
	const at = new Date('2026-03-29T12:00:00Z')
	const evaluate = aggregation => calculate([area([source, chartSource({ ...config, aggregation })])], {}, { now: at })[0].rows[1].chart
	const total = evaluate('total')
	assert.deepEqual(total.items.map(item => item.value.n.toNumber()), [59, 29, 42.5])
	assert.match(total.items[2].period, /1.*29.*Jan.*1.*28.*Feb.*57 Tage$/)
	const daily = evaluate('daily')
	assert.ok(Math.abs(daily.items[2].value.n.toNumber() - 85 / 57) < 1e-12)
	assert.match(daily.items[2].basis, /Tagesdurchschnitt aus 2 abgeschlossenen Monaten/)
})

test('period changes compare first against second using matched values and ignore baseline bars', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2026-08-01': 1000, '2026-09-01': 51, '2026-09-18': 500, '2026-10-01': 34, '2026-10-18': 800 }, options: { valueType: 'number', unit: 'km' } })
	const config = { metric: 'monat', periods: ['monat', 'vormonat', 'monatschnitt'], sameSection: true, sources: [{ id: 'c1-0' }] }
	const chart = chartFor([source], config)
	assert.deepEqual(chart.infoSources.map(({ type, label, location }) => ({ type, label, location })), [{ type: 'tracker', label: 'Strecke', location: 'Zeile 1' }])
	assert.equal(chart.change.text, '17 km weniger (−33 %)')
	assert.equal(chart.change.direction, 'down')
	assert.match(chart.change.explanation[0], /„Aktueller Monat“: 34 km.*„Letzter Monat“: 51 km/)
	assert.match(chart.change.explanation[1], /Abnahme um 17 km.*51 km.*„Letzter Monat“.*−33 %.*geteilt.*100/)
	assert.equal(chartFor([source], { ...config, periods: config.periods.slice(0, 2) }).change.text, chart.change.text)
	assert.equal(chartFor([source], { ...config, periods: ['vormonat', 'monat'] }).change.text, '17 km mehr (+50 %)')
	assert.equal(chartFor([source], { ...config, aggregation: 'daily' }).change.text, '1 km pro Tag weniger (−33 %)')
	assert.equal(chartFor([source], { ...config, sameSection: false }).change.text, '283 km mehr (+51 %)')
	assert.equal(chartFor([source], { ...config, sources: [{ id: 'missing' }] }).change, undefined)
	assert.equal(chartFor(['34 km', '51 km'], { sources: [{ id: 'c1-0' }, { id: 'c1-1' }] }).change, undefined)
})

test('swapping calendar periods recalculates changes while preserving matching sections and baselines', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2026-09-01': 51, '2026-09-18': 500, '2026-10-01': 34, '2026-10-18': 800 }, options: { valueType: 'number', unit: 'km' } })
	for (const aggregation of ['total', 'daily']) {
		const config = { ...emptyChart(), metric: 'monat', periods: ['monat', 'monat:2026-09-01', 'monatschnitt'], aggregation, sameSection: true, sources: [{ id: 'c1-0' }] }
		const original = chartSource(config), before = chartFor([source], config)
		const swapped = swapChartPeriods(config), after = chartFor([source], swapped)
		assert.equal(after.error, '')
		assert.deepEqual(after.items.map(item => item.text), [before.items[1].text, before.items[0].text, before.items[2].text])
		assert.deepEqual(after.items.map(item => item.period), [before.items[1].period, before.items[0].period, before.items[2].period])
		assert.equal(after.change.text, aggregation === 'daily' ? '1 km pro Tag mehr (+50 %)' : '17 km mehr (+50 %)')
		assert.equal(after.change.direction, 'up')
		assert.match(after.change.explanation[0], aggregation === 'daily' ? /3 km pro Tag.*2 km pro Tag/ : /51 km.*34 km/)
		assert.match(after.change.explanation[1], /Zunahme.*Aktueller Monat.*\+50 %/)
		assert.equal(swapped.sameSection, true)
		assert.equal(swapped.periods[2], 'monatschnitt')
		assert.equal(chartSource(config), original)
		assert.equal(chartSource(swapChartPeriods(readChartSource(chartSource(swapped)))), original)
	}
})

test('swapping custom periods keeps names with dates and uses the new daily or total reference', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2026-08-01': 20, '2025-07-01': 10 }, options: { valueType: 'number', unit: 'km' } })
	for (const aggregation of ['total', 'daily']) {
		const config = { ...emptyChart(), metric: 'eigen', periods: ['erster', 'zweiter'], aggregation, ranges: [{ start: '2026-08-01', end: '2026-08-10', label: 'Urlaub 2026' }, { start: '2025-07-01', end: '2025-07-02', label: 'Urlaub 2025' }], sources: [{ id: 'c1-0' }] }
		const original = chartSource(config), swapped = swapChartPeriods(config)
		const saved = readChartSource(chartSource(swapped)), chart = chartFor([source], saved)
		assert.deepEqual(saved.ranges, [config.ranges[1], config.ranges[0]])
		assert.deepEqual(saved.periods, ['erster', 'zweiter'])
		assert.equal(chart.change.text, aggregation === 'daily' ? '3 km pro Tag mehr (+150 %)' : '10 km weniger (−50 %)')
		assert.equal(chart.change.context, '„Urlaub 2025“ gegenüber „Urlaub 2026“')
		assert.match(chart.change.explanation[0], aggregation === 'daily' ? /Urlaub 2025.*5 km pro Tag.*Urlaub 2026.*2 km pro Tag/ : /Urlaub 2025.*10 km.*Urlaub 2026.*20 km/)
		assert.equal(chartSource(config), original)
		assert.equal(chartSource(swapChartPeriods(saved)), original)
	}
})

test('unnamed custom change tooltips follow displayed order and the swapped reference', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2026-08-01': 20, '2025-07-01': 10 }, options: { valueType: 'number', unit: 'km' } })
	for (const aggregation of ['total', 'daily']) {
		for (const label of [undefined, '', '   ']) {
			const config = { ...emptyChart(), metric: 'eigen', periods: ['erster', 'zweiter'], aggregation, sources: [{ id: 'c1-0' }], ranges: [
				{ start: '2026-08-01', end: '2026-08-10', ...(label === undefined ? {} : { label }) },
				{ start: '2025-07-01', end: '2025-07-02', ...(label === undefined ? {} : { label }) },
			] }
			const before = chartFor([source], config)
			const swapped = readChartSource(chartSource(swapChartPeriods(config)))
			const after = chartFor([source], swapped)
			for (const chart of [before, after]) {
				assert.equal(chart.error, '')
				assert.deepEqual(chart.items.map(item => item.label), ['Erster Zeitraum', 'Zweiter Zeitraum'])
				assert.equal(chart.change.context, '„Erster Zeitraum“ gegenüber „Zweiter Zeitraum“')
			}
			assert.deepEqual(after.items.map(item => item.text), before.items.map(item => item.text).reverse())
			assert.equal(before.change.text, aggregation === 'daily' ? '3 km pro Tag weniger (−60 %)' : '10 km mehr (+100 %)')
			assert.equal(after.change.text, aggregation === 'daily' ? '3 km pro Tag mehr (+150 %)' : '10 km weniger (−50 %)')
			assert.deepEqual(chartFor([source], swapChartPeriods(swapped)).change, before.change)
		}
	}
})

test('custom period changes use exact daily values and retain meaningful small differences', () => {
	const source = writeHabitSource({ title: 'Urlaub', entries: { '2026-08-01': 38, '2025-07-01': 17 }, options: { valueType: 'number', unit: 'km' } })
	const config = { metric: 'eigen', periods: ['erster', 'zweiter'], ranges: [{ start: '2026-08-01', end: '2026-08-31', label: 'Urlaub 2026' }, { start: '2025-07-01', end: '2025-07-14', label: 'Urlaub 2025' }], sources: [{ id: 'c1-0' }] }
	const total = chartFor([source], config)
	assert.equal(total.change.text, '21 km mehr (+124 %)')
	assert.equal(total.change.context, '„Urlaub 2026“ gegenüber „Urlaub 2025“')
	const daily = chartFor([source], { ...config, aggregation: 'daily' })
	assert.deepEqual(daily.items.map(item => item.text), ['≈ 1,23 km pro Tag', '≈ 1,21 km pro Tag'])
	assert.equal(daily.change.text, '≈ 0,0115 km pro Tag mehr (unter 1 %)')
	const identicalNames = chartFor([source], { ...config, ranges: config.ranges.map(range => ({ ...range, label: 'Urlaub' })) })
	assert.match(identicalNames.change.context, /Urlaub.*2026.*gegenüber.*Urlaub.*2025/)
	assert.ok(!identicalNames.change.context.includes('Erster'))
	const original = chartSource({ ...emptyChart(), ...config })
	assert.ok(!Object.hasOwn(readChartSource(original), 'change'))
})

test('period changes handle equal values, zero references and negative values without misleading percentages', () => {
	const config = { metric: 'monat', periods: ['monat', 'vormonat'], sources: [{ id: 'c1-0' }] }
	const cases = [[5, 5, 'Keine Veränderung', ''], [0, 0, 'Keine Veränderung', ''], [5, 0, '5 km mehr', 'Wert 0'], [0, 5, '5 km weniger (−100 %)', ''], [-5, 10, '15 km weniger (−150 %)', ''], [-10, -5, '5 km weniger', 'negativen Ausgangswert'], [0, -5, '5 km mehr', 'negativen Ausgangswert']]
	for (const [first, second, text, explanation] of cases) {
		const source = writeHabitSource({ title: 'Bilanz', entries: { '2026-10-01': first, '2026-09-01': second }, options: { valueType: 'number', unit: 'km' } })
		const chart = chartFor([source], config)
		assert.equal(chart.error, '')
		assert.equal(chart.change.text, text)
		assert.equal(chart.change.direction, first === second ? 'equal' : first > second ? 'up' : 'down')
		assert.ok(explanation ? chart.change.note.includes(explanation) : chart.change.note === '')
		if (explanation) assert.match(chart.change.note, /Letzter Monat/)
	}
})


test('chart evaluation hints stay concise and retain actual period ends for matching slices', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2026-09-01': 20, '2026-10-01': 30 }, options: { valueType: 'number', unit: 'km' } })
	const config = { metric: 'monat', periods: ['monat', 'vormonat', 'monatschnitt'], sameSection: true, sources: [{ id: 'c1-0' }] }
	for (const aggregation of ['total', 'daily']) {
		const chart = chartFor([source], { ...config, aggregation })
		assert.match(chart.items[0].period, /17.*Okt/)
		assert.match(chart.notes.join(' '), /Der aktuelle Monat läuft noch bis 31.*Okt.*2026/)
		assert.ok(!chart.notes.join(' ').includes('berechnet bis'))
		assert.ok(!chart.items[2].basis.includes('geteilt'))
		assert.ok(!chart.items[2].basis.includes('2026'))
		assert.equal(chart.notes.filter(note => note.includes('Tage ohne Eintrag')).length, aggregation === 'daily' ? 1 : 0)
		const swapped = chartFor([source], { ...config, aggregation, periods: ['vormonat', 'monat', 'monatschnitt'] })
		assert.deepEqual(swapped.notes, chart.notes)
	}
	const historical = chartFor([source], { ...config, sameSection: false, periods: ['monat:2026-08-01', 'vormonat'] })
	assert.deepEqual(historical.notes, [])
	const simple = chartFor(['20 km'], { sources: [{ id: 'c1-0' }] })
	assert.equal(simple.infoSources.length, 1)
	assert.ok(!simple.notes?.length)
	assert.ok(simple.items.every(item => !item.basis))
})

test('overlapping ongoing custom ranges identify their own end dates', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2026-10-16': 3 }, options: { valueType: 'number', unit: 'km' } })
	const chart = chartFor([source], { metric: 'eigen', periods: ['erster', 'zweiter'], aggregation: 'daily', sources: [{ id: 'c1-0' }], ranges: [
		{ start: '2026-10-01', end: '2026-10-20', label: 'Urlaub' },
		{ start: '2026-10-10', end: '2026-10-31', label: 'Projekt' },
	] })
	assert.equal(chart.error, '')
	assert.match(chart.notes.join(' '), /„Urlaub“ läuft noch bis 20.*Okt.*2026/)
	assert.match(chart.notes.join(' '), /„Projekt“ läuft noch bis 31.*Okt.*2026/)
	assert.equal(chart.notes.length, 3)
	const single = chartFor([source], { metric: 'eigen', periods: ['erster', 'zweiter'], sources: [{ id: 'c1-0' }], ranges: [
		{ start: '2026-10-01', end: '2026-10-20', label: 'Urlaub 2026' },
		{ start: '2025-10-01', end: '2025-10-20', label: 'Urlaub 2025' },
	] })
	assert.equal(single.error, '')
	assert.equal(single.notes.length, 1)
	assert.match(single.notes[0], /^„Urlaub 2026“ läuft noch bis 20.*Okt.*2026/)
})

test('unnamed ongoing custom periods follow their displayed position after swapping', () => {
	const source = writeHabitSource({ title: 'Strecke', entries: { '2025-10-16': 2, '2026-10-16': 3 }, options: { valueType: 'number', unit: 'km' } })
	for (const aggregation of ['total', 'daily']) {
		for (const label of [undefined, '', '   ', 'Urlaub 2026']) {
			const config = { ...emptyChart(), metric: 'eigen', periods: ['erster', 'zweiter'], aggregation, sources: [{ id: 'c1-0' }], ranges: [
				{ start: '2026-10-01', end: '2026-10-20', ...(label === undefined ? {} : { label }) },
				{ start: '2025-10-01', end: '2025-10-20' },
			] }
			const swapped = swapChartPeriods(config)
			const before = chartFor([source], config), after = chartFor([source], readChartSource(chartSource(swapped)))
			assert.equal(before.error, '')
			assert.equal(after.error, '')
			const beforeName = label?.trim() || 'Erster Zeitraum', afterName = label?.trim() || 'Zweiter Zeitraum'
			assert.equal(before.items[0].label, beforeName)
			assert.equal(after.items[1].label, afterName)
			const beforeNote = before.notes.filter(note => note.includes('läuft noch bis'))
			const afterNote = after.notes.filter(note => note.includes('läuft noch bis'))
			assert.equal(beforeNote.length, 1)
			assert.equal(afterNote.length, 1)
			assert.ok(beforeNote[0].startsWith(`„${beforeName}“ läuft noch bis `))
			assert.equal(afterNote[0], beforeNote[0].replace(`„${beforeName}“`, `„${afterName}“`))
			assert.deepEqual(chartFor([source], swapChartPeriods(swapped)).notes, before.notes)
		}
	}
})

test('appearance round-trips independently of sources and calculations, with legacy bars as default', () => {
	for (const [mode, appearance] of [['compare', 'columns'], ['share', 'donut'], ['progress', 'rings']]) {
		const config = { ...emptyChart(), mode, sources: [{ id: 'c1-0', ...(mode === 'progress' ? { target: { value: '4' } } : {}) }, { id: 'c1-1', ...(mode === 'progress' ? { target: { value: '8' } } : {}) }] }
		const original = chartSource(config)
		assert.deepEqual(readChartSource(original), config)
		const styled = { ...config, appearance }
		assert.deepEqual(readChartSource(chartSource(styled)), styled)
		const bars = chartFor(['a = 6', 'b = 2'], config)
		const variant = chartFor(['a = 6', 'b = 2'], styled)
		assert.equal(bars.appearance, 'bars')
		assert.equal(variant.appearance, appearance)
		for (const key of ['items', 'total', 'zero', 'infoSources', 'subtitle', 'error']) assert.deepEqual(variant[key], bars[key], key)
		assert.equal(chartSource({ ...styled, appearance: 'bars' }), original)
	}
	for (const [mode, appearance] of [['compare', 'donut'], ['share', 'columns'], ['progress', 'rings<script>']]) {
		assert.throws(() => chartSource({ ...emptyChart(), mode, appearance }))
		assert.equal(readChartSource(`diagramm(${JSON.stringify({ ...emptyChart(), mode, appearance })})`), null)
	}
})
test('column appearance preserves negative/zero values and period comparison calculations after swapping', () => {
	const config = { sources: [{ id: 'c1-0' }, { id: 'c1-1' }, { id: 'c1-2' }] }
	const lines = ['a = -5', 'b = 10', 'c = 0']
	const bars = chartFor(lines, config), columns = chartFor(lines, { ...config, appearance: 'columns' })
	assert.equal(columns.zero, bars.zero)
	assert.deepEqual(columns.items, bars.items)
	const tracker = writeHabitSource({ title: 'Laufen', entries: { '2026-10-16': 8, '2026-10-06': 4 }, options: { valueType: 'number', unit: 'km' } })
	const periods = { ...emptyChart(), sources: [{ id: 'c1-0' }], periods: ['woche', 'vorwoche'], aggregation: 'daily', sameSection: true }
	for (const selected of [periods, swapChartPeriods(periods)]) {
		const expected = chartFor([tracker], selected), actual = chartFor([tracker], { ...selected, appearance: 'columns' })
		assert.equal(actual.error, '')
		assert.deepEqual(actual.items, expected.items)
		assert.deepEqual(actual.change, expected.change)
	}
})

test('legend visibility persists per chart through document reload/copy without changing values', () => {
	const config = { ...emptyChart(), mode: 'share', appearance: 'donut', sources: [{ id: 'c1-0' }] }
	const legacy = chartSource(config)
	assert.equal(chartFor(['a = 6'], config).legendVisible, false)
	assert.equal(chartSource({ ...config, legendVisible: false }), legacy)
	const document = createDocument()
	Object.assign(document.containers[0], { ...area(['a = 6', chartSource({ ...config, legendVisible: true }), legacy]), id: document.containers[0].id })
	for (const loaded of [parseDocument(serializeDocument(document)), cloneDocument(document)]) {
		const rows = calculate(loaded.containers)[0].rows
		assert.equal(rows[1].chart.legendVisible, true)
		assert.equal(rows[2].chart.legendVisible, false)
		assert.deepEqual(rows[1].chart.items, rows[2].chart.items)
		const stored = readChartSource(loaded.containers[0].text.split('\n')[1])
		assert.equal(readChartSource(chartSource({ ...stored, title: 'Renamed', appearance: 'bars' })).legendVisible, true)
	}
	for (const legendVisible of ['true', 1, null, {}]) {
		assert.throws(() => chartSource({ ...config, legendVisible }))
		assert.equal(readChartSource(`diagramm(${JSON.stringify({ ...config, legendVisible })})`), null)
	}
})

test('trend mode serializes, validates and restores config with appearance and options', () => {
	const tracker = writeHabitSource({ title: 'Gewicht', entries: { '2026-10-16': 76.5, '2026-10-15': 76.2 }, options: { valueType: 'number', unit: 'kg' } })
	const config = { ...emptyChart(), title: 'Gewichtskurve', mode: 'trend', appearance: 'line', metric: '30tage', zeroBaseline: true, showAverage: false, sources: [{ id: 'c1-0' }] }
	const source = chartSource(config)
	assert.deepEqual(readChartSource(source), config)

	// Defaults: appearance defaults to area, zeroBaseline to false, showAverage to true
	const areaConfig = { ...emptyChart(), title: 'Gewicht', mode: 'trend', metric: '30tage', sources: [{ id: 'c1-0' }] }
	assert.equal(readChartSource(chartSource(areaConfig)).appearance, undefined) // default area is omitted
	assert.equal(chartFor([tracker], areaConfig).appearance, 'area')

	// Validation
	assert.throws(() => chartSource({ ...config, sources: [] }))
	assert.throws(() => chartSource({ ...config, sources: [{ id: 'c1-0' }, { id: 'c1-1' }, { id: 'c1-2' }, { id: 'c1-3' }] }))
	assert.throws(() => chartSource({ ...config, appearance: 'bars' }))
	assert.throws(() => chartSource({ ...config, zeroBaseline: 'yes' }))
})

test('trend mode calculates min, max, average, coordinates and svg paths', () => {
	const tracker = writeHabitSource({
		title: 'Gewicht',
		entries: {
			'2026-10-17': 76.0,
			'2026-10-15': 75.0,
			'2026-10-11': 77.0,
		},
		options: { valueType: 'number', unit: 'kg' }
	})
	const chart = chartFor([tracker], { mode: 'trend', metric: '7tage', sources: [{ id: 'c1-0' }] })
	assert.equal(chart.error, '')
	assert.ok(chart.trend)
	assert.equal(chart.trend.entryCount, 3)
	assert.equal(chart.trend.totalDays, 7)
	assert.equal(chart.trend.min.toNumber(), 75.0)
	assert.equal(chart.trend.max.toNumber(), 77.0)
	assert.equal(chart.trend.avg.toNumber(), 76.0)
	assert.equal(chart.trend.minText, '75 kg')
	assert.equal(chart.trend.maxText, '77 kg')
	assert.equal(chart.trend.avgText, '76 kg')
	assert.ok(chart.trend.linePath.startsWith('M'))
	assert.ok(chart.trend.areaPath.endsWith('Z'))
	assert.equal(chart.trend.points.length, 7)
	// Interpolated points exist between 2026-10-11 and 2026-10-15
	const midPoint = chart.trend.points.find(p => p.iso === '2026-10-13')
	assert.ok(midPoint)
	assert.equal(midPoint.hasEntry, false)
	assert.equal(midPoint.interpolated, true)
	assert.ok(typeof midPoint.y === 'number')

	// Gesamter Zeitraum (all-time trend)
	const gesamtChart = chartFor([tracker], { mode: 'trend', metric: 'gesamt', sources: [{ id: 'c1-0' }] })
	assert.equal(gesamtChart.error, '')
	assert.equal(gesamtChart.empty, '')
	assert.equal(gesamtChart.subtitle, 'Gesamter Zeitraum')
	assert.equal(gesamtChart.trend.entryCount, 3)
	assert.equal(gesamtChart.trend.totalDays, 7)
	assert.equal(gesamtChart.trend.points[0].iso, '2026-10-11')
	assert.equal(gesamtChart.trend.points.at(-1).iso, '2026-10-17')
	assert.ok(gesamtChart.notes.some(note => note.startsWith('Zeitraum: 11.–17. Okt. 2026 (7 Tage).')))

	// Empty period
	const emptyChartResult = chartFor([tracker], { mode: 'trend', metric: 'eigen', range: { start: '2025-01-01', end: '2025-01-07' }, sources: [{ id: 'c1-0' }] })
	assert.equal(emptyChartResult.empty, 'Noch keine Einträge in diesem Zeitraum.')

	// Empty tracker with gesamt metric
	const emptyTracker = writeHabitSource({ title: 'Leer', entries: {}, options: { valueType: 'number' } })
	const emptyGesamtChart = chartFor([emptyTracker], { mode: 'trend', metric: 'gesamt', sources: [{ id: 'c1-0' }] })
	assert.equal(emptyGesamtChart.empty, 'Noch keine Einträge im Tracker vorhanden.')

	// Rejection of non-dated tracker
	const countTracker = writeHabitSource({ title: 'Zähler', entries: [1, 2, 3], options: { mode: 'count' } })
	const invalidChart = chartFor([countTracker], { mode: 'trend', sources: [{ id: 'c1-0' }] })
	assert.match(invalidChart.error, /Tracker mit datierten Einträgen/)

	// Rejection of checkbox tracker (valueType !== 'number')
	const checkTracker = writeHabitSource({ title: 'Sport', entries: { '2026-10-15': true, '2026-10-17': true } })
	const checkChart = chartFor([checkTracker], { mode: 'trend', sources: [{ id: 'c1-0' }] })
	assert.match(checkChart.error, /Tracker mit Zahlenwerten/)
})

test('trend mode cumulative option calculates running total and respects reference benchmark', () => {
	const tracker = writeHabitSource({
		title: 'Ausgaben',
		entries: {
			'2026-10-11': 20.0,
			'2026-10-13': 30.0,
			'2026-10-15': 50.0,
		},
		options: { valueType: 'number', unit: 'EUR' }
	})
	// Serialization and round-trip
	const cumConfig = { ...emptyChart(), title: 'Burn-up', mode: 'trend', metric: '7tage', cumulative: true, sources: [{ id: 'c1-0' }] }
	const source = chartSource(cumConfig)
	assert.ok(source.includes('"cumulative":true'))
	assert.equal(readChartSource(source).cumulative, true)
	assert.throws(() => chartSource({ ...cumConfig, cumulative: 'invalid' }))

	// Evaluation of cumulative running totals
	const chart = chartFor([tracker], { mode: 'trend', metric: '7tage', cumulative: true, sources: [{ id: 'c1-0' }] })
	assert.equal(chart.error, '')
	assert.ok(chart.trend)
	assert.equal(chart.trend.cumulative, true)
	assert.equal(chart.trend.sum.toNumber(), 100.0)
	assert.equal(chart.trend.sumText, '100,00 €')
	assert.equal(chart.total, 'Summe: 100,00 €')
	assert.equal(chart.items[0].text, '100,00 €')

	// Check running total progression across days
	const pts = chart.trend.points
	assert.equal(pts.length, 7)
	const p11 = pts.find(p => p.iso === '2026-10-11')
	assert.equal(p11.hasEntry, true)
	assert.equal(p11.cumValue.toNumber(), 20.0)
	assert.equal(p11.cumText, '20,00 €')
	assert.equal(p11.deltaText, '20,00 €')

	const p12 = pts.find(p => p.iso === '2026-10-12')
	assert.equal(p12.hasEntry, false)
	assert.equal(p12.cumValue.toNumber(), 20.0)
	assert.equal(p12.cumText, '20,00 €')
	assert.equal(p12.deltaText, null)

	const p13 = pts.find(p => p.iso === '2026-10-13')
	assert.equal(p13.hasEntry, true)
	assert.equal(p13.cumValue.toNumber(), 50.0)
	assert.equal(p13.deltaText, '30,00 €')

	const p15 = pts.find(p => p.iso === '2026-10-15')
	assert.equal(p15.hasEntry, true)
	assert.equal(p15.cumValue.toNumber(), 100.0)
	assert.equal(p15.deltaText, '50,00 €')

	const p17 = pts.find(p => p.iso === '2026-10-17')
	assert.equal(p17.hasEntry, false)
	assert.equal(p17.cumValue.toNumber(), 100.0)

	// Cumulative with reference line reached (Budget: 80 € reached on Oct 15)
	const refReached = chartFor([tracker], {
		mode: 'trend', metric: '7tage', cumulative: true, sources: [{ id: 'c1-0' }],
		reference: { value: '80 €', label: 'Budget' }
	})
	assert.ok(refReached.reference)
	assert.equal(refReached.reference.label, 'Budget')
	assert.equal(refReached.reference.text, '80,00 €')
	assert.equal(typeof refReached.trend.refY, 'number')
	assert.ok(refReached.notes.some(note => note.includes('Am 15. Okt. erreicht.')))

	// Cumulative with reference line not yet reached (Budget: 150 €)
	const refRemaining = chartFor([tracker], {
		mode: 'trend', metric: '7tage', cumulative: true, sources: [{ id: 'c1-0' }],
		reference: { value: '150 €', label: 'Monatslimit' }
	})
	assert.ok(refRemaining.notes.some(note => note.includes('noch 50,00 € bis zum Ziel')))
})

test('trend mode supports multi-line comparison of up to 3 trackers', () => {
	const income = writeHabitSource({
		title: 'Einnahmen',
		entries: {
			'2026-10-15': 100.0,
			'2026-10-16': 150.0,
		},
		options: { valueType: 'number', unit: '€' }
	})
	const expense = writeHabitSource({
		title: 'Ausgaben',
		entries: {
			'2026-10-15': 40.0,
			'2026-10-16': 60.0,
		},
		options: { valueType: 'number', unit: '€' }
	})
	const config = { mode: 'trend', metric: '7tage', sources: [{ id: 'c1-0' }, { id: 'c1-1' }] }
	const chart = chartFor([income, expense], config)
	assert.equal(chart.error, '')
	assert.ok(chart.trend)
	assert.equal(chart.trend.multi, true)
	assert.equal(chart.trend.series.length, 2)
	assert.equal(chart.trend.series[0].label, 'Einnahmen')
	assert.equal(chart.trend.series[1].label, 'Ausgaben')
	assert.equal(chart.trend.series[0].sumText, '250 €')
	assert.equal(chart.trend.series[1].sumText, '100 €')
	assert.equal(chart.items.length, 2)
	assert.ok(chart.colorAssignments)

	// Incompatible tracker units throw an error
	const hours = writeHabitSource({
		title: 'Arbeitszeit',
		entries: { '2026-10-15': 8.0 },
		options: { valueType: 'number', unit: 'h' }
	})
	const incompatibleChart = chartFor([income, hours], { mode: 'trend', metric: '7tage', sources: [{ id: 'c1-0' }, { id: 'c1-1' }] })
	assert.match(incompatibleChart.error, /andere Einheit/)
})

test('sonstige category groups designated sources with sum, percentages and source details', () => {
	const lines = [
		'Miete = 800 €',
		'Lebensmittel = 400 €',
		'Kino = 20 €',
		'Baecker = 10 €',
		'Parken = 5 €',
	]
	// 5 sources, 3 of which are marked as other
	const config = {
		...emptyChart(),
		mode: 'share',
		sources: [
			{ id: 'c1-0' },
			{ id: 'c1-1' },
			{ id: 'c1-2', other: true },
			{ id: 'c1-3', other: true },
			{ id: 'c1-4', other: true },
		],
		otherLabel: 'Restliche Ausgaben',
	}
	const source = chartSource(config)
	assert.ok(source.includes('"other":true'))
	assert.ok(source.includes('"otherLabel":"Restliche Ausgaben"'))
	assert.deepEqual(readChartSource(source), config)

	const chart = chartFor(lines, config)
	assert.equal(chart.error, '')
	assert.equal(chart.total, '1.235,00 €')
	assert.equal(chart.items.length, 3)

	// Normal items
	assert.equal(chart.items[0].label, 'Miete')
	assert.equal(chart.items[0].text, '800,00 €')
	assert.equal(chart.items[1].label, 'Lebensmittel')
	assert.equal(chart.items[1].text, '400,00 €')

	// Grouped "Sonstige" item
	const otherItem = chart.items[2]
	assert.equal(otherItem.id, '_other')
	assert.equal(otherItem.label, 'Restliche Ausgaben')
	assert.equal(otherItem.isOther, true)
	assert.equal(otherItem.otherCount, 3)
	assert.equal(otherItem.text, '35,00 €')
	// 35 / 1235 * 100 = 2.834%
	assert.ok(Math.abs(otherItem.percent - (35 / 1235 * 100)) < 1e-6)
	assert.equal(otherItem.detail, 'Kino, Baecker, Parken')
	assert.ok(otherItem.basis.includes('Kino (20,00 €), Baecker (10,00 €), Parken (5,00 €)'))
	assert.ok(chart.notes.some(note => note.includes('„Restliche Ausgaben“ fasst 3 Quellen zusammen')))

	// Default label 'Sonstige' when not specified
	const defaultConfig = {
		...emptyChart(),
		mode: 'share',
		sources: [
			{ id: 'c1-0' },
			{ id: 'c1-1' },
			{ id: 'c1-2', other: true },
		],
	}
	const defaultChart = chartFor(lines, defaultConfig)
	assert.equal(defaultChart.items.at(-1).label, 'Sonstige')
	// chartSource does not serialize otherLabel when it's default
	assert.ok(!chartSource(defaultConfig).includes('otherLabel'))

	// Compare mode also groups into Sonstige bar
	const compareChart = chartFor(lines, { mode: 'compare', sources: defaultConfig.sources })
	assert.equal(compareChart.error, '')
	assert.equal(compareChart.items.length, 3)
	assert.equal(compareChart.items[2].id, '_other')
	assert.equal(compareChart.items[2].label, 'Sonstige')
	assert.equal(compareChart.items[2].text, '20,00 €')

	// Document clone remaps line references and preserves other flags
	const doc = createDocument()
	const docLines = [...lines, chartSource(config)]
	Object.assign(doc.containers[0], { ...area(docLines), id: doc.containers[0].id })
	const cloned = cloneDocument(doc)
	const clonedConfig = readChartSource(cloned.containers[0].text.split('\n').at(-1))
	assert.equal(clonedConfig.sources[2].other, true)
	assert.equal(clonedConfig.sources[2].id, cloned.containers[0].lineIds[2])
	assert.equal(clonedConfig.otherLabel, 'Restliche Ausgaben')
})

test('chart reference line renders manual, source, and average benchmarks in comparison mode', () => {
	const lines = [
		'Budget = 500 €',
		'Miete = 400 €',
		'Essen = 200 €',
		'Sport = 100 €',
	]

	// 1. Manual reference value expands scale if above items
	const manualConfig = {
		...emptyChart(),
		mode: 'compare',
		reference: { value: '500 €', label: 'Budgetgrenze' },
		sources: [{ id: 'c1-1' }, { id: 'c1-2' }, { id: 'c1-3' }],
	}
	const manualSource = chartSource(manualConfig)
	assert.deepEqual(readChartSource(manualSource), manualConfig)
	const manualChart = chartFor(lines, manualConfig)
	assert.equal(manualChart.error, '')
	assert.ok(manualChart.reference)
	assert.equal(manualChart.reference.label, 'Budgetgrenze')
	assert.equal(manualChart.reference.text, '500,00 €')
	assert.equal(manualChart.reference.position, 100) // 500 is max, so position is 100%
	assert.equal(manualChart.reference.above, 0)
	assert.equal(manualChart.reference.below, 3)
	assert.ok(manualChart.notes.some(note => note.includes('Referenzlinie „Budgetgrenze“: 500,00 €')))
	assert.ok(manualChart.notes.some(note => note.includes('3 Werte liegen darunter')))

	// 2. Source reference from sheet line with automatic @{id} remapping
	const sourceConfig = {
		...emptyChart(),
		mode: 'compare',
		reference: { id: 'c1-0', label: 'Monatsbudget' },
		sources: [{ id: 'c1-1' }, { id: 'c1-2' }],
	}
	const serialized = chartSource(sourceConfig)
	assert.ok(serialized.includes('"reference":{"id":@{c1-0}'))
	assert.deepEqual(readChartSource(serialized), sourceConfig)
	assert.deepEqual(referenceOccurrences(serialized).map(r => r.id), ['c1-0', 'c1-1', 'c1-2'])

	const sourceChart = chartFor(lines, sourceConfig)
	assert.equal(sourceChart.error, '')
	assert.equal(sourceChart.reference.label, 'Monatsbudget')
	assert.equal(sourceChart.reference.text, '500,00 €')
	assert.ok(sourceChart.infoSources.some(s => s.id === 'c1-0'))

	// Cloned document remaps reference id
	const doc = createDocument()
	Object.assign(doc.containers[0], { ...area([...lines, serialized]), id: doc.containers[0].id })
	const cloned = cloneDocument(doc)
	const clonedConfig = readChartSource(cloned.containers[0].text.split('\n').at(-1))
	assert.equal(clonedConfig.reference.id, cloned.containers[0].lineIds[0])

	// 3. Average reference line calculated dynamically from items
	const avgConfig = {
		...emptyChart(),
		mode: 'compare',
		reference: { average: true },
		sources: [{ id: 'c1-1' }, { id: 'c1-2' }, { id: 'c1-3' }], // 400 + 200 + 100 = 700 / 3 ≈ 233.33 €
	}
	const avgChart = chartFor(lines, avgConfig)
	assert.equal(avgChart.error, '')
	assert.equal(avgChart.reference.label, 'Durchschnitt')
	assert.equal(avgChart.reference.text, '233,33 €')
	assert.equal(avgChart.reference.above, 1) // 400 > 233.33
	assert.equal(avgChart.reference.below, 2) // 200, 100 < 233.33
	assert.ok(avgChart.reference.position > 50 && avgChart.reference.position < 65)

	// 4. Incompatible units throw a helpful error
	const mixedLines = ['Strecke = 10 km', 'Geld = 50 €']
	const mixedChart = chartFor(mixedLines, {
		...emptyChart(),
		mode: 'compare',
		reference: { value: '100 €' },
		sources: [{ id: 'c1-0' }],
	})
	assert.ok(mixedChart.error.includes('passt nicht zu den Diagrammwerten'))

	// 5. Validation rejects reference in non-compare modes or with conflicting properties
	assert.equal(readChartSource('diagramm({"mode":"share","reference":{"average":true}})'), null)
	assert.equal(readChartSource('diagramm({"mode":"compare","reference":{"id":"a","value":"10"}})'), null)
	assert.equal(readChartSource('diagramm({"mode":"compare","reference":{"average":true,"id":"a"}})'), null)
})

test('areSourcesCompatible validates unit compatibility between sources', () => {
	const eurSource1 = { id: 's1', value: { n: new Decimal(50), unit: 'EUR', percent: false } }
	const eurSource2 = { id: 's2', value: { n: new Decimal(100), unit: '€', percent: false } }
	const kmSource = { id: 's3', value: { n: new Decimal(10), unit: 'km', percent: false } }
	const mSource = { id: 's4', value: { n: new Decimal(500), unit: 'm', percent: false } }
	const percentSource = { id: 's5', value: { n: new Decimal(20), unit: '%', percent: true } }
	const unitlessSource = { id: 's6', value: { n: new Decimal(42), unit: '', percent: false } }

	assert.equal(areSourcesCompatible(eurSource1, eurSource2), true)
	assert.equal(areSourcesCompatible(eurSource1, kmSource), false)
	assert.equal(areSourcesCompatible(kmSource, mSource), true)
	assert.equal(areSourcesCompatible(eurSource1, percentSource), false)
	assert.equal(areSourcesCompatible(eurSource1, unitlessSource), false)
	assert.equal(areSourcesCompatible(unitlessSource, { id: 's7', value: { n: new Decimal(10), unit: '', percent: false } }), true)

	const daySource = { id: 's8', value: { n: new Decimal(5), unit: 'Tage', percent: false } }
	const timerSource = { id: 's9', type: 'timer', value: { n: new Decimal(1.35), unit: 'min', percent: false } }
	const hourSource = { id: 's10', value: { n: new Decimal(2), unit: 'h', percent: false } }

	assert.equal(areSourcesCompatible(daySource, timerSource), false)
	assert.equal(areSourcesCompatible(daySource, hourSource), false)
	assert.equal(areSourcesCompatible(timerSource, hourSource), true)
})

test('tracker comparison templates default to gesamt metric', () => {
	const tracker = {
		id: 't1',
		type: 'tracker',
		label: 'Ausgaben',
		metrics: { gesamt: { n: new Decimal(100), unit: 'EUR' }, woche: { n: new Decimal(20), unit: 'EUR' } },
		value: { n: new Decimal(100), unit: 'EUR' }
	}
	const templates = chartTemplates([tracker])
	const trackerTemplate = templates.find(t => t.config.selection === 'trackers')
	assert.ok(trackerTemplate)
	assert.equal(trackerTemplate.config.metric, 'gesamt')
})

test('breakdown by weekday aggregates tracker entries by day of week', () => {
	// 2026-10-12 is Monday, 2026-10-13 is Tuesday, 2026-10-19 is Monday
	const tracker = writeHabitSource({
		title: 'Arbeitszeit',
		entries: {
			'2026-10-12': 8,
			'2026-10-13': 7.5,
			'2026-10-19': 6,
		},
		options: { valueType: 'number', unit: 'h' }
	})
	const config = {
		...emptyChart(),
		breakdown: 'weekday',
		sources: [{ id: 'c1-0' }]
	}
	const chart = chartFor([tracker], config)
	assert.equal(chart.error, '')
	assert.equal(chart.appearance, 'columns')
	assert.equal(chart.subtitle, 'Wochentage')
	assert.equal(chart.items.length, 7)
	// Monday (Index 0): 8 + 6 = 14 h
	assert.equal(chart.items[0].label, 'Montag')
	assert.equal(chart.items[0].text, '14 h')
	assert.equal(chart.items[0].value.n.toNumber(), 14)
	// Tuesday (Index 1): 7.5 h
	assert.equal(chart.items[1].label, 'Dienstag')
	assert.equal(chart.items[1].text, '7,5 h')
	// Wednesday to Sunday: 0 h
	assert.equal(chart.items[2].label, 'Mittwoch')
	assert.equal(chart.items[2].text, '0 h')
	assert.equal(chart.total, 'Gesamt: 21,5 h')
})

test('breakdown with average aggregation calculates mean per active day', () => {
	const tracker = writeHabitSource({
		title: 'Kaffee',
		entries: {
			'2026-10-12': 2,
			'2026-10-19': 4, // Mondays avg = 3
			'2026-10-13': 5, // Tuesday avg = 5
		},
		options: { valueType: 'number', unit: 'Tassen' }
	})
	const config = {
		...emptyChart(),
		breakdown: 'weekday',
		aggregation: 'average',
		sources: [{ id: 'c1-0' }]
	}
	const chart = chartFor([tracker], config)
	assert.equal(chart.error, '')
	assert.equal(chart.subtitle, 'Wochentage · Durchschnitt pro Tag')
	assert.equal(chart.items[0].label, 'Montag')
	assert.equal(chart.items[0].text, '3 Tassen')
	assert.equal(chart.items[1].label, 'Dienstag')
	assert.equal(chart.items[1].text, '5 Tassen')
	assert.equal(chart.items[2].label, 'Mittwoch')
	assert.equal(chart.items[2].text, '—') // No entries
})

test('breakdown by month filters by year and calculates quarterly overview', () => {
	const tracker = writeHabitSource({
		title: 'Sparen',
		entries: {
			'2025-12-15': 100,
			'2026-01-10': 200,
			'2026-02-20': 300,
			'2026-04-05': 150,
		},
		options: { valueType: 'number', unit: 'EUR' }
	})
	// 1. Month breakdown for 2026
	const monthChart = chartFor([tracker], {
		...emptyChart(),
		breakdown: 'month',
		breakdownYear: 2026,
		sources: [{ id: 'c1-0' }]
	})
	assert.equal(monthChart.error, '')
	assert.equal(monthChart.subtitle, 'Monate (2026)')
	assert.equal(monthChart.items.length, 12)
	assert.equal(monthChart.items[0].label, 'Januar')
	assert.equal(monthChart.items[0].text, '200,00 €')
	assert.equal(monthChart.items[1].label, 'Februar')
	assert.equal(monthChart.items[1].text, '300,00 €')
	assert.equal(monthChart.items[2].label, 'März')
	assert.equal(monthChart.items[2].text, '0,00 €')
	assert.equal(monthChart.items[3].label, 'April')
	assert.equal(monthChart.items[3].text, '150,00 €')
	// 2025 entry excluded
	assert.equal(monthChart.total, 'Gesamt: 650,00 €')

	// 2. Quarter breakdown across all years
	const quarterChart = chartFor([tracker], {
		...emptyChart(),
		breakdown: 'quarter',
		sources: [{ id: 'c1-0' }]
	})
	assert.equal(quarterChart.error, '')
	assert.equal(quarterChart.subtitle, 'Quartale (Alle Jahre)')
	assert.equal(quarterChart.items.length, 4)
	assert.equal(quarterChart.items[0].label, '1. Quartal')
	assert.equal(quarterChart.items[0].text, '500,00 €') // Jan + Feb
	assert.equal(quarterChart.items[1].label, '2. Quartal')
	assert.equal(quarterChart.items[1].text, '150,00 €') // Apr
	assert.equal(quarterChart.items[2].label, '3. Quartal')
	assert.equal(quarterChart.items[2].text, '0,00 €')
	assert.equal(quarterChart.items[3].label, '4. Quartal')
	assert.equal(quarterChart.items[3].text, '100,00 €') // Dec 2025
})

test('breakdown validation enforces constraints', () => {
	// Rejects invalid breakdown type
	assert.equal(readChartSource('diagramm({"title":"","mode":"compare","selection":"selected","metric":"gesamt","breakdown":"invalid","sources":[{"id":@{t1}}]})'), null)
	// Rejects multiple sources with breakdown
	assert.equal(readChartSource('diagramm({"title":"","mode":"compare","selection":"selected","metric":"gesamt","breakdown":"weekday","sources":[{"id":@{t1}},{"id":@{t2}}]})'), null)
	// Rejects periods with breakdown
	assert.equal(readChartSource('diagramm({"title":"","mode":"compare","selection":"selected","metric":"woche","breakdown":"weekday","periods":["woche"],"sources":[{"id":@{t1}}]})'), null)
	// Accepts valid breakdown
	const valid = readChartSource('diagramm({"title":"","mode":"compare","selection":"selected","metric":"gesamt","breakdown":"weekday","sources":[{"id":@{t1}}]})')
	assert.ok(valid)
	assert.equal(valid.breakdown, 'weekday')
})

test('tag evaluation groups lines by tag into donut chart', () => {
	const lines = [
		'10 € #essen // Frühstück',
		'25 € #essen // Abendessen',
		'40 € #haushalt',
		'100 € #urlaub'
	]
	const chart = chartFor(lines, { mode: 'share', appearance: 'donut', selection: 'tags' })
	assert.equal(chart.error, '')
	assert.equal(chart.items.length, 3)
	assert.deepEqual(chart.items.map(i => i.label), ['#essen', '#haushalt', '#urlaub'])
	assert.deepEqual(chart.items.map(i => i.text), ['35,00 €', '40,00 €', '100,00 €'])
	assert.equal(chart.total, '175,00 €')
	assert.equal(chart.subtitle, '')
	assert.equal(chart.items[0].basis, 'Aus 2 Zeilen im Blatt')
	assert.equal(chart.items[1].basis, 'Aus 1 Zeile im Blatt')
	assert.ok(Math.abs(chart.items[0].percent - 20) < 1e-10) // 35 / 175 = 20%
})

test('tag evaluation in compare mode supports bars and columns', () => {
	const lines = [
		'50 € #projektA',
		'120 € #projektB',
		'30 € #projektC'
	]
	const chart = chartFor(lines, { mode: 'compare', appearance: 'columns', selection: 'tags' })
	assert.equal(chart.error, '')
	assert.equal(chart.items.length, 3)
	assert.deepEqual(chart.items.map(i => i.label), ['#projektA', '#projektB', '#projektC'])
	assert.deepEqual(chart.items.map(i => i.text), ['50,00 €', '120,00 €', '30,00 €'])
})

test('tag evaluation does not double count subtotals, totals or tagsum lines', () => {
	const lines = [
		'20 € #essen',
		'30 € #essen',
		'tagsum("#essen")',
		'subtotal()',
		'total()'
	]
	const chart = chartFor(lines, { mode: 'share', selection: 'tags' })
	assert.equal(chart.error, '')
	assert.equal(chart.items.length, 1)
	assert.equal(chart.items[0].label, '#essen')
	assert.equal(chart.items[0].text, '50,00 €')
	assert.equal(chart.total, '50,00 €')
})

test('tag filtering with config.tags evaluates only specified tags', () => {
	const lines = [
		'10 € #essen',
		'20 € #haushalt',
		'30 € #urlaub'
	]
	const chart = chartFor(lines, { mode: 'share', selection: 'tags', tags: ['essen', 'urlaub'] })
	assert.equal(chart.error, '')
	assert.equal(chart.items.length, 2)
	assert.deepEqual(chart.items.map(i => i.label), ['#essen', '#urlaub'])
	assert.equal(chart.total, '40,00 €')
})

test('multi-tag lines contribute to each tag', () => {
	const lines = [
		'50 € #essen #ausgehen',
		'20 € #essen'
	]
	const chart = chartFor(lines, { mode: 'compare', selection: 'tags' })
	assert.equal(chart.error, '')
	assert.equal(chart.items.length, 2)
	const essen = chart.items.find(i => i.label === '#essen')
	const ausgehen = chart.items.find(i => i.label === '#ausgehen')
	assert.equal(essen.text, '70,00 €')
	assert.equal(ausgehen.text, '50,00 €')
})

test('tag evaluation throws error when tags have incompatible units', () => {
	const lines = [
		'10 € #essen',
		'5 km #lauf'
	]
	const chart = chartFor(lines, { mode: 'share', selection: 'tags' })
	assert.ok(chart.error.includes('andere Einheit'))
})

test('tag evaluation reports empty when sheet has no tags', () => {
	const lines = [
		'10 €',
		'20 €'
	]
	const chart = chartFor(lines, { mode: 'share', selection: 'tags' })
	assert.equal(chart.empty, 'Noch keine Zeilen mit #tags im Blatt vorhanden.')
})

test('chartTemplates proposes tag template when sheet has tags', () => {
	const lines = [
		'10 € #essen',
		'20 € #haushalt'
	]
	const container = { ...area(lines) }
	const result = calculate([container], {}, { now })[0]
	const templates = chartTemplates(result.chartSources)
	const tagTemplate = templates.find(t => t.config.selection === 'tags')
	assert.ok(tagTemplate)
	assert.equal(tagTemplate.label, 'Tag-Auswertung (2 Tags)')
	assert.equal(tagTemplate.config.mode, 'share')
	assert.equal(tagTemplate.config.appearance, 'donut')
})

test('trend chart rejects spans exceeding MAX_TREND_DAYS and interpolates sparse multi-year spans in O(N)', () => {
	const tracker = writeHabitSource({
		title: 'Langzeit',
		entries: { '2026-01-01': 10, '2026-01-10': 20 },
		options: { valueType: 'number', unit: 'kg' },
	})
	const hugeCustom = chartFor([tracker], {
		mode: 'trend',
		metric: 'eigen',
		range: { start: '1000-01-01', end: '9998-12-31' },
		sources: [{ id: 'c1-0' }],
	})
	assert.match(hugeCustom.error, /höchstens 3660 Tage/)

	const farApartTracker = writeHabitSource({
		title: 'Dekaden',
		entries: { '2010-01-01': 5, '2025-01-01': 15 },
		options: { valueType: 'number', unit: 'kg' },
	})
	const hugeOverall = chartFor([farApartTracker], {
		mode: 'trend',
		metric: 'gesamt',
		sources: [{ id: 'c1-0' }],
	})
	assert.match(hugeOverall.error, /höchstens 3660 Tage/)

	// Valid multi-year span (401 days) interpolates linearly across missing days
	const sparseTracker = writeHabitSource({
		title: 'Gewicht',
		entries: { '2025-01-01': 100, '2026-02-05': 60 },
		options: { valueType: 'number', unit: 'kg' },
	})
	const validLong = chartFor([sparseTracker], {
		mode: 'trend',
		metric: 'eigen',
		range: { start: '2025-01-01', end: '2026-02-05' },
		interpolate: true,
		sources: [{ id: 'c1-0' }],
	})
	assert.equal(validLong.error, '')
	const pts = validLong.trend.series[0].points
	assert.equal(pts.length, 401)
	assert.equal(pts[200].interpolated, true)
	assert.ok(Math.abs(pts[200].y - ((pts[0].y + pts[400].y) / 2)) < 1e-6)
})



