import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, formatValue } from '../src/engine.js'
import {
	isHabitExpression,
	readHabitSource,
	writeHabitSource,
	getISOWeek,
	getWeekDates,
	shiftISOWeek,
	formatWeekLabel,
	formatMonthLabel,
	getMonthCalendar,
	getTimelineDates,
	getTimelineWeekGroups,
	calculateHabitStreak,
	getMetEntriesSet,
	getCurrentPeriodStatus,
	getPositiveStreakDaysSet,
	isDayInPositiveStreak,
	formatTimelineRange,
	evaluateHabit,
	getHabitProperty,
	getHabitPropertyList,
	hasHabitText,
	habitTitleToVariableName,
} from '../src/services/habit-rows.js'

test('habit row expression recognition', () => {
	assert.equal(isHabitExpression('habit("Sport")'), true)
	assert.equal(isHabitExpression('  gewohnheit("Lesen")  '), true)
	assert.equal(isHabitExpression('tracker("Wasser")'), true)
	assert.equal(isHabitExpression('  tracker("Projekt")  '), true)
	assert.equal(isHabitExpression('sport = habit("Laufen")'), true)
	assert.equal(isHabitExpression('wasser = tracker("Trinken")'), true)
	assert.equal(isHabitExpression('1 + 2'), false)
	assert.equal(hasHabitText('10 + 20\nsport = habit("Laufen")\n30 + 40'), true)
	assert.equal(hasHabitText('10 + 20\nwasser = tracker("Trinken")\n30 + 40'), true)
	assert.equal(hasHabitText('10 + 20\n30 + 40'), false)
})

test('read and write habit source with defaults', () => {
	const parsed = readHabitSource('habit("Sport")')
	assert.equal(parsed.title, 'Sport')
	assert.deepEqual(parsed.entries, {})
	assert.deepEqual(parsed.options, {})
	assert.equal(parsed.prefix, '')

	const written = writeHabitSource(parsed)
	assert.equal(written, 'habit("Sport")')

	const parsedTracker = readHabitSource('tracker("Wasser")')
	assert.equal(parsedTracker.title, 'Wasser')
	assert.equal(writeHabitSource(parsedTracker), 'tracker("Wasser")')

	const newTracker = writeHabitSource({ title: 'Aufgaben' })
	assert.equal(newTracker, 'tracker("Aufgaben")')
})

test('read and write habit source with entries and options', () => {
	const source = 'habit("Training"; {"2026-10-09":1,"2026-10-10":1}; {"target":4,"unit":"Tage"})'
	const parsed = readHabitSource(source)
	assert.equal(parsed.title, 'Training')
	assert.equal(parsed.entries['2026-10-09'], 1)
	assert.equal(parsed.entries['2026-10-10'], 1)
	assert.equal(parsed.options.target, 4)
	assert.equal(parsed.options.unit, 'Tage')

	const written = writeHabitSource(parsed)
	assert.equal(written, source)
})

test('read habit source preserves variable assignment prefix', () => {
	const source = 'fitness = habit("Fitness"; {"2026-10-10":1}) // mein habit'
	const parsed = readHabitSource(source)
	assert.equal(parsed.title, 'Fitness')
	assert.equal(parsed.prefix, 'fitness = ')
	assert.equal(parsed.suffix, ' // mein habit')
})

test('ISO week and date calculations for 2026-10-10', () => {
	const date = new Date(Date.UTC(2026, 9, 10)) // 10th of October 2026
	const weekInfo = getISOWeek(date)
	assert.equal(weekInfo.year, 2026)
	assert.equal(weekInfo.week, 41)

	const weekDays = getWeekDates(2026, 41)
	assert.equal(weekDays.length, 7)
	assert.equal(weekDays[0].iso, '2026-10-05') // Monday
	assert.equal(weekDays[0].weekdayName, 'Mo')
	assert.equal(weekDays[5].iso, '2026-10-10') // Saturday
	assert.equal(weekDays[5].weekdayName, 'Sa')
	assert.equal(weekDays[6].iso, '2026-10-11') // Sunday

	const label = formatWeekLabel(2026, 41)
	assert.equal(label, 'KW 41 (05.–11. Okt)')

	const shiftedNext = shiftISOWeek(2026, 41, 1)
	assert.equal(shiftedNext.week, 42)

	const shiftedPrev = shiftISOWeek(2026, 41, -1)
	assert.equal(shiftedPrev.week, 40)
})

