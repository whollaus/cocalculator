import test from 'node:test'
import assert from 'node:assert/strict'
import {
	getIsoCalendarWeek,
	formatLocalDate,
	formatIsoDate,
	formatLongDate,
	formatLocalTime,
	getWeekdayName,
	getMonthName,
	generateShortId,
	resolvePlaceholder,
	replacePlaceholders,
	placeholderCompletion,
	PLACEHOLDER_DEFINITIONS,
} from '../src/services/placeholders.js'

// Fixed date for deterministic tests: Friday, October 30, 2026, 09:30:15 UTC
const testDate = new Date(Date.UTC(2026, 9, 30, 9, 30, 15))
const testContext = {
	now: testDate,
	locale: 'de-DE',
	timezone: 'UTC',
	userName: 'Robin',
	userId: 'robin',
	sheetTitle: 'Budget 2026',
	areaAlias: 'c1',
	currency: 'EUR',
}

test('getIsoCalendarWeek calculates ISO calendar week correctly', () => {
	// 2026-10-30 is KW 44
	assert.equal(getIsoCalendarWeek(testDate), 44)
	// 2026-01-01 is KW 1 (Thursday)
	assert.equal(getIsoCalendarWeek(new Date(Date.UTC(2026, 0, 1))), 1)
	// 2026-12-31 is KW 53 (Thursday)
	assert.equal(getIsoCalendarWeek(new Date(Date.UTC(2026, 11, 31))), 53)
})

test('formatters format date, time and iso accurately', () => {
	assert.equal(formatLocalDate(testDate, 'de-DE', 'UTC'), '30.10.2026')
	assert.equal(formatIsoDate(testDate, 'UTC'), '2026-10-30')
	assert.equal(formatLongDate(testDate, 'de-DE', 'UTC'), '30. Oktober 2026')
	assert.equal(formatLocalTime(testDate, 'de-DE', 'UTC', false), '09:30')
	assert.equal(formatLocalTime(testDate, 'de-DE', 'UTC', true), '09:30:15')
	assert.equal(getWeekdayName(testDate, 'de-DE', 'UTC'), 'Freitag')
	assert.equal(getMonthName(testDate, 'de-DE', 'UTC'), 'Oktober')
})

test('generateShortId produces an 8-character ID with hyphen', () => {
	const id = generateShortId()
	assert.match(id, /^[0-9A-F]{4}-[0-9A-F]{4}$/)
})

test('resolvePlaceholder resolves date and time placeholders with German and English aliases', () => {
	// datum / date / heute / today
	assert.equal(resolvePlaceholder('datum', testContext), '30.10.2026')
	assert.equal(resolvePlaceholder('date', testContext), '30.10.2026')
	assert.equal(resolvePlaceholder('heute', testContext), '30.10.2026')
	assert.equal(resolvePlaceholder('today', testContext), '30.10.2026')
	assert.equal(resolvePlaceholder('DATUM', testContext), '30.10.2026')

	// iso / date:iso / datum:iso
	assert.equal(resolvePlaceholder('iso', testContext), '2026-10-30')
	assert.equal(resolvePlaceholder('date:iso', testContext), '2026-10-30')
	assert.equal(resolvePlaceholder('datum:iso', testContext), '2026-10-30')

	// datum:lang / date:long
	assert.equal(resolvePlaceholder('datum:lang', testContext), '30. Oktober 2026')
	assert.equal(resolvePlaceholder('date:long', testContext), '30. Oktober 2026')

	// zeit / time / uhrzeit
	assert.equal(resolvePlaceholder('zeit', testContext), '09:30')
	assert.equal(resolvePlaceholder('time', testContext), '09:30')
	assert.equal(resolvePlaceholder('uhrzeit', testContext), '09:30')
	assert.equal(resolvePlaceholder('zeit:sek', testContext), '09:30:15')

	// jetzt / now / datetime
	assert.equal(resolvePlaceholder('jetzt', testContext), '30.10.2026 09:30')
	assert.equal(resolvePlaceholder('now', testContext), '30.10.2026 09:30')

	// kw / wochentag / jahr / monat
	assert.equal(resolvePlaceholder('kw', testContext), 'KW 44')
	assert.equal(resolvePlaceholder('cw', testContext), 'KW 44')
	assert.equal(resolvePlaceholder('wochentag', testContext), 'Freitag')
	assert.equal(resolvePlaceholder('weekday', testContext), 'Freitag')
	assert.equal(resolvePlaceholder('jahr', testContext), '2026')
	assert.equal(resolvePlaceholder('monat', testContext), 'Oktober')

	// gestern / morgen
	assert.equal(resolvePlaceholder('gestern', testContext), '29.10.2026')
	assert.equal(resolvePlaceholder('morgen', testContext), '31.10.2026')
})

