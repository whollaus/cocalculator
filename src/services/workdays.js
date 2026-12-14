import { translate as t } from '@nextcloud/l10n'
const fail = message => { throw new Error(message) }
const weekday = day => ((day + 3) % 7 + 7) % 7 // Monday = 0, civil epoch days
const queries = new Map([
	['arbeitstag', 'days'], ['arbeitstage', 'days'], ['arbeitstagen', 'days'], ['workdays', 'days'], ['businessdays', 'days'],
	['arbeitsstunden', 'hours'], ['workhours', 'hours'],
])
export const workdayQuery = name => queries.get(name.toLocaleLowerCase('de'))

// Dates use the same (start, end] interval as ordinary date subtraction.
// Complete weeks are counted in constant time; at most six days remain.
export function countWorkdays(start, end, inclusive = false) {
	if (end < start) return -countWorkdays(end, start, inclusive)
	const first = start + (inclusive ? 0 : 1), length = end - first + 1
	let count = Math.floor(length / 7) * 5
	for (let i = 0; i < length % 7; i++) if (weekday(first + i) < 5) count++
	return count
}

export function shiftWorkdays(day, amount) {
	if (!amount.isInteger() || amount.abs().gt(120000)) fail(t('cocalculator', 'Workdays require a bounded whole number'))
	const direction = amount.isNegative() ? -1 : 1
	let remaining = amount.abs().toNumber(), result = day
	if (!remaining) return result
	if (weekday(result) >= 5) {
		do { result += direction } while (weekday(result) >= 5)
		remaining--
	}
	result += direction * Math.floor(remaining / 5) * 7
	remaining %= 5
	while (remaining) {
		result += direction
		if (weekday(result) < 5) remaining--
	}
	return result
}

function hoursPerDay(arg, unitInfo, D) {
	if (!arg) return new D(8)
	if (arg.kind || arg.percent) fail(t('cocalculator', 'Enter hours per workday as a number or a fixed duration'))
	const unit = unitInfo(arg.unit, D)
	if (arg.unit && !(unit.dimensions.time === 1 && Object.keys(unit.dimensions).length === 1)) fail(t('cocalculator', 'Enter hours per workday as a number or a fixed duration'))
	const hours = arg.unit ? arg.n.times(unit.factor).div(3600) : arg.n
	if (!hours.isFinite() || hours.lte(0) || hours.gt(24)) fail(t('cocalculator', 'A workday must be longer than zero and at most 24 hours'))
	return hours
}

export function workdaySpan(mode, a, b, inclusive, value, dailyHours = null, unitInfo, D) {
	if (a.kind !== 'date' || b.kind !== 'date') fail(t('cocalculator', 'Workdays and working hours require two dates'))
	const count = new D(countWorkdays(a.n.toNumber(), b.n.toNumber(), inclusive))
	return mode === 'hours' ? value(count.times(hoursPerDay(dailyHours, unitInfo, D)), 'h') : value(count, 'Arbeitstage')
}

export function workdayFunction(name, args, value, unitInfo, D) {
	const mode = workdayQuery(name), inclusive = name === 'inclusiveworkdays'
	if (args.length >= 2 && args[0].kind === 'date' && args[1].kind === 'date') {
		if (args.length > (mode === 'hours' ? 3 : 2)) fail(t('cocalculator', 'Too many arguments for this working-time calculation'))
		return workdaySpan(mode, args[0], args[1], inclusive, value, args[2], unitInfo, D)
	}
	if (inclusive || args.length < 1 || args.length > 2) fail(t('cocalculator', '{name}() requires two dates or a duration with optional hours per workday', { name }))
	const quantity = args[0]
	if (quantity.kind || quantity.percent) fail(t('cocalculator', 'Converting working time requires a compatible duration'))
	const unit = unitInfo(quantity.unit, D), daily = hoursPerDay(args[1], unitInfo, D)
	if (mode === 'hours' && unit.dimensions.workday) return value(quantity.n.times(daily), 'h')
	if (mode === 'days' && unit.dimensions.time === 1 && Object.keys(unit.dimensions).length === 1) return value(quantity.n.times(unit.factor).div(3600).div(daily), 'Arbeitstage')
	fail(mode === 'hours' ? t('cocalculator', 'workhours() requires workdays or two dates') : t('cocalculator', 'workdays() requires a fixed duration or two dates'))
}