test('month calendar for October 2026', () => {
	const cal = getMonthCalendar(2026, 10)
	assert.equal(cal.daysInMonth, 31)
	assert.equal(formatMonthLabel(2026, 10), 'Oktober 2026')
	// 1st of Oct 2026 is a Thursday, so leading blanks = 3 (Mo, Di, Mi)
	const leading = cal.days.filter(d => d === null)
	assert.equal(leading.length, 3)
	const active = cal.days.filter(Boolean)
	assert.equal(active.length, 31)
	assert.equal(active[0].iso, '2026-10-01')
	assert.equal(active[30].iso, '2026-10-31')
})

test('getTimelineDates distributes ~75% past and ~25% future days around today', () => {
	const anchor = new Date(Date.UTC(2026, 9, 10)) // 2026-10-10
	const { days, pastDays, futureDays } = getTimelineDates(anchor, 14, 0)
	assert.equal(days.length, 14)
	assert.equal(pastDays, 10)
	assert.equal(futureDays, 3)
	assert.equal(days[10].isToday, true)
	assert.equal(days[10].iso, '2026-10-10')
	assert.equal(days[0].iso, '2026-09-30')
	assert.equal(days[13].iso, '2026-10-13')
	assert.equal(days[9].isFuture, false)
	assert.equal(days[11].isFuture, true)

	const wide = getTimelineDates(anchor, 50, 0)
	assert.equal(wide.days.length, 50)
	const clamped = getTimelineDates(anchor, 100, 0)
	assert.equal(clamped.days.length, 60)
})

test('formatTimelineRange formats single and multi-month spans', () => {
	const days1 = [
		{ year: 2026, month: 10 },
		{ year: 2026, month: 10 },
	]
	assert.equal(formatTimelineRange(days1), 'Oktober 2026')

	const days2 = [
		{ year: 2026, month: 9 },
		{ year: 2026, month: 10 },
	]
	assert.equal(formatTimelineRange(days2), 'Sep – Okt 2026')
})

test('evaluate date habit with total count across all dates and weekly target', () => {
	const now = new Date(Date.UTC(2026, 9, 10))
	const spec = {
		title: 'Laufen',
		entries: {
			'2026-10-05': 1,
			'2026-10-07': 1,
			'2026-10-10': 1,
			'2026-09-20': 1, // past week, counts in total
		},
		options: { target: 4 },
	}
	const evaluated = evaluateHabit(spec, now)
	assert.equal(evaluated.totalChecks, 4)
	assert.equal(evaluated.targetPeriod, 'week')
	assert.equal(evaluated.reached, false) // 3 in current week, target is 4
	assert.equal(evaluated.resultText, '4 Tage')
})

test('evaluate date habit with total target displays goal in result', () => {
	const now = new Date(Date.UTC(2026, 9, 10))
	const spec = {
		title: 'Laufen',
		entries: {
			'2026-10-05': 1,
			'2026-10-07': 1,
			'2026-10-10': 1,
			'2026-09-20': 1,
		},
		options: { target: 4, targetPeriod: 'total' },
	}
	const evaluated = evaluateHabit(spec, now)
	assert.equal(evaluated.totalChecks, 4)
	assert.equal(evaluated.reached, true)
	assert.equal(evaluated.resultText, '4 Tage')
})

test('evaluate value habit with total target and unit', () => {
	const now = new Date(Date.UTC(2026, 9, 10))
	const spec = {
		title: 'Sportminuten',
		entries: {
			'2026-10-06': 30,
			'2026-10-08': 45,
			'2026-10-10': 60,
		},
		options: { valueType: 'number', target: 120, targetPeriod: 'total', unit: 'min' },
	}
	const evaluated = evaluateHabit(spec, now)
	assert.equal(evaluated.totalSum, 135)
	assert.equal(evaluated.reached, true)
	assert.equal(evaluated.resultText, '135 min')
})

