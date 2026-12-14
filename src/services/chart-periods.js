import { getLanguage, translate as t } from '@nextcloud/l10n'
import Decimal from 'decimal.js'
import { toISODate, getISOWeek, getWeekDates, addDaysToIso } from './habit-rows.js'

export const TREND_METRICS = { '7tage': t('cocalculator', 'Last 7 days'), '14tage': t('cocalculator', 'Last 14 days'), '30tage': t('cocalculator', 'Last 30 days') }
export const CHART_METRICS = { ...TREND_METRICS, woche: t('cocalculator', 'Current week'), vorwoche: t('cocalculator', 'Last week'), monat: t('cocalculator', 'Current month'), vormonat: t('cocalculator', 'Last month'), quartal: t('cocalculator', 'Current quarter'), vorquartal: t('cocalculator', 'Last quarter'), jahr: t('cocalculator', 'Current year'), vorjahr: t('cocalculator', 'Last year'), gesamt: t('cocalculator', 'Entire period'), eigen: t('cocalculator', 'Custom period') }
export const PERIOD_KINDS = { woche: t('cocalculator', 'Weeks'), monat: t('cocalculator', 'Months'), quartal: t('cocalculator', 'Quarters'), jahr: t('cocalculator', 'Years') }
export const AVERAGES = { woche: 'wochenschnitt', monat: 'monatschnitt', quartal: 'quartalschnitt', jahr: 'jahrschnitt' }
export const AVERAGE_LABELS = { wochenschnitt: t('cocalculator', 'Weekly average'), monatschnitt: t('cocalculator', 'Monthly average'), quartalschnitt: t('cocalculator', 'Quarterly average'), jahrschnitt: t('cocalculator', 'Yearly average') }
const previous = { woche: 'vorwoche', monat: 'vormonat', quartal: 'vorquartal', jahr: 'vorjahr' }
export const comparisonPeriods = kind => [kind, previous[kind], AVERAGES[kind]]
const dayFormatter = new Intl.DateTimeFormat(getLanguage().replaceAll('_', '-'), { day: 'numeric', month: 'short', year: 'numeric' })
const monthFormatter = new Intl.DateTimeFormat(getLanguage().replaceAll('_', '-'), { month: 'long', year: 'numeric' })
const localDate = iso => new Date(`${iso}T12:00:00`)
export function validChartDate(iso) {
	return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && iso >= '1000-01-01' && iso <= '9998-12-31' && toISODate(localDate(iso)) === iso
}
export const validChartRange = range => Boolean(range && validChartDate(range.start) && validChartDate(range.end) && range.start <= range.end)
export function dateRangeLabel(start, end, months = false) {
	return (months ? monthFormatter : dayFormatter).formatRange(localDate(start), localDate(end))
}
export function calendarPeriod(kind, iso) {
	const date = localDate(iso), year = date.getFullYear(), month = date.getMonth()
	let start, end, label
	if (kind === 'woche') {
		const week = getISOWeek(date), days = getWeekDates(week.year, week.week)
		start = days[0].iso; end = days[6].iso
	} else {
		const first = kind === 'jahr' ? 0 : kind === 'quartal' ? Math.floor(month / 3) * 3 : month
		const span = kind === 'jahr' ? 12 : kind === 'quartal' ? 3 : 1
		start = toISODate(new Date(year, first, 1, 12)); end = toISODate(new Date(year, first + span, 0, 12))
		label = kind === 'jahr' ? `${year}` : kind === 'quartal' ? t('cocalculator', 'Q{quarter} {year}', { quarter: Math.floor(month / 3) + 1, year }, { sanitize: false }) : monthFormatter.format(date)
	}
	return { start, end, label: label || dateRangeLabel(start, end) }
}
export function isCalendarMetric(key, kind) {
	if (typeof key !== 'string') return false
	const [unit, date, extra] = key.split(':')
	return !extra && Object.hasOwn(PERIOD_KINDS, unit) && (!kind || unit === kind) && validChartDate(date) && calendarPeriod(unit, date).start === date
}
export const validChartMetric = key => Object.hasOwn(CHART_METRICS, key) || isCalendarMetric(key)
export const validComparisonMetric = (key, kind) => comparisonPeriods(kind).includes(key) || isCalendarMetric(key, kind)
export function chartPeriodRange(periods, keys, months = false) {
	const selected = keys.map(key => periods[key]).filter(period => period?.start && period?.end)
	return selected.length ? dateRangeLabel(selected.map(p => p.start).sort()[0], selected.map(p => p.end).sort().at(-1), months) : ''
}
export function chartPeriods(now = new Date()) {
	const today = toISODate(now), periods = { gesamt: { label: CHART_METRICS.gesamt } }
	periods['7tage'] = { start: addDaysToIso(today, -6), end: today, label: dateRangeLabel(addDaysToIso(today, -6), today) }
	periods['14tage'] = { start: addDaysToIso(today, -13), end: today, label: dateRangeLabel(addDaysToIso(today, -13), today) }
	periods['30tage'] = { start: addDaysToIso(today, -29), end: today, label: dateRangeLabel(addDaysToIso(today, -29), today) }
	for (const kind of Object.keys(PERIOD_KINDS)) {
		periods[kind] = calendarPeriod(kind, today)
		periods[previous[kind]] = calendarPeriod(kind, addDaysToIso(periods[kind].start, -1))
	}
	// The source-specific averages below limit these windows to recorded history.
	periods.wochenschnitt = { start: addDaysToIso(periods.woche.start, -28), end: addDaysToIso(periods.woche.start, -1) }
	periods.wochenschnitt.label = dateRangeLabel(periods.wochenschnitt.start, periods.wochenschnitt.end)
	return periods
}
export function recordedPeriods(source, kind, includeCurrent = false) {
	const starts = new Set((source?.calendar?.dates || []).map(date => calendarPeriod(kind, date).start))
	if (includeCurrent && source?.calendar) starts.add(calendarPeriod(kind, source.calendar.today).start)
	return [...starts].sort().reverse().map(start => ({ id: `${kind}:${start}`, ...calendarPeriod(kind, start) }))
}
export const comparisonKinds = source => Object.keys(PERIOD_KINDS).filter(kind => recordedPeriods(source, kind).length >= 2)
export function resolveChartPeriod(source, metric, range) {
	if (metric === 'eigen') return validChartRange(range) ? { ...range, label: dateRangeLabel(range.start, range.end) } : null
	if (isCalendarMetric(metric)) return calendarPeriod(metric.split(':')[0], metric.split(':')[1])
	if (metric === 'gesamt') {
		if (source?.periods?.gesamt?.start && source?.periods?.gesamt?.end) return source.periods.gesamt
		const dates = Object.keys(source?.calendar?.entries || {}).filter(validChartDate).sort()
		if (dates.length) {
			const start = dates[0], end = dates.at(-1)
			return { start, end, label: CHART_METRICS.gesamt, rangeLabel: dateRangeLabel(start, end) }
		}
		return source?.periods?.gesamt || { label: CHART_METRICS.gesamt }
	}
	return source?.periods?.[metric] || null
}
export function averagePeriod(source, kind, keys = [kind]) {
	const first = source?.calendar?.dates[0]
	if (!first) return null
	const selected = keys.filter(key => key !== AVERAGES[kind]).map(key => resolveChartPeriod(source, key)).filter(Boolean)
	const latest = selected.sort((a, b) => b.start.localeCompare(a.start))[0] || source.periods[kind]
	// For historical comparisons, the baseline ends with the later selected period.
	// A period still in progress is never included in its own baseline.
	const before = latest.end < source.calendar.today ? addDaysToIso(latest.end, 1) : latest.start
	let cursor = addDaysToIso(before, -1), count = 0, start
	const earliest = calendarPeriod(kind, first).start
	while (count < 4) {
		const period = calendarPeriod(kind, cursor)
		if (period.start < earliest || period.end >= source.calendar.today) break
		start = period.start; count++; cursor = addDaysToIso(start, -1)
	}
	if (!count) return null
	const end = addDaysToIso(before, -1)
	return { start, end, count, label: dateRangeLabel(start, end), name: `${AVERAGE_LABELS[AVERAGES[kind]]} (${count} ${count === 1 ? { woche: t('cocalculator', 'week'), monat: t('cocalculator', 'month'), quartal: t('cocalculator', 'quarter'), jahr: t('cocalculator', 'year') }[kind] : PERIOD_KINDS[kind]})` }
}
export function trackerPeriodValue(source, metric, range, periodOverride) {
	if (metric === 'gesamt') return source.metrics.gesamt
	const period = periodOverride || resolveChartPeriod(source, metric, range)
	if (!period || !source.dated) return null
	let sum = new Decimal(0)
	for (const [date, value] of Object.entries(source.calendar.entries)) {
		if (date < period.start || date > period.end || (period.sections && !period.sections.some(section => date >= section.start && date <= section.end))) continue
		sum = sum.plus(source.calendar.numeric ? Number(value) || 0 : 1)
	}
	return { ...source.metrics.gesamt, n: sum.div(period.count || 1) }
}
export function trackerChartMetrics(spec, total, periods, now = new Date()) {
	const dated = spec && spec.options?.mode !== 'count' && !Array.isArray(spec.entries)
	if (!dated || !total) return { dated: false, numeric: false, metrics: { gesamt: total }, periods }
	const numeric = spec.options?.valueType === 'number'
	const entries = Object.fromEntries(Object.entries(spec.entries || {}).filter(([date, value]) => validChartDate(date) && value != null && value !== false && value !== '' && (numeric || Boolean(value))))
	const source = { dated: true, numeric, metrics: { gesamt: total }, periods: { ...periods }, calendar: { entries, numeric, dates: Object.keys(entries).filter(date => date <= toISODate(now)).sort(), today: toISODate(now) } }
	const recordedDates = Object.keys(entries).sort()
	if (recordedDates.length) {
		const start = recordedDates[0], end = recordedDates.at(-1)
		source.periods.gesamt = { start, end, label: CHART_METRICS.gesamt, rangeLabel: dateRangeLabel(start, end) }
	}
	for (const key of Object.keys(periods).filter(key => key !== 'gesamt' && key !== 'wochenschnitt')) source.metrics[key] = trackerPeriodValue(source, key)
	for (const kind of Object.keys(PERIOD_KINDS)) {
		const average = averagePeriod(source, kind)
		source.periods[AVERAGES[kind]] = average
		source.metrics[AVERAGES[kind]] = average ? trackerPeriodValue(source, AVERAGES[kind], null, average) : null
	}
	return source
}
export function availableChartPeriods(trackers, selected, mode = 'compare') {
	const dated = trackers.length && trackers.every(source => source.dated)
	const result = Object.entries(CHART_METRICS).filter(([key]) => {
		if (Object.hasOwn(TREND_METRICS, key)) return mode === 'trend'
		return key === 'gesamt' || (dated && (!key.startsWith('vor') || trackers.some(source => source.calendar.dates.some(date => date >= source.periods[key].start && date <= source.periods[key].end))))
	})
	if (selected && validChartMetric(selected) && !result.some(([key]) => key === selected)) result.push([selected, CHART_METRICS[selected] || resolveChartPeriod(trackers[0], selected)?.label || selected])
	return result.map(([id, label]) => ({ id, label, date: resolveChartPeriod(trackers[0] || {}, id)?.label || label }))
}
export function defaultComparison(source, kind) {
	if (!source?.periods?.[kind]) return []
	const recorded = recordedPeriods(source, kind)
	const current = source.periods[kind], prior = source.periods[previous[kind]]
	const keys = [current, prior].every(period => recorded.some(item => item.start === period.start)) ? [kind, previous[kind]] : recorded.slice(0, 2).map(item => item.id)
	if (keys.length >= 2 && averagePeriod(source, kind, keys)) keys.push(AVERAGES[kind])
	return keys
}

