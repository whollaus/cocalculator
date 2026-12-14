import { translate as t } from '@nextcloud/l10n'
import { shiftWorkdays } from './workdays.js'
import { quotedRanges } from './tags.js'

const DAY_MS = 86400000
const fail = message => { throw new Error(message) }
const relativeDays = new Map([['heute', 0], ['morgen', 1], ['übermorgen', 2], ['gestern', -1], ['vorgestern', -2], ['today', 0], ['tomorrow', 1], ['yesterday', -1]])
const clockNames = new Set(['jetzt', 'now'])
export const temporalName = name => relativeDays.has(name.toLocaleLowerCase('de')) || clockNames.has(name.toLocaleLowerCase('de'))
const calendarQueries = new Map([['wochentag', 'weekday'], ['weekday', 'weekday'], ['kalenderwoche', 'weeknum'], ['kw', 'weeknum'], ['weeknum', 'weeknum'], ['tageimmonat', 'monthdays'], ['daysinmonth', 'monthdays'], ['tageimquartal', 'quarterdays'], ['daysinquarter', 'quarterdays']])
export const calendarQuery = name => calendarQueries.get(name.toLocaleLowerCase('de'))
// Includes implicit origins ("in 5 Tagen"). A conversion containing "in" may
// refresh too; this only re-evaluates results, never changes the document.
export const hasRelativeTemporalText = source => /(?<![\p{L}\p{N}_])(?:heute|morgen|übermorgen|gestern|vorgestern|jetzt|today|tomorrow|yesterday|now|in|vor|bis|seit|wochentag|weekday|kalenderwoche|kw|weeknum|tageimmonat|daysinmonth|tageimquartal|daysinquarter)(?![\p{L}\p{N}_])/iu.test(source)

export function calendarDay(year, month, day) {
	if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) fail(t('cocalculator', 'Invalid date'))
	const date = new Date(0)
	date.setUTCFullYear(year, month - 1, day)
	date.setUTCHours(0, 0, 0, 0)
	if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) fail(t('cocalculator', 'Invalid date'))
	return date.getTime() / DAY_MS
}

export function dateLiteral(source) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(source) || /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(source)
	if (!match) fail(t('cocalculator', 'Enter the date as DD.MM.YYYY or YYYY-MM-DD'))
	return source.includes('-') ? calendarDay(+match[1], +match[2], +match[3]) : calendarDay(+match[3], +match[2], +match[1])
}
export function clockLiteral(source) {
	const [hour, minute, second = 0] = source.split(':').map(Number)
	if (hour > 23 || minute > 59 || second > 59) fail(t('cocalculator', 'Invalid time (00:00 to 23:59:59)'))
	return hour * 3600 + minute * 60 + second
}

export function calendarContext(settings = {}, now = new Date()) {
	let formatter
	try { formatter = new Intl.DateTimeFormat('en-GB', { timeZone: settings.timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) }
	catch { fail(t('cocalculator', 'Invalid sheet time zone')) }
	const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]))
	return { day: calendarDay(+parts.year, +parts.month, +parts.day), clock: +parts.hour * 3600 + +parts.minute * 60 + +parts.second }
}
export function relativeTemporal(name, context, value) {
	const normalized = name.toLocaleLowerCase('de')
	if (clockNames.has(normalized)) return { ...value(Math.floor(context.clock / 60) * 60), kind: 'clock' }
	return { ...value(context.day + relativeDays.get(normalized)), kind: 'date' }
}

export function implicitTemporalOrigin(duration, unitInfo, D) {
	if (duration.kind === 'period') return 'heute'
	const unit = unitInfo(duration.unit, D)
	if (duration.kind || duration.percent || !(unit.dimensions.workday || unit.dimensions.calendar || unit.dimensions.time === 1 && Object.keys(unit.dimensions).length === 1)) fail(t('cocalculator', 'A time offset requires a duration, e.g. 5 Tage or 30 Minuten'))
	return unit.dimensions.workday || unit.dimensions.calendar || unit.factor.gte(86400) ? 'heute' : 'jetzt'
}

