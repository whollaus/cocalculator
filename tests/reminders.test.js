import test from 'node:test'
import assert from 'node:assert/strict'
import {
	defaultCustomReminderDate,
	formatReminderDateTime,
	parseDateTimeLocalValue,
	reminderPresets,
	toDateTimeLocalValue,
} from '../src/services/reminders.js'

test('reminderPresets offers all presets before 17:00 on a weekday and shifts weekends cleanly', () => {
	// Wednesday 2026-04-08 10:15 local
	const wednesdayMorning = new Date(2026, 3, 8, 10, 15, 0, 0)
	const presets = reminderPresets(wednesdayMorning, 'de')
	assert.deepEqual(presets.map(item => item.id), ['later-today', 'tomorrow', 'this-weekend', 'next-week'])
	assert.equal(presets[0].date.getFullYear(), 2026)
	assert.equal(presets[0].date.getMonth(), 3)
	assert.equal(presets[0].date.getDate(), 8)
	assert.equal(presets[0].date.getHours(), 18)
	assert.equal(presets[1].date.getDate(), 9)
	assert.equal(presets[1].date.getHours(), 8)
	// Saturday 2026-04-11 08:00
	assert.equal(presets[2].date.getDate(), 11)
	assert.equal(presets[2].date.getHours(), 8)
	// Monday 2026-04-13 08:00
	assert.equal(presets[3].date.getDate(), 13)
	assert.equal(presets[3].date.getHours(), 8)
})

test('reminderPresets omits later-today from 17:00 onward, this-weekend on Fri/Sat, and both on Sunday', () => {
	// Wednesday 17:00 -> no later-today
	const wednesdayEvening = new Date(2026, 3, 8, 17, 0, 0, 0)
	assert.deepEqual(
		reminderPresets(wednesdayEvening, 'de').map(item => item.id),
		['tomorrow', 'this-weekend', 'next-week'],
	)

	// Friday 12:00 -> no this-weekend
	const fridayNoon = new Date(2026, 3, 10, 12, 0, 0, 0)
	assert.deepEqual(
		reminderPresets(fridayNoon, 'de').map(item => item.id),
		['later-today', 'tomorrow', 'next-week'],
	)

	// Sunday 12:00 -> no this-weekend and no next-week (Monday is already tomorrow!)
	const sundayNoon = new Date(2026, 3, 12, 12, 0, 0, 0)
	const sundayPresets = reminderPresets(sundayNoon, 'de')
	assert.deepEqual(sundayPresets.map(item => item.id), ['later-today', 'tomorrow'])
	assert.equal(sundayPresets[1].date.getDate(), 13)
})

test('datetime-local formatting and parsing reject calendar rollovers cleanly', () => {
	const custom = defaultCustomReminderDate(new Date(2026, 3, 8, 10, 42, 15, 0))
	assert.equal(toDateTimeLocalValue(custom), '2026-04-08T12:00')

	const parsed = parseDateTimeLocalValue('2026-04-08T12:00')
	assert.ok(parsed instanceof Date)
	assert.equal(parsed.getFullYear(), 2026)
	assert.equal(parsed.getHours(), 12)
	assert.equal(parsed.getMinutes(), 0)

	// Invalid calendar dates like Feb 31 must return null instead of rolling into March.
	assert.equal(parseDateTimeLocalValue('2026-02-31T09:00'), null)
	assert.equal(parseDateTimeLocalValue('not-a-date'), null)
	assert.equal(toDateTimeLocalValue('invalid'), '')
	assert.ok(formatReminderDateTime(custom, 'de').length > 0)
})