export const CUSTOM_PERIODS = ['erster', 'zweiter']
export const customPeriodComparison = config => config.metric === 'eigen' && Boolean(config.periods)

/** Swap the comparison pair without moving an optional baseline or losing custom labels. */
export function swapChartPeriods(config) {
	if (!config.periods || config.periods.length < 2) return config
	if (customPeriodComparison(config)) return { ...config, ranges: [...config.ranges].reverse().map(range => ({ ...range })) }
	return { ...config, periods: [config.periods[1], config.periods[0], ...config.periods.slice(2)] }
}
export const sameChartRange = (a, b) => a?.start === b?.start && a?.end === b?.end
export function chartRangeDays(range) {
	if (range.sections) return range.sections.reduce((sum, section) => sum + chartRangeDays(section), 0)
	// UTC calendar dates avoid 23/25-hour days at daylight-saving boundaries.
	return Math.round((Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / 86400000) + 1
}
export function dailyChartRange(range, today) {
	if (range.start > today) return null
	const end = range.end > today ? today : range.end
	return { ...range, end, count: chartRangeDays({ ...range, end }) }
}
// Match elapsed calendar-day counts, independent of DST and the order of the pair.
export function matchingSectionDays(source, kind, keys = []) {
	if (!Object.hasOwn(PERIOD_KINDS, kind) || !source?.calendar) return 0
	const ranges = keys.filter(key => key !== AVERAGES[kind]).map(key => resolveChartPeriod(source, key))
	if (ranges.length !== 2 || !ranges.every(validChartRange)) return 0
	const running = ranges.find(range => range.start <= source.calendar.today && range.end >= source.calendar.today)
	if (!running || ranges.some(range => range.start > source.calendar.today)) return 0
	return Math.min(chartRangeDays({ start: running.start, end: source.calendar.today }), ...ranges.map(chartRangeDays))
}
export function matchingChartSection(range, days, kind) {
	if (!days || !range) return range
	if (range.count) {
		// Baseline periods are disjoint once their ends are shortened.
		const sections = []
		let cursor = range.start
		while (cursor <= range.end) {
			const full = calendarPeriod(kind, cursor)
			sections.push(matchingChartSection(full, days, kind))
			cursor = addDaysToIso(full.end, 1)
		}
		return { ...range, sections, section: true }
	}
	return { ...range, end: addDaysToIso(range.start, Math.min(days, chartRangeDays(range)) - 1), section: true }
}
export function customComparisonRanges(source, config = {}) {
	if (config.ranges?.length === 2) return config.ranges.map(range => ({ ...range }))
	const existing = (config.periods || []).slice(0, 2).map(key => resolveChartPeriod(source, key))
	if (existing.length === 2 && existing.every(validChartRange)) return existing.map(({ start, end }) => ({ start, end }))
	const selected = resolveChartPeriod(source, config.metric, config.range)
	const range = validChartRange(selected) ? selected : source?.periods?.monat || chartPeriods().monat
	const previousYear = iso => {
		const date = localDate(iso), year = Math.max(1000, date.getFullYear() - 1), month = date.getMonth()
		return toISODate(new Date(year, month, Math.min(date.getDate(), new Date(year, month + 1, 0).getDate()), 12))
	}
	return [{ start: range.start, end: range.end }, { start: previousYear(range.start), end: previousYear(range.end) }]
}
export function comparisonSetup(source, kind, config = {}) {
	return kind === 'eigen' ? { metric: kind, periods: [...CUSTOM_PERIODS], ranges: customComparisonRanges(source, config) }
		: { metric: kind, periods: defaultComparison(source, kind) }
}
export function groupedChartPeriods(options, comparing = false) {
	const labels = comparing ? [
		t('cocalculator', 'Calendar comparisons'), t('cocalculator', 'Custom selection'),
	] : [t('cocalculator', 'Current'), t('cocalculator', 'Past'), t('cocalculator', 'Custom selection')]
	const groups = labels.map(label => ({ label, options: [] }))
	for (const option of options) {
		const calendar = Object.hasOwn(PERIOD_KINDS, option.id)
		const index = comparing ? (calendar ? 0 : 1)
			: (calendar || ['7tage', '14tage', '30tage'].includes(option.id)) ? 0 : option.id.startsWith('vor') ? 1 : 2
		groups[index].options.push(option)
	}
	return groups.filter(group => group.options.length)
}