test('resolvePlaceholder resolves context and sheet metadata', () => {
	assert.equal(resolvePlaceholder('benutzer', testContext), 'Robin')
	assert.equal(resolvePlaceholder('user', testContext), 'Robin')
	assert.equal(resolvePlaceholder('benutzer:id', testContext), 'robin')
	assert.equal(resolvePlaceholder('blatt', testContext), 'Budget 2026')
	assert.equal(resolvePlaceholder('title', testContext), 'Budget 2026')
	assert.equal(resolvePlaceholder('bereich', testContext), 'c1')
	assert.equal(resolvePlaceholder('waehrung', testContext), 'EUR')
	assert.match(resolvePlaceholder('uuid', testContext), /^[0-9A-F]{4}-[0-9A-F]{4}$/)
	assert.equal(resolvePlaceholder('nicht_vorhanden', testContext), null)
})

test('replacePlaceholders replaces {{...}} and :...: in text strings', () => {
	const text = '# Protokoll vom {{datum}} von {{benutzer}}\nProjekt gestartet am {{iso}} in {{blatt}}.'
	const expected = '# Protokoll vom 30.10.2026 von Robin\nProjekt gestartet am 2026-10-30 in Budget 2026.'
	assert.equal(replacePlaceholders(text, testContext), expected)

	// Shortcode style :date:
	assert.equal(replacePlaceholders('Statusbericht am :date: erstellt.', testContext), 'Statusbericht am 30.10.2026 erstellt.')
	assert.equal(replacePlaceholders('KW :kw: Planung', testContext), 'KW KW 44 Planung')

	// Unknown placeholders remain untouched
	assert.equal(replacePlaceholders('Unbekannter {{placeholder_xyz}} bleibt', testContext), 'Unbekannter {{placeholder_xyz}} bleibt')
})

test('placeholderCompletion detects {{ trigger and provides filtered suggestions', () => {
	// Trigger with empty query
	const full = placeholderCompletion('Notiz: {{', 'Notiz: {{'.length, testContext)
	assert.ok(full)
	assert.equal(full.kind, 'placeholder')
	assert.equal(full.from, 'Notiz: '.length)
	assert.equal(full.to, 'Notiz: {{'.length)
	assert.ok(full.options.some(opt => opt.key === 'datum'))
	assert.ok(full.options.some(opt => opt.key === 'zeit'))

	// Trigger with query "da"
	const filtered = placeholderCompletion('Eintrag {{da', 'Eintrag {{da'.length, testContext)
	assert.ok(filtered)
	assert.equal(filtered.from, 'Eintrag '.length)
	assert.equal(filtered.to, 'Eintrag {{da'.length)
	const keys = filtered.options.map(opt => opt.key)
	assert.ok(keys.includes('datum'))

	// Trigger with closing braces {{da}}
	const withClosing = placeholderCompletion('Eintrag {{da}} weiter', 'Eintrag {{da'.length, testContext)
	assert.ok(withClosing)
	assert.equal(withClosing.to, 'Eintrag {{da}}'.length)

	// No trigger
	assert.equal(placeholderCompletion('Kein Platzhalter {da', 'Kein Platzhalter {da'.length, testContext), null)
	assert.equal(placeholderCompletion('Normale Zeile', 'Normale Zeile'.length, testContext), null)
})
