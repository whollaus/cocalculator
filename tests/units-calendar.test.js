import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences, formatSourceValue } from '../src/engine.js'
import { createDocument, ENGINE_VERSION, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'

const now = new Date('2026-03-28T23:30:45Z')
const settings = { numberFormat: 'de-AT', timezone: 'Europe/Vienna' }
const sheet = (text, options = settings) => calculate([{ id: 'area', alias: 'c1', text }], options, { now })[0]
const row = (text, options) => sheet(text, options).rows[0]

test('metric units convert exactly, with attached symbols, aliases and locale-aware decimals', () => {
	for (const [source, expected] of [
		['1000m in cm', '100.000 cm'], ['2,5 Kilometer in m', '2.500 m'],
		['2500 g in kg', '2,5 kg'], ['1 t in g', '1.000.000 g'], ['2 mg in kg', '2e-6 kg'],
		['1 ha in m2', '10.000 m²'], ['10000 cm² in m²', '1 m²'],
		['2 l in ml', '2.000 ml'], ['1 m3 in Liter', '1.000 l'],
		['2 Wochen in Tage', '14 Tage'], ['90 min in h', '1,5 h'], ['1500 ms in s', '1,5 s'],
	]) assert.equal(row(source).result, expected, source)
	assert.equal(row('1.5 km in m', { ...settings, numberFormat: 'en-US' }).result, '1,500 m')
	assert.equal(row('0,1 m + 0,2 m').value.n.toString(), '0.3')
	assert.equal(row('2 mg in kg').value.n.toString(), '0.000002')
	assert.equal(formatSourceValue(row('2 mg in kg').value, settings), '0,000002 kg')
})

test('compatible units, dimensions, rates and scalar arithmetic keep exact values', () => {
	for (const [source, expected] of [
		['2 kg + 500 g', '2,5 kg'], ['2 m - 30 cm', '1,7 m'], ['1 m + 10%', '1,1 m'],
		['(2 m + 30 cm) in cm', '230 cm'], ['2 m + 30 cm in cm', '230 cm'],
		['50 EUR/h * 3 h', '150,00 €'], ['20 EUR/kg * 500 g', '10,00 €'],
		['60 EUR/h * 30 min', '30,00 €'], ['90 km / 2 h', '45 km/h'],
		['90 km / 2 h in m/s', '12,5 m/s'], ['120 EUR/h in EUR/min', '2 EUR/min'],
		['1 km / 100 m', '10'], ['3 cm * 3 cm', '9 cm²'], ['2 m² * 3 m', '6 m³'],
		['min(2 m; 30 cm)', '0,3 m'], ['sum(2 kg; 500 g)', '2,5 kg'],
	]) assert.equal(row(source).result, expected, source)
	for (const source of ['1 m + 1 kg', '1 m in kg', '5 in cm', '1 Monat in Tage', '2 EUR * 3 USD', '2 EUR / 0 h']) assert.ok(row(source).error, source)
})

test('compound durations bind as a whole before scaling or conversion', () => {
	for (const [source, expected] of [
		['1 h 30 min in h', '1,5 h'], ['1 h 30 min * 2', '3 h'],
		['1 h 30 min 15 s in s', '5.415 s'], ['2 Tage 3 h in h', '51 h'],
		['(1 h 30 min + 15 min) in min', '105 min'],
	]) assert.equal(row(source).result, expected, source)
})

test('relative dates use the sheet timezone and calendar days across daylight saving', () => {
	assert.equal(row('Heute').result, '29.03.2026')
	assert.equal(row('Heute + 5 Tage').result, '03.04.2026')
	assert.equal(row('Heute + 1 Tag').result, '30.03.2026')
	assert.equal(row('Morgen - Gestern').result, '2 Tage')
	assert.equal(row('Heute', { ...settings, timezone: 'America/New_York' }).result, '28.03.2026')
	assert.equal(row('Jetzt + 90 min').result, '02:00')
	assert.equal(row('Heute', { ...settings, timezone: 'invalid-zone' }).error, 'Invalid sheet time zone')
})

test('fixed dates, leap years and month-end clamping are calendar-aware', () => {
	for (const [source, expected] of [
		['31.01.2026 + 1 Monat', '28.02.2026'], ['31.01.2024 + 1 Monat', '29.02.2024'],
		['29.02.2024 + 1 Jahr', '28.02.2025'], ['31.03.2026 - 1 Monat', '28.02.2026'],
		['2026-12-31 + 1 Tag', '01.01.2027'], ['10.10.2026 - 01.10.2026', '9 Tage'],
		['01.10.2026 bis 10.10.2026', '9 Tage'], ['01.03.2024 - 28.02.2024', '2 Tage'],
		['01.01.2026 + 24 h', '02.01.2026'], ['min(2026-10-03; 2026-10-01)', '01.10.2026'],
	]) assert.equal(row(source).result, expected, source)
	for (const source of ['29.02.2025', '29.02.1900', '31.04.2026', '2026-13-01', '31.12.9999 + 1 Tag', 'Heute + 1 h', 'Heute + 0,5 Monate', 'Heute + 311040 km/h', 'Heute + Morgen', 'Heute * 2', '(Heute) %', '(Heute) h']) assert.ok(row(source).error, source)
	assert.equal(row('29.02.2000').result, '29.02.2000')
})

test('clock literals retain label syntax, wrap midnight and expose signed versus forward intervals', () => {
	for (const [source, expected] of [
		['09:00 + 2 h 30 min', '11:30'], ['Start: 23:30 + 2 h', '01:30'],
		['00:15 - 30 min', '23:45'], ['12:34:56 + 4 s', '12:35'],
		['17:30 - 09:00', '8,5 h'], ['02:00 - 22:00', '-20 h'], ['22:00 bis 02:00', '4 h'],
		['09:00 bis 17:30 in min', '510 min'], ['max(09:00; 11:00)', '11:00'],
	]) assert.equal(row(source).result, expected, source)
	for (const source of ['24:00', '12:60', '12:00:60', '09:00 + 1 Monat', '09:00 + 0,5 s', '09:00 + Heute', '09:00 in h', 'sum(09:00; 10:00)']) assert.ok(row(source).error, source)
	for (const source of ['Rückruf um 12:00', 'Hier in Wien', '# 09:00 + 2 h', '// Heute + 5 Tage']) assert.equal(row(source).result, '', source)
})

test('dates and clocks never enter totals, while durations and compatible quantities do', () => {
	assert.equal(sheet('Heute\n09:00\ntotal()').total, null)
	const result = sheet('Heute + 5 Tage\n10 EUR\n09:00\n20 EUR\nsubtotal()\ntotal()')
	assert.equal(result.totalText, '30,00 €')
	assert.equal(result.rows[4].result, '30,00 €'); assert.equal(result.rows[5].result, '30,00 €')
	assert.equal(sheet('1 h\n30 min\nsubtotal()').totalText, '1,5 h')
	assert.equal(sheet('1 kg\n500 g').totalText, '1,5 kg')
})

test('variables preserve unit/time values and existing names can shadow new aliases', () => {
	const result = sheet('menge = 500 g\nsatz = 20 EUR/kg\nsatz * menge\nstart = 09:00\nstart + 2 h\nheute = 7\nheute + 2\nh = 2\n50 EUR / h\nm = 4\nm * 2')
	assert.equal(result.rows[2].result, '10,00 €'); assert.equal(result.rows[4].result, '11:00')
	assert.equal(result.rows[6].result, '9'); assert.equal(result.rows[8].result, '25,00 €'); assert.equal(result.rows[10].result, '8')
	assert.deepEqual(result.rows[2].variableReferences.map(ref => ref.name), ['satz', 'menge'])
	assert.deepEqual(row('Heute + 5 Tage').variableReferences, [])
	assert.equal(expressionVariableReferences('09:00 + dauer')[0].from, 8)
})

test('copied results round-trip without losing unit precision, dates or clocks', () => {
	for (const source of ['1 m / 3', '50 EUR/h', '1 h 30 min', '31.01.2026 + 1 Monat', '09:00 + 5 s']) {
		const original = row(source), copied = row(formatSourceValue(original.value, settings))
		assert.equal(copied.value.n.toString(), original.value.n.toString(), source)
		assert.equal(copied.value.unit, original.value.unit); assert.equal(copied.value.kind, original.value.kind)
	}
})

test('legacy engine migration preserves source, IDs and old calculations', () => {
	const doc = createDocument(); doc.engineVersion = 5
	setContainerText(doc.containers[0], 'preis = 90 EUR\n3 * preis\nHeute + 5 Tage')
	const saved = parseDocument(JSON.stringify(doc))
	assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.equal(saved.containers[0].text, doc.containers[0].text)
	assert.deepEqual(saved.containers[0].lineIds, doc.containers[0].lineIds)
	assert.equal(calculate(saved.containers, saved.settings)[0].rows[1].result, '270,00 €')
	assert.equal(parseDocument(serializeDocument(saved)).engineVersion, ENGINE_VERSION)
})

test('deleting a referenced date or rate freezes a valid typed literal', () => {
	for (const [source, suffix, expected] of [['31.01.2026', '+ 1 Monat', '28.02.2026'], ['50 EUR/h', '* 3 h', '150,00 €']]) {
		const doc = createDocument(); setContainerText(doc.containers[0], source)
		const id = doc.containers[0].lineIds[0]
		setContainerText(doc.containers[0], source + `\n@{${id}} ${suffix}`, [id, 'dependent'])
		const plan = planReferenceDeletion(doc, { containerId: doc.containers[0].id, text: `@{${id}} ${suffix}`, lineIds: doc.containers[0].lineIds.slice(1) })
		assert.equal(plan.replaced, 1)
		assert.equal(calculate(plan.containers, doc.settings)[0].rows[0].result, expected)
	}
})