test('calculateHabitStreak tracks consecutive weekly targets and resets on miss', () => {
	const now = new Date(Date.UTC(2026, 9, 10)) // Saturday in 2026-W41
	// Target: 2 days / week
	// W41 (current): 2 checks -> met
	// W40: 2 checks -> met
	// W39: 0 checks -> missed!
	// W38: 3 checks -> met earlier
	const entries = {
		'2026-10-09': 1,
		'2026-10-10': 1, // W41 (2)
		'2026-10-01': 1,
		'2026-10-02': 1, // W40 (2)
		'2026-09-15': 1,
		'2026-09-16': 1,
		'2026-09-17': 1, // W38 (3)
	}
	const streak = calculateHabitStreak(entries, 2, 'week', 7, false, now)
	assert.equal(streak, 2)
})

test('getTimelineWeekGroups groups days by ISO week and evaluates target fulfillment', () => {
	const timeline = getTimelineDates(new Date(2026, 9, 10), 14, 0)
	const entries = {
		'2026-10-05': 1,
		'2026-10-06': 1,
		'2026-10-07': 1,
		'2026-10-08': 1, // W41 has 4
	}
	const groups = getTimelineWeekGroups(timeline.days, entries, { target: 4, targetPeriod: 'week' })
	const w41 = groups.find(g => g.label.includes('41'))
	assert.ok(w41)
	assert.equal(w41.isTargetMet, true)
	assert.equal(w41.progressLabel, '4/4 ✓')
})

test('getMetEntriesSet identifies entries that fulfill rolling target in 7 days across week boundaries', () => {
	// Fri Oct 09, Sat Oct 10, Mon Oct 12, Tue Oct 13 (4 entries in 5 days, spanning KW 41 and KW 42)
	const entries = {
		'2026-10-09': 1,
		'2026-10-10': 1,
		'2026-10-12': 1,
		'2026-10-13': 1,
		'2026-09-01': 1, // isolated past entry, should NOT be met
	}
	const metSet = getMetEntriesSet(entries, 4, 'days', 7, false)
	assert.equal(metSet.has('2026-10-09'), true)
	assert.equal(metSet.has('2026-10-10'), true)
	assert.equal(metSet.has('2026-10-12'), true)
	assert.equal(metSet.has('2026-10-13'), true)
	assert.equal(metSet.has('2026-09-01'), false)
})

test('getCurrentPeriodStatus evaluates rolling days window and streak', () => {
	const now = new Date(Date.UTC(2026, 9, 13)) // Oct 13, 2026
	const entries = {
		'2026-10-09': 1,
		'2026-10-10': 1,
		'2026-10-12': 1,
		'2026-10-13': 1,
	}
	const status = getCurrentPeriodStatus(entries, 4, 'days', 7, false, now)
	assert.equal(status.currentVal, 4)
	assert.equal(status.isMet, true)
	assert.equal(status.label, '4/4 ✓')

	const streak = calculateHabitStreak(entries, 4, 'days', 7, false, now)
	assert.equal(streak, 7)
})

test('calculateHabitStreak tracks rolling daily streak for target in N days', () => {
	const now = new Date(Date.UTC(2026, 9, 11)) // Oct 11, 2026
	const entries = {
		'2026-10-04': 1,
		'2026-10-05': 1,
		'2026-10-06': 1,
		'2026-10-07': 1,
		'2026-10-08': 1,
	}
	// Oct 01 to Oct 11 (11 days) form an unbroken active streak block up to today
	const streak = calculateHabitStreak(entries, 4, 'days', 7, false, now)
	assert.equal(streak, 11)
})

test('calculateHabitStreak extends streak when future checks continue the positive streak block', () => {
	const now = new Date(Date.UTC(2026, 9, 11)) // Oct 11, 2026
	const entries = {
		'2026-10-04': 1,
		'2026-10-05': 1,
		'2026-10-06': 1,
		'2026-10-07': 1,
		'2026-10-11': 1,
		'2026-10-12': 1,
		'2026-10-14': 1,
		'2026-10-17': 1,
		'2026-10-19': 1,
	}
	// Oct 01 to Oct 17 (17 days) form a continuous blue streak block on the timeline
	const streak = calculateHabitStreak(entries, 4, 'days', 7, false, now)
	assert.equal(streak, 17)
})

