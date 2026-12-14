import { getLanguage, translate as t, translatePlural as n } from '@nextcloud/l10n'
// Chart configuration stays in source text. References use the same unquoted
// @{line-id} tokens as calculations, so sheet copies remap them automatically.
import Decimal from 'decimal.js'
import { extendChartColors, CHART_PALETTE_IDS } from './chart-colors.js'
import { referenceOccurrences, LINE_ID_PATTERN, referenceLabel } from './line-references.js'
import { readCounterSource } from './counter-rows.js'
import { readTimerSource, formatExactDuration } from './timer-rows.js'
import { readHabitSource, addDaysToIso, toISODate } from './habit-rows.js'
import { CHART_METRICS, PERIOD_KINDS, AVERAGES, AVERAGE_LABELS, chartPeriods, chartPeriodRange, trackerChartMetrics, validChartDate, validChartMetric, validChartRange, validComparisonMetric, resolveChartPeriod, trackerPeriodValue, availableChartPeriods, comparisonKinds, defaultComparison, averagePeriod, CUSTOM_PERIODS, customPeriodComparison, sameChartRange, chartRangeDays, dailyChartRange, matchingSectionDays, matchingChartSection, customComparisonRanges, dateRangeLabel } from './chart-periods.js'
export { CHART_METRICS } from './chart-periods.js'
export const MAX_TREND_DAYS = 3660
import { convertedNumber, unitInfo, isTemperature } from './units.js'

export const CHART_MODES = [
	{ id: 'compare', label: 'Vergleich', detail: 'Werte nebeneinander vergleichen' },
	{ id: 'share', label: 'Anteile', detail: 'Verteilung der Gesamtsumme' },
	{ id: 'progress', label: 'Fortschritt', detail: 'Werte mit ihren Zielen vergleichen' },
	{ id: 'trend', label: 'Verlauf', detail: 'Täglicher Verlauf eines Trackers als Kurve' },
]
export const CHART_APPEARANCES = {
	compare: [{ id: 'bars', label: 'Balken' }, { id: 'columns', label: 'Säulen' }],
	share: [{ id: 'bars', label: 'Aufgeteilter Balken' }, { id: 'donut', label: 'Ringdiagramm' }],
	progress: [{ id: 'bars', label: 'Fortschrittsbalken' }, { id: 'rings', label: 'Fortschrittsringe' }],
	trend: [{ id: 'area', label: 'Fläche' }, { id: 'line', label: 'Linie' }],
}
export const chartAppearance = config => CHART_APPEARANCES[config?.mode]?.some(option => option.id === config.appearance)
	? config.appearance
	: config?.mode === 'trend' ? 'area' : config?.breakdown ? 'columns' : (config?.selection === 'tags' && config?.mode === 'share') ? 'donut' : 'bars'