export function calendarInformation(mode, date, value) {
	if (date.kind !== 'date') fail(t('cocalculator', 'This calendar calculation requires a date'))
	if (mode === 'weekday') return { ...value(date.n), kind: 'weekday' }
	const day = date.n.toNumber(), current = new Date(day * DAY_MS)
	if (mode === 'weeknum') {
		const thursday = day + 3 - (current.getUTCDay() + 6) % 7
		const year = new Date(thursday * DAY_MS).getUTCFullYear(), january4 = calendarDay(year, 1, 4)
		const firstThursday = january4 + 3 - (new Date(january4 * DAY_MS).getUTCDay() + 6) % 7
		return value(1 + (thursday - firstThursday) / 7)
	}
	const year = current.getUTCFullYear(), month = current.getUTCMonth()
	const firstMonth = mode === 'quarterdays' ? Math.floor(month / 3) * 3 : month
	const end = new Date(0)
	end.setUTCFullYear(year, firstMonth + (mode === 'quarterdays' ? 3 : 1), 1)
	return value(end.getTime() / DAY_MS - calendarDay(year, firstMonth + 1, 1), 'Tage')
}

export function inclusiveDateInterval(a, b, value) {
	if (a.kind !== 'date' || b.kind !== 'date') fail(t('cocalculator', '“inklusive” requires two dates and counts both endpoints'))
	const difference = b.n.minus(a.n)
	return value(difference.plus(difference.isNegative() ? -1 : 1), 'Tage')
}

function durationParts(quantity, unitInfo, D) {
	if (quantity.kind === 'period') return { months: quantity.n, seconds: quantity.seconds }
	if (quantity.kind || quantity.percent) return null
	const unit = unitInfo(quantity.unit, D)
	if (unit.dimensions.calendar) return { months: quantity.n.times(unit.factor), seconds: new D(0) }
	if (unit.dimensions.time === 1 && Object.keys(unit.dimensions).length === 1) return { months: new D(0), seconds: quantity.n.times(unit.factor) }
	return null
}

// A mixed calendar period retains calendar months and fixed seconds separately.
// Combining years/months before shifting avoids repeated month-end clamping.
export function combinedCalendarDuration(a, b, subtract, value, unitInfo, D) {
	const left = durationParts(a, unitInfo, D), right = durationParts(b, unitInfo, D)
	if (!left || !right || !left.months.isFinite() || !right.months.isFinite()) return null
	if (a.kind !== 'period' && b.kind !== 'period') {
		const leftCalendar = Boolean(unitInfo(a.unit, D).dimensions.calendar), rightCalendar = Boolean(unitInfo(b.unit, D).dimensions.calendar)
		if (leftCalendar && rightCalendar && a.unit !== b.unit) return value(subtract ? left.months.minus(right.months) : left.months.plus(right.months), 'Monate')
		if (leftCalendar === rightCalendar) return null
	}
	const seconds = subtract ? left.seconds.minus(right.seconds) : left.seconds.plus(right.seconds)
	if (!seconds.isFinite() || seconds.abs().gt('1e1000')) fail(t('cocalculator', 'Result outside the supported range'))
	return { ...value(subtract ? left.months.minus(right.months) : left.months.plus(right.months)), kind: 'period', seconds }
}

export function calendarPeriodText(quantity, numeric, source = false) {
	if (source) return `(${numeric(quantity.n)} Monate + ${numeric(quantity.seconds)} s)`
	const parts = []
	if (!quantity.n.isZero()) parts.push(`${numeric(quantity.n)} ${quantity.n.abs().eq(1) ? 'Monat' : 'Monate'}`)
	if (!quantity.seconds.isZero()) {
		const factor = quantity.seconds.mod(86400).isZero() ? 86400 : quantity.seconds.mod(3600).isZero() ? 3600 : quantity.seconds.mod(60).isZero() ? 60 : 1
		const n = quantity.seconds.div(factor), unit = factor === 86400 ? (n.abs().eq(1) ? 'Tag' : 'Tage') : factor === 3600 ? 'h' : factor === 60 ? 'min' : 's'
		parts.push(`${numeric(n)} ${unit}`)
	}
	return parts.join(' und ') || '0 Monate'
}

export function shiftedDate(day, amount, unit) {
	if (!amount.isInteger() || amount.abs().gt(120000)) fail(t('cocalculator', 'Calendar calculations require a bounded whole number'))
	const date = new Date(day * DAY_MS)
	if (unit.dimensions.workday) {
		const result = new Date(shiftWorkdays(day, amount) * DAY_MS)
		return calendarDay(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate())
	}
	if (unit.dimensions.calendar) {
		const month = date.getUTCFullYear() * 12 + date.getUTCMonth() + amount.times(unit.factor).toNumber()
		const year = Math.floor(month / 12), monthIndex = ((month % 12) + 12) % 12
		const end = new Date(0)
		end.setUTCFullYear(year, monthIndex + 1, 0)
		return calendarDay(year, monthIndex + 1, Math.min(date.getUTCDate(), end.getUTCDate()))
	}
	if (unit.dimensions.time !== 1 || Object.keys(unit.dimensions).length !== 1 || !amount.times(unit.factor).mod(86400).isZero()) fail(t('cocalculator', 'Shift a date by whole days, weeks, months or years'))
	const result = new Date((day + amount.times(unit.factor).div(86400).toNumber()) * DAY_MS)
	return calendarDay(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate())
}

