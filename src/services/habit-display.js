import { getLanguage, translatePlural as n } from '@nextcloud/l10n'

// These labels are presentation data. Source units and ISO dates stay intact.
const locale = getLanguage().replaceAll('_', '-')
const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
const longName = new Intl.DateTimeFormat(locale, { month: 'long' })
const shortName = new Intl.DateTimeFormat(locale, { month: 'short' })
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
const rangeFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, useGrouping: false })
export const formatDecimal = value => numberFormat.format(value)
const localDate = iso => new Date(iso + 'T12:00:00')
export const monthNames = Array.from({ length: 12 }, (_, i) => longName.format(new Date(2024, i, 1, 12)))
export const shortMonth = Array.from({ length: 12 }, (_, i) => shortName.format(new Date(2024, i, 1, 12)))
export const weekdays = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, i + 1, 12)))
export const monthName = (year, month) => monthFormat.format(new Date(year, month - 1, 1, 12))
export const displayDate = iso => dayFormat.format(localDate(iso))
export const dateRange = (first, last) => rangeFormat.formatRange(localDate(first), localDate(last))
export function dateTimeLabel(timestamp) {
	const part = String(timestamp).replace(' ', 'T')
	const date = new Date(part)
	return Number.isFinite(date.getTime()) ? dateTimeFormat.format(date) : String(timestamp)
}
const unitLabels = new Map([
	['Tage', count => n('cocalculator', 'day', 'days', count)],
	['Workouts', count => n('cocalculator', 'workout', 'workouts', count)],
	['Einheiten', count => n('cocalculator', 'unit', 'units', count)],
	['Aufgaben', count => n('cocalculator', 'task', 'tasks', count)],
	['Gläser', count => n('cocalculator', 'glass', 'glasses', count)],
	['Seiten', count => n('cocalculator', 'page', 'pages', count)],
	['Mal', count => n('cocalculator', 'time', 'times', count)],
	['Minuten', count => n('cocalculator', 'minute', 'minutes', count)],
	['Stunden', count => n('cocalculator', 'hour', 'hours', count)],
	['Kilometer', count => n('cocalculator', 'kilometer', 'kilometers', count)],
	['Meter', count => n('cocalculator', 'meter', 'meters', count)],
	['Liter', count => n('cocalculator', 'liter', 'liters', count)],
	['Milliliter', count => n('cocalculator', 'milliliter', 'milliliters', count)],
	['Kilogramm', count => n('cocalculator', 'kilogram', 'kilograms', count)],
	['Gramm', count => n('cocalculator', 'gram', 'grams', count)],
	['Schritte', count => n('cocalculator', 'step', 'steps', count)],
	['Kalorien', count => n('cocalculator', 'calorie', 'calories', count)],
	['Euro', count => n('cocalculator', 'euro', 'euros', count)],
])
export function displayHabitUnit(unit, amount) {
	const label = unitLabels.get(unit)
	// Averages can already be formatted with a locale-specific decimal separator.
	return label ? label(Math.abs(Number(String(amount).replace(',', '.')))) : unit
}
