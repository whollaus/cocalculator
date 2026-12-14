import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
const sheet = (...texts) => calculate(texts.map((text, i) => ({ id: String(i), alias: `c${i + 1}`, text })))
const row = text => sheet(text)[0].rows[0]

test('Grundrechenarten, Präzedenz, Dezimalkomma und exakte Dezimalrechnung', () => {
	for (const [source, expected] of [['12 * 3', '36'], ['2 + 3 * 4', '14'], ['(2 + 3) * 4', '20'], ['-2^2', '-4'], ['2^3^2', '512'], ['0,1 + 0,2', '0,3'], ['1.234,56 + 0,44', '1.235']]) assert.equal(row(source).result, expected, source)
})
test('Prozente wirken relativ bei +/−, als Faktor bei Multiplikation', () => {
	for (const [source, expected] of [['100 + 20%', '120'], ['100 - 20%', '80'], ['100 * 20%', '20'], ['200 EUR + 10%', '220,00 €'], ['10% + 20%', '30 %']]) assert.equal(row(source).result, expected)
})
test('Definitionen zeigen ihren Wert, zählen nicht zur Summe und unterstützen Vorwärtsreferenzen', () => {
	const result = sheet('Hotel: naechte * preis\nnaechte = 3\npreis = 90 EUR\ngesamt = naechte * preis\nEssen: 3 * 12 EUR')[0]
	assert.equal(result.rows[0].result, '270,00 €')
	assert.deepEqual(result.rows.slice(1, 4).map(row => row.result), ['3', '90,00 €', '270,00 €'])
	assert.equal(result.totalText, '306,00 €')
	assert.equal(sheet('preis = 100 EUR\n3 * preis')[0].totalText, '300,00 €')
})
test('Container haben eigene Namensräume und explizite Querverweise', () => {
	const [a, b] = sheet('preis = 90 EUR\ngesamt = 3 * preis\ngesamt', 'preis = 80 EUR\ngesamt = 3 * preis\nc1.gesamt - gesamt')
	assert.equal(a.totalText, '270,00 €'); assert.equal(b.totalText, '30,00 €')
	assert.match(sheet('a = c2.preis\na', 'b = 4')[0].rows[1].error, /nicht definiert/)
})
test('Zwischensummen zählen ab Abschnittsbeginn, bleiben kumulativ und werden nicht doppelt summiert', () => {
	const result = sheet('n = 99\nHotel: 270 EUR\nEssen: 36 EUR\nZwischensumme: subtotal()\n10 EUR\nsubtotal()\n--- Weiterreise\nTaxi: 40 EUR\nParken: 10 EUR\nsubtotal()\n5 EUR')[0]
	assert.equal(result.rows[3].result, '306,00 €'); assert.equal(result.rows[5].result, '316,00 €')
	assert.equal(result.rows[9].result, '50,00 €'); assert.equal(result.totalText, '371,00 €')
	assert.equal(sheet('subtotal()')[0].rows[0].result, '—')
})
test('Bereichssummen erfassen alle Rechenzeilen und werden nicht doppelt summiert', () => {
	const result = sheet('10\nsubtotal()\n---\n20\nBereichssumme: total()\n5')[0]
	assert.equal(result.rows[4].result, '35')
	assert.equal(result.totalText, '35')
	assert.equal(sheet('total()')[0].rows[0].result, '—')
	const bad = sheet('10\n1 / 0\ntotal()')[0]
	assert.match(bad.rows[2].error, /Rechenzeile in diesem Bereich/)
})
test('benannte Zwischen- und Bereichssummen bleiben lebende Referenzen ohne eigene Doppelzählung', () => {
	const [reise, vergleich] = sheet(
		'Hotel: 100 EUR\nEssen: 20 EUR\nreise = subtotal()\n5 EUR\nZwischensumme: subtotal()\n--- Unterwegs\nTaxi: 15 EUR\nunterwegs = subtotal()\nalles = total()',
		'Budget: c1.reise + c1.unterwegs',
	)
	assert.equal(reise.rows[2].result, '120,00 €')
	assert.equal(reise.rows[4].result, '125,00 €')
	assert.equal(reise.rows[7].result, '15,00 €')
	assert.equal(reise.rows[8].result, '140,00 €')
	assert.equal(reise.totalText, '140,00 €')
	assert.equal(vergleich.rows[0].result, '135,00 €')
	assert.equal(sheet('Hotel: 120 EUR\nreise = subtotal()', 'c1.reise * 2')[1].rows[0].result, '240,00 €')
	assert.deepEqual(reise.symbols.map(symbol => symbol.name), ['reise', 'unterwegs', 'alles'])
})
test('benannte Summen melden leere Quellen, Namenskonflikte und Kreisbezüge', () => {
	assert.match(sheet('leer = subtotal()\nleer')[0].rows[1].error, /keine Rechenzeilen/)
	assert.match(sheet('x = 1\nx = subtotal()')[0].rows[1].error, /mehrfach definiert/)
	const cyclic = sheet('gesamt = total()\ngesamt')[0]
	assert.match(cyclic.rows[0].error, /Kreisbezug/)
	assert.match(cyclic.rows[1].error, /Kreisbezug/)
	assert.equal(cyclic.totalText, '—')
})
test('Fehler und unvereinbare Währungen ergeben keine irreführende Summe', () => {
	for (const source of ['1 / 0', '12 *', 'unbekannt * 3', '1.2 + 3', '2^1001', '100 EUR + 10 USD', '1e9000']) assert.ok(row(source).error, source)
	assert.ok(sheet('10 EUR\n20 USD')[0].error)
	const bad = sheet('10\n1 / 0\nsubtotal()')[0]
	assert.equal(bad.totalText, '—'); assert.ok(bad.rows[2].error)
	assert.equal(row('0,0000000001').result, '1e-10')
})
test('Zyklen und doppelte Namen sind auch an Definitionen sichtbar, ohne Ergebnis rechts', () => {
	for (const texts of [['a = b\nb = a\na'], ['a = c2.b\na', 'b = c1.a\nb'], ['a = 1\na = 2\na']]) {
		const result = sheet(...texts)[0]
		assert.ok(result.rows[0].error); assert.equal(result.rows[0].result, '')
		assert.ok(result.rows.at(-1).error)
	}
})
test('Notizen, Überschriften, URLs und explizite Kommentare werden nicht berechnet', () => {
	for (const source of ['Reiseplanung 2026', '# Sommer 2026', '// 12 * 3', 'https://example.com/12/3', 'Notiz: Rückruf um 12 Uhr']) assert.equal(row(source).result, '')
})
test('Bindestrich-Wörter und Nicht-Rechenzeilen werden als Notizen eingestuft, Rechnungen mit Variablen bleiben exakt', () => {
	const prose = [
		'Online-Shop',
		'Online-Shop Relaunch',
		'Projekt: Online-Shop',
		'Status: In-Progress',
		'Full-Time-Äquivalent',
		'Multi-Cloud-Strategie',
		'B2B-Shop',
		'E-Mail: kontakt@example.com',
		'Montag - Freitag',
		'Ja / Nein',
		'und/oder',
		'Mitarbeiter*innen',
		'- Online-Shop',
	]
	for (const line of prose) {
		const r = row(line)
		assert.equal(r.kind, 'note', line)
		assert.equal(r.error, undefined, line)
		assert.equal(r.result, '', line)
	}

	const s1 = sheet('stunden = 10\nstunden-5')[0]
	assert.equal(s1.rows[1].result, '5')
	assert.equal(s1.totalText, '5')

	const s2 = sheet('stunden = 10\nstunden - 5')[0]
	assert.equal(s2.rows[1].result, '5')

	const s3 = sheet('stunden = 10\npause = 2\nstunden - pause')[0]
	assert.equal(s3.rows[2].result, '8')

	const s4 = sheet('stunden = 10\npause = 2\nstunden-pause')[0]
	assert.equal(s4.rows[2].result, '8')

	const s5 = sheet('Online-Shop: 500 EUR')[0]
	assert.equal(s5.rows[0].result, '500,00 €')
	assert.equal(s5.totalText, '500,00 €')

	assert.match(row('unbekannt * 3').error, /nicht definiert/)
	assert.match(row('unbekannt - 5').error, /nicht definiert/)
})
test('Listenfunktionen, Rundung und Summen von benannten Ergebnissen', () => {
	assert.equal(row('sum(10; 12,5; 7,5)').result, '30')
	assert.equal(row('average(10 EUR; 20 EUR)').result, '15,00 €')
	assert.equal(row('round(1 / 3; 2)').result, '0,33')
	assert.equal(sheet('gesamt = 306 EUR', 'gesamt = 50 EUR\nc1.gesamt + gesamt')[1].totalText, '356,00 €')
})
test('kleine Funktionen beachten Einheiten, Prozentwerte und Definitionsbereiche', () => {
	for (const [source, expected] of [
		['min(10 EUR; 7 EUR; 12 EUR)', '7,00 €'], ['max(2; 4; 3)', '4'],
		['abs(-5 EUR)', '5,00 €'], ['sqrt(9)', '3'],
		['ceil(-1,2)', '-1'], ['floor(-1,2)', '-2'],
		['ceil(10,1%)', '11 %'], ['floor(10,9%)', '10 %'],
	]) assert.equal(row(source).result, expected, source)
	for (const source of ['min()', 'min(1 EUR; 2 USD)', 'sqrt(-1)', 'sqrt(4 EUR)', 'floor(1; 2)']) assert.ok(row(source).error, source)
})
test('nachgestellte Kommentare ändern Formeln, Summen und Quelltext nicht', () => {
	const result = sheet('preis = 10 EUR // Basispreis\nHotel: preis * 3 // drei Nächte\nreise = subtotal() // für den Vergleich\n5 EUR // Zusatz')[0]
	assert.equal(result.rows[1].result, '30,00 €')
	assert.equal(result.rows[2].result, '30,00 €')
	assert.equal(result.rows[3].result, '5,00 €')
	assert.equal(result.totalText, '35,00 €')
	assert.equal(result.rows[1].source, 'Hotel: preis * 3 // drei Nächte')
	assert.equal(result.rows[1].commentFrom, result.rows[1].source.indexOf('//'))
})
test('Anzeige rundet Geld, weiterverwendete Werte behalten ihre Genauigkeit', () => {
	const result = sheet('preis = 0,005 EUR\npreis\n3 * preis\n0,001 EUR')[0]
	assert.equal(result.rows[1].result, '0,01 €')
	assert.equal(result.rows[2].result, '0,02 €')
	assert.equal(result.rows[3].result, '0,00 €')
	assert.equal(result.total.n.toString(), '0.021')
	assert.equal(result.totalText, '0,02 €')
	assert.equal(row('round(-1,005; 2)').result, '-1,01')
})
test('Eingabebegrenzungen verhindern unbeschränkte Berechnungen', () => {
	assert.match(row('('.repeat(100) + '1' + ')'.repeat(100)).error, /verschachtelt/)
	assert.ok(sheet('1\n'.repeat(1001))[0].error)
	assert.ok(row('window.alert(1)').error)
})
test('weiche Zeilenumbrüche (U+2028) funktionieren in Rechnungen, Definitionen, Bezeichnungen und Notizen', () => {
	const res = sheet(
		'10 +\u202820',
		'Miete\u2028Oktober: 500 EUR + 50 EUR',
		'summe =\u2028100 EUR +\u202850 EUR\nsumme',
		'Notiz Zeile 1\u2028Notiz Zeile 2',
	)
	assert.equal(res[0].rows[0].result, '30')
	assert.equal(res[1].rows[0].result, '550,00 €')
	assert.equal(res[2].rows[1].result, '150,00 €')
	assert.equal(res[3].rows[0].kind, 'note')
	assert.equal(res[3].rows[0].result, '')
})
test('Ergebnisanzeige begrenzt allgemeine Zahlen, Prozente, Einheiten und Zeiträume auf 4 Nachkommastellen bei voller interner Rechengenauigkeit', () => {
	for (const [source, expected] of [
		['1 / 3', '0,3333'],
		['2 / 3', '0,6667'],
		['1 / 8', '0,125'],
		['12,34567%', '12,3457 %'],
		['0,0000123456', '1,2346e-5'],
		['1,23456e15', '1,2346e+15'],
		['1e15', '1e+15'],
		['0,001 EUR', '0,00 €'],
	]) assert.equal(row(source).result, expected, source)

	const exactChain = sheet('x = 0,123456\nx\nx * 100\ny = 1 / 3\ny\ny * 3')[0]
	assert.equal(exactChain.rows[1].result, '0,1235')
	assert.equal(exactChain.rows[1].sourceValue, '0,123456')
	assert.equal(exactChain.rows[2].result, '12,3456')
	assert.equal(exactChain.rows[2].value.n.toString(), '12.3456')
	assert.equal(exactChain.rows[4].result, '0,3333')
	assert.equal(exactChain.rows[5].result, '1')

	const summed = sheet('0,00004\n0,00004\n0,00004\nsubtotal()\ntotal()')[0]
	assert.equal(summed.rows[0].result, '4e-5')
	assert.equal(summed.rows[3].result, '0,0001')
	assert.equal(summed.rows[4].result, '0,0001')
	assert.equal(summed.totalText, '0,0001')
	assert.equal(summed.total.n.toString(), '0.00012')

	const period = row('1 Monat + 1 s')
	assert.equal(period.value.kind, 'period')
	assert.equal(row('(1 Monat + 1 s) / 3').result, '0,3333 Monate und 0,3333 s')
})


test('warm parse cache preserves scope-dependent values, quote context, and decimal syntax', async () => {
	const { createLineParseCache } = await import('../src/engine.js')
	const parseCache = createLineParseCache(16)
	const areas = [{ id: 'a', alias: 'c1', text: 'x = 2\nx * 4\n> note\n> next\n1,2\n(1 Monat + 1 s) / 3\n1 EUR + 1 USD\n42%\n-3 * 2' }]
	for (const format of ['de-AT', 'en-US', 'de-AT']) {
		const settings = { numberFormat: format }
		assert.deepEqual(calculate(areas, settings, { parseCache }), calculate(areas, settings))
		areas[0].text = areas[0].text.replace('x = 2', 'x = 5').replace('> note', 'changed')
	}
})

test('arithmetic magnitude limit includes either sign of 10^1000', () => {
	for (const text of ['10^999', '10^1000', '-(10^1000)']) assert.equal(row(text).error, undefined, text)
	for (const text of ['2 * 10^1000', '-(2 * 10^1000)', '10^1000 * 10']) {
		assert.match(row(text).error, /außerhalb des unterstützten Bereichs/, text)
	}
})
