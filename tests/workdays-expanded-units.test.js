import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, expressionVariableReferences, formatSourceValue } from '../src/engine.js'
import { createDocument, ENGINE_VERSION, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { compileTemplate } from '../src/services/calculation-templates.js'
import { countWorkdays, shiftWorkdays } from '../src/services/workdays.js'
import { calendarDay, hasRelativeTemporalText } from '../src/services/calendar-calculations.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { variableCompletion } from '../src/services/completions.js'
import Decimal from 'decimal.js'

const settings = { numberFormat: 'de-AT', timezone: 'Europe/Vienna' }
const now = new Date('2026-10-02T10:00:00Z') // Friday
const sheet = (text, options = settings) => calculate([{ id: 'area', alias: 'c1', text }], options, { now })[0]
const row = (text, options) => sheet(text, options).rows[0]
const examples = pairs => { for (const [source, expected] of pairs) { const r = row(source); assert.equal(r.result, expected, `${source}: ${r.error || ''}`) } }

test('business date offsets skip weekends in both directions, including weekend origins', () => {
	examples([
		['Heute + 1 Arbeitstag', '05.10.2026'], ['Heute in 5 Arbeitstagen', '09.10.2026'],
		['Heute vor 5 Arbeitstagen', '25.09.2026'], ['in 1 Arbeitstag', '05.10.2026'],
		['03.10.2026 + 1 Arbeitstag', '05.10.2026'], ['04.10.2026 + 5 Arbeitstage', '09.10.2026'],
		['03.10.2026 - 5 Arbeitstage', '28.09.2026'], ['04.10.2026 + 0 Arbeitstage', '04.10.2026'],
		['29.12.2023 + 1 Arbeitstag', '01.01.2024'], // holidays are deliberately not inferred
	])
	for (const source of ['Heute + 0,5 Arbeitstage', 'Heute + 120001 Arbeitstage', '31.12.9999 + 1 Arbeitstag', '01.01.0001 - 1 Arbeitstag', 'Jetzt + 1 Arbeitstag', '1 Arbeitstag in h']) assert.ok(row(source).error, source)
})

test('business intervals have signed and inclusive variants with matching date syntax', () => {
	examples([
		['Arbeitstage zwischen 01.10.2026 und 10.10.2026', '6 Arbeitstage'],
		['Arbeitstage von 01.10.2026 bis 10.10.2026 inklusive', '7 Arbeitstage'],
		['workdays(02.10.2026; 05.10.2026)', '1 Arbeitstage'],
		['workdays(05.10.2026; 02.10.2026)', '-1 Arbeitstage'],
		['inclusiveworkdays(02.10.2026; 05.10.2026)', '2 Arbeitstage'],
		['inclusiveworkdays(05.10.2026; 02.10.2026)', '-2 Arbeitstage'],
		['inclusiveworkdays(03.10.2026; 04.10.2026)', '0 Arbeitstage'],
		['workdays(Heute; Heute)', '0 Arbeitstage'], ['inclusiveworkdays(Heute; Heute)', '1 Arbeitstage'],
		['Arbeitstage bis 05.10.2026', '1 Arbeitstage'], ['Arbeitstage seit 01.10.2026', '1 Arbeitstage'],
		['Arbeitstage in 3 Wochen', '15 Arbeitstage'], ['Arbeitstage in 1 Monat', '21 Arbeitstage'],
		['von 02.10.2026 bis 05.10.2026 in Arbeitstage', '1 Arbeitstage'],
		['von 02.10.2026 bis 05.10.2026 inklusive in Arbeitstage', '2 Arbeitstage'],
	])
	for (const source of ['Arbeitstage zwischen 09:00 und 17:00', 'workdays(Heute)', 'workdays(Heute; Morgen; 8)', 'inclusiveworkdays(5 h)', 'Arbeitstage bis 5']) assert.ok(row(source).error, source)
})

test('workday counts and shifts agree with an independent day-by-day weekday oracle', () => {
	const monday = calendarDay(2026, 9, 28)
	const business = day => ![0, 6].includes(new Date(day * 86400000).getUTCDay())
	for (let origin = monday; origin < monday + 14; origin++) {
		for (let offset = -35; offset <= 35; offset++) {
			let target = origin, remaining = Math.abs(offset), expected = 0
			while (remaining) { target += Math.sign(offset); if (business(target)) remaining-- }
			assert.equal(shiftWorkdays(origin, new Decimal(offset)), target)
			for (let day = Math.min(origin, target) + 1; day <= Math.max(origin, target); day++) if (business(day)) expected++
			assert.equal(countWorkdays(origin, target), offset < 0 ? -expected : expected)
		}
	}
	assert.equal(countWorkdays(calendarDay(1, 1, 1), calendarDay(9999, 12, 31)), 2608614)
})

test('work hours support explicit day lengths and remain distinct from 24-hour calendar days', () => {
	examples([
		['Arbeitsstunden zwischen 01.10.2026 und 10.10.2026', '48 h'],
		['Arbeitsstunden von 01.10.2026 bis 10.10.2026 inklusive', '56 h'],
		['Arbeitsstunden in 3 Wochen', '120 h'],
		['workhours(01.10.2026; 10.10.2026; 7,5 h)', '45 h'],
		['workhours(5 Arbeitstage)', '40 h'], ['workhours(5 Arbeitstage; 450 min)', '37,5 h'],
		['workhours(5 Arbeitstage; 7,5)', '37,5 h'], ['workdays(55 h)', '6,875 Arbeitstage'],
		['workdays(15 h; 7,5 h)', '2 Arbeitstage'], ['workdays(1 Tag; 8 h)', '3 Arbeitstage'],
		['von 02.10.2026 bis 05.10.2026 in Arbeitsstunden', '8 h'],
		['500 EUR/Arbeitstag * 5 Arbeitstage', '2.500,00 €'],
	])
	for (const source of ['workhours(5 Arbeitstage; 0)', 'workhours(5 Arbeitstage; 25 h)', 'workhours(5 Arbeitstage; 1 Monat)', 'workdays(15 h; 50%)', 'workhours(5 Tage)', 'workdays(2 kg)', 'workhours(Heute; Morgen; 8; 2)']) assert.ok(row(source).error, source)
})

test('imperial lengths, masses, areas and volumes use exact international factors', () => {
	examples([
		['1 inch in cm', '2,54 cm'], ['1 Zoll in mm', '25,4 mm'], ['1 ft in cm', '30,48 cm'],
		['1 yd in m', '0,9144 m'], ['1 mi in km', '1,6093 km'], ['5 ft 10 inch in cm', '177,8 cm'],
		['5ft10inch in cm', '177,8 cm'], ['1 m 30 cm in cm', '130 cm'],
		['1 lb in kg', '0,4536 kg'], ['1 oz in g', '28,3495 g'], ['16 oz in lb', '1 lb'],
		['1 ft² in cm²', '929,0304 cm²'], ['1 ft³ in l', '28,3168 l'],
		['1 yd³ in m³', '0,7646 m³'], ['3 ft * 3 ft', '9 ft²'],
		['1 m² in cm²', '10.000 cm²'], ['1 m³ in Liter', '1.000 l'],
	])
	assert.equal(row('1 lb in kg').value.n.toString(), '0.45359237')
	assert.equal(row('1 oz in g').value.n.toString(), '28.349523125')
	assert.equal(row('1 mi in km').value.n.toString(), '1.609344')
	assert.equal(row('1 GiB in GB').value.n.toString(), '1.073741824')
	assert.equal(sheet('ft10inch = 5\nft10inch + 2').rows[1].result, '7')
})

test('temperature conversions apply offsets exactly, including negative temperatures and Kelvin', () => {
	examples([
		['20 °C in °F', '68 °F'], ['100 Celsius in Fahrenheit', '212 °F'],
		['32°F in °C', '0 °C'], ['-40°F in Celsius', '-40 °C'], ['-40 °C in °F', '-40 °F'],
		['98,6 Fahrenheit in Celsius', '37 °C'], ['0 K in Celsius', '-273,15 °C'],
		['0 °C in K', '273,15 K'], ['-459,67 °F in Kelvin', '0 K'], ['20℃ in ℉', '68 °F'],
		['min(20 °C; 77 °F)', '20 °C'], ['max(20 °C; 77 °F)', '25 °C'],
	])
	assert.equal(row('98,6 Fahrenheit in Celsius').value.n.toString(), '37')
	for (const source of ['-1 K', '-273,16 °C', '-460 °F', '20 °C + 5 °C', '20 °C * 2', '20 °C / 2', '20 °C + 10%', 'sum(20 °C; 30 °C)', '20% von 20 °C', '20 °C sind wie viel Prozent von 30 °C?', '20 °C/h', '1 m in Celsius']) assert.ok(row(source).error, source)
	const result = sheet('20 °C\n68 °F\n10 EUR\n20 EUR\nsubtotal()\ntotal()')
	assert.equal(result.totalText, '30,00 €'); assert.equal(result.rows[4].result, '30,00 €')
})

test('data units distinguish decimal/binary prefixes and byte/bit casing', () => {
	examples([
		['1 GB in MB', '1.000 MB'], ['1 GiB in MiB', '1.024 MiB'], ['1 MiB in B', '1.048.576 B'],
		['1 MB in bit', '8.000.000 bit'], ['1 Mb in MB', '0,125 MB'], ['1 B in b', '8 bit'],
		['8 kbit in kB', '1 kB'], ['1 KB in B', '1.000 B'], ['1 GiB in GB', '1,0737 GB'],
		['1 Megabyte in Kilobyte', '1.000 kB'], ['1 mebibyte in kibibyte', '1.024 KiB'],
		['100 Mbit/s in MB/s', '12,5 MB/s'], ['10 MB/s * 5 s', '50 MB'],
		['1 GB / (100 Mbit/s) in s', '80 s'], ['100 MB / (10 MB/s)', '10 s'],
		['1 TB in GB', '1.000 GB'], ['1 TiB in GiB', '1.024 GiB'],
	])
	for (const source of ['1 mb in MB', '1 gib in GiB', '1 MB in kg']) assert.ok(row(source).error, source)
	assert.equal(sheet('MB = 3\nb = 4\nMB + b').rows[2].result, '7')
})

test('energy, power, durations and explicit prices cancel dimensions without losing precision', () => {
	examples([
		['1 kWh in J', '3.600.000 J'], ['3600 J in Wh', '1 Wh'], ['1 MJ in kJ', '1.000 kJ'],
		['2 kW * 3 h', '6 kWh'], ['500 W * 30 min', '250 Wh'], ['6 kWh / 3 h', '2 kW'],
		['6 kWh / 2 kW in h', '3 h'], ['1 MWh / 2 h', '0,5 MW'],
		['0,3 EUR/kWh * 6 kWh', '1,80 €'], ['2 kW + 500 W', '2,5 kW'], ['1 Wh + 3600 J', '2 Wh'],
	])
	for (const source of ['1 kWh in kW', '1 kW in kWh', '1 mW in kW', '1 mJ in J']) assert.ok(row(source).error, source)
})

test('new units and business calculations remain usable through fields, variables and references', () => {
	const template = compileTemplate('anzahl = form("", 5) Arbeitstage\nHeute in anzahl\nworkhours(anzahl; 7,5 h)', 'anzahl = 2', settings)
	assert.ok(template.text.startsWith('anzahl2 = '))
	const area = { id: 'a', alias: 'c1', text: template.text, lineIds: ['one', 'two', 'three'], inlineNotes: { one: template.ranges } }
	assert.deepEqual(calculate([area], settings, { now })[0].rows.slice(1).map(r => r.result), ['09.10.2026', '37,5 h'])
	area.inlineNotes.one[0].value = '1'
	assert.deepEqual(calculate([area], settings, { now })[0].rows.slice(1).map(r => r.result), ['05.10.2026', '7,5 h'])
	assert.deepEqual(expressionVariableReferences('Arbeitstage zwischen start und ende'), [{ name: 'start', from: 21, to: 26 }, { name: 'ende', from: 31, to: 35 }])
	const symbols = [{ name: 'start', alias: 'c1', line: 1, source: 'start = Heute', value: '02.10.2026' }]
	assert.equal(variableCompletion('Arbeitsstunden zwischen st', 26, symbols, 'c1')?.options[0].label, 'start')
	for (const source of ['Arbeitstage bis ende', 'Arbeitsstunden in dauer', 'in tage']) assert.ok(hasRelativeTemporalText(source), source)
})

test('expanded unit results copy and freeze as unambiguous full-precision typed source', () => {
	for (const source of ['1 lb in kg', '5ft10inch', '1 GiB in GB', '20 °C in °F', 'workdays(55 h)', '2 kW * 3 h']) {
		for (const options of [settings, { ...settings, numberFormat: 'en-US' }]) {
			const original = row(source, options), copied = row(formatSourceValue(original.value, options), options)
			assert.equal(copied.value.n.toString(), original.value.n.toString(), source)
			assert.equal(copied.value.unit, original.value.unit, source)
		}
	}
	const doc = createDocument(); setContainerText(doc.containers[0], '2 kW * 3 h')
	const id = doc.containers[0].lineIds[0], dependent = `0,3 EUR/kWh * @{${id}}`
	setContainerText(doc.containers[0], `2 kW * 3 h\n${dependent}`, [id, 'dependent'])
	const plan = planReferenceDeletion(doc, { containerId: doc.containers[0].id, text: dependent, lineIds: ['dependent'] })
	assert.equal(plan.replaced, 1)
	assert.equal(calculate(plan.containers, settings)[0].rows[0].result, '1,80 €')
})

test('engine 7 migration preserves existing content and ordinary prose remains a note', () => {
	const doc = createDocument(); doc.engineVersion = 7
	setContainerText(doc.containers[0], '20 sind wie viel Prozent von 80?\nHeute in 1 Monat 3 Tage\n1 GB in MB')
	const saved = parseDocument(JSON.stringify(doc))
	assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.equal(saved.containers[0].text, doc.containers[0].text)
	assert.deepEqual(saved.containers[0].lineIds, doc.containers[0].lineIds)
	assert.equal(parseDocument(serializeDocument(saved)).containers[0].text, doc.containers[0].text)
	for (const source of ['Arbeitstage bis zum Urlaub', 'Arbeitsstunden nach Absprache', 'Temperatur in Wien', '# 20 °C in °F', '// 1 GB in MB']) assert.equal(row(source).result, '', source)
	assert.equal(row('2 kW * 3 h #Strom // Verbrauch').result, '6 kWh')
})