test('evaluate count habit', () => {
	const spec = {
		title: 'Aufgaben',
		entries: [1, 1, 1, 0, 0],
		options: { mode: 'count', target: 5 },
	}
	const evaluated = evaluateHabit(spec)
	assert.equal(evaluated.done, 3)
	assert.equal(evaluated.reached, false)
	assert.equal(evaluated.resultText, '3')
})

test('engine calculates document with habit and variable references', () => {
	const fixedNow = new Date('2026-10-10T12:00:00Z')
	const doc = [
		'sport = habit("Sport"; {"2026-10-10":1}; {"target":1})',
		'training: sport * 2',
	].join('\n')
	const [sheet] = calculate([{ id: '0', alias: 'c1', text: doc }], { now: fixedNow })
	assert.equal(sheet.rows[0].kind, 'habit')
	assert.equal(sheet.rows[0].result, '1 Tag')
	assert.equal(sheet.rows[1].result, '2 Tage')
})

test('engine calculates unassigned habit row with checked entry without colon confusion', () => {
	const fixedNow = new Date('2026-10-10T12:00:00Z')
	const doc = [
		'habit("Sport"; {"2026-10-10":1})',
		'Woche: habit("Laufen"; {"2026-10-09":1,"2026-10-10":1})',
	].join('\n')
	const [sheet] = calculate([{ id: '0', alias: 'c1', text: doc }], { now: fixedNow })
	assert.equal(sheet.rows[0].kind, 'habit')
	assert.equal(sheet.rows[0].result, '1 Tag')
	assert.equal(sheet.rows[0].error, undefined)
	assert.equal(sheet.rows[1].kind, 'habit')
	assert.equal(sheet.rows[1].result, '2 Tage')
	assert.equal(sheet.rows[1].error, undefined)
})

test('isDayInPositiveStreak and getPositiveStreakDaysSet correctly evaluate individual streak days for rolling target', () => {
	// 4 entries in 5 days (Mo, Di, Do, Fr)
	const entries = {
		'2026-10-05': 1,
		'2026-10-06': 1,
		'2026-10-08': 1,
		'2026-10-09': 1,
	}

	// Any day in the 7-day window [05.10..11.10] containing the 4 entries is in positive streak
	assert.equal(isDayInPositiveStreak('2026-10-05', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-06', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-07', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-08', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-09', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-10', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-11', entries, 4, 'days', 7, false), true)
	// 12.10 (Monday, 05.10 falls out of 7 days) -> false
	assert.equal(isDayInPositiveStreak('2026-10-12', entries, 4, 'days', 7, false), false)

	const timeline = [
		{ iso: '2026-10-05' },
		{ iso: '2026-10-06' },
		{ iso: '2026-10-07' },
		{ iso: '2026-10-08' },
		{ iso: '2026-10-09' },
		{ iso: '2026-10-10' },
		{ iso: '2026-10-11' },
		{ iso: '2026-10-12' },
	]
	const set = getPositiveStreakDaysSet(timeline, entries, 4, 'days', 7, false)
	assert.equal(set.has('2026-10-05'), true)
	assert.equal(set.has('2026-10-06'), true)
	assert.equal(set.has('2026-10-07'), true)
	assert.equal(set.has('2026-10-08'), true)
	assert.equal(set.has('2026-10-09'), true)
	assert.equal(set.has('2026-10-10'), true)
	assert.equal(set.has('2026-10-11'), true)
	assert.equal(set.has('2026-10-12'), false)
})

