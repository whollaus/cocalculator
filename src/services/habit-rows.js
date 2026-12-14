import { translate as t } from '@nextcloud/l10n'
import { inflectedUnit } from './units.js'
// Habit tracker rows store title, checked dates/values, and optional targets
// directly in source text. No sidecar state is required, preserving full undo/redo,
// copy/paste, encryption, and export compatibility.

export const MAX_HABIT_TITLE = 180
export const HABIT_COLORS = ['blue', 'green', 'orange', 'red', 'purple', 'gray']

export const isHabitExpression = source => /^(?:[\p{L}_][\p{L}\p{N}_]*\s*=\s*)?(?:tracker|habit|gewohnheit)\s*\(/iu.test(String(source || '').trim())
export const hasHabitText = source => /(?:^|\n)\s*(?:[\p{L}_][\p{L}\p{N}_]*\s*=\s*)?(?:tracker|habit|gewohnheit)\s*\(/iu.test(String(source || ''))

export function habitTitle(text) {
	return String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_HABIT_TITLE)
}

export const MONTH_NAMES_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
export const MONTH_SHORT_DE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const WEEKDAY_NAMES_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

export function toISODate(d) {
	const date = d instanceof Date ? d : new Date(d)
	const year = date.getFullYear()
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${year}-${month}-${day}`
}

export function getISOWeek(date = new Date()) {
	const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
	const dayNum = d.getUTCDay() || 7
	d.setUTCDate(d.getUTCDate() + 4 - dayNum)
	const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
	const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7)
	return { year: d.getUTCFullYear(), week: weekNo }
}

export function getWeekDates(year, week) {
	const jan4 = new Date(Date.UTC(year, 0, 4))
	const dayOfWeek = jan4.getUTCDay() || 7
	const mon1 = new Date(jan4.getTime() - (dayOfWeek - 1) * 86400000)
	const targetMon = new Date(mon1.getTime() + (week - 1) * 7 * 86400000)
	const days = []
	for (let i = 0; i < 7; i++) {
		const day = new Date(targetMon.getTime() + i * 86400000)
		const y = day.getUTCFullYear()
		const m = String(day.getUTCMonth() + 1).padStart(2, '0')
		const d = String(day.getUTCDate()).padStart(2, '0')
		days.push({
			iso: `${y}-${m}-${d}`,
			dayOfMonth: day.getUTCDate(),
			weekdayIndex: i,
			weekdayName: WEEKDAY_NAMES_DE[i],
			month: day.getUTCMonth() + 1,
			year: y,
		})
	}
	return days
}

export function shiftISOWeek(year, week, delta) {
	const jan4 = new Date(Date.UTC(year, 0, 4))
	const dayOfWeek = jan4.getUTCDay() || 7
	const mon1 = new Date(jan4.getTime() - (dayOfWeek - 1) * 86400000)
	const targetMon = new Date(mon1.getTime() + (week - 1 + delta) * 7 * 86400000)
	return getISOWeek(new Date(targetMon.getUTCFullYear(), targetMon.getUTCMonth(), targetMon.getUTCDate()))
}

export function formatWeekLabel(year, week) {
	const days = getWeekDates(year, week)
	const first = days[0]
	const last = days[6]
	const d1 = String(first.dayOfMonth).padStart(2, '0')
	const d2 = String(last.dayOfMonth).padStart(2, '0')
	const m1 = MONTH_SHORT_DE[first.month - 1]
	const m2 = MONTH_SHORT_DE[last.month - 1]
	const span = first.month === last.month ? `${d1}.–${d2}. ${m1}` : `${d1}. ${m1} – ${d2}. ${m2}`
	return `KW ${week} (${span})`
}

export function formatMonthLabel(year, month) {
	const name = MONTH_NAMES_DE[month - 1] || ''
	return `${name} ${year}`
}

export function getMonthCalendar(year, month) {
	const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
	const firstDayWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay() || 7 // 1 = Mo, 7 = So
	const leadingBlanks = firstDayWeekday - 1
	const days = []
	for (let i = 0; i < leadingBlanks; i++) {
		days.push(null)
	}
	for (let d = 1; d <= daysInMonth; d++) {
		const m = String(month).padStart(2, '0')
		const dayStr = String(d).padStart(2, '0')
		days.push({
			dayOfMonth: d,
			iso: `${year}-${m}-${dayStr}`,
			month,
			year,
		})
	}
	return {
		year,
		month,
		daysInMonth,
		days,
	}
}

export function readHabitSource(source) {
	const text = String(source || '')
	const prefix = /^(\s*(?:[\p{L}_][\p{L}\p{N}_]*\s*=\s*)?)(tracker|habit|gewohnheit)\s*\(/iu.exec(text)
	if (!prefix) return null
	let depth = 1, quoted = false, escaped = false, start = prefix[0].length
	const args = []
	for (let i = start; i < text.length; i++) {
		const char = text[i]
		if (quoted) {
			if (escaped) escaped = false
			else if (char === '\\') escaped = true
			else if (char === '"') quoted = false
			continue
		}
		if (char === '"') { quoted = true; continue }
		if (char === '(') { depth++; continue }
		if (char === ')' && --depth === 0) {
			const suffix = text.slice(i + 1)
			if (suffix.trim() && !/^(?:\/\/|#)/.test(suffix.trim())) return null
			const tail = text.slice(start, i).trim()
			if (args.length || tail) args.push(tail)
			if (args.length < 1 || args.length > 3) return null
			try {
				const title = JSON.parse(args[0])
				if (typeof title !== 'string' || title.length > MAX_HABIT_TITLE || /[\u0000-\u001f\u007f]/.test(title)) return null
				let entries = {}
				if (args[1]) {
					entries = JSON.parse(args[1])
					if (typeof entries !== 'object' || entries === null) return null
				}
				let options = {}
				if (args[2]) {
					options = JSON.parse(args[2])
					if (typeof options !== 'object' || options === null || Array.isArray(options)) return null
				}
				return { title, entries, options, prefix: prefix[1], keyword: prefix[2].toLowerCase(), suffix }
			} catch { return null }
		}
		if (char === ';' && depth === 1) {
			args.push(text.slice(start, i).trim())
			start = i + 1
		}
	}
	return null
}

function cleanEntries(entries) {
	if (Array.isArray(entries)) {
		return entries.slice(0, 500).map(v => (v ? Number(v) || 1 : 0))
	}
	if (!entries || typeof entries !== 'object') return {}
	const cleaned = {}
	const keys = Object.keys(entries).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort()
	for (const key of keys) {
		const val = entries[key]
		if (val != null && val !== false && val !== 0 && val !== '') {
			cleaned[key] = typeof val === 'number' ? val : Number(val) || 1
		}
	}
	return cleaned
}

function cleanOptions(options) {
	if (!options || typeof options !== 'object' || Array.isArray(options)) return {}
	const cleaned = {}
	if (options.mode === 'count') cleaned.mode = 'count'
	if (options.valueType === 'number') cleaned.valueType = 'number'
	if (options.target != null && Number.isFinite(Number(options.target)) && Number(options.target) > 0) {
		cleaned.target = Number(options.target)
		if (options.targetPeriod && ['days', 'week', 'month', 'total', 'day'].includes(options.targetPeriod)) {
			cleaned.targetPeriod = options.targetPeriod
		}
		if (options.targetDays != null && Number(options.targetDays) > 0) {
			cleaned.targetDays = Math.round(Number(options.targetDays))
		}
	}
	if (typeof options.unit === 'string' && options.unit.trim()) {
		cleaned.unit = options.unit.trim().slice(0, 30)
		if (typeof options.unitSingular === 'string' && options.unitSingular.trim()) cleaned.unitSingular = options.unitSingular.trim().slice(0, 30)
	}
	if (options.color && HABIT_COLORS.includes(options.color) && options.color !== 'blue') {
		cleaned.color = options.color
	}
	if (options.timestamps && typeof options.timestamps === 'object' && !Array.isArray(options.timestamps)) {
		const ts = {}
		for (const [k, v] of Object.entries(options.timestamps)) {
			if (v && (typeof v === 'string' || typeof v === 'number')) {
				ts[k] = v
			}
		}
		if (Object.keys(ts).length > 0) {
			cleaned.timestamps = ts
		}
	}
	return cleaned
}

export function writeHabitSource({ title = '', entries = {}, options = {}, keyword = 'tracker' }) {
	const fn = keyword || 'tracker'
	const cleanTitle = JSON.stringify(habitTitle(title))
	const entriesObj = cleanEntries(entries)
	const optionsObj = cleanOptions(options)
	const hasOptions = Object.keys(optionsObj).length > 0
	const hasEntries = Array.isArray(entriesObj) ? entriesObj.length > 0 : Object.keys(entriesObj).length > 0

	if (hasOptions) {
		return `${fn}(${cleanTitle}; ${JSON.stringify(entriesObj)}; ${JSON.stringify(optionsObj)})`
	}
	if (hasEntries) {
		return `${fn}(${cleanTitle}; ${JSON.stringify(entriesObj)})`
	}
	return `${fn}(${cleanTitle})`
}

export function addDaysToIso(iso, n) {
	const parts = iso.split('-').map(Number)
	const d = new Date(parts[0], parts[1] - 1, parts[2])
	d.setDate(d.getDate() + n)
	return toISODate(d)
}

export function diffDaysIso(iso1, iso2) {
	const p1 = iso1.split('-').map(Number)
	const p2 = iso2.split('-').map(Number)
	const d1 = Date.UTC(p1[0], p1[1] - 1, p1[2])
	const d2 = Date.UTC(p2[0], p2[1] - 1, p2[2])
	return Math.round((d2 - d1) / (86400 * 1000))
}

export function getEntriesByWeek(entries = {}, isNumeric = false) {
	const weekMap = new Map()
	if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return weekMap
	for (const [iso, val] of Object.entries(entries)) {
		if (val == null || val === false || val === 0 || val === '') continue
		const parts = iso.split('-').map(Number)
		if (parts.length !== 3) continue
		const date = new Date(parts[0], parts[1] - 1, parts[2])
		const { year, week } = getISOWeek(date)
		const key = `${year}-W${String(week).padStart(2, '0')}`
		const current = weekMap.get(key) || { count: 0, sum: 0, year, week }
		current.count++
		current.sum += Number(val) || 0
		weekMap.set(key, current)
	}
	return weekMap
}

export function getMetEntriesSet(entries = {}, target, targetPeriod = 'days', targetDays = 7, isNumeric = false) {
	const metSet = new Set()
	if (!target || target <= 0) return metSet
	if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return metSet

	if (targetPeriod === 'week') {
		const weekMap = getEntriesByWeek(entries, isNumeric)
		for (const [iso, val] of Object.entries(entries)) {
			if (val == null || val === false || val === 0 || val === '') continue
			const parts = iso.split('-').map(Number)
			if (parts.length !== 3) continue
			const date = new Date(parts[0], parts[1] - 1, parts[2])
			const { year, week } = getISOWeek(date)
			const key = `${year}-W${String(week).padStart(2, '0')}`
			const stat = weekMap.get(key)
			const weekVal = isNumeric ? (stat?.sum || 0) : (stat?.count || 0)
			if (weekVal >= target) {
				metSet.add(iso)
			}
		}
		return metSet
	}

	if (targetPeriod === 'month') {
		const monthMap = new Map()
		for (const [iso, val] of Object.entries(entries)) {
			if (val == null || val === false || val === 0 || val === '') continue
			const mKey = iso.slice(0, 7)
			const current = monthMap.get(mKey) || { count: 0, sum: 0 }
			current.count++
			current.sum += Number(val) || 0
			monthMap.set(mKey, current)
		}
		for (const [iso, val] of Object.entries(entries)) {
			if (val == null || val === false || val === 0 || val === '') continue
			const mKey = iso.slice(0, 7)
			const stat = monthMap.get(mKey)
			const mVal = isNumeric ? (stat?.sum || 0) : (stat?.count || 0)
			if (mVal >= target) {
				metSet.add(iso)
			}
		}
		return metSet
	}

	if (targetPeriod === 'total') {
		let total = 0
		for (const val of Object.values(entries)) {
			if (val != null && val !== false && val !== 0 && val !== '') {
				total += isNumeric ? (Number(val) || 0) : 1
			}
		}
		if (total >= target) {
			for (const [iso, val] of Object.entries(entries)) {
				if (val != null && val !== false && val !== 0 && val !== '') {
					metSet.add(iso)
				}
			}
		}
		return metSet
	}

	// targetPeriod === 'days' (rolling window of targetDays)
	const daysWindow = Math.max(1, Math.min(365, Number(targetDays) || 7))
	const activeList = []
	for (const [iso, val] of Object.entries(entries)) {
		if (val != null && val !== false && val !== 0 && val !== '') {
			activeList.push({ iso, val: isNumeric ? (Number(val) || 0) : 1 })
		}
	}
	activeList.sort((a, b) => a.iso.localeCompare(b.iso))

	for (let i = 0; i < activeList.length; i++) {
		const startIso = activeList[i].iso
		let windowSum = 0
		let windowCount = 0
		const inWindowIndices = []

		for (let j = i; j < activeList.length; j++) {
			const diff = diffDaysIso(startIso, activeList[j].iso)
			if (diff >= daysWindow) break
			windowSum += activeList[j].val
			windowCount++
			inWindowIndices.push(j)
		}

		const currentVal = isNumeric ? windowSum : windowCount
		if (currentVal >= target) {
			for (const idx of inWindowIndices) {
				metSet.add(activeList[idx].iso)
			}
		}
	}

	return metSet
}

export function getCurrentPeriodStatus(entries = {}, target, targetPeriod = 'days', targetDays = 7, isNumeric = false, now = new Date()) {
	if (!target || target <= 0) return { currentVal: 0, target: 0, isMet: false, label: '' }
	const todayIso = toISODate(now)

	if (targetPeriod === 'week') {
		const { year, week } = getISOWeek(now)
		const k = `${year}-W${String(week).padStart(2, '0')}`
		const weekMap = getEntriesByWeek(entries, isNumeric)
		const stat = weekMap.get(k)
		const currentVal = isNumeric ? (stat?.sum || 0) : (stat?.count || 0)
		const isMet = currentVal >= target
		return {
			currentVal,
			target,
			isMet,
			label: isMet ? `${currentVal}/${target} ✓` : `${currentVal}/${target}`,
		}
	}

	if (targetPeriod === 'month') {
		const mKey = todayIso.slice(0, 7)
		let currentVal = 0
		for (const [iso, val] of Object.entries(entries)) {
			if (iso.startsWith(mKey) && val != null && val !== false && val !== 0 && val !== '') {
				currentVal += isNumeric ? (Number(val) || 0) : 1
			}
		}
		const isMet = currentVal >= target
		return {
			currentVal,
			target,
			isMet,
			label: isMet ? `${currentVal}/${target} ✓` : `${currentVal}/${target}`,
		}
	}

	if (targetPeriod === 'total') {
		let currentVal = 0
		for (const val of Object.values(entries)) {
			if (val != null && val !== false && val !== 0 && val !== '') {
				currentVal += isNumeric ? (Number(val) || 0) : 1
			}
		}
		const isMet = currentVal >= target
		return {
			currentVal,
			target,
			isMet,
			label: isMet ? `${currentVal}/${target} ✓` : `${currentVal}/${target}`,
		}
	}

	// targetPeriod === 'days'
	const daysWindow = Math.max(1, Math.min(365, Number(targetDays) || 7))
	const startIso = addDaysToIso(todayIso, -(daysWindow - 1))
	let currentVal = 0
	for (const [iso, val] of Object.entries(entries)) {
		if (iso >= startIso && iso <= todayIso && val != null && val !== false && val !== 0 && val !== '') {
			currentVal += isNumeric ? (Number(val) || 0) : 1
		}
	}
	const isMet = currentVal >= target
	return {
		currentVal,
		target,
		isMet,
		label: isMet ? `${currentVal}/${target} ✓` : `${currentVal}/${target}`,
		startIso,
		endIso: todayIso,
	}
}

export function calculateHabitStreak(entries = {}, target, targetPeriod = 'days', targetDays = 7, isNumeric = false, now = new Date()) {
	if (!target || target <= 0) return 0
	if (targetPeriod === 'total') return 0

	if (targetPeriod === 'week') {
		const weekMap = getEntriesByWeek(entries, isNumeric)
		const currentWeek = getISOWeek(now)
		const k0 = `${currentWeek.year}-W${String(currentWeek.week).padStart(2, '0')}`
		const stat0 = weekMap.get(k0)
		const val0 = isNumeric ? (stat0?.sum || 0) : (stat0?.count || 0)
		const currentMet = val0 >= target

		let streak = currentMet ? 1 : 0
		let delta = -1
		while (delta > -104) {
			const prev = shiftISOWeek(currentWeek.year, currentWeek.week, delta)
			const key = `${prev.year}-W${String(prev.week).padStart(2, '0')}`
			const stat = weekMap.get(key)
			const val = isNumeric ? (stat?.sum || 0) : (stat?.count || 0)
			if (val >= target) {
				streak++
				delta--
			} else {
				break
			}
		}
		return streak
	}

	if (targetPeriod === 'month') {
		let curYear = now.getFullYear()
		let curMonth = now.getMonth() + 1
		let streak = 0
		let step = 0
		while (step < 24) {
			const mKey = `${curYear}-${String(curMonth).padStart(2, '0')}`
			let val = 0
			for (const [iso, entryVal] of Object.entries(entries)) {
				if (iso.startsWith(mKey) && entryVal != null && entryVal !== false && entryVal !== 0 && entryVal !== '') {
					val += isNumeric ? (Number(entryVal) || 0) : 1
				}
			}
			if (val >= target) {
				streak++
				curMonth--
				if (curMonth < 1) {
					curMonth = 12
					curYear--
				}
				step++
			} else {
				break
			}
		}
		return streak
	}

	// targetPeriod === 'days'
	const daysWindow = Math.max(1, Math.min(365, Number(targetDays) || 7))
	const todayIso = toISODate(now)
	const yesterdayIso = addDaysToIso(todayIso, -1)

	// An active streak must touch today, yesterday, or connected near days
	let anchorIso = null
	if (isDayInPositiveStreak(todayIso, entries, target, 'days', daysWindow, isNumeric)) {
		anchorIso = todayIso
	} else if (isDayInPositiveStreak(yesterdayIso, entries, target, 'days', daysWindow, isNumeric)) {
		anchorIso = yesterdayIso
	} else {
		const tomorrowIso = addDaysToIso(todayIso, 1)
		if (isDayInPositiveStreak(tomorrowIso, entries, target, 'days', daysWindow, isNumeric)) {
			anchorIso = tomorrowIso
		} else {
			return 0
		}
	}

	// Find the start of the continuous streak block
	let startIso = anchorIso
	let guard = 0
	while (guard < 3650 && isDayInPositiveStreak(addDaysToIso(startIso, -1), entries, target, 'days', daysWindow, isNumeric)) {
		startIso = addDaysToIso(startIso, -1)
		guard++
	}

	// Find the end of the continuous streak block
	let endIso = anchorIso
	guard = 0
	while (guard < 3650 && isDayInPositiveStreak(addDaysToIso(endIso, 1), entries, target, 'days', daysWindow, isNumeric)) {
		endIso = addDaysToIso(endIso, 1)
		guard++
	}

	// If no future entries were checked, streak shouldn't extend past today into unreached future days
	let hasFutureChecks = false
	for (const [iso, entryVal] of Object.entries(entries)) {
		if (iso > todayIso && entryVal != null && entryVal !== false && entryVal !== 0 && entryVal !== '') {
			hasFutureChecks = true
			break
		}
	}

	const effectiveEndIso = (!hasFutureChecks && endIso > todayIso) ? todayIso : endIso
	return Math.max(0, diffDaysIso(startIso, effectiveEndIso) + 1)
}

export function isDayInPositiveStreak(iso, entries = {}, target = null, targetPeriod = 'days', targetDays = 7, isNumeric = false, metEntriesSet = null) {
	if (!target || target <= 0) return false
	if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return false

	if (targetPeriod === 'week') {
		const parts = iso.split('-').map(Number)
		if (parts.length !== 3) return false
		const d = new Date(parts[0], parts[1] - 1, parts[2])
		const { year, week } = getISOWeek(d)
		const k = `${year}-W${String(week).padStart(2, '0')}`
		const weekMap = getEntriesByWeek(entries, isNumeric)
		const stat = weekMap.get(k)
		const val = isNumeric ? (stat?.sum || 0) : (stat?.count || 0)
		return val >= target
	}

	if (targetPeriod === 'month') {
		const mKey = iso.slice(0, 7)
		let val = 0
		for (const [eIso, entryVal] of Object.entries(entries)) {
			if (eIso.startsWith(mKey) && entryVal != null && entryVal !== false && entryVal !== 0 && entryVal !== '') {
				val += isNumeric ? (Number(entryVal) || 0) : 1
			}
		}
		return val >= target
	}

	if (targetPeriod === 'total') {
		let total = 0
		for (const entryVal of Object.values(entries)) {
			if (entryVal != null && entryVal !== false && entryVal !== 0 && entryVal !== '') {
				total += isNumeric ? (Number(entryVal) || 0) : 1
			}
		}
		if (total < target) return false
		const dayVal = entries[iso]
		return dayVal != null && dayVal !== false && dayVal !== 0 && dayVal !== ''
	}

	// targetPeriod === 'days'
	const daysWindow = Math.max(1, Math.min(365, Number(targetDays) || 7))
	for (let offset = 0; offset < daysWindow; offset++) {
		const windowStartIso = addDaysToIso(iso, -offset)
		const windowEndIso = addDaysToIso(windowStartIso, daysWindow - 1)
		let windowVal = 0
		for (const [eIso, entryVal] of Object.entries(entries)) {
			if (eIso >= windowStartIso && eIso <= windowEndIso && entryVal != null && entryVal !== false && entryVal !== 0 && entryVal !== '') {
				windowVal += isNumeric ? (Number(entryVal) || 0) : 1
			}
		}
		if (windowVal >= target) {
			return true
		}
	}

	return false
}

export function getPositiveStreakDaysSet(timelineDays = [], entries = {}, target = null, targetPeriod = 'days', targetDays = 7, isNumeric = false) {
	const streakSet = new Set()
	if (!target || target <= 0) return streakSet
	if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return streakSet

	const metEntriesSet = getMetEntriesSet(entries, target, targetPeriod, targetDays, isNumeric)
	for (const item of timelineDays) {
		const iso = typeof item === 'string' ? item : item?.iso
		if (!iso) continue
		if (isDayInPositiveStreak(iso, entries, target, targetPeriod, targetDays, isNumeric, metEntriesSet)) {
			streakSet.add(iso)
		}
	}
	return streakSet
}

export function getTimelineDates(anchor = new Date(), numCols = 14, offsetDays = 0) {
	const count = Math.max(7, Math.min(60, numCols))
	const futureDays = Math.max(1, Math.round((count - 1) * 0.25))
	const pastDays = count - 1 - futureDays

	const anchorDate = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
	anchorDate.setDate(anchorDate.getDate() + offsetDays)

	const todayIso = toISODate(anchor)

	const days = []
	for (let i = 0; i < count; i++) {
		const offsetFromAnchor = i - pastDays
		const d = new Date(anchorDate)
		d.setDate(d.getDate() + offsetFromAnchor)
		const iso = toISODate(d)
		const weekdayIdx = (d.getDay() + 6) % 7 // 0=Mo..6=So
		days.push({
			date: d,
			iso,
			dayOfMonth: d.getDate(),
			month: d.getMonth() + 1,
			year: d.getFullYear(),
			weekdayIndex: weekdayIdx,
			weekdayName: WEEKDAY_NAMES_DE[weekdayIdx],
			isToday: iso === todayIso,
			isFuture: iso > todayIso,
			isFirstOfMonth: d.getDate() === 1,
		})
	}
	return {
		days,
		pastDays,
		futureDays,
		anchorDate,
		todayIso,
	}
}

export function getTimelineWeekGroups(timelineDays = [], entries = {}, options = {}) {
	const target = Number(options?.target) || null
	const targetPeriod = options?.targetPeriod || (target ? (options?.targetDays ? 'days' : 'week') : null)
	const targetDays = Number(options?.targetDays) || 7
	const isNumeric = options?.valueType === 'number'
	const weekMap = getEntriesByWeek(entries, isNumeric)
	const metSet = getMetEntriesSet(entries, target, targetPeriod, targetDays, isNumeric)

	const groups = []
	let currentGroup = null

	for (const day of timelineDays) {
		const isoWeek = getISOWeek(day.date)
		const weekKey = `${isoWeek.year}-W${String(isoWeek.week).padStart(2, '0')}`

		if (!currentGroup || currentGroup.weekKey !== weekKey) {
			const weekStat = weekMap.get(weekKey)
			const weekVal = isNumeric ? (weekStat?.sum || 0) : (weekStat?.count || 0)
			let isTargetMet = false
			let progressLabel = ''

			if (target && targetPeriod === 'week') {
				isTargetMet = weekVal >= target
				progressLabel = isTargetMet ? `${weekVal}/${target} ✓` : `${weekVal}/${target}`
			}

			currentGroup = {
				weekKey,
				weekNumber: isoWeek.week,
				year: isoWeek.year,
				label: `KW ${isoWeek.week}`,
				weekVal,
				target,
				targetPeriod,
				targetDays,
				isTargetMet,
				progressLabel,
				days: [],
			}
			groups.push(currentGroup)
		}
		currentGroup.days.push(day)
	}

	if (target && targetPeriod === 'days') {
		for (const group of groups) {
			const checkedDays = group.days.filter(d => {
				const v = entries[d.iso]
				return v != null && v !== false && v !== 0 && v !== ''
			})
			if (checkedDays.length > 0 && checkedDays.every(d => metSet.has(d.iso))) {
				group.isTargetMet = true
			}
		}
	}

	return groups
}

export function formatTimelineRange(days = []) {
	if (!days.length) return ''
	const first = days[0]
	const last = days[days.length - 1]
	if (first.year === last.year && first.month === last.month) {
		return formatMonthLabel(first.year, first.month)
	}
	const m1 = MONTH_SHORT_DE[first.month - 1]
	const m2 = MONTH_SHORT_DE[last.month - 1]
	if (first.year === last.year) {
		return `${m1} – ${m2} ${first.year}`
	}
	return `${m1} ${first.year} – ${m2} ${last.year}`
}

export function evaluateHabit(spec, now = new Date()) {
	const mode = spec.options?.mode || (Array.isArray(spec.entries) ? 'count' : 'week')
	const valueType = spec.options?.valueType || 'check'
	const target = Number(spec.options?.target) || null
	const targetPeriod = spec.options?.targetPeriod || (target ? (spec.options?.targetDays ? 'days' : 'week') : null)
	const targetDays = Number(spec.options?.targetDays) || 7
	const unit = spec.options?.unit || ''
	const isNumeric = valueType === 'number'

	const unitSingular = typeof spec.options?.unitSingular === 'string' ? spec.options.unitSingular.trim() : ''
	const isNone = unit === 'none' && !unitSingular
	const effectiveUnit = isNone ? '' : unit || (!isNumeric && mode !== 'count' ? 'Tage' : '')
	const trackerUnit = unitSingular && effectiveUnit ? { unit: effectiveUnit, unitSingular } : { unit: effectiveUnit }

	if (mode === 'count') {
		const list = Array.isArray(spec.entries) ? spec.entries : []
		let done = 0
		if (isNumeric) {
			done = list.reduce((sum, v) => sum + (Number(v) || 0), 0)
		} else {
			done = list.filter(v => Boolean(v)).length
		}
		const reached = target != null && done >= target
		const defaultUnit = (!isNone && unit) ? ` ${inflectedUnit(unit, done, unitSingular)}` : ''
		const resultText = `${done}${defaultUnit}`
		const zielVal = target != null && target > 0 ? target : 0
		const offenVal = zielVal > 0 ? Math.max(0, zielVal - done) : 0
		const quoteVal = zielVal > 0 ? done / zielVal : 0
		const countChecked = list.filter(v => Boolean(v)).length
		const schnittVal = isNumeric && countChecked > 0 ? done / countChecked : done

		const properties = {
			gesamt: { key: 'gesamt', value: done, ...trackerUnit, isPercent: false, label: 'Gesamt' },
			ziel: { key: 'ziel', value: zielVal, ...trackerUnit, isPercent: false, label: 'Ziel' },
			offen: { key: 'offen', value: offenVal, ...trackerUnit, isPercent: false, label: 'Offen bis Ziel' },
			quote: { key: 'quote', value: quoteVal, unit: '', isPercent: true, label: 'Zielerreichung' },
			woche: { key: 'woche', value: done, ...trackerUnit, isPercent: false, label: 'Gesamt' },
			monat: { key: 'monat', value: done, ...trackerUnit, isPercent: false, label: 'Gesamt' },
			heute: { key: 'heute', value: 0, ...trackerUnit, isPercent: false, label: 'Heute' },
			gestern: { key: 'gestern', value: 0, ...trackerUnit, isPercent: false, label: 'Gestern' },
			serie: { key: 'serie', value: 0, unit: '', isPercent: false, label: 'Serie' },
			schnitt: { key: 'schnitt', value: Math.round(schnittVal * 100) / 100, ...trackerUnit, isPercent: false, label: 'Durchschnitt' },
			tage: { key: 'tage', value: countChecked, unit: 'Kästchen', isPercent: false, label: 'Erledigt' },
		}

		return {
			mode,
			valueType,
			target,
			targetPeriod: 'total',
			targetDays: 7,
			...trackerUnit,
			total: target || list.length || 0,
			done,
			reached,
			resultText,
			valueNumber: done,
			properties,
			wocheVal: done,
			monatVal: done,
			heuteVal: 0,
			gesternVal: 0,
			offenVal,
			quoteVal,
			schnittVal,
		}
	}

	// Date / Timeline mode
	const entries = spec.entries && typeof spec.entries === 'object' && !Array.isArray(spec.entries) ? spec.entries : {}
	let totalChecks = 0
	let totalSum = 0
	for (const val of Object.values(entries)) {
		if (val != null && val !== false && val !== 0 && val !== '') {
			totalChecks++
			totalSum += Number(val) || 0
		}
	}

	const currentVal = isNumeric ? totalSum : totalChecks
	const currentStatus = getCurrentPeriodStatus(entries, target, targetPeriod, targetDays, isNumeric, now)
	const streak = calculateHabitStreak(entries, target, targetPeriod, targetDays, isNumeric, now)
	const reached = target != null ? currentStatus.isMet : false

	const resultText = effectiveUnit ? `${currentVal} ${inflectedUnit(effectiveUnit, currentVal, unitSingular)}` : String(currentVal)

	const todayIso = toISODate(now)
	const yesterdayIso = addDaysToIso(todayIso, -1)
	const currentWeek = getISOWeek(now)
	const weekKey = `${currentWeek.year}-W${String(currentWeek.week).padStart(2, '0')}`
	const weekMap = getEntriesByWeek(entries, isNumeric)
	const weekStat = weekMap.get(weekKey)
	const wocheVal = isNumeric ? (weekStat?.sum || 0) : (weekStat?.count || 0)

	const currentMonthPrefix = todayIso.slice(0, 7)
	let monatSum = 0
	let monatChecks = 0
	for (const [iso, val] of Object.entries(entries)) {
		if (iso.startsWith(currentMonthPrefix) && val != null && val !== false && val !== 0 && val !== '') {
			monatChecks++
			monatSum += Number(val) || 0
		}
	}
	const monatVal = isNumeric ? monatSum : monatChecks

	const todayEntry = entries[todayIso]
	const heuteVal = (todayEntry != null && todayEntry !== false && todayEntry !== 0 && todayEntry !== '') ? (isNumeric ? Number(todayEntry) || 0 : 1) : 0

	const yesterdayEntry = entries[yesterdayIso]
	const gesternVal = (yesterdayEntry != null && yesterdayEntry !== false && yesterdayEntry !== 0 && yesterdayEntry !== '') ? (isNumeric ? Number(yesterdayEntry) || 0 : 1) : 0

	const zielVal = target != null && target > 0 ? target : 0

	let periodCurrentVal = currentVal
	if (targetPeriod === 'week') {
		periodCurrentVal = wocheVal
	} else if (targetPeriod === 'month') {
		periodCurrentVal = monatVal
	} else if (targetPeriod === 'days') {
		periodCurrentVal = currentStatus.currentVal
	}

	const offenVal = zielVal > 0 ? Math.max(0, zielVal - periodCurrentVal) : 0
	const quoteVal = zielVal > 0 ? periodCurrentVal / zielVal : 0
	const schnittVal = isNumeric ? (totalChecks > 0 ? totalSum / totalChecks : 0) : (totalChecks > 0 ? 1 : 0)

	const properties = {
		woche: { key: 'woche', value: wocheVal, ...trackerUnit, isPercent: false, label: 'Diese Woche' },
		monat: { key: 'monat', value: monatVal, ...trackerUnit, isPercent: false, label: 'Dieser Monat' },
		heute: { key: 'heute', value: heuteVal, ...trackerUnit, isPercent: false, label: 'Heute' },
		gestern: { key: 'gestern', value: gesternVal, ...trackerUnit, isPercent: false, label: 'Gestern' },
		serie: { key: 'serie', value: streak, unit: '', isPercent: false, label: 'Serie' },
		ziel: { key: 'ziel', value: zielVal, ...trackerUnit, isPercent: false, label: 'Ziel' },
		offen: { key: 'offen', value: offenVal, ...trackerUnit, isPercent: false, label: 'Offen bis Ziel' },
		quote: { key: 'quote', value: quoteVal, unit: '', isPercent: true, label: 'Zielerreichung' },
		schnitt: { key: 'schnitt', value: Math.round(schnittVal * 100) / 100, ...trackerUnit, isPercent: false, label: 'Durchschnitt' },
		tage: { key: 'tage', value: totalChecks, unit: 'Tage', isPercent: false, label: 'Erfasste Tage' },
		gesamt: { key: 'gesamt', value: currentVal, ...trackerUnit, isPercent: false, label: 'Gesamt' },
	}

	return {
		mode: 'week',
		valueType,
		target,
		targetPeriod,
		targetDays,
		...trackerUnit,
		totalChecks,
		totalSum,
		currentVal,
		streak,
		reached,
		resultText,
		valueNumber: currentVal,
		properties,
		wocheVal,
		monatVal,
		heuteVal,
		gesternVal,
		offenVal,
		quoteVal,
		schnittVal,
	}
}

export const PROPERTY_ALIASES = {
	diese_woche: 'woche',
	diesewoche: 'woche',
	week: 'woche',
	dieser_monat: 'monat',
	diesermonat: 'monat',
	month: 'monat',
	today: 'heute',
	yesterday: 'gestern',
	streak: 'serie',
	target: 'ziel',
	rest: 'offen',
	remaining: 'offen',
	prozent: 'quote',
	erfüllung: 'quote',
	erfuellung: 'quote',
	fortschritt: 'quote',
	percent: 'quote',
	durchschnitt: 'schnitt',
	average: 'schnitt',
	days: 'tage',
	total: 'gesamt',
	summe: 'gesamt',
}

export function formatHabitPropertyValue(prop, numberFormat = 'de-AT') {
	if (!prop) return '—'
	if (prop.isPercent) {
		const pct = Math.round(prop.value * 100)
		return `${pct} %`
	}
	const num = typeof prop.value === 'number'
		? (Number.isInteger(prop.value) ? String(prop.value) : String(Math.round(prop.value * 100) / 100))
		: String(prop.value)
	const formattedNum = (numberFormat === 'de-AT' || numberFormat === 'de-DE')
		? num.replace('.', ',')
		: num
	return prop.unit ? `${formattedNum} ${inflectedUnit(prop.unit, prop.value, prop.unitSingular)}` : formattedNum
}

export function habitTitleToVariableName(title) {
	if (!title || typeof title !== 'string') return ''
	let name = title.trim().replace(/[\s-]+/g, '_')
	name = name.replace(/[^\p{L}\p{N}_]/gu, '')
	if (!name) return ''
	if (!/^[\p{L}_]/u.test(name)) {
		name = '_' + name
	}
	return name.toLowerCase()
}

export function getHabitProperty(evaluated, propName) {
	if (!evaluated || !evaluated.properties) return null
	const norm = String(propName || '').trim().toLowerCase()
	const key = Object.hasOwn(PROPERTY_ALIASES, norm) ? PROPERTY_ALIASES[norm] : norm
	return Object.hasOwn(evaluated.properties, key) ? evaluated.properties[key] : null
}

export function getHabitPropertyList(evaluated, variableName = '') {
	if (!evaluated || !evaluated.properties) return []
	const prefix = variableName ? `${variableName}.` : ''
	const p = evaluated.properties
	return [
		{ name: `${prefix}monat`, rawName: 'monat', label: t('cocalculator', 'This month'), desc: t('cocalculator', 'Total or count in the current calendar month'), valueText: formatHabitPropertyValue(p.monat) },
		{ name: `${prefix}woche`, rawName: 'woche', label: t('cocalculator', 'This week'), desc: t('cocalculator', 'Total or count in the current calendar week'), valueText: formatHabitPropertyValue(p.woche) },
		{ name: `${prefix}heute`, rawName: 'heute', label: t('cocalculator', 'Today'), desc: t('cocalculator', 'Value recorded today'), valueText: formatHabitPropertyValue(p.heute) },
		{ name: `${prefix}gestern`, rawName: 'gestern', label: t('cocalculator', 'Yesterday'), desc: t('cocalculator', 'Value recorded yesterday'), valueText: formatHabitPropertyValue(p.gestern) },
		{ name: `${prefix}serie`, rawName: 'serie', label: t('cocalculator', 'Current streak'), desc: t('cocalculator', 'Consecutive days or weeks with the target met'), valueText: formatHabitPropertyValue(p.serie) },
		{ name: `${prefix}ziel`, rawName: 'ziel', label: t('cocalculator', 'Target value'), desc: t('cocalculator', 'Target set for this period'), valueText: formatHabitPropertyValue(p.ziel) },
		{ name: `${prefix}offen`, rawName: 'offen', label: t('cocalculator', 'Remaining to target'), desc: t('cocalculator', 'Amount remaining to reach the current target'), valueText: formatHabitPropertyValue(p.offen) },
		{ name: `${prefix}quote`, rawName: 'quote', label: t('cocalculator', 'Target completion'), desc: t('cocalculator', 'Completion as a percentage, for example for a progress bar'), valueText: formatHabitPropertyValue(p.quote) },
		{ name: `${prefix}schnitt`, rawName: 'schnitt', label: t('cocalculator', 'Average'), desc: t('cocalculator', 'Average per entry'), valueText: formatHabitPropertyValue(p.schnitt) },
		{ name: `${prefix}tage`, rawName: 'tage', label: t('cocalculator', 'Recorded days'), desc: t('cocalculator', 'Number of days with entries'), valueText: formatHabitPropertyValue(p.tage) },
		{ name: `${prefix}gesamt`, rawName: 'gesamt', label: t('cocalculator', 'Overall total'), desc: t('cocalculator', 'Total across the full history'), valueText: formatHabitPropertyValue(p.gesamt) },
	]
}