export function temporalOperation(a, b, op, value, unitInfo, D) {
	if (!a.kind && !b.kind) return null
	if (a.kind === 'weekday' || b.kind === 'weekday') fail(t('cocalculator', 'A weekday cannot be used as a number'))
	if (a.kind === 'period' || b.kind === 'period') {
		if (a.kind === 'period' && b.kind === 'date' && op === '+') return temporalOperation(b, a, op, value, unitInfo, D)
		if (a.kind !== 'date' || b.kind !== 'period' || !['+', '-'].includes(op)) fail(t('cocalculator', 'A mixed calendar period requires a date and + or −'))
		const sign = op === '-' ? -1 : 1
		const monthDay = shiftedDate(a.n.toNumber(), b.n.times(sign), unitInfo('Monate', D))
		const result = shiftedDate(monthDay, b.seconds.times(sign).div(86400), unitInfo('Tage', D))
		return { ...value(result), kind: 'date' }
	}
	if (a.kind === b.kind && ['-', 'bis'].includes(op)) {
		if (a.kind === 'date') return value(op === 'bis' ? b.n.minus(a.n) : a.n.minus(b.n), 'Tage')
		const seconds = op === 'bis' ? b.n.minus(a.n).plus(86400).mod(86400) : a.n.minus(b.n)
		return value(seconds.div(3600), 'h')
	}
	if (op === '+' && !a.kind && b.kind) return temporalOperation(b, a, op, value, unitInfo, D)
	if (!a.kind || b.kind || !['+', '-'].includes(op) || b.percent) fail(t('cocalculator', 'Use a compatible duration with a date or time'))
	const unit = unitInfo(b.unit, D), amount = op === '-' ? b.n.neg() : b.n
	if (a.kind === 'date') return { ...value(shiftedDate(a.n.toNumber(), amount, unit)), kind: 'date' }
	if (!unit.dimensions.time || Object.keys(unit.dimensions).length !== 1) fail(t('cocalculator', 'A time requires a fixed duration, e.g. hours or minutes'))
	const seconds = a.n.plus(amount.times(unit.factor))
	if (!seconds.isInteger()) fail(t('cocalculator', 'Times support whole seconds'))
	return { ...value(seconds.mod(86400).plus(86400).mod(86400)), kind: 'clock' }
}

export function temporalText(quantity, iso = false) {
	if (quantity.kind === 'clock') {
		const seconds = quantity.n.toNumber()
		const hour = String(Math.floor(seconds / 3600)).padStart(2, '0'), minute = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')
		return `${hour}:${minute}${seconds % 60 ? ':' + String(seconds % 60).padStart(2, '0') : ''}`
	}
	const date = new Date(quantity.n.toNumber() * DAY_MS)
	if (quantity.kind === 'weekday') return (iso ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'])[date.getUTCDay()]
	const year = String(date.getUTCFullYear()).padStart(4, '0'), month = String(date.getUTCMonth() + 1).padStart(2, '0'), day = String(date.getUTCDate()).padStart(2, '0')
	return iso ? `${year}-${month}-${day}` : `${day}.${month}.${year}`
}

// A time's colon is part of the literal, including inside function arguments.
// Keep any other colon available for the existing "Label: calculation" syntax.
// Colons inside brackets/parentheses/braces or strings are never top-level line labels.
export function expressionLabelIndex(source) {
	const clocks = [...source.matchAll(/\b\d{1,2}:\d{2}(?::\d{2})?/g)]
	const strings = quotedRanges(source)
	let depth = 0
	for (let i = 0; i < source.length; i++) {
		const char = source[i]
		if (strings.some(range => i >= range.from && i < range.to)) continue
		if (char === '(' || char === '[' || char === '{') {
			depth++
			continue
		}
		if (char === ')' || char === ']' || char === '}') {
			if (depth > 0) depth--
			continue
		}
		if (char === ':' && depth === 0) {
			if (!clocks.some(clock => i >= clock.index && i < clock.index + clock[0].length)) return i
		}
	}
	return -1
}