test('user habit scenario: 03.10, 05.10, 06.10, 07.10 marks 01.10 through 09.10 as positive streak', () => {
	const entries = {
		'2026-10-03': 1,
		'2026-10-05': 1,
		'2026-10-06': 1,
		'2026-10-07': 1,
		'2026-10-12': 1,
		'2026-10-13': 1,
		'2026-10-14': 1,
	}

	// 01.10 and 02.10 (Do/Fr) are within 7-day window [01.10..07.10]
	assert.equal(isDayInPositiveStreak('2026-10-01', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-02', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-03', entries, 4, 'days', 7, false), true)
	// 04.10 (So) between Sa and Mo is within the 7-day window
	assert.equal(isDayInPositiveStreak('2026-10-04', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-05', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-06', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-07', entries, 4, 'days', 7, false), true)
	// 08.10 and 09.10 are within 7-day windows [02.10..08.10] and [03.10..09.10]
	assert.equal(isDayInPositiveStreak('2026-10-08', entries, 4, 'days', 7, false), true)
	assert.equal(isDayInPositiveStreak('2026-10-09', entries, 4, 'days', 7, false), true)

	// 30.09 is outside
	assert.equal(isDayInPositiveStreak('2026-09-30', entries, 4, 'days', 7, false), false)
	// 10.10 and 11.10 only have 3 entries in any 7-day window
	assert.equal(isDayInPositiveStreak('2026-10-10', entries, 4, 'days', 7, false), false)
	assert.equal(isDayInPositiveStreak('2026-10-11', entries, 4, 'days', 7, false), false)
	// 12.10 only has 3 entries in new week
	assert.equal(isDayInPositiveStreak('2026-10-12', entries, 4, 'days', 7, false), false)
})

test('evaluateHabit unit handling: none, Tage, custom, and numeric', () => {
	const now = new Date(Date.UTC(2026, 9, 10))
	const entries = { '2026-10-09': 1, '2026-10-10': 1 }

	// 1. Explicit unit = 'none': no unit suffix rendered
	const noneHabit = evaluateHabit({
		entries,
		options: { target: 5, targetPeriod: 'total', unit: 'none' },
	}, now)
	assert.equal(noneHabit.unit, '')
	assert.equal(noneHabit.resultText, '2')

	// 2. Explicit unit = 'Tage': 'Tage' suffix rendered
	const tageHabit = evaluateHabit({
		entries,
		options: { target: 5, targetPeriod: 'total', unit: 'Tage' },
	}, now)
	assert.equal(tageHabit.unit, 'Tage')
	assert.equal(tageHabit.resultText, '2 Tage')

	// 3. Default checkbox without unit: defaults to 'Tage'
	const defaultCheckHabit = evaluateHabit({
		entries,
		options: { target: 5, targetPeriod: 'total' },
	}, now)
	assert.equal(defaultCheckHabit.unit, 'Tage')
	assert.equal(defaultCheckHabit.resultText, '2 Tage')

	// 4. Count mode with unit = 'none'
	const countNone = evaluateHabit({
		entries: [1, 1, 0, 0, 0],
		options: { mode: 'count', target: 3, unit: 'none' },
	}, now)
	assert.equal(countNone.unit, '')
	assert.equal(countNone.resultText, '2')
})

test('one recorded day uses the singular in tracker results and statistics', () => {
	for (const unit of ['', 'Tage']) {
		const habit = evaluateHabit({ entries: { '2026-10-10': 1 }, options: { unit } })
		assert.equal(habit.resultText, '1 Tag')
		const days = getHabitPropertyList(habit, 'test').find(item => item.name === 'test.tage')
		assert.equal(days.valueText, '1 Tag')
		assert.equal(habit.unit, 'Tage')
	}
})

test('evaluateHabit calculates comprehensive sub-properties', () => {
	// Fixed date: Saturday, 10th of October 2026 (KW 41)
	const now = new Date('2026-10-10T12:00:00Z')
	const entries = {
		'2026-09-30': 5, // Previous month (Sep)
		'2026-10-05': 10, // Monday KW 41
		'2026-10-09': 15, // Friday KW 41 (yesterday)
		'2026-10-10': 20, // Saturday KW 41 (today)
	}

	const evaluated = evaluateHabit({
		title: 'Laufen',
		entries,
		options: {
			valueType: 'number',
			target: 50,
			targetPeriod: 'week',
			unit: 'km',
		},
	}, now)

	// All-time sum: 5 + 10 + 15 + 20 = 50 km
	assert.equal(evaluated.properties.gesamt.value, 50)
	assert.equal(evaluated.properties.gesamt.unit, 'km')

	// Current month (October): 10 + 15 + 20 = 45 km
	assert.equal(evaluated.properties.monat.value, 45)
	assert.equal(evaluated.properties.monat.unit, 'km')

	// Current week (KW 41): 10 + 15 + 20 = 45 km
	assert.equal(evaluated.properties.woche.value, 45)

	// Today (10.10): 20 km
	assert.equal(evaluated.properties.heute.value, 20)

	// Yesterday (09.10): 15 km
	assert.equal(evaluated.properties.gestern.value, 15)

	// Target: 50 km
	assert.equal(evaluated.properties.ziel.value, 50)

	// Remaining (offen): target 50 - current week 45 = 5 km
	assert.equal(evaluated.properties.offen.value, 5)

	// Quote: 45 / 50 = 0.9 (90 %)
	assert.equal(evaluated.properties.quote.value, 0.9)
	assert.equal(evaluated.properties.quote.isPercent, true)

	// Average: 50 / 4 entries = 12.5 km
	assert.equal(evaluated.properties.schnitt.value, 12.5)

	// Total active days: 4
	assert.equal(evaluated.properties.tage.value, 4)
})

test('engine calculates document using habit sub-properties in expressions and bars', () => {
	const fixedNow = new Date('2026-10-10T12:00:00Z')
	const doc = [
		'sport = tracker("Laufen"; {"2026-10-05":10,"2026-10-09":15,"2026-10-10":20}; {"target":50,"targetPeriod":"week","unit":"km","valueType":"number"})',
		'woche: sport.woche',
		'monat: sport.monat',
		'heute: sport.heute',
		'gestern: sport.gestern',
		'offen: sport.offen',
		'quote: sport.quote',
		'schnitt: sport.schnitt',
		'tage: sport.tage',
		'fortschritt: balken(sport.quote; "Wochenziel")',
		'bonus: wenn(sport.woche >= 40 km; 50 €; 0 €)',
	].join('\n')

	const [sheet] = calculate([{ id: '0', alias: 'c1', text: doc }], { numberFormat: 'de-AT' }, { now: fixedNow })
	assert.equal(sheet.rows[0].kind, 'habit')
	assert.equal(sheet.rows[1].result, '45 km')
	assert.equal(sheet.rows[2].result, '45 km')
	assert.equal(sheet.rows[3].result, '20 km')
	assert.equal(sheet.rows[4].result, '15 km')
	assert.equal(sheet.rows[5].result, '5 km')
	assert.equal(sheet.rows[6].result, '90 %')
	assert.equal(sheet.rows[7].result, '15 km') // 45 / 3 entries in this tracker = 15 km
	assert.equal(sheet.rows[8].result, '3 Tage')
	assert.equal(sheet.rows[9].kind, 'bar')
	assert.equal(sheet.rows[9].result, '')
	assert.equal(sheet.rows[10].result, '50,00 €')
})

test('engine supports German aliases for habit sub-properties and reports invalid properties', () => {
	const fixedNow = new Date('2026-10-10T12:00:00Z')
	const doc = [
		'sport = tracker("Laufen"; {"2026-10-10":1}; {"target":4,"targetPeriod":"week"})',
		'a: sport.diese_woche',
		'b: sport.dieser_monat',
		'c: sport.prozent',
		'd: sport.rest',
	].join('\n')

	const [sheet] = calculate([{ id: '0', alias: 'c1', text: doc }], { numberFormat: 'de-AT' }, { now: fixedNow })
	assert.equal(sheet.rows[1].result, '1 Tag')
	assert.equal(sheet.rows[2].result, '1 Tag')
	assert.equal(sheet.rows[3].result, '25 %')
	assert.equal(sheet.rows[4].result, '3 Tage')

	// Invalid property check
	const errDoc = [
		'sport = tracker("Laufen")',
		'x: sport.quatsch',
	].join('\n')
	const [errSheet] = calculate([{ id: '0', alias: 'c1', text: errDoc }], { numberFormat: 'de-AT' }, { now: fixedNow })
	assert.match(errSheet.rows[1].error, /Tracker „sport“ hat keine Eigenschaft „quatsch“/)
})

test('habitTitleToVariableName generates clean variable identifiers', () => {
	assert.equal(habitTitleToVariableName('Aufgaben'), 'aufgaben')
	assert.equal(habitTitleToVariableName('Sport'), 'sport')
	assert.equal(habitTitleToVariableName('Tägliches Training'), 'tägliches_training')
	assert.equal(habitTitleToVariableName('Wasser (2L)'), 'wasser_2l')
	assert.equal(habitTitleToVariableName('123'), '_123')
	assert.equal(habitTitleToVariableName(''), '')
})

test('engine automatically resolves trackers by title as variables without explicit assignment', () => {
	const fixedNow = new Date('2026-10-10T12:00:00Z')
	const doc = [
		'tracker("Aufgaben"; {"2026-10-10": 20}; {"unit": "Minuten", "valueType": "number"})',
		'Test',
		'sport = tracker.aufgaben.monat',
		'sport',
		'summe_monat = tracker.monat',
		'summe_monat + 1 Minute',
		'direkt = aufgaben.monat',
		'gross = Aufgaben.monat',
	].join('\n')

	const [sheet] = calculate([{ id: '0', alias: 'c1', title: 'Tracker', text: doc }], { numberFormat: 'de-AT' }, { now: fixedNow })
	assert.equal(sheet.rows[0].kind, 'habit')
	assert.equal(formatValue(sheet.rows[2].value, { numberFormat: 'de-AT' }), '20 Minuten')
	assert.equal(sheet.rows[3].result, '20 Minuten')
	assert.equal(formatValue(sheet.rows[4].value, { numberFormat: 'de-AT' }), '20 Minuten')
	assert.equal(sheet.rows[5].result, '21 Minuten')
	assert.equal(formatValue(sheet.rows[6].value, { numberFormat: 'de-AT' }), '20 Minuten')
	assert.equal(formatValue(sheet.rows[7].value, { numberFormat: 'de-AT' }), '20 Minuten')
})

test('engine resolves multiple distinct trackers on the same sheet by their titles', () => {
	const fixedNow = new Date('2026-10-10T12:00:00Z')
	const doc = [
		'tracker("Aufgaben"; {"2026-10-10": 150}; {"unit": "Minuten", "valueType": "number"})',
		'tracker("Sport"; {"2026-10-10": 5}; {"unit": "km", "valueType": "number"})',
		'a: aufgaben.monat',
		'b: sport.monat',
		'c: tracker.aufgaben.monat',
		'd: tracker.sport.monat',
	].join('\n')

	const [sheet] = calculate([{ id: '0', alias: 'c1', title: 'Tracker', text: doc }], { numberFormat: 'de-AT' }, { now: fixedNow })
	assert.equal(sheet.rows[2].result, '150 Minuten')
	assert.equal(sheet.rows[3].result, '5 km')
	assert.equal(sheet.rows[4].result, '150 Minuten')
	assert.equal(sheet.rows[5].result, '5 km')
})

test('getHabitProperty ignores Object.prototype keys while resolving real properties and aliases', () => {
	const evaluated = evaluateHabit({
		title: 'Sport',
		entries: { '2026-10-10': 1 },
		options: { target: 3 },
	}, new Date(Date.UTC(2026, 9, 10)))
	assert.ok(getHabitProperty(evaluated, 'monat'))
	assert.ok(getHabitProperty(evaluated, 'month'))
	assert.equal(getHabitProperty(evaluated, 'constructor'), null)
	assert.equal(getHabitProperty(evaluated, '__proto__'), null)
	assert.equal(getHabitProperty(evaluated, 'toString'), null)
})

test('calculate preserves 1-to-1 container count when containers have titles', () => {
	const containers = [
		{ id: '1', alias: 'c1', title: 'Tracker', text: '1 + 2' },
		{ id: '2', alias: 'c2', title: 'Finanzen', text: '3 + 4' },
	]
	const calculated = calculate(containers)
	assert.equal(calculated.length, 2)
	assert.equal(calculated[0].alias, 'c1')
	assert.equal(calculated[1].alias, 'c2')
})



