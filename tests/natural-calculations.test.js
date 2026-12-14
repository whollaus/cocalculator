import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences, formatSourceValue } from '../src/engine.js'
import { hasRelativeTemporalText } from '../src/services/calendar-calculations.js'
import { compileTemplate } from '../src/services/calculation-templates.js'
import { createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'

const now = new Date('2026-03-28T23:30:45Z')
const settings = { numberFormat: 'de-AT', timezone: 'Europe/Vienna' }
const sheet = (text, options = settings) => calculate([{ id: 'area', alias: 'c1', text }], options, { now })[0]
const row = (text, options) => sheet(text, options).rows[0]

test('natural date and clock shifts accept before/after/in and inflected units', () => {
	for (const [source, expected] of [
		['heute in 5 tagen', '03.04.2026'], ['JETZT VOR 5 STUNDEN', '19:30'],
		['Heute vor 2 Wochen', '15.03.2026'], ['Morgen nach 1 Monat', '30.04.2026'],
		['31.01.2026 in 1 Monaten', '28.02.2026'], ['29.02.2024 vor 1 Jahren', '28.02.2023'],
		['09:00 nach 90 Minuten', '10:30'], ['Jetzt in 2 Stunden und 15 Minuten', '02:45'],
		['Jetzt vor 1 Stunde und 30 Minuten', '23:00'], ['Jetzt vor 5 Stunden + 30 min', '20:00'],
		['Heute in (2 + 3) Tagen', '03.04.2026'], ['Heute in 5 Tagen - 2 Tage', '01.04.2026'],
	]) assert.equal(row(source).result, expected, source)
})

test('implicit origins choose today for calendar units and now for smaller time units', () => {
	for (const [source, expected] of [
		['in 5 Tagen', '03.04.2026'], ['vor 2 Wochen', '15.03.2026'], ['in 1 Monat', '29.04.2026'],
		['vor 1 Jahren', '29.03.2025'], ['in (2 + 3) Tagen', '03.04.2026'],
		['vor 5 Stunden', '19:30'], ['in 30 Minuten', '01:00'], ['in 1 Stunde und 30 Minuten', '02:00'],
		['in 24 Stunden', '00:30'], ['in 1 Tag', '30.03.2026'], ['vor 30 Sekunden', '00:29:30'],
	]) assert.equal(row(source).result, expected, source)
	assert.equal(row('in 5 Tagen', { ...settings, timezone: 'America/New_York' }).result, '02.04.2026')
	const shadowed = sheet('heute = 7\njetzt = 4\nin 5 Tagen\nvor 5 Stunden\nheute plus jetzt')
	assert.equal(shadowed.rows[2].result, '03.04.2026')
	assert.equal(shadowed.rows[3].result, '19:30')
	assert.equal(shadowed.rows[4].result, '11')
})

test('day aliases and implicit phrases share a timezone-aware, refreshable time context', () => {
	assert.equal(row('Übermorgen').result, '31.03.2026')
	assert.equal(row('Vorgestern').result, '27.03.2026')
	assert.equal(row('Übermorgen vor 1 Tag').result, '30.03.2026')
	assert.equal(row('Vorgestern bis Übermorgen').result, '4 Tage')
	const text = 'Übermorgen\nin 5 Tagen\nvor 5 Stunden'
	const later = calculate([{ id: 'area', alias: 'c1', text }], settings, { now: new Date('2026-03-29T22:30:45Z') })[0]
	assert.deepEqual(later.rows.map(row => row.result), ['01.04.2026', '04.04.2026', '19:30'])
	for (const source of ['Übermorgen', 'VORGESTERN', 'in 5 Tagen', 'x = vor dauer', 'Jetzt vor 5 Stunden']) assert.ok(hasRelativeTemporalText(source), source)
	assert.equal(hasRelativeTemporalText('morgenpreis = 5'), false)
})

test('from/to intervals keep conversion, labels, nesting and midnight behavior', () => {
	for (const [source, expected] of [
		['von 09:00 bis 17:30', '8,5 h'], ['Von 22:00 bis 02:00 in Minuten', '240 min'],
		['von 29.03.2026 bis 30.03.2026 in Stunden', '24 h'], ['von Gestern bis Übermorgen', '3 Tage'],
		['von (Heute vor 2 Tagen) bis (Heute in 3 Tagen)', '5 Tage'],
		['Dauer: von 09:00 bis 17:30 in min', '510 min'], ['von 09:00 bis 09:00', '0 h'],
		['min(von 09:00 bis 17:00; 5 h)', '5 h'], ['von 10.10.2026 bis 01.10.2026', '-9 Tage'],
	]) assert.equal(row(source).result, expected, source)
})

test('word operators and duration conjunctions preserve ordinary precedence and rate dimensions', () => {
	for (const [source, expected] of [
		['2 plus 3 * 4', '14'], ['2 kg minus 500 g', '1,5 kg'], ['Heute plus 5 Tage', '03.04.2026'],
		['1 Stunde und 30 Minuten in h', '1,5 h'], ['1 h und 30 min und 15 s in s', '5.415 s'],
		['1 h und 30 min * 2', '3 h'], ['50 EUR pro Stunde * 3 Stunden', '150,00 €'],
		['120 EUR pro Stunde in EUR pro Minute', '2 EUR/min'], ['90 km pro 2 Stunden in m/s', '12,5 m/s'],
		['50 EUR/h * 3 h', '150,00 €'], ['1000m in cm', '100.000 cm'],
	]) assert.equal(row(source).result, expected, source)
	assert.equal(sheet('in=1\nvor=2\nvon=3\nplus=4\nminus=5\npro=6\nund=7\nin+vor+von+plus+minus+pro+und').rows.at(-1).result, '28')
})

test('natural phrases retain variable offsets, qualified references and template renaming', () => {
	const source = 'Jetzt vor dauer'
	assert.deepEqual(expressionVariableReferences(source), [{ name: 'Jetzt', from: 0, to: 5 }, { name: 'dauer', from: 10, to: 15 }])
	const result = sheet('dauer = 5 h\nstart = 09:00\nende = start nach dauer\nvon start bis ende\nin dauer')
	assert.equal(result.rows[2].value.kind, 'clock')
	assert.equal(formatSourceValue(result.rows[2].value), '14:00')
	assert.equal(result.rows[3].result, '5 h'); assert.equal(result.rows[4].result, '05:30')
	assert.equal(result.rows[2].variableReferences[1].sourceFrom, 'ende = start nach '.length)
	const areas = calculate([{ id: 'a', alias: 'c1', text: 'Jetzt vor c2.dauer\nin c2.tage' }, { id: 'b', alias: 'c2', text: 'dauer = 5 h\ntage = 5 Tage' }], settings, { now })
	assert.deepEqual(areas[0].rows.map(row => row.result), ['19:30', '03.04.2026'])
	const compiled = compileTemplate('dauer = 5 h\nJetzt vor dauer\nvon Jetzt bis (Jetzt nach dauer)', 'dauer = 2 h', settings)
	assert.equal(compiled.text, 'dauer2 = 5 h\nJetzt vor dauer2\nvon Jetzt bis (Jetzt nach dauer2)')
	assert.equal(sheet(compiled.text).rows.at(-1).result, '5 h')
})

test('numeric form fields and frozen row references work inside natural phrases', () => {
	const compiled = compileTemplate('Jetzt vor form("", 5) Stunden', '', settings)
	const field = compiled.ranges[0]
	const area = { id: 'area', alias: 'c1', text: compiled.text, lineIds: ['one'], inlineNotes: { one: [field] } }
	assert.equal(calculate([area], settings, { now })[0].rows[0].result, '19:30')
	area.inlineNotes.one[0].value = '2'
	assert.equal(calculate([area], settings, { now })[0].rows[0].result, '22:30')
	const doc = createDocument(); doc.settings = { ...doc.settings, ...settings }
	setContainerText(doc.containers[0], '5 h')
	const id = doc.containers[0].lineIds[0], dependent = `Jetzt vor @{${id}}`
	setContainerText(doc.containers[0], `5 h\n${dependent}`, [id, 'dependent'])
	assert.equal(calculate(doc.containers, settings, { now })[0].rows[1].result, '19:30')
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.containers[0].text, doc.containers[0].text)
	assert.deepEqual(saved.containers[0].lineIds, doc.containers[0].lineIds)
	const plan = planReferenceDeletion(doc, { containerId: doc.containers[0].id, text: dependent, lineIds: ['dependent'] })
	assert.equal(plan.replaced, 1)
	assert.equal(calculate(plan.containers, settings, { now })[0].rows[0].result, '19:30')
})

test('invalid temporal quantities stay hints, ordinary prose stays a note and dates stay out of sums', () => {
	for (const source of ['Heute in 5 kg', 'Jetzt vor 1 Monat', 'in 5', 'in 2 kg', 'Heute in 0,5 Tagen', '5 in 2 Tagen', 'von 2 bis 5', 'von 09:00', 'Jetzt nach 50%', 'Heute in 120001 Tagen']) assert.ok(row(source).error, source)
	for (const source of ['in Wien', 'vor Weihnachten', 'von Montag bis Freitag', 'Heute ist schön', 'Preis pro Stück', '// Jetzt vor 5 Stunden', '# Heute in 5 Tagen']) assert.equal(row(source).result, '', source)
	const result = sheet('Heute in 5 Tagen\nJetzt vor 5 Stunden\n50 EUR pro Stunde * 3 h\nsubtotal()\ntotal()')
	assert.equal(result.totalText, '150,00 €')
	assert.equal(result.rows[3].result, '150,00 €'); assert.equal(result.rows[4].result, '150,00 €')
})
