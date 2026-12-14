import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences, formatSourceValue } from '../src/engine.js'
import { createDocument, ENGINE_VERSION, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { compileTemplate } from '../src/services/calculation-templates.js'
import { hasRelativeTemporalText } from '../src/services/calendar-calculations.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'

const now = new Date('2026-03-28T23:30:45Z')
const settings = { numberFormat: 'de-AT', timezone: 'Europe/Vienna' }
const sheet = (text, options = settings) => calculate([{ id: 'area', alias: 'c1', text }], options, { now })[0]
const row = (text, options) => sheet(text, options).rows[0]
const examples = pairs => { for (const [source, expected] of pairs) assert.equal(row(source).result, expected, `${source}: ${row(source).error || ''}`) }

test('percentage wording covers shares, changes, formatting and ordinary precedence', () => {
	examples([
		['20 sind wie viel Prozent von 80?', '25 %'], ['20 ist wieviel Prozent von 80', '25 %'],
		['20% von 80', '16'], ['20 Prozent von 80', '16'], ['20% von 80 + 4', '20'],
		['von 80 auf 100 in Prozent', '25 %'], ['Prozentänderung von 80 auf 100', '25 %'],
		['von 100 auf 80 in Prozent', '-20 %'], ['von -100 auf -80 in Prozent', '-20 %'],
		['(20/80) in Prozent', '25 %'], ['0,25 als Prozent', '25 %'], ['25% in Prozent', '25 %'],
		['0 sind wie viel Prozent von 80?', '0 %'], ['Vergleich: 20 sind wie viel Prozent von 80? // Anteil', '25 %'],
	])
	assert.equal(row('0.25 in Prozent', { ...settings, numberFormat: 'en-US' }).result, '25 %')
})

test('percentage reverse questions distinguish original amounts from applying a discount', () => {
	examples([
		['100 sind 20% von was?', '500'], ['80 sind 20% weniger als was?', '100'],
		['120 sind 20% mehr als was?', '100'], ['80 nach 20% Rabatt', '100'],
		['120 nach 20 Prozent Aufschlag', '100'], ['100 mit 20% Rabatt', '80'],
		['100 mit 20% Aufschlag', '120'], ['100 mit 100% Rabatt', '0'], ['80 nach 0% Rabatt', '80'],
		['80 EUR nach 20% Rabatt', '100,00 €'], ['100 EUR mit 20% Aufschlag', '120,00 €'],
	])
})

test('percentage queries preserve decimal precision and compatible units without guessing dimensions', () => {
	examples([
		['500 g sind wie viel Prozent von 2 kg?', '25 %'],
		['von 1 m auf 120 cm in Prozent', '20 %'], ['10% von 2 kg', '0,2 kg'],
		['50 EUR/h mit 20% Aufschlag', '60 EUR/h'], ['2 m sind 20% von was?', '10 m'],
	])
	assert.equal(row('0,1 mit 20% Aufschlag').value.n.toString(), '0.12')
	for (const source of ['20 sind wie viel Prozent von 0?', 'von 0 auf 100 in Prozent', '100 sind 0% von was?', '80 nach 100% Rabatt', '80 nach -100% Aufschlag', '1 kg sind wie viel Prozent von 1 m?', '20 EUR sind wie viel Prozent von 80 USD?', '20 von 80', '100 mit 20 Rabatt', 'Heute in Prozent', '2 kg in Prozent', '20% von Heute', '20% sind wie viel Prozent von 80?']) assert.ok(row(source).error, source)
})

test('natural percentage questions keep variables, source offsets, template names and form fields', () => {
	const text = 'preis = 80 EUR\ngesamt = 100 EUR\nsatz = 20%\npreis sind wie viel Prozent von gesamt?\nvon preis auf gesamt in Prozent\npreis nach satz Rabatt'
	const result = sheet(text)
	assert.deepEqual(result.rows.slice(3).map(r => r.result), ['80 %', '25 %', '100,00 €'])
	assert.deepEqual(expressionVariableReferences('von preis auf gesamt in Prozent'), [{ name: 'preis', from: 4, to: 9 }, { name: 'gesamt', from: 14, to: 20 }])
	assert.equal(result.rows[3].variableReferences[1].sourceFrom, 'preis sind wie viel Prozent von '.length)
	const template = compileTemplate('preis = form("", 80) EUR\npreis nach 20% Rabatt', 'preis = 5', settings)
	assert.ok(template.text.startsWith('preis2 = '))
	const lines = ['first', 'second']
	const area = { id: 'a', alias: 'c1', text: template.text, lineIds: lines, inlineNotes: { first: template.ranges } }
	assert.equal(calculate([area], settings, { now })[0].rows[1].result, '100,00 €')
	area.inlineNotes.first[0].value = '40'
	assert.equal(calculate([area], settings, { now })[0].rows[1].result, '50,00 €')
})

test('relative calendar and clock intervals use one sheet-local origin and explicit target units', () => {
	examples([
		['Tage bis 31.03.2026', '2 Tage'], ['Tage seit 27.03.2026', '2 Tage'],
		['Stunden bis 30.03.2026', '24 h'], ['Tage bis Gestern', '-1 Tag'],
		['Tage zwischen 27.03.2026 und 31.03.2026', '4 Tage'],
		['Minuten bis 02:00', '90 min'], ['Minuten seit 23:30', '60 min'],
		['Stunden zwischen 22:00 und 02:00', '4 h'], ['Tage seit Heute', '0 Tage'],
	])
	assert.equal(row('Tage bis 31.03.2026', { ...settings, timezone: 'America/New_York' }).result, '3 Tage')
	for (const source of ['Tage bis 5', 'Minuten seit 5 kg', 'Tage zwischen Heute und 09:00']) assert.ok(row(source).error, source)
	for (const source of ['Tage bis termin', 'Minuten seit start', 'KW', 'Wochentag()', 'daysinmonth()']) assert.ok(hasRelativeTemporalText(source), source)
	const later = calculate([{ id: 'a', alias: 'c1', text: 'Tage bis 31.03.2026\nMinuten seit 23:30' }], settings, { now: new Date('2026-03-29T22:30:00Z') })[0]
	assert.deepEqual(later.rows.map(r => r.result), ['1 Tag', '60 min'])
})

test('weekday results and ISO calendar weeks are calendar-aware at year boundaries', () => {
	examples([
		['Wochentag von 29.03.2026', 'Sonntag'], ['Wochentag Heute', 'Sonntag'],
		['weekday(2026-10-04)', 'Sonntag'], ['Wochentag', 'Sonntag'], ['weekday()', 'Sonntag'],
		['KW am 01.01.2021', '53'], ['Kalenderwoche von 04.01.2021', '1'],
		['weeknum(31.12.2020)', '53'], ['weeknum(01.01.2027)', '53'],
		['weeknum(01.01.0001)', '1'], ['weeknum(31.12.9999)', '52'], ['Kalenderwoche', '13'],
	])
	assert.equal(row('weekday(29.03.2026)', { ...settings, numberFormat: 'en-US' }).result, 'Sunday')
	for (const source of ['weekday(5)', 'weeknum(09:00)', 'weekday(Heute; Morgen)', 'weekday(Heute)+1', 'sum(weekday(Heute); 5)']) assert.ok(row(source).error, source)
})

test('month and quarter day counts include leap years and the final supported year', () => {
	examples([
		['TageImMonat(01.02.2024)', '29 Tage'], ['daysinmonth(01.02.2025)', '28 Tage'],
		['TageImMonat von 15.04.2026', '30 Tage'], ['daysinmonth(01.12.9999)', '31 Tage'],
		['TageImQuartal(01.01.2024)', '91 Tage'], ['daysinquarter(01.01.2025)', '90 Tage'],
		['daysinquarter(01.04.2026)', '91 Tage'], ['daysinquarter(01.10.9999)', '92 Tage'],
		['TageImMonat()', '31 Tage'],
	])
})

test('inclusive spans count both endpoints, retain direction and reject clocks', () => {
	examples([
		['von 01.10.2026 bis 10.10.2026 inklusive', '10 Tage'],
		['01.10.2026 bis 10.10.2026 inklusive in h', '240 h'],
		['von Heute bis Heute inklusive', '1 Tag'], ['von 10.10.2026 bis 01.10.2026 inklusive', '-10 Tage'],
		['inclusivedays(28.02.2024; 01.03.2024)', '3 Tage'], ['daysbetween(28.02.2024; 01.03.2024)', '2 Tage'],
	])
	for (const source of ['von 09:00 bis 17:00 inklusive', 'daysbetween(Heute)', 'inclusivedays(5; 6)']) assert.ok(row(source).error, source)
})

test('combined calendar periods apply all months once, followed by whole days', () => {
	examples([
		['31.01.2026 in 1 Monat und 3 Tagen', '03.03.2026'], ['31.01.2024 + 1 Monat 3 Tage', '03.03.2024'],
		['29.02.2024 in 1 Jahr und 1 Monat', '29.03.2025'], ['Heute in 1 Jahr und 2 Monaten', '29.05.2027'],
		['31.01.2026 + 3 Tage 1 Monat', '03.03.2026'], ['31.03.2026 vor 1 Monat und 3 Tagen', '25.02.2026'],
		['Heute in (1 Monat + 3 Tage)', '02.05.2026'], ['Heute + (1 Monat 3 Tage) * 2', '04.06.2026'],
		['Heute + 2 * (1 Monat 3 Tage)', '04.06.2026'], ['Heute + (2 Monate 6 Tage) / 2', '02.05.2026'],
		['Heute + -(1 Monat 3 Tage)', '25.02.2026'], ['in 1 Monat 3 Tage', '02.05.2026'],
		['1 Jahr 2 Monate', '14 Monate'], ['1 Monat 3 Tage', '1 Monat und 3 Tage'],
	])
	for (const source of ['Heute in 1 Monat 2 Stunden', 'Heute in 0,5 Monate 3 Tage', 'Jetzt in 1 Monat 3 Tage', '31.12.9999 + 1 Monat 3 Tage', 'Heute + (1 Monat 3 Tage) / 0', '2 / (1 Monat 3 Tage)', 'Heute + 120001 Monate 3 Tage']) assert.ok(row(source).error, source)
})

test('calendar periods and weekday source values copy and freeze with their type and precision', () => {
	for (const source of ['1 Monat 3 Tage', '-(1 Jahr 2 Monate 3 Tage)', '(1 Monat 3 Tage) / 7', 'weekday(29.03.2026)']) {
		for (const options of [settings, { ...settings, numberFormat: 'en-US' }]) {
			const original = row(source, options), copied = row(formatSourceValue(original.value, options), options)
			assert.equal(copied.value.kind, original.value.kind, source)
			assert.equal(copied.value.n.toString(), original.value.n.toString(), source)
			assert.equal(copied.value.seconds?.toString(), original.value.seconds?.toString(), source)
		}
	}
	const doc = createDocument(); doc.settings = { ...doc.settings, ...settings }
	setContainerText(doc.containers[0], '1 Monat 3 Tage')
	const id = doc.containers[0].lineIds[0], dependent = `31.01.2026 + @{${id}}`
	setContainerText(doc.containers[0], `1 Monat 3 Tage\n${dependent}`, [id, 'dependent'])
	const plan = planReferenceDeletion(doc, { containerId: doc.containers[0].id, text: dependent, lineIds: ['dependent'] })
	assert.equal(plan.replaced, 1)
	assert.equal(calculate(plan.containers, settings, { now })[0].rows[0].result, '03.03.2026')
})

test('calendar variables, built-in shadowing, prose and automatic sums preserve existing semantics', () => {
	const result = sheet('termin = 31.03.2026\nTage bis termin\nWochentag von termin\nzeitraum = 1 Monat 3 Tage\nHeute in zeitraum\nKW = 5\nKW + 2\nwochentag = 8\nwochentag + 2')
	assert.deepEqual(result.rows.filter(r => r.kind !== 'definition').map(r => r.result), ['2 Tage', 'Dienstag', '02.05.2026', '7', '10'])
	const totals = sheet('weekday(Heute)\n1 Monat 3 Tage\n20 EUR\n30 EUR\nsubtotal()\ntotal()')
	assert.equal(totals.totalText, '50,00 €'); assert.equal(totals.rows.at(-1).result, '50,00 €')
	for (const source of ['Heute ist schön', 'Tage seit dem Urlaub', 'Wochentag der Lieferung', 'Rabatt nach Absprache', '// 20 sind wie viel Prozent von 80?', '# Wochentag Heute']) assert.equal(row(source).result, '', source)
	assert.equal(row('20 sind wie viel Prozent von 80? #Todo').result, '25 %')
	assert.equal(sheet('ist=1\nsind=2\nprozent=3\nauf=4\nmit=5\ninklusive=6\nist+sind+prozent+auf+mit+inklusive').rows.at(-1).result, '21')
})

test('engine 6 documents migrate without rewriting source, fields, references or identities', () => {
	const doc = createDocument(); doc.engineVersion = 6
	setContainerText(doc.containers[0], 'betrag = 80 EUR\nbetrag nach 20% Rabatt\nHeute in 1 Monat 3 Tage')
	const saved = parseDocument(JSON.stringify(doc))
	assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.equal(saved.containers[0].text, doc.containers[0].text)
	assert.deepEqual(saved.containers[0].lineIds, doc.containers[0].lineIds)
	assert.equal(parseDocument(serializeDocument(saved)).containers[0].text, doc.containers[0].text)
	assert.equal(calculate(saved.containers, settings, { now })[0].rows[1].result, '100,00 €')
})
