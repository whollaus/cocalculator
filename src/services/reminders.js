function weekMondayStart(date) {
	const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate())
	const offset = (monday.getDay() + 6) % 7
	monday.setDate(monday.getDate() - offset)
	return monday
}

function isSameDay(left, right) {
	return left.getDate() === right.getDate()
		&& left.getMonth() === right.getMonth()
		&& left.getFullYear() === right.getFullYear()
}

function isSameWeek(left, right) {
	return weekMondayStart(left).getTime() === weekMondayStart(right).getTime()
}

function formatShortPresetTime(date, now, locale = 'de') {
	const options = { hour: '2-digit', minute: '2-digit' }
	if (!isSameDay(date, now)) options.weekday = 'short'
	if (!isSameWeek(date, now)) {
		options.month = 'short'
		options.day = 'numeric'
	}
	if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric'
	return date.toLocaleString(locale, options)
}

export function formatReminderDateTime(value, locale = 'de') {
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return ''
	const now = new Date()
	const options = {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		hour: '2-digit',
		minute: '2-digit',
	}
	if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric'
	return date.toLocaleString(locale, options)
}

export function reminderPresets(now = new Date(), locale = 'de') {
	const base = new Date(now)
	const candidates = [
		{
			id: 'later-today',
			label: 'Später heute',
			build: () => {
				const cutoff = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 17, 0, 0, 0)
				if (base >= cutoff) return null
				return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 18, 0, 0, 0)
			},
		},
		{
			id: 'tomorrow',
			label: 'Morgen',
			build: () => new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, 8, 0, 0, 0),
		},
		{
			id: 'this-weekend',
			label: 'Dieses Wochenende',
			build: () => {
				if ([5, 6, 0].includes(base.getDay())) return null
				const monday = weekMondayStart(base)
				monday.setDate(monday.getDate() + 5)
				monday.setHours(8, 0, 0, 0)
				return monday
			},
		},
		{
			id: 'next-week',
			label: 'Nächste Woche',
			build: () => {
				if (base.getDay() === 0) return null
				const monday = weekMondayStart(base)
				monday.setDate(monday.getDate() + 7)
				monday.setHours(8, 0, 0, 0)
				return monday
			},
		},
	]

	return candidates
		.map(entry => {
			const date = entry.build()
			if (!date) return null
			return {
				id: entry.id,
				label: entry.label,
				date,
				shortTime: formatShortPresetTime(date, base, locale),
				fullTime: formatReminderDateTime(date, locale),
			}
		})
		.filter(Boolean)
}

export function defaultCustomReminderDate(now = new Date()) {
	const target = new Date(now)
	target.setHours(target.getHours() + 2, 0, 0, 0)
	return target
}

export function toDateTimeLocalValue(value) {
	const date = value instanceof Date ? value : new Date(value)
	if (Number.isNaN(date.getTime())) return ''
	const pad = n => String(n).padStart(2, '0')
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function parseDateTimeLocalValue(value) {
	const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(value || '').trim())
	if (!match) return null
	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	const hour = Number(match[4])
	const minute = Number(match[5])
	const date = new Date(year, month - 1, day, hour, minute, 0, 0)
	if (
		Number.isNaN(date.getTime())
		|| date.getFullYear() !== year
		|| date.getMonth() !== month - 1
		|| date.getDate() !== day
		|| date.getHours() !== hour
		|| date.getMinutes() !== minute
	) {
		return null
	}
	return date
}

export function isFilesRemindersEnabled() {
	return typeof document !== 'undefined' && document.getElementById('cocalculator-app')?.dataset?.filesReminders === '1'
}