export const isChartExpression = source => /^\s*diagramm\s*\(/iu.test(String(source || ''))
const selections = ['selected', 'timers', 'trackers', 'goals', 'tags']
const validId = id => typeof id === 'string' && id.split(':').length <= 2 && id.split(':').every(part => LINE_ID_PATTERN.test(part))
export const emptyChart = () => ({ title: '', mode: 'compare', selection: 'selected', metric: 'woche', sources: [] })

function validComparison(config) {
	if (config.periods === undefined) return true
	if (config.mode !== 'compare' || config.selection !== 'selected' || config.sources?.length !== 1 || config.sources[0]?.target || !Array.isArray(config.periods)) return false
	if (config.metric === 'eigen') return config.periods.length === 2 && config.periods.every((key, index) => key === CUSTOM_PERIODS[index])
		&& Array.isArray(config.ranges) && config.ranges.length === 2 && config.ranges.every(validChartRange) && !sameChartRange(...config.ranges)
		&& config.ranges.every(range => range.label === undefined || (typeof range.label === 'string' && range.label.length <= 80 && !/[\r\n]/.test(range.label)))
	return Object.hasOwn(PERIOD_KINDS, config.metric) && config.periods.length >= 2 && config.periods.length <= 3
		&& new Set(config.periods).size === config.periods.length
		&& config.periods.every(key => validComparisonMetric(key, config.metric))
		&& config.periods.filter(key => key !== AVERAGES[config.metric]).length === 2
		&& config.periods.slice(0, 2).every(key => key !== AVERAGES[config.metric])
}
export const CHART_STATISTICS = ['average', 'median', 'min', 'max']
export const STATISTIC_LABELS = {
	average: 'Durchschnitt',
	median: 'Median',
	min: 'Minimum',
	max: 'Maximum'
}

function validReference(reference, mode) {
	if (reference === undefined) return true
	if (mode !== 'compare' && mode !== 'trend' && mode !== 'share') return false
	if (!reference || typeof reference !== 'object' || Array.isArray(reference)) return false
	const hasLabel = reference.label === undefined || (typeof reference.label === 'string' && reference.label.length <= 60 && !/[\r\n]/.test(reference.label))
	if (!hasLabel) return false
	if (reference.statistic !== undefined) {
		return CHART_STATISTICS.includes(reference.statistic) && reference.id === undefined && reference.value === undefined
	}
	if (reference.average === true) return reference.id === undefined && reference.value === undefined
	if (reference.id !== undefined) return validId(reference.id) && reference.value === undefined && reference.average === undefined && reference.statistic === undefined
	if (reference.value !== undefined) return typeof reference.value === 'string' && reference.value.length <= 120 && !/[\r\n]/.test(reference.value) && reference.id === undefined && reference.average === undefined && reference.statistic === undefined
	return false
}
function validConfig(config) {
	return config && typeof config === 'object' && !Array.isArray(config)
		&& typeof config.title === 'string' && config.title.length <= 180 && !/[\r\n]/.test(config.title)
		&& CHART_MODES.some(mode => mode.id === config.mode) && selections.includes(config.selection)
		&& (config.appearance === undefined || CHART_APPEARANCES[config.mode].some(option => option.id === config.appearance))
		&& (config.palette === undefined || CHART_PALETTE_IDS.includes(config.palette))
		&& (config.legendVisible === undefined || typeof config.legendVisible === 'boolean')
		&& (config.cumulative === undefined || typeof config.cumulative === 'boolean')
		&& (config.zeroBaseline === undefined || typeof config.zeroBaseline === 'boolean')
		&& (config.showAverage === undefined || typeof config.showAverage === 'boolean')
		&& (config.interpolate === undefined || typeof config.interpolate === 'boolean')
		&& (config.breakdown === undefined || ['weekday', 'month', 'quarter'].includes(config.breakdown))
		&& (config.breakdownYear === undefined || (Number.isInteger(config.breakdownYear) && config.breakdownYear >= 1970 && config.breakdownYear <= 2100))
		&& (!config.breakdown || (config.mode === 'compare' && config.selection === 'selected' && config.sources?.length === 1 && config.periods === undefined))
		&& (config.tags === undefined || (Array.isArray(config.tags) && config.tags.length <= 50 && config.tags.every(t => typeof t === 'string' && t.length <= 80)))
		&& (!config.tags || config.selection === 'tags')
		&& validChartMetric(config.metric)
		&& (config.aggregation === undefined || ['total', 'daily', 'average'].includes(config.aggregation))
		&& (config.sameSection === undefined || typeof config.sameSection === 'boolean')
		&& (config.otherLabel === undefined || (typeof config.otherLabel === 'string' && config.otherLabel.length <= 60 && !/[\r\n]/.test(config.otherLabel)))
		&& (config.metric !== 'eigen' || config.periods !== undefined || validChartRange(config.range))
		&& validComparison(config)
		&& validReference(config.reference, config.mode)
		&& Array.isArray(config.sources) && config.sources.length <= 24
		&& (config.mode !== 'trend' || (config.sources.length >= 1 && config.sources.length <= 3))
		&& new Set(config.sources.map(source => source?.id)).size === config.sources.length
		&& config.sources.every(source => source && validId(source.id)
			&& (source.other === undefined || typeof source.other === 'boolean')
			&& (!source.target ||
				(validId(source.target.id) && source.target.value === undefined) ||
				(typeof source.target.value === 'string' && source.target.value.length <= 120 && source.target.id === undefined)))
}
export function readChartSource(source) {
	if (!isChartExpression(source) || source.length > 2000) return null
	const match = /^\s*diagramm\s*\(([\s\S]*)\)\s*$/iu.exec(source)
	if (!match) return null
	let json = match[1]
	for (const ref of referenceOccurrences(json).reverse()) {
		// Keep the physical row token remappable when a sheet is copied.
		const entry = /^:[a-zA-Z0-9_-]{1,80}/.exec(json.slice(ref.to))?.[0] || ''
		json = json.slice(0, ref.from) + JSON.stringify(ref.id + entry) + json.slice(ref.to + entry.length)
	}
	try {
		const config = JSON.parse(json)
		return validConfig(config) ? config : null
	} catch { return null }
}
export function chartSource(config) {
	if (!validConfig(config)) throw new Error(t('cocalculator', 'Choose a valid chart selection with up to 24 sources.'))
	const defaultAppearance = config.mode === 'trend' ? 'area' : config.breakdown ? 'columns' : (config.selection === 'tags' && config.mode === 'share') ? 'donut' : 'bars'
	const cleanRef = (config.mode === 'compare' || config.mode === 'trend' || config.mode === 'share') && config.reference && typeof config.reference === 'object' ? {
		...(config.reference.statistic && CHART_STATISTICS.includes(config.reference.statistic)
			? { statistic: config.reference.statistic, ...(config.reference.statistic === 'average' ? { average: true } : {}) }
			: config.reference.average ? { statistic: 'average', average: true } : {}),
		...(config.reference.id ? { id: config.reference.id } : {}),
		...(config.reference.value?.trim() ? { value: config.reference.value.trim() } : {}),
		...(config.reference.label?.trim() ? { label: config.reference.label.trim() } : {})
	} : null
	const hasCleanRef = Boolean(cleanRef && (cleanRef.statistic || cleanRef.average || cleanRef.id || cleanRef.value))
	const clean = {
		...(config.legendVisible ? { legendVisible: true } : {}),
		...(chartAppearance(config) !== defaultAppearance ? { appearance: config.appearance } : {}),
		...(config.palette && config.palette !== 'default' ? { palette: config.palette } : {}),
		...(config.mode === 'trend' && config.cumulative ? { cumulative: true } : {}),
		...(config.mode === 'trend' && config.zeroBaseline ? { zeroBaseline: true } : {}),
		...(config.mode === 'trend' && config.showAverage === false ? { showAverage: false } : {}),
		...(config.mode === 'trend' && config.interpolate === false ? { interpolate: false } : {}),
		...(config.breakdown ? { breakdown: config.breakdown } : {}),
		...(config.breakdown && config.breakdownYear ? { breakdownYear: config.breakdownYear } : {}),
		...(config.breakdown && config.aggregation === 'average' ? { aggregation: 'average' } : {}),
		...(config.periods && Object.hasOwn(PERIOD_KINDS, config.metric) && config.sameSection ? { sameSection: true } : {}),
		...(config.periods && config.aggregation === 'daily' ? { aggregation: 'daily' } : {}),
		...(config.otherLabel?.trim() && config.otherLabel.trim() !== 'Sonstige' ? { otherLabel: config.otherLabel.trim() } : {}),
		...(hasCleanRef ? { reference: cleanRef } : {}),
		title: config.title, mode: config.mode, selection: config.selection, metric: config.metric,
		...(config.selection === 'tags' && Array.isArray(config.tags) && config.tags.length ? { tags: config.tags } : {}),
		...(config.periods ? { periods: config.periods } : {}),
		...(customPeriodComparison(config) ? { ranges: config.ranges.map(({ start, end, label }) => ({ start, end, ...(label?.trim() ? { label: label.trim() } : {}) })) } : {}),
		...(config.metric === 'eigen' && !config.periods ? { range: { start: config.range.start, end: config.range.end } } : {}),
		sources: config.selection === 'selected' ? config.sources.map(({ id, target, other }) => ({
			id,
			...(other ? { other: true } : {}),
			...(target ? { target: target.id ? { id: target.id } : { value: target.value } } : {})
		})) : []
	}
	const source = `diagramm(${JSON.stringify(clean).replace(/"id":"([a-zA-Z0-9_-]{1,80})(:[a-zA-Z0-9_-]{1,80})?"/g, '"id":@{$1}$2')})`
	if (source.length > 2000) throw new Error(t('cocalculator', 'The chart selection is too large. Select fewer sources.'))
	return source
}
const numeric = value => value?.n && !value.kind && value.n.isFinite()
const quantity = prop => prop ? { n: new Decimal(prop.value), unit: prop.unit || '', unitSingular: prop.unitSingular, percent: Boolean(prop.isPercent) } : null
const periodNames = { day: t('cocalculator', 'per day'), week: t('cocalculator', 'this week'), month: t('cocalculator', 'this month'), days: t('cocalculator', 'in the target period'), total: t('cocalculator', 'overall') }
function averageExplanation(range, kind, daily) {
	if (!range?.count) return ''
	const singular = { woche: t('cocalculator', 'week'), monat: t('cocalculator', 'month'), quartal: t('cocalculator', 'quarter'), jahr: t('cocalculator', 'year') }[kind]
	const completed = range.count === 1 ? t('cocalculator', 'one completed {period}', { period: singular }, { sanitize: false }) : t('cocalculator', '{count} completed {periods}', { count: range.count, periods: { woche: t('cocalculator', 'weeks'), monat: t('cocalculator', 'months'), quartal: t('cocalculator', 'quarters'), jahr: t('cocalculator', 'years') }[kind] }, { sanitize: false })
	const periods = range.count === 1 && kind === 'woche' ? t('cocalculator', 'one completed week') : completed
	const name = daily ? t('cocalculator', 'Average per day') : AVERAGE_LABELS[AVERAGES[kind]]
	return t('cocalculator', '{name} from {periods}.{note}', { name, periods, note: daily ? '' : t('cocalculator', ' {periods} without entries are included.', { periods: PERIOD_KINDS[kind] }, { sanitize: false }) }, { sanitize: false })
}
function ongoingPeriodNotes(periods, today, metric) {
	if (metric === 'gesamt') return []
	const ongoing = periods.filter(period => period && period.start <= today && period.end >= today)
	const calendarName = { woche: t('cocalculator', 'The current week'), monat: t('cocalculator', 'The current month'), quartal: t('cocalculator', 'The current quarter'), jahr: t('cocalculator', 'The current year') }[metric.split(':')[0]]
	return ongoing.map(period => t('cocalculator', '{name} continues through {end}.', { name: calendarName || (period.name ? `„${period.name}“` : t('cocalculator', 'The custom period')), end: dateRangeLabel(period.end, period.end) }, { sanitize: false }))
}
const chartTypeLabels = {
	'counter': t('cocalculator', 'Counter'),
	'timer': t('cocalculator', 'Timer'),
	'habit': t('cocalculator', 'Tracker'),
	'table-footer': t('cocalculator', 'Table column total'),
	'table-row': t('cocalculator', 'Table total'),
	'definition': t('cocalculator', 'Variable'),
	'calculation': t('cocalculator', 'Calculation'),
	'subtotal': t('cocalculator', 'Subtotal'),
	'total': t('cocalculator', 'Area total'),
	'tag-summary': t('cocalculator', 'Tag summary'),
}
const summaryTypes = new Set([chartTypeLabels.subtotal, chartTypeLabels.total, chartTypeLabels['tag-summary']])
export const isChartTagSource = source => !summaryTypes.has(source.typeLabel)
export function chartSources(areas, format, now = new Date(), { reuseRowResults = false, includeAreaLabels = areas.length > 1 } = {}) {
	let periods
	const rowLabel = t('cocalculator', 'Row {row}', { row: '{row}' }, { sanitize: false })
	return areas.flatMap(area => area.rows.flatMap(row => {
		if (!row.id) return []
		const areaLabel = includeAreaLabels ? area.title : ''
		const lineLabel = rowLabel.replace('{row}', row.index + 1)
		const prefix = areaLabel ? areaLabel + ' · ' : ''
		const entry = (name, type, value, extra = {}) => {
			const title = name?.trim() || ''
			const typeLabel = chartTypeLabels[row.kind]
			const position = `${lineLabel}${extra.column ? t('cocalculator', ' in column {column}', { column: extra.column }, { sanitize: false }) : ''}`
			const text = reuseRowResults && !row.error && row.kind === 'calculation' && row.value === value && row.result ? row.result : numeric(value) ? format(value) : '—'
			const label = title || (extra.column ? t('cocalculator', 'Column {column}', { column: extra.column }, { sanitize: false }) : ['timer', 'tracker', 'counter'].includes(type) ? typeLabel : lineLabel)
			return { id: row.id, areaId: area.id, lineNumber: row.index + 1, areaLabel, title, label, type, typeLabel,
				...(label === lineLabel && !title ? { labelLine: row.index + 1 } : {}),
				location: prefix + position, description: prefix + typeLabel + ': ' + position + (title ? ' - ' + title : ''),
				error: row.error || '', value: numeric(value) ? value : null, text, tags: row.tags || [], ...extra }
		}
		if (row.kind === 'counter') return [entry(readCounterSource(row.expression || row.source)?.title, 'counter', row.value)]
		if (row.kind === 'timer') {
			const value = row.timer ? { n: new Decimal(row.timer.elapsedMs).div(60000), unit: 'min', percent: false } : null
			return [entry(readTimerSource(row.expression || row.source)?.title, 'timer', value, { text: row.timer?.exact || '—', running: Boolean(row.timer?.running) })]
		}
		if (row.kind === 'habit') {
			periods ??= chartPeriods(now)
			const config = readHabitSource(row.expression || row.source)
			const props = row.habit?.properties || {}
			const goal = quantity(props.ziel)
			const current = goal && props.quote ? { ...goal, n: goal.n.times(props.quote.value) } : null
			return [entry(config?.title || row.name, 'tracker', row.value,
				{ ...trackerChartMetrics(config, quantity(props.gesamt), periods, now), goal, current,
					period: row.habit?.targetPeriod === 'week' ? periods.woche.label : row.habit?.targetPeriod === 'month' ? periods.monat.label
						: row.habit?.targetPeriod === 'days' ? `${addDaysToIso(toISODate(now), 1 - (row.habit.targetDays || 7))} – ${toISODate(now)}` : periodNames[row.habit?.targetPeriod] || '' })]
		}
		if (row.kind === 'table-footer') return (row.table?.cells || []).flatMap((cell, i) => numeric(cell.value) || cell.error
			? [entry(cell.header, 'table', cell.value, { id: `${row.id}_c${i + 1}`, column: i + 1, error: cell.error || '', tableId: row.id })] : [])
		if (['definition', 'calculation', 'subtotal', 'total', 'tag-summary', 'table-row'].includes(row.kind) && (numeric(row.value) || row.error)) {
			const label = row.kind === 'table-row' ? row.table?.cells.find(cell => cell.source && !cell.value)?.source : row.name || (row.labeled ? referenceLabel(row.source, row.index + 1) : '')
			return [entry(label, row.kind === 'table-row' ? 'table-row' : 'value', row.value)]
		}
		return []
	}))
}
export function selectedChartSources(config, sources) {
	if (config.selection === 'timers') return sources.filter(source => source.type === 'timer').map(source => ({ id: source.id }))
	if (config.selection === 'trackers') return sources.filter(source => source.type === 'tracker').map(source => ({ id: source.id }))
	if (config.selection === 'goals') return sources.filter(source => source.type === 'tracker' && source.goal?.n.gt(0)).map(source => ({ id: source.id }))
	if (config.selection === 'tags') {
		const allowed = Array.isArray(config.tags) && config.tags.length ? new Set(config.tags) : null
		return sources.filter(source => source.tags?.some(tag => !allowed || allowed.has(tag.key)) && ![t('cocalculator', 'Subtotal'), t('cocalculator', 'Area total'), t('cocalculator', 'Tag summary')].includes(source.typeLabel)).map(source => ({ id: source.id }))
	}
	return config.sources
}

export function areTimeScalesCompatible(unitA, unitB) {
	if (!unitA || !unitB || unitA === unitB) return true
	try {
		const infoA = unitInfo(unitA, Decimal)
		const infoB = unitInfo(unitB, Decimal)
		if (infoA.dimensions.time && infoB.dimensions.time) {
			const isDayA = ['Tage', 'Wochen'].includes(infoA.symbol)
			const isDayB = ['Tage', 'Wochen'].includes(infoB.symbol)
			if (isDayA !== isDayB) return false
		}
	} catch {
		return true
	}
	return true
}
export function chartUnitKey(value) {
	if (!numeric(value)) return 'invalid'
	if (value.percent) return 'percent'
	try {
		const info = unitInfo(value.unit, Decimal)
		const isDay = info.dimensions.time && ['Tage', 'Wochen'].includes(info.symbol)
		const dimKey = Object.entries(info.dimensions).sort()
		return JSON.stringify([dimKey, isDay ? 'day' : 'clock'])
	} catch { return `unit:${value.unit}` }
}
export function compatibleNumber(value, target) {
	if (!numeric(value) || !numeric(target) || Boolean(value.percent) !== Boolean(target.percent)) throw new Error(t('cocalculator', 'These sources use different units. Select compatible values or compare targets.'))
	if (value.unit === target.unit) return new Decimal(value.n)
	if (!areTimeScalesCompatible(value.unit, target.unit)) throw new Error(t('cocalculator', 'Days and clock times or minutes cannot share a chart because their scales differ too much.'))
	try { return convertedNumber(value, target.unit, Decimal) } catch { throw new Error(t('cocalculator', 'These sources use different units. Select compatible values or compare targets.')) }
}
export function areValuesCompatible(valA, valB) {
	if (!numeric(valA) || !numeric(valB)) return false
	if (Boolean(valA.percent) !== Boolean(valB.percent)) return false
	if (valA.unit === valB.unit) return true
	if (!areTimeScalesCompatible(valA.unit, valB.unit)) return false
	try {
		convertedNumber(valA, valB.unit, Decimal)
		return true
	} catch {
		return false
	}
}
export function sourceUnitValue(source, metric) {
	if (!source) return null
	if (source.type === 'tracker') {
		const m = metric || 'gesamt'
		const mVal = source.metrics?.[m]
		if (numeric(mVal)) return mVal
		if (numeric(source.metrics?.gesamt)) return source.metrics.gesamt
		if (numeric(source.value)) return source.value
		return null
	}
	return numeric(source.value) ? source.value : null
}
export function areSourcesCompatible(sourceA, sourceB, metric) {
	if (!sourceA || !sourceB) return true
	const valA = sourceUnitValue(sourceA, metric)
	const valB = sourceUnitValue(sourceB, metric)
	if (!numeric(valA) || !numeric(valB)) return false
	if (Boolean(valA.percent) !== Boolean(valB.percent)) return false
	if (valA.unit === valB.unit) return true
	if (!areTimeScalesCompatible(valA.unit, valB.unit)) return false
	try {
		convertedNumber(valA, valB.unit, Decimal)
		return true
	} catch {
		return false
	}
}
function compactChartValue(value, format) {
	const rounded = value.n.toDecimalPlaces(Math.max(2, 2 - value.n.e))
	return `${rounded.eq(value.n) ? '' : '≈ '}${format({ ...value, n: rounded })}`
}
function periodChange(items, dailyAverage, format) {
	const [first, second] = items
	const baseline = compatibleNumber(second.value, first.value)
	const difference = first.value.n.minus(baseline)
	const name = item => first.label === second.label ? `${item.label} (${item.period})` : item.label
	const firstName = name(first), secondName = name(second)
	const context = t('cocalculator', '“{first}” compared with “{second}”', { first: firstName, second: secondName }, { sanitize: false })
	const direction = difference.isZero() ? 'equal' : difference.gt(0) ? 'up' : 'down'
	const explanation = [`„${firstName}“: ${first.text}. „${secondName}“: ${second.text}.`]
	if (difference.isZero()) return { text: t('cocalculator', 'No change'), context, note: '', direction, explanation }
	const quantity = { ...first.value, n: difference.abs() }
	let amount = dailyAverage ? compactChartValue(quantity, format) : format(quantity)
	if (first.value.percent) {
		const points = { ...quantity, n: quantity.n.times(100), percent: false, unit: '' }
		amount = t('cocalculator', '{amount} percentage points', { amount: dailyAverage ? compactChartValue(points, format) : format(points) }, { sanitize: false })
	}
	let text = `${amount}${dailyAverage ? t('cocalculator', ' per day') : ''} ${difference.gt(0) ? t('cocalculator', 'more') : t('cocalculator', 'less')}`
	let note = ''
	if (baseline.gt(0)) {
		const percent = difference.abs().div(baseline).times(100)
		const percentage = percent.lt(1) ? t('cocalculator', 'under 1%') : `${difference.gt(0) ? '+' : '−'}${format({ n: percent.toDecimalPlaces(0), unit: '', percent: false })} %`
		text += ` (${percentage})`
		const reference = dailyAverage ? compactChartValue({ ...first.value, n: baseline }, format) : format({ ...first.value, n: baseline })
		explanation.push(t('cocalculator', 'The {direction} of {amount}{unit} is relative to {reference}{period} from “{source}”: {percent}. The difference is divided by the baseline and multiplied by 100.', { direction: difference.gt(0) ? t('cocalculator', 'increase') : t('cocalculator', 'decrease'), amount, unit: dailyAverage ? t('cocalculator', ' per day') : '', reference, period: dailyAverage ? t('cocalculator', ' per day') : '', source: secondName, percent: percent.lt(1) ? percentage : t('cocalculator', 'rounded to {percent}', { percent: percentage }, { sanitize: false }) }, { sanitize: false }))
	} else note = baseline.isZero() ? t('cocalculator', '“{source}” is zero, so a percentage change cannot be calculated.', { source: secondName }, { sanitize: false }) : t('cocalculator', 'A percentage change is unavailable because “{source}” has a negative baseline ({value}).', { source: secondName, value: second.text }, { sanitize: false })
	if (note) explanation.push(note)
	if ([first.text, second.text, amount].some(text => text.includes('≈'))) explanation.push(t('cocalculator', 'The calculation uses unrounded values.'))
	return { text, context, note, direction, explanation }
}
export function chartTemplates(sources) {
	const result = []
	const timers = sources.filter(source => source.type === 'timer')
	if (timers.length) {
		result.push({ label: t('cocalculator', 'Compare timers ({count})', { count: timers.length }, { sanitize: false }), config: { ...emptyChart(), title: 'Zeitvergleich', selection: 'timers' } })
		result.push({ label: t('cocalculator', 'Time distribution ({count} timers)', { count: timers.length }, { sanitize: false }), config: { ...emptyChart(), title: 'Zeitverteilung', mode: 'share', selection: 'timers' } })
	}
	const goals = sources.filter(source => source.type === 'tracker' && source.goal?.n.gt(0))
	if (goals.length) result.push({ label: t('cocalculator', 'Tracker targets ({count})', { count: goals.length }, { sanitize: false }), config: { ...emptyChart(), title: 'Tracker-Ziele', mode: 'progress', selection: 'goals' } })
	for (const type of ['tracker', 'table']) {
		const groups = new Map()
		for (const source of sources.filter(source => source.type === type && !source.error)) {
			const value = type === 'tracker' ? source.metrics.gesamt || source.metrics.woche : source.value
			if (!numeric(value)) continue
			const key = `${chartUnitKey(value)}${type === 'tracker' ? `:${source.dated}` : ''}`
			if (!groups.has(key)) groups.set(key, [])
			groups.get(key).push(source)
		}
		for (const group of groups.values()) {
			const unit = (type === 'tracker' ? group[0].metrics.gesamt || group[0].metrics.woche : group[0].value).unit
			const title = type === 'tracker' ? 'Tracker vergleichen' : 'Tabellensummen vergleichen'
			result.push({ label: `${type === 'tracker' ? t('cocalculator', 'Compare trackers') : t('cocalculator', 'Compare table totals')}${unit ? ` · ${unit}` : ''} (${group.length})`, config: { ...emptyChart(), title, metric: 'gesamt',
				selection: type === 'tracker' && group.length === sources.filter(source => source.type === 'tracker').length ? 'trackers' : 'selected', sources: group.slice(0, 24).map(({ id }) => ({ id })) } })
		}
	}
	const trackers = sources.filter(source => source.type === 'tracker' && source.dated && !source.error && comparisonKinds(source).length)
	if (trackers.length) result.push({ label: t('cocalculator', 'Compare tracker periods'), detail: t('cocalculator', 'Compare two periods and optionally their average. The options reflect the recorded entries.'),
		config: { ...emptyChart(), title: trackers[0].label, metric: comparisonKinds(trackers[0])[0], sources: [{ id: trackers[0].id }], periods: defaultComparison(trackers[0], comparisonKinds(trackers[0])[0]) } })
	const trendSource = sources.find(source => source.type === 'tracker' && source.dated && (source.numeric || source.calendar?.numeric) && !source.error && source.calendar.dates.length)
	if (trendSource) {
		result.push({ label: t('cocalculator', '{source} (trend)', { source: trendSource.label }, { sanitize: false }), detail: t('cocalculator', 'Show daily values over the entire period as a line chart.'),
			config: { ...emptyChart(), title: trendSource.label, mode: 'trend', appearance: 'area', metric: 'gesamt', sources: [{ id: trendSource.id }] } })
	}
	const sectionSource = sources.find(source => source.type === 'tracker' && source.dated && (source.numeric || source.calendar?.numeric) && !source.error && source.calendar.dates.length)
	if (sectionSource) {
		result.push({ label: t('cocalculator', '{source} by weekday', { source: sectionSource.label }, { sanitize: false }), detail: t('cocalculator', 'Show values from Monday to Sunday as a column chart.'),
			config: { ...emptyChart(), title: `${sectionSource.label} nach Wochentagen`, mode: 'compare', appearance: 'columns', breakdown: 'weekday', metric: 'gesamt', sources: [{ id: sectionSource.id }] } })
	}
	const dated = sources.find(source => source.type === 'tracker' && source.dated && !source.error && source.calendar.dates.length)
	if (dated) {
		result.push({ label: t('cocalculator', 'Compare two custom periods'), detail: t('cocalculator', 'Choose start and end dates for two periods, such as a holiday this year and last year.'),
			config: { ...emptyChart(), title: dated.label, metric: 'eigen', sources: [{ id: dated.id }], periods: [...CUSTOM_PERIODS], ranges: customComparisonRanges(dated) } })
	}
	const tagged = sources.filter(source => source.tags?.length && numeric(source.value) && ![t('cocalculator', 'Subtotal'), t('cocalculator', 'Area total'), t('cocalculator', 'Tag summary')].includes(source.typeLabel))
	if (tagged.length) {
		const uniqueTagNames = [...new Set(tagged.flatMap(s => (s.tags || []).map(t => t.name)))]
		result.push({ label: t('cocalculator', 'Tag analysis ({count} {tags})', { count: uniqueTagNames.length, tags: uniqueTagNames.length === 1 ? t('cocalculator', 'tag') : t('cocalculator', 'tags') }, { sanitize: false }), detail: t('cocalculator', 'Automatically show all #tags in this sheet as a donut chart.'),
			config: { ...emptyChart(), title: t('cocalculator', 'tags'), mode: 'share', appearance: 'donut', selection: 'tags' } })
	}

	return result
}
export function evaluateChart(config, sources, { format, parseValue, sourcesById, colorAssignments = {}, now = new Date(), numberFormat = 'de-AT' }) {
	const chart = { breakdown: config?.breakdown || '', title: config?.title || t('cocalculator', 'Chart'), editableTitle: config?.title || '', mode: config?.mode || 'compare', appearance: chartAppearance(config), palette: config?.palette || 'default', legendVisible: config?.legendVisible === true, items: [], colorAssignments, error: '', total: '', subtitle: '', empty: '' }
	if (!validConfig(config)) return { ...chart, error: t('cocalculator', 'This chart is invalid. Edit the selection.') }
	const selected = selectedChartSources(config, sources)
	if (!selected.length) return { ...chart, empty: config.selection === 'tags' ? t('cocalculator', 'This sheet has no rows with #tags yet.') : t('cocalculator', 'No values yet. Select sources or add matching rows to the sheet.') }
	const byId = sourcesById ?? new Map(sources.map(source => [source.id, source]))
	chart.infoSources = [...new Set(selected.flatMap(choice => [choice.id, choice.target?.id, config.reference?.id]).filter(Boolean))].map(id => byId.get(id)).filter(Boolean).map(({ id, type, label, location, description, running }) => ({ id, type, label, location, description, running }))
	try {
		const trackers = selected.map(choice => byId.get(choice.id)).filter(source => source?.type === 'tracker')
		if (config.mode === 'trend') {
			if (trackers.length < 1 || trackers.length > 3 || !trackers.every(t => t.dated)) throw new Error(t('cocalculator', 'For a trend, select one to three trackers with dated entries.'))
			if (!trackers.every(t => t.numeric || t.calendar?.numeric)) throw new Error(t('cocalculator', 'For a trend, select trackers with numeric values.'))
			const firstTracker = trackers[0]
			for (let i = 1; i < trackers.length; i++) {
				if (!areSourcesCompatible(trackers[i], firstTracker, config.metric)) {
					throw new Error(t('cocalculator', '“{source}” uses a different unit from “{other}”. Compare trackers with the same unit.', { source: trackers[i].label, other: firstTracker.label }, { sanitize: false }))
				}
			}

			const metric = config.metric || '30tage'
			let period = resolveChartPeriod(firstTracker, metric, config.range)
			if (!period) throw new Error(t('cocalculator', 'Invalid period.'))
			if (metric === 'gesamt' && trackers.length > 1) {
				const allDates = trackers.flatMap(t => Object.keys(t.calendar?.entries || {}).filter(validChartDate)).sort()
				if (allDates.length) {
					const start = allDates[0], end = allDates.at(-1)
					period = { start, end, label: CHART_METRICS.gesamt, rangeLabel: dateRangeLabel(start, end) }
				}
			}
			chart.subtitle = period.label || CHART_METRICS[metric]
			chart.metric = metric
			chart.periodOptions = availableChartPeriods(trackers, metric, 'trend').map(option => option.id === metric ? { ...option, date: chart.subtitle } : option)
			if (metric === 'eigen') chart.periodOptions.push({ id: 'bereich', label: t('cocalculator', 'Change date range'), date: t('cocalculator', 'Change date range') })
			chart.periodOptions.push({ id: 'auswahl', label: t('cocalculator', 'Select calendar period'), date: t('cocalculator', 'Select calendar period') })

			const isCumulative = Boolean(config.cumulative)
			const start = period.start, end = period.end
			const days = []
			if (start && end) {
				const startMs = Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)))
				const endMs = Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, Number(end.slice(8, 10)))
				const spanDays = Math.round((endMs - startMs) / 86_400_000) + 1
				if (!Number.isFinite(spanDays) || spanDays < 1 || spanDays > MAX_TREND_DAYS) {
					throw new Error(t('cocalculator', 'Trend charts support up to {days} days. Choose a shorter period.', { days: MAX_TREND_DAYS }))
				}
				const dateLocale = getLanguage().replaceAll('_', '-')
				const dayFormatter = new Intl.DateTimeFormat(dateLocale, { day: 'numeric', month: 'short' })
				const weekdayFormatter = new Intl.DateTimeFormat(dateLocale, { weekday: 'short' })
				let cursor = start
				while (cursor <= end && days.length < MAX_TREND_DAYS) {
					const dObj = new Date(`${cursor}T12:00:00`)
					days.push({
						iso: cursor,
						label: dayFormatter.format(dObj),
						weekday: weekdayFormatter.format(dObj),
						dayOfMonth: dObj.getDate(),
						month: dObj.getMonth() + 1,
						year: dObj.getFullYear(),
					})
					cursor = addDaysToIso(cursor, 1)
				}
			}

			const todayIso = toISODate(now)
			const trackerDataList = []
			for (const source of trackers) {
				// Keep each tracker's wording unless its values are converted to the axis unit.
				const displayQuantity = source.value.unit === firstTracker.value.unit ? source.value : firstTracker.value
				const trackerDays = days.map(d => {
					const hasEntry = Object.hasOwn(source.calendar?.entries || {}, d.iso)
					let val = null
					if (hasEntry) {
						const raw = source.calendar.entries[d.iso]
						const num = source.calendar.numeric ? (Number(raw) || 0) : 1
						val = new Decimal(num)
						if (source.value.unit !== firstTracker.value.unit) {
							val = compatibleNumber({ ...source.value, n: val }, firstTracker.value)
						}
					}
					return {
						...d,
						hasEntry,
						value: val,
						text: val !== null ? format({ ...displayQuantity, n: val }) : '—'
					}
				})

				const entries = trackerDays.filter(d => d.hasEntry)
				const lastEntryIso = entries.length ? entries[entries.length - 1].iso : start
				const cutoffIso = todayIso >= period.start && todayIso <= period.end
					? (lastEntryIso > todayIso ? lastEntryIso : todayIso)
					: (period.end < todayIso ? (lastEntryIso > period.end ? lastEntryIso : period.end) : lastEntryIso)

				let runningSum = new Decimal(0)
				const cumValues = []
				for (const day of trackerDays) {
					if (day.hasEntry) {
						runningSum = runningSum.plus(day.value)
					}
					if (day.iso <= cutoffIso) {
						day.cumValue = runningSum
						day.cumText = format({ ...displayQuantity, n: runningSum })
						day.deltaText = day.hasEntry ? format({ ...displayQuantity, n: day.value }) : null
						cumValues.push(runningSum)
					} else {
						day.cumValue = null
						day.cumText = null
						day.deltaText = day.hasEntry ? format({ ...displayQuantity, n: day.value }) : null
					}
				}
				if (!cumValues.length) cumValues.push(runningSum)

				const values = entries.map(e => e.value)
				const sum = values.reduce((s, v) => s.plus(v), new Decimal(0))
				const avg = entries.length > 0 ? sum.div(entries.length) : new Decimal(0)
				const min = values.length ? Decimal.min(...values) : new Decimal(0)
				const max = values.length ? Decimal.max(...values) : new Decimal(0)

				trackerDataList.push({
					source,
					displayQuantity,
					trackerDays,
					entries,
					values,
					cumValues,
					sum,
					avg,
					min,
					max
				})
			}

			const totalEntriesCount = trackerDataList.reduce((acc, td) => acc + td.entries.length, 0)
			if (totalEntriesCount === 0) {
				chart.empty = metric === 'gesamt'
					? (trackers.length === 1 ? t('cocalculator', 'The tracker has no entries yet.') : t('cocalculator', 'The trackers have no entries yet.'))
					: (trackers.length === 1 ? t('cocalculator', 'No entries in this period yet.') : t('cocalculator', 'The trackers have no entries in this period yet.'))
				chart.items = trackers.map(source => ({ id: source.id, label: source.label, value: null, text: '—' }))
				chart.colorAssignments = extendChartColors(chart.items, colorAssignments)
				return chart
			}

			let refValue = null, refNumber = null, refLabel = config.reference?.label?.trim() || ''
			if (config.reference) {
				const stat = config.reference.statistic || (config.reference.average ? 'average' : null)
				if (stat) {
					const trackerValues = trackerDataList.map(td => td.metric === 'gesamt' ? td.sum : td.avg).filter(v => !v.isZero())
					let statN = new Decimal(0)
					if (stat === 'average') {
						const allAvgs = trackerDataList.map(td => td.avg).filter(a => !a.isZero())
						statN = allAvgs.length ? allAvgs.reduce((s, a) => s.plus(a), new Decimal(0)).div(allAvgs.length) : (trackerDataList[0]?.avg || new Decimal(0))
						if (!refLabel) refLabel = t('cocalculator', 'Average')
					} else if (stat === 'median') {
						if (trackerValues.length > 0) {
							const sorted = [...trackerValues].sort((a, b) => a.comparedTo(b))
							const mid = Math.floor(sorted.length / 2)
							statN = sorted.length % 2 === 1 ? sorted[mid] : sorted[mid - 1].plus(sorted[mid]).div(2)
						}
						if (!refLabel) refLabel = t('cocalculator', 'Median')
					} else if (stat === 'min') {
						statN = trackerValues.length ? Decimal.min(...trackerValues) : new Decimal(0)
						if (!refLabel) refLabel = t('cocalculator', 'Minimum')
					} else if (stat === 'max') {
						statN = trackerValues.length ? Decimal.max(...trackerValues) : new Decimal(0)
						if (!refLabel) refLabel = t('cocalculator', 'Maximum')
					}
					const decimals = Math.max(2, 2 - (statN.e || 0))
					const roundedStat = statN.toDecimalPlaces(decimals)
					refValue = { ...firstTracker.value, n: roundedStat }
					refNumber = roundedStat
				} else if (config.reference.id) {
					const refSource = byId.get(config.reference.id)
					if (!refSource || refSource.error) throw new Error(t('cocalculator', 'The reference source is missing or contains an error.'))
					const rawVal = refSource.type === 'tracker' ? trackerPeriodValue(refSource, metric, config.range) : refSource.value
					if (!numeric(rawVal)) throw new Error(t('cocalculator', 'The reference source “{source}” has no numeric value.', { source: refSource.label }, { sanitize: false }))
					refValue = rawVal
					try {
						refNumber = compatibleNumber(rawVal, firstTracker.value)
					} catch {
						throw new Error(t('cocalculator', 'The reference source “{source}” ({value}) is incompatible with the chart values ({actual}). Use the same unit.', { source: refSource.label, value: format(rawVal), actual: format(firstTracker.value) }, { sanitize: false }))
					}
					if (!refLabel) refLabel = refSource.label
				} else if (config.reference.value?.trim()) {
					let parsed = parseValue(config.reference.value.trim())
					if (numeric(parsed) && !parsed.unit && !parsed.percent && numeric(firstTracker.value)) {
						parsed = { ...parsed, unit: firstTracker.value.unit, unitSingular: firstTracker.value.unitSingular, percent: Boolean(firstTracker.value.percent), n: firstTracker.value.percent ? parsed.n.div(100) : parsed.n }
					}
					if (!numeric(parsed)) throw new Error(t('cocalculator', 'The entered reference value is invalid.'))
					refValue = parsed
					try {
						refNumber = compatibleNumber(parsed, firstTracker.value)
					} catch {
						throw new Error(t('cocalculator', 'The reference value ({reference}) is incompatible with the chart values ({value}). Use the same unit.', { reference: format(parsed), value: format(firstTracker.value) }, { sanitize: false }))
					}
					if (!refLabel) refLabel = t('cocalculator', 'Reference')
				}
			}

			let allValues = []
			for (const td of trackerDataList) {
				if (isCumulative) {
					allValues.push(...td.cumValues)
				} else {
					allValues.push(...td.values)
				}
			}
			if (!allValues.length) allValues = [new Decimal(0)]

			let rawMin = Decimal.min(...allValues)
			let rawMax = Decimal.max(...allValues)
			if (refNumber !== null) {
				rawMin = Decimal.min(rawMin, refNumber)
				rawMax = Decimal.max(rawMax, refNumber)
			}

			let yMin, yMax
			if (isCumulative) {
				const cumMin = Decimal.min(0, rawMin)
				const cumMax = Decimal.max(0, rawMax)
				yMin = config.zeroBaseline === false ? rawMin : cumMin
				yMax = cumMax
				if (yMin.eq(yMax)) {
					yMax = yMin.plus(1)
				} else {
					const span = yMax.minus(yMin)
					yMax = yMax.plus(span.times(0.08))
					if (yMin.lt(0)) yMin = yMin.minus(span.times(0.04))
				}
			} else if (config.zeroBaseline) {
				yMin = Decimal.min(0, rawMin)
				yMax = Decimal.max(0, rawMax)
				if (yMin.eq(yMax)) yMax = yMin.plus(1)
			} else {
				if (rawMin.eq(rawMax)) {
					yMin = rawMin.minus(1)
					yMax = rawMax.plus(1)
				} else {
					const span = rawMax.minus(rawMin)
					const margin = span.times(0.1)
					yMin = rawMin.minus(margin)
					yMax = rawMax.plus(margin)
				}
			}

			const interpolate = config.interpolate !== false
			const totalDays = days.length
			const W = 600, H = 160
			const padLeft = 16, padRight = 16, padTop = 20, padBottom = 26
			const usableW = W - padLeft - padRight
			const usableH = H - padTop - padBottom
			const ySpan = yMax.minus(yMin)

			const series = trackerDataList.map(td => {
				let prevEntry = null, nextEntry = null
				if (!isCumulative && interpolate) {
					prevEntry = new Int32Array(totalDays)
					nextEntry = new Int32Array(totalDays)
					let last = -1
					for (let i = 0; i < totalDays; i++) {
						if (td.trackerDays[i].hasEntry) last = i
						prevEntry[i] = last
					}
					let next = -1
					for (let i = totalDays - 1; i >= 0; i--) {
						if (td.trackerDays[i].hasEntry) next = i
						nextEntry[i] = next
					}
				}
				const points = []
				for (let i = 0; i < totalDays; i++) {
					const day = td.trackerDays[i]
					const ratioX = totalDays > 1 ? i / (totalDays - 1) : 0.5
					const x = padLeft + ratioX * usableW
					let displayVal = isCumulative ? day.cumValue : day.value
					if (!isCumulative && !day.hasEntry && interpolate) {
						const prevIdx = prevEntry[i], nextIdx = nextEntry[i]
						if (prevIdx !== -1 && nextIdx !== -1) {
							const ratio = (i - prevIdx) / (nextIdx - prevIdx)
							displayVal = td.trackerDays[prevIdx].value.plus(td.trackerDays[nextIdx].value.minus(td.trackerDays[prevIdx].value).times(ratio))
						}
					}
					let y = null
					if (displayVal !== null) {
						y = padTop + usableH - (displayVal.minus(yMin)).div(ySpan).times(usableH).toNumber()
					}
					points.push({ ...day, ratioX, x, y, interpolated: !isCumulative && !day.hasEntry && displayVal !== null })
				}

				const validPoints = points.filter(p => p.y !== null)
				let linePath = ''
				let areaPath = ''
				if (validPoints.length > 0) {
					const segments = []
					let current = []
					for (const p of points) {
						if (p.y !== null) current.push(p)
						else if (current.length) { segments.push(current); current = [] }
					}
					if (current.length) segments.push(current)

					linePath = segments.map(seg => seg.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')).join(' ')
					const baseY = (padTop + usableH).toFixed(1)
					areaPath = segments.map(seg => {
						const first = seg[0], last = seg[seg.length - 1]
						const subLine = seg.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
						return `${subLine} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`
					}).join(' ')
				}

				const avgY = padTop + usableH - (td.avg.minus(yMin)).div(ySpan).times(usableH).toNumber()
				const avgText = format({ ...td.displayQuantity, n: td.avg.toDecimalPlaces(1) })
				const minText = format({ ...td.displayQuantity, n: td.min })
				const maxText = format({ ...td.displayQuantity, n: td.max })
				const sumText = format({ ...td.displayQuantity, n: td.sum })

				return {
					id: td.source.id,
					label: td.source.label,
					location: td.source.location,
					points,
					linePath,
					areaPath,
					avgY,
					avgText,
					minText,
					maxText,
					sumText,
					entryCount: td.entries.length,
					min: td.min,
					max: td.max,
					avg: td.avg,
					sum: td.sum,
					value: { ...td.displayQuantity, n: isCumulative ? td.sum : td.avg }
				}
			})

			let refY = undefined, refText = ''
			if (refNumber !== null) {
				refY = padTop + usableH - (refNumber.minus(yMin)).div(ySpan).times(usableH).toNumber()
				refText = (refValue && firstTracker.value.unit === refValue.unit) ? format(refValue) : format({ ...firstTracker.value, n: refNumber })
			}

			chart.trend = {
				cumulative: isCumulative,
				multi: trackers.length > 1,
				series,
				points: series[0].points,
				linePath: series[0].linePath,
				areaPath: series[0].areaPath,
				avgY: series[0].avgY,
				avgText: series[0].avgText,
				minText: series[0].minText,
				maxText: series[0].maxText,
				sumText: series[0].sumText,
				refY,
				refNumber,
				refText,
				refLabel,
				showAverage: !isCumulative && config.showAverage !== false && trackers.length === 1,
				zeroBaseline: Boolean(config.zeroBaseline),
				unit: firstTracker.value?.unit || '',
				unitSingular: firstTracker.value?.unitSingular,
				totalDays,
				entryCount: series[0].entryCount,
				min: series[0].min,
				max: series[0].max,
				avg: series[0].avg,
				sum: series[0].sum
			}
			if (refNumber !== null) {
				chart.reference = {
					label: refLabel,
					value: refValue,
					number: refNumber,
					text: refText,
					y: refY
				}
			}

			chart.items = series.map(s => ({
				id: s.id,
				label: s.label,
				value: s.value,
				text: isCumulative ? s.sumText : s.avgText,
				location: s.location
			}))
			chart.colorAssignments = extendChartColors(chart.items, colorAssignments)

			if (trackers.length === 1) {
				if (isCumulative) {
					chart.total = t('cocalculator', 'Sum: {sum}', { sum: series[0].sumText }, { sanitize: false })
					const crossedPoint = refNumber !== null ? series[0].points.find(p => p.cumValue && p.cumValue.gte(refNumber)) : null
					chart.notes = [
						...(metric === 'gesamt' && period.rangeLabel ? [t('cocalculator', 'Period: {range} ({count} {unit}).', { range: period.rangeLabel, count: totalDays, unit: totalDays === 1 ? t('cocalculator', 'day') : t('cocalculator', 'days') }, { sanitize: false })] : []),
						n('cocalculator', 'Total: {sum} from %n recorded day.', 'Total: {sum} from %n recorded days.', series[0].entryCount, { sum: series[0].sumText }),
						t('cocalculator', 'Daily average: {average} per recorded day.', { average: series[0].avgText }, { sanitize: false }),
						...(refNumber !== null ? [
							crossedPoint
								? t('cocalculator', 'Reference line “{label}” ({value}) reached on {date}.', { label: refLabel, value: refText, date: crossedPoint.label }, { sanitize: false })
								: series[0].sum.lt(refNumber)
									? t('cocalculator', 'Reference line “{label}”: {value} ({remaining} to target).', { label: refLabel, value: refText, remaining: format({ ...firstTracker.value, n: refNumber.minus(series[0].sum) }) }, { sanitize: false })
									: t('cocalculator', 'Reference line “{label}”: {value} (exceeded by {excess}).', { label: refLabel, value: refText, excess: format({ ...firstTracker.value, n: series[0].sum.minus(refNumber) }) }, { sanitize: false })
						] : [])
					]
				} else {
					chart.total = `Ø ${series[0].avgText}`
					chart.notes = [
						...(metric === 'gesamt' && period.rangeLabel ? [t('cocalculator', 'Period: {range} ({count} {unit}).', { range: period.rangeLabel, count: totalDays, unit: totalDays === 1 ? t('cocalculator', 'day') : t('cocalculator', 'days') }, { sanitize: false })] : []),
						n('cocalculator', 'Average: {average} (from %n recorded day).', 'Average: {average} (from %n recorded days).', series[0].entryCount, { average: series[0].avgText }),
						t('cocalculator', 'Minimum: {min} · Maximum: {max}.', { min: series[0].minText, max: series[0].maxText }, { sanitize: false }),
						...(refNumber !== null ? [t('cocalculator', 'Reference line “{label}”: {value}.', { label: refLabel, value: refText }, { sanitize: false })] : []),
						interpolate ? t('cocalculator', 'The line connects across days without entries.') : t('cocalculator', 'The line leaves gaps on days without entries.')
					]
				}
			} else {
				chart.total = series.map(s => `${s.label}: ${isCumulative ? s.sumText : `Ø ${s.avgText}`}`).join(' · ')
				chart.notes = [
					...(metric === 'gesamt' && period.rangeLabel ? [t('cocalculator', 'Period: {range} ({count} {unit}).', { range: period.rangeLabel, count: totalDays, unit: totalDays === 1 ? t('cocalculator', 'day') : t('cocalculator', 'days') }, { sanitize: false })] : []),
					...series.map(s => t('cocalculator', '“{label}”: {value} from {count} recorded {unit}.', { label: s.label, value: isCumulative ? t('cocalculator', 'total {sum}', { sum: s.sumText }, { sanitize: false }) : t('cocalculator', 'average {average}', { average: s.avgText }, { sanitize: false }), count: s.entryCount, unit: s.entryCount === 1 ? t('cocalculator', 'day') : t('cocalculator', 'days') }, { sanitize: false })),
					...(refNumber !== null ? [t('cocalculator', 'Reference line “{label}”: {value}.', { label: refLabel, value: refText }, { sanitize: false })] : []),
					interpolate ? t('cocalculator', 'The line connects across days without entries.') : t('cocalculator', 'The line leaves gaps on days without entries.')
				]
			}
			return chart
		}
		const dailyAverage = Boolean(config.periods) && config.aggregation === 'daily'
		if (config.breakdown) {
			if (trackers.length !== 1 || !trackers[0].dated) {
				throw new Error(t('cocalculator', 'To analyze time intervals, select a tracker with dated entries.'))
			}
			const source = trackers[0]
			if (!source.numeric && !source.calendar?.numeric) {
				throw new Error(t('cocalculator', 'To run the analysis, select a tracker with numeric values.'))
			}
			const isAverage = config.aggregation === 'average'
			const breakdownType = config.breakdown
			const targetYear = config.breakdownYear ? Number(config.breakdownYear) : null

			const WEEKDAY_NAMES = [t('cocalculator', 'Monday'), t('cocalculator', 'Tuesday'), t('cocalculator', 'Wednesday'), t('cocalculator', 'Thursday'), t('cocalculator', 'Friday'), t('cocalculator', 'Saturday'), t('cocalculator', 'Sunday')]
			const MONTH_NAMES = [t('cocalculator', 'January'), t('cocalculator', 'February'), t('cocalculator', 'March'), 'April', t('cocalculator', 'May'), t('cocalculator', 'June'), t('cocalculator', 'July'), 'August', 'September', t('cocalculator', 'October'), 'November', t('cocalculator', 'December')]
			const QUARTER_NAMES = [t('cocalculator', 'First quarter'), t('cocalculator', 'Second quarter'), t('cocalculator', 'Third quarter'), t('cocalculator', 'Fourth quarter')]
			const QUARTER_DETAILS = [t('cocalculator', 'January – March'), t('cocalculator', 'April – June'), t('cocalculator', 'July – September'), t('cocalculator', 'October – December')]

			let buckets = []
			if (breakdownType === 'weekday') {
				buckets = WEEKDAY_NAMES.map((name, index) => ({
					id: `${source.id}:wday:${index}`,
					label: name,
					period: '',
					detail: name,
					sum: new Decimal(0),
					count: 0
				}))
			} else if (breakdownType === 'month') {
				buckets = MONTH_NAMES.map((name, index) => ({
					id: `${source.id}:month:${index + 1}`,
					label: name,
					period: '',
					detail: targetYear ? `${name} ${targetYear}` : name,
					sum: new Decimal(0),
					count: 0
				}))
			} else if (breakdownType === 'quarter') {
				buckets = QUARTER_NAMES.map((name, index) => ({
					id: `${source.id}:quarter:${index + 1}`,
					label: name,
					period: '',
					detail: QUARTER_DETAILS[index],
					sum: new Decimal(0),
					count: 0
				}))
			} else {
				throw new Error(t('cocalculator', 'Invalid time interval analysis.'))
			}

			const entries = source.calendar?.entries || {}
			let totalEntries = 0
			for (const [iso, raw] of Object.entries(entries)) {
				if (!validChartDate(iso)) continue
				const year = parseInt(iso.slice(0, 4), 10)
				if (targetYear !== null && year !== targetYear) continue

				const num = source.calendar.numeric ? (Number(raw) || 0) : 1
				const val = new Decimal(num)

				if (breakdownType === 'weekday') {
					const dObj = new Date(`${iso}T12:00:00`)
					const dayOfWeek = dObj.getDay()
					const weekdayIndex = (dayOfWeek + 6) % 7
					buckets[weekdayIndex].sum = buckets[weekdayIndex].sum.plus(val)
					buckets[weekdayIndex].count++
					totalEntries++
				} else if (breakdownType === 'month') {
					const monthIndex = parseInt(iso.slice(5, 7), 10) - 1
					if (monthIndex >= 0 && monthIndex < 12) {
						buckets[monthIndex].sum = buckets[monthIndex].sum.plus(val)
						buckets[monthIndex].count++
						totalEntries++
					}
				} else if (breakdownType === 'quarter') {
					const month = parseInt(iso.slice(5, 7), 10)
					const quarterIndex = Math.floor((month - 1) / 3)
					if (quarterIndex >= 0 && quarterIndex < 4) {
						buckets[quarterIndex].sum = buckets[quarterIndex].sum.plus(val)
						buckets[quarterIndex].count++
						totalEntries++
					}
				}
			}

			let overallSum = new Decimal(0)
			chart.items = buckets.map(b => {
				overallSum = overallSum.plus(b.sum)
				const itemVal = isAverage
					? (b.count > 0 ? b.sum.div(b.count).toDecimalPlaces(2) : new Decimal(0))
					: b.sum
				const valueObj = { ...source.value, n: itemVal }
				const text = isAverage
					? (b.count > 0 ? format(valueObj) : '—')
					: format(valueObj)
				const basis = isAverage
					? (b.count > 0 ? n('cocalculator', 'Average from %n recorded day', 'Average from %n recorded days', b.count) : t('cocalculator', 'No entries'))
					: n('cocalculator', '%n recorded day', '%n recorded days', b.count)

				return {
					id: b.id,
					sourceId: source.id,
					label: b.label,
					location: source.location,
					value: valueObj,
					text,
					targetText: '',
					period: b.period,
					detail: b.detail,
					basis,
					running: false,
					percent: 0
				}
			})

			const overallAvg = totalEntries > 0 ? overallSum.div(totalEntries).toDecimalPlaces(2) : new Decimal(0)
			const typeLabels = {
				weekday: t('cocalculator', 'Weekdays'),
				month: t('cocalculator', 'Months'),
				quarter: t('cocalculator', 'Quarters')
			}
			const yearSuffix = targetYear ? ` (${targetYear})` : (breakdownType !== 'weekday' ? t('cocalculator', ' (all years)') : '')
			const calcSuffix = isAverage ? t('cocalculator', ' · daily average') : ''
			chart.subtitle = `${typeLabels[breakdownType]}${yearSuffix}${calcSuffix}`

			if (totalEntries === 0) {
				chart.empty = targetYear ? t('cocalculator', 'No entries in {year} yet.', { year: targetYear }, { sanitize: false }) : t('cocalculator', 'The tracker has no entries yet.')
			}

			chart.total = isAverage
				? `Ø ${format({ ...source.value, n: overallAvg })}`
				: t('cocalculator', 'Total: {total}', { total: format({ ...source.value, n: overallSum }) }, { sanitize: false })

			chart.notes = [
				t('cocalculator', 'Recorded {count} {entries} in the selected period.', { count: totalEntries, entries: totalEntries === 1 ? t('cocalculator', 'entry') : t('cocalculator', 'entries') }, { sanitize: false }),
				isAverage
					? t('cocalculator', 'Average per recorded day. Days without entries are excluded.')
					: t('cocalculator', 'Total for all recorded days ({total}).', { total: format({ ...source.value, n: overallSum }) }, { sanitize: false })
			]
		} else if (config.selection === 'tags') {
			const taggedSources = selected.map(choice => byId.get(choice.id)).filter(Boolean)
			for (const source of taggedSources) {
				if (source.error) throw new Error(`${source.label}: ${source.error}`)
			}
			const eligible = taggedSources.filter(source => numeric(source.value) && ![t('cocalculator', 'Subtotal'), t('cocalculator', 'Area total'), t('cocalculator', 'Tag summary')].includes(source.typeLabel))
			if (!eligible.length) {
				chart.empty = t('cocalculator', 'This sheet has no rows with both #tags and numeric values yet.')
				return chart
			}
			const first = eligible[0].value
			if (config.mode === 'share' && (first.percent || isTemperature(first.unit))) {
				throw new Error(t('cocalculator', 'Percentages and temperatures cannot be totaled meaningfully. Select Compare.'))
			}
			const allowedKeys = Array.isArray(config.tags) && config.tags.length ? new Set(config.tags) : null
			const tagMap = new Map()
			for (const source of eligible) {
				for (const tag of source.tags || []) {
					if (allowedKeys && !allowedKeys.has(tag.key)) continue
					if (!tagMap.has(tag.key)) {
						tagMap.set(tag.key, { key: tag.key, name: tag.name, sources: [], sum: new Decimal(0) })
					}
					const group = tagMap.get(tag.key)
					group.sources.push(source)
					let num
					try {
						num = compatibleNumber(source.value, first)
					} catch {
						throw new Error(t('cocalculator', '“#{tag}” in {location} uses a different unit ({unit}) from the other tags ({other}).', { tag: tag.name, location: source.location, unit: source.value.unit || t('cocalculator', 'no unit'), other: first.unit || t('cocalculator', 'no unit') }, { sanitize: false }))
					}
					group.sum = group.sum.plus(num)
				}
			}
			if (!tagMap.size) {
				chart.empty = t('cocalculator', 'No matching tags found.')
				return chart
			}
			if (config.mode === 'share') {
				for (const group of tagMap.values()) {
					if (group.sum.lt(0)) {
						throw new Error(t('cocalculator', '“#{tag}” has a negative total ({sum}). Shares require nonnegative values. Select Compare.', { tag: group.name, sum: format({ ...first, n: group.sum }) }, { sanitize: false }))
					}
				}
			}
			chart.items = [...tagMap.values()].map(group => {
				const value = { ...first, n: group.sum }
				const count = group.sources.length
				const basis = t('cocalculator', 'From {count} {rows} in the sheet', { count, rows: count === 1 ? t('cocalculator', 'row') : t('cocalculator', 'rows') }, { sanitize: false })
				const detail = group.sources.map(s => s.title ? `${s.title}: ${s.text}` : s.text).join(' · ')
				return {
					id: `tag:${group.key}`,
					sourceId: count === 1 ? group.sources[0].id : undefined,
					tagKey: group.key,
					label: `#${group.name}`,
					location: count === 1 ? group.sources[0].location : t('cocalculator', '{count} rows', { count }, { sanitize: false }),
					value,
					text: format(value),
					targetText: '',
					period: '',
					basis,
					detail,
					running: false,
					percent: 0
				}
			})
			const totalLines = new Set(eligible.flatMap(s => (s.tags || []).filter(t => !allowedKeys || allowedKeys.has(t.key)).map(() => s.id))).size
			chart.subtitle = ''
			chart.notes = [
				t('cocalculator', 'Analysis of {count} {tags} across {lines} {rows} in the sheet.', { count: chart.items.length, tags: chart.items.length === 1 ? t('cocalculator', 'tag') : t('cocalculator', 'tags'), lines: totalLines, rows: totalLines === 1 ? t('cocalculator', 'row') : t('cocalculator', 'rows') }, { sanitize: false })
			]
		} else {
			const usesMetric = trackers.some(source => config.mode !== 'progress' || selected.find(choice => choice.id === source.id)?.target)
			const metric = trackers.length && trackers.every(source => source.dated === false) ? 'gesamt' : config.metric
			if (config.periods && (trackers.length !== 1 || !trackers[0].dated)) throw new Error(t('cocalculator', 'To compare periods, select a tracker with dated entries.'))
			if (usesMetric && !config.periods) {
				const period = resolveChartPeriod(trackers[0], metric, config.range)
				chart.subtitle = period?.label || CHART_METRICS[metric]
				chart.notes = ongoingPeriodNotes([period], trackers[0].calendar?.today, metric)
				chart.metric = metric
				chart.periodOptions = availableChartPeriods(trackers, metric).map(option => option.id === metric ? { ...option, date: chart.subtitle } : option)
				if (metric === 'eigen') chart.periodOptions.push({ id: 'bereich', label: t('cocalculator', 'Change date range'), date: t('cocalculator', 'Change date range') })
				if (trackers.every(source => source.dated)) chart.periodOptions.push({ id: 'auswahl', label: t('cocalculator', 'Select calendar period'), date: t('cocalculator', 'Select calendar period') })
			}
			const comparisonRanges = {}, customComparison = customPeriodComparison(config)
			const sectionDays = config.sameSection && config.periods ? matchingSectionDays(trackers[0], config.metric, config.periods) : 0
			if (config.periods) {
				chart.metric = config.metric
				chart.comparingPeriods = true
				const source = trackers[0], averageKey = AVERAGES[config.metric]
				for (const [index, key] of config.periods.entries()) comparisonRanges[key] = customComparison
					? { start: config.ranges[index].start, end: config.ranges[index].end, label: dateRangeLabel(config.ranges[index].start, config.ranges[index].end), name: config.ranges[index].label?.trim() || (index === 0 ? t('cocalculator', 'First period') : t('cocalculator', 'Second period')) }
					: key === averageKey ? averagePeriod(source, config.metric, config.periods) : resolveChartPeriod(source, key)
				if (dailyAverage && comparisonRanges[averageKey]) comparisonRanges[averageKey].name = comparisonRanges[averageKey].name.replace(AVERAGE_LABELS[averageKey], t('cocalculator', 'Average per day'))
				const compared = config.periods.filter(key => key !== averageKey).map(key => comparisonRanges[key])
				if (sameChartRange(compared[0], compared[1])) throw new Error(t('cocalculator', 'Select two different periods.'))
				if (sectionDays) for (const key of config.periods) comparisonRanges[key] = matchingChartSection(comparisonRanges[key], sectionDays, config.metric)
				chart.subtitle = customComparison ? config.periods.map(key => comparisonRanges[key].label).join(' / ') : chartPeriodRange(comparisonRanges, config.periods, config.metric === 'monat')
				chart.periodOptions = [...new Set([...comparisonKinds(source), config.metric])].filter(id => id !== 'eigen').map(id => ({ id, label: t('cocalculator', 'Compare {period}', { period: PERIOD_KINDS[id] }, { sanitize: false }), date: id === config.metric ? chart.subtitle : t('cocalculator', 'Compare {period}', { period: PERIOD_KINDS[id] }, { sanitize: false }) }))
				chart.periodOptions.push({ id: 'eigen', label: t('cocalculator', 'Two custom periods'), date: customComparison ? chart.subtitle : t('cocalculator', 'Two custom periods') }, { id: 'auswahl', label: t('cocalculator', 'Edit selection'), date: t('cocalculator', 'Edit selection') })
				const notes = []
				if (sectionDays) notes.push(t('cocalculator', 'Matching section: {section} of each period.', { section: sectionDays === 1 ? t('cocalculator', 'the first day') : t('cocalculator', 'the first {days} days', { days: sectionDays }, { sanitize: false }) }, { sanitize: false }))
				else if (config.sameSection && !customComparison) notes.push(t('cocalculator', 'Matching sections are unavailable for this selection. The chart compares both complete periods.'))
				if (dailyAverage) notes.push(t('cocalculator', 'Days without entries are included.'))
				if (customComparison && !dailyAverage && chartRangeDays(config.ranges[0]) !== chartRangeDays(config.ranges[1])) notes.push(t('cocalculator', 'These periods have different lengths. The chart compares their totals.'))
				// Use the chosen periods, not the shorter slices used for matching sections.
				notes.push(...ongoingPeriodNotes(compared, source.calendar.today, config.metric))
				if (config.periods.includes(averageKey) && !comparisonRanges[averageKey]) notes.push(t('cocalculator', 'There is no completed period for the average yet.'))
				chart.notes = notes
			}

			const choices = config.periods ? config.periods.filter(key => comparisonRanges[key]).map(metric => ({ ...selected[0], metric })) : selected
			for (const choice of choices) {
				const source = byId.get(choice.id)
				if (!source) throw new Error(t('cocalculator', 'A selected source is missing. Edit the selection.'))
				if (source.error) throw new Error(`${source.label}: ${source.error}`)
				const comparisonRange = choice.metric ? comparisonRanges[choice.metric] : null
				const valueRange = dailyAverage ? dailyChartRange(comparisonRange, source.calendar.today) : comparisonRange
				if (dailyAverage && !valueRange) throw new Error(t('cocalculator', '“{period}” starts on {date}. Its daily average becomes available on that date.', { period: comparisonRange.name || CHART_METRICS[choice.metric] || comparisonRange.label, date: dateRangeLabel(comparisonRange.start, comparisonRange.start) }, { sanitize: false }))
				let value = source.type === 'tracker' ? trackerPeriodValue(source, choice.metric || metric, config.range, valueRange) : source.value
				if (source.type === 'tracker' && source.dated === false && metric !== 'gesamt' && usesMetric) throw new Error(t('cocalculator', '“{source}” has no dated entries. Select Entire period.', { source: source.label }, { sanitize: false }))
				let target = null, period = choice.metric ? comparisonRanges[choice.metric].label : ''
				if (config.mode === 'progress') {
					if (choice.target?.id) {
						const goalSource = byId.get(choice.target.id)
						if (!goalSource || goalSource.error) throw new Error(t('cocalculator', 'The target for “{source}” is missing or contains an error.', { source: source.label }, { sanitize: false }))
						target = goalSource.type === 'tracker' ? trackerPeriodValue(goalSource, metric, config.range) : goalSource.value
					} else if (choice.target?.value?.trim()) {
						target = parseValue(choice.target.value)
						// A bare goal inherits the source unit: 10 for a day tracker means 10 days.
						if (numeric(target) && !target.unit && !target.percent && numeric(value)) {
							target = { ...target, unit: value.unit, unitSingular: value.unitSingular, percent: Boolean(value.percent), n: value.percent ? target.n.div(100) : target.n }
						}
					}
					else if (source.goal?.n.gt(0)) { target = source.goal; value = source.current; period = source.period }
					if (!numeric(target) || !target.n.gt(0)) throw new Error(t('cocalculator', 'Choose a target greater than zero for “{source}”.', { source: source.label }, { sanitize: false }))
				}
				if (!numeric(value)) throw new Error(t('cocalculator', '“{source}” has no numeric value yet.', { source: source.label }, { sanitize: false }))
				if (config.mode !== 'compare' && value.n.lt(0)) throw new Error(t('cocalculator', 'Shares and progress require nonnegative values. Select Compare for negative values.'))
				if (config.mode === 'share' && (value.percent || isTemperature(value.unit))) throw new Error(t('cocalculator', 'Percentages and temperatures cannot be totaled meaningfully. Select Compare.'))
				let ratio = null
				if (target) {
					try { ratio = compatibleNumber(value, target).div(target.n).times(100) }
					catch { throw new Error(t('cocalculator', 'The target for “{source}” ({target}) is incompatible with the value ({actual}). Use the same unit.', { source: source.label, target: format(target), actual: format(value) }, { sanitize: false })) }
				}
				if (ratio && !Number.isFinite(ratio.toNumber())) throw new Error(t('cocalculator', 'The difference from the target is too large to display.'))
				const label = choice.metric ? CHART_METRICS[choice.metric] || comparisonRanges[choice.metric].name || comparisonRanges[choice.metric].label : source.label
				let text = source.type === 'timer' ? source.text : format(value)
				if (dailyAverage || (choice.metric && comparisonRanges[choice.metric].count)) {
					// Keep the calculated quantity exact; only shorten repeating averages
					// for display, retaining meaningful digits even for very small units.
					text = compactChartValue(value, format)
				}
				if (dailyAverage) text += t('cocalculator', ' per day')
				if (comparisonRange?.section) period = comparisonRange.sections ? comparisonRange.sections.map(section => dateRangeLabel(section.start, section.end)).join('; ') : t('cocalculator', 'Calculated: {actual}', { actual: dateRangeLabel(valueRange.start, valueRange.end) }, { sanitize: false })
				else if (dailyAverage && comparisonRange.end >= source.calendar.today) period = t('cocalculator', 'Calculated: {actual}', { actual: dateRangeLabel(valueRange.start, valueRange.end) }, { sanitize: false })
				if (period === label) period = ''
				if (customComparison || dailyAverage || sectionDays) { const days = chartRangeDays(dailyAverage ? valueRange : comparisonRange); period = [period, `${days} ${days === 1 ? t('cocalculator', 'day') : t('cocalculator', 'days')}`].filter(Boolean).join(' · ') }
				const basis = averageExplanation(comparisonRange, config.metric, dailyAverage)
				chart.items.push({ id: choice.metric ? `${source.id}:${choice.metric}` : source.id, sourceId: source.id, label, ...(source.labelLine && !choice.metric ? { labelLine: source.labelLine } : {}), location: source.location, value, text,
					targetText: target ? format(target) : '', period, basis, running: source.running, percent: ratio?.toNumber() ?? 0, other: Boolean(choice.other) })
			}
			if (config.mode !== 'progress' && !config.periods) {
				const otherItems = chart.items.filter(item => item.other)
				if (otherItems.length > 0) {
					const normalItems = chart.items.filter(item => !item.other)
					const baseUnitValue = normalItems[0]?.value || otherItems[0].value
					let sumOther = new Decimal(0)
					for (const item of otherItems) {
						sumOther = sumOther.plus(compatibleNumber(item.value, baseUnitValue))
					}
					const otherLabel = config.otherLabel?.trim() || t('cocalculator', 'Other')
					const otherValue = { ...baseUnitValue, n: sumOther }
					const allTimers = otherItems.every(item => byId.get(item.sourceId)?.type === 'timer')
					const otherText = allTimers
						? formatExactDuration(sumOther.times(60000).toNumber())
						: format(otherValue)
					const otherSubsources = otherItems.map(item => item.label).join(', ')
					const otherDetails = otherItems.map(item => `${item.label} (${item.text})`).join(', ')
					const combinedItem = {
						id: '_other',
						label: otherLabel,
						location: '',
						value: otherValue,
						text: otherText,
						targetText: '',
						period: '',
						basis: t('cocalculator', 'Group of {count} sources: {sources}.', { count: otherItems.length, sources: otherDetails }, { sanitize: false }),
						subsources: otherSubsources,
						detail: otherSubsources,
						running: otherItems.some(item => item.running),
						isOther: true,
						otherCount: otherItems.length
					}
					chart.items = [...normalItems, combinedItem]
					chart.notes = chart.notes || []
					chart.notes.push(t('cocalculator', '“{label}” groups {count} sources: {sources}.', { label: otherLabel, count: otherItems.length, sources: otherDetails }, { sanitize: false }))
				}
			}
		}
		if (config.mode === 'progress') {
			chart.items.forEach(item => {
				item.exceedsReference = item.percent > 100
				item.width = Math.min(100, item.percent)
				item.start = 0
			})
		} else {
			const first = chart.items[0].value
			const values = chart.items.map(item => compatibleNumber(item.value, first))
			const total = values.reduce((sum, value) => sum.plus(value), new Decimal(0))
			let refValue = null, refNumber = null, refLabel = config.reference?.label?.trim() || '', isStatistical = false
			if (config.reference && (config.mode === 'compare' || config.mode === 'share')) {
				const stat = config.reference.statistic || (config.reference.average ? 'average' : null)
				if (stat) {
					isStatistical = true
					let statN = new Decimal(0)
					if (stat === 'average') {
						statN = chart.items.length > 0 ? total.div(chart.items.length) : new Decimal(0)
						if (!refLabel) refLabel = t('cocalculator', 'Average')
					} else if (stat === 'median') {
						if (values.length > 0) {
							const sorted = [...values].sort((a, b) => a.comparedTo(b))
							const mid = Math.floor(sorted.length / 2)
							statN = sorted.length % 2 === 1 ? sorted[mid] : sorted[mid - 1].plus(sorted[mid]).div(2)
						}
						if (!refLabel) refLabel = t('cocalculator', 'Median')
					} else if (stat === 'min') {
						statN = values.length > 0 ? Decimal.min(...values) : new Decimal(0)
						if (!refLabel) refLabel = t('cocalculator', 'Minimum')
					} else if (stat === 'max') {
						statN = values.length > 0 ? Decimal.max(...values) : new Decimal(0)
						if (!refLabel) refLabel = t('cocalculator', 'Maximum')
					}
					const decimals = Math.max(2, 2 - (statN.e || 0))
					const roundedStat = statN.toDecimalPlaces(decimals)
					refValue = { ...first, n: roundedStat }
					refNumber = roundedStat
				} else if (config.reference.id) {
					const refSource = byId.get(config.reference.id)
					if (!refSource || refSource.error) throw new Error(t('cocalculator', 'The reference source is missing or contains an error.'))
					const rawVal = refSource.type === 'tracker' ? trackerPeriodValue(refSource, metric, config.range) : refSource.value
					if (!numeric(rawVal)) throw new Error(t('cocalculator', 'The reference source “{source}” has no numeric value.', { source: refSource.label }, { sanitize: false }))
					refValue = rawVal
					try {
						refNumber = compatibleNumber(rawVal, first)
					} catch {
						throw new Error(t('cocalculator', 'The reference source “{source}” ({value}) is incompatible with the chart values ({actual}). Use the same unit.', { source: refSource.label, value: format(rawVal), actual: format(first) }, { sanitize: false }))
					}
					if (!refLabel) refLabel = refSource.label
				} else if (config.reference.value?.trim()) {
					let parsed = parseValue(config.reference.value.trim())
					if (numeric(parsed) && !parsed.unit && !parsed.percent && numeric(first)) {
						parsed = { ...parsed, unit: first.unit, unitSingular: first.unitSingular, percent: Boolean(first.percent), n: first.percent ? parsed.n.div(100) : parsed.n }
					}
					if (!numeric(parsed)) throw new Error(t('cocalculator', 'The entered reference value is invalid.'))
					refValue = parsed
					try {
						refNumber = compatibleNumber(parsed, first)
					} catch {
						throw new Error(t('cocalculator', 'The reference value ({reference}) is incompatible with the chart values ({value}). Use the same unit.', { reference: format(parsed), value: format(first) }, { sanitize: false }))
					}
					if (!refLabel) refLabel = config.mode === 'share' ? t('cocalculator', 'Budget') : t('cocalculator', 'Reference')
				}
			}

			let min = Decimal.min(0, ...values), max = Decimal.max(0, ...values)
			if (refNumber !== null && config.mode === 'compare') {
				min = Decimal.min(min, refNumber)
				max = Decimal.max(max, refNumber)
			}
			const span = max.minus(min)
			chart.zero = span.isZero() ? 0 : min.neg().div(span).times(100).toNumber()
			chart.items.forEach((item, i) => {
				item.percent = total.gt(0) ? values[i].div(total).times(100).toNumber() : 0
				item.width = config.mode === 'share' ? item.percent : span.isZero() ? 0 : values[i].abs().div(span).times(100).toNumber()
				item.start = config.mode === 'share' ? 0 : values[i].lt(0) ? chart.zero - item.width : chart.zero
				if (config.mode === 'compare' && refNumber !== null) {
					if (!isStatistical && refNumber.gt(0) && values[i].gt(refNumber)) {
						item.exceedsReference = true
						item.baseWidth = span.isZero() ? 0 : refNumber.minus(Decimal.max(0, min)).div(span).times(100).toNumber()
						item.overhangWidth = span.isZero() ? 0 : values[i].minus(refNumber).div(span).times(100).toNumber()
						item.overhangDeltaText = format({ ...first, n: values[i].minus(refNumber) })
					} else if (!isStatistical && refNumber.lt(0) && values[i].lt(refNumber)) {
						item.exceedsReference = true
						item.baseWidth = span.isZero() ? 0 : Decimal.min(0, max).minus(refNumber).div(span).times(100).toNumber()
						item.overhangWidth = span.isZero() ? 0 : refNumber.minus(values[i]).div(span).times(100).toNumber()
						item.overhangDeltaText = format({ ...first, n: refNumber.minus(values[i]) })
					} else {
						item.exceedsReference = false
						item.baseWidth = item.width
						item.overhangWidth = 0
					}
				}
			})
			if (refNumber !== null && config.mode === 'compare') {
				const refPos = span.isZero() ? chart.zero : refNumber.minus(min).div(span).times(100).toNumber()
				const refText = (refValue && first.unit === refValue.unit) ? format(refValue) : format({ ...first, n: refNumber })
				const above = values.filter(v => v.gt(refNumber)).length
				const below = values.filter(v => v.lt(refNumber)).length
				const equal = values.filter(v => v.eq(refNumber)).length
				chart.reference = {
					label: refLabel,
					value: refValue,
					number: refNumber,
					text: refText,
					position: refPos,
					above,
					below,
					equal,
					...(isStatistical ? { statistic: config.reference.statistic || 'average' } : {})
				}
				chart.notes = chart.notes || []
				chart.notes.push(t('cocalculator', 'Reference line “{label}”: {value}.', { label: refLabel, value: refText }, { sanitize: false }))
				if (chart.items.length > 1) {
					const parts = []
					if (above > 0) parts.push(t('cocalculator', '{count} {items} above', { count: above, items: above === 1 ? t('cocalculator', 'value is') : t('cocalculator', 'values are') }, { sanitize: false }))
					if (below > 0) parts.push(t('cocalculator', '{count} {items} below', { count: below, items: below === 1 ? t('cocalculator', 'value is') : t('cocalculator', 'values are') }, { sanitize: false }))
					if (equal > 0) parts.push(t('cocalculator', '{count} {items} exactly the reference', { count: equal, items: equal === 1 ? t('cocalculator', 'value equals') : t('cocalculator', 'values equal') }, { sanitize: false }))
					if (parts.length > 0) chart.notes.push(t('cocalculator', 'Comparison with the reference line: {comparison}.', { comparison: parts.join(', ') }, { sanitize: false }))
				}
			}
			if (config.mode === 'share') {
				const allTimers = selected.every(choice => byId.get(choice.id)?.type === 'timer')
				chart.total = allTimers ? formatExactDuration(total.times(60000).toNumber()) : format({ ...first, n: total })
				if (refNumber !== null) {
					const refText = (refValue && first.unit === refValue.unit) ? format(refValue) : format({ ...first, n: refNumber })
					const isExceeded = total.gt(refNumber)
					const diff = total.minus(refNumber)
					const diffText = format({ ...first, n: diff.abs() })
					const ratio = refNumber.isZero() ? 0 : total.div(refNumber).times(100).toNumber()
					const overhangPercent = isExceeded && refNumber.gt(0) ? Math.min(100, diff.div(refNumber).times(100).toNumber()) : 0
					const remaining = refNumber.minus(total)
					const remainingText = format({ ...first, n: remaining })
					const formattedRatio = new Intl.NumberFormat(numberFormat, { maximumFractionDigits: 1 }).format(ratio)
					const statusText = isExceeded
						? t('cocalculator', '+{difference} over budget ({percent}%)', { difference: diffText, percent: formattedRatio }, { sanitize: false })
						: t('cocalculator', '{remaining} available ({percent}% used)', { remaining: remainingText, percent: formattedRatio }, { sanitize: false })
					chart.reference = {
						label: refLabel || t('cocalculator', 'Budget'),
						value: refValue,
						number: refNumber,
						text: refText,
						isExceeded,
						diff,
						diffText,
						ratio,
						overhangPercent,
						remaining,
						remainingText,
						statusText
					}
					chart.notes = chart.notes || []
					chart.notes.push(isExceeded
						? t('cocalculator', 'Budget “{label}” ({reference}) exceeded by {difference} ({total} of {limit}).', { label: refLabel || t('cocalculator', 'Budget'), reference: refText, difference: diffText, total: chart.total, limit: refText }, { sanitize: false })
						: t('cocalculator', 'Budget “{label}”: {total} of {limit} used ({remaining} available).', { label: refLabel || t('cocalculator', 'Budget'), total: chart.total, limit: refText, remaining: remainingText }, { sanitize: false })
					)
				}
			}
			if (config.periods) chart.change = periodChange(chart.items, dailyAverage, format)
			if (values.every(value => value.isZero()) && !chart.empty) chart.empty = t('cocalculator', 'No values greater than zero yet.')
		}
	} catch (error) { chart.error = error.message; chart.items = [] }
	chart.colorAssignments = extendChartColors(chart.items, colorAssignments)
	return chart
}
