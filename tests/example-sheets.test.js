import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { cloneDocument, parseDocument, safeFilename, serializeDocument, validateDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import {
	buildExampleSheets,
	createExampleSheets,
	resolveExampleLocale,
	WELCOME_EXAMPLE_FILENAME,
	WELCOME_EXAMPLE_FILENAME_EN,
	WELCOME_EXAMPLE_TITLE,
	WELCOME_EXAMPLE_TITLE_EN,
	welcomeExampleFilename,
	welcomeExampleTitle,
} from '../src/services/example-sheets.js'

const EXPECTED_TITLES_DE = [
	WELCOME_EXAMPLE_TITLE,
	'02 Beispiel – Projektkalkulation & Formular',
	'03 Beispiel – Tracker, Zähler & Diagramme',
	'04 Beispiel – Einheiten, Termine & Technik',
]

const EXPECTED_TITLES_EN = [
	WELCOME_EXAMPLE_TITLE_EN,
	'02 Example – Project Estimate & Form',
	'03 Example – Trackers, Counters & Charts',
	'04 Example – Units, Dates & Technical',
]

function assertSheetEvaluatesCleanly(doc, now) {
	const validated = validateDocument(doc)
	const roundtripped = parseDocument(serializeDocument(validated))
	assert.deepEqual(roundtripped, validated)

	const areas = calculate(roundtripped.containers, roundtripped.settings, {
		now,
		currencyRates: roundtripped.currencyRates,
		chartColors: roundtripped.chartColors,
	})

	for (const [areaIndex, area] of areas.entries()) {
		const container = roundtripped.containers[areaIndex]
		assert.equal(area.issueCount, 0, `${doc.title} (${container.alias}) has issueCount ${area.issueCount}`)
		for (const row of area.rows) {
			assert.equal(row.error || '', '', `${doc.title} (${container.alias}) row ${row.index + 1} error: ${row.error} [${row.source}]`)
			if (row.table?.cells) {
				for (const [colIndex, cell] of row.table.cells.entries()) {
					assert.equal(cell.error || '', '', `${doc.title} (${container.alias}) row ${row.index + 1} col ${colIndex + 1} error: ${cell.error}`)
				}
			}
			if (row.kind === 'chart') {
				assert.ok(row.chart, `${doc.title} chart row ${row.index + 1} missing evaluated chart`)
				assert.equal(row.chart.error || '', '', `${doc.title} chart "${row.chart.title}" error: ${row.chart.error}`)
				assert.equal(row.chart.empty || '', '', `${doc.title} chart "${row.chart.title}" unexpectedly empty: ${row.chart.empty}`)
				assert.ok(row.chart.items.length > 0, `${doc.title} chart "${row.chart.title}" has no items`)
			}
		}
		if (container.showTotal) {
			assert.equal(area.error || '', '', `${doc.title} (${container.alias}) area total error: ${area.error}`)
			assert.ok(area.total, `${doc.title} (${container.alias}) expected valid area total`)
		}
	}

	return areas
}

function assertEverySectionHasDescription(evaluated, label) {
	for (const [sheetIndex, areas] of evaluated.entries()) {
		for (const area of areas) {
			for (let i = 0; i < area.rows.length; i++) {
				const row = area.rows[i]
				if (row.kind === 'heading' && row.source.startsWith('## ')) {
					const next = area.rows[i + 1]
					assert.equal(next?.kind, 'note', `[${label}] Sheet ${sheetIndex + 1} (${area.alias}) heading "${row.source}" must be followed by a plain note`)
					assert.ok(next?.source?.trim().length > 0, `[${label}] Empty description after "${row.source}"`)
					assert.equal(next?.error || '', '', `[${label}] Unexpected error on description after "${row.source}": ${next?.error}`)
				}
			}
		}
	}
}

test('resolveExampleLocale maps German variants to de and all other locales to en', () => {
	for (const locale of ['de', 'de_DE', 'de-AT', 'de_CH', 'DE']) {
		assert.equal(resolveExampleLocale(locale), 'de')
		assert.equal(welcomeExampleTitle(locale), WELCOME_EXAMPLE_TITLE)
		assert.equal(welcomeExampleFilename(locale), WELCOME_EXAMPLE_FILENAME)
	}
	for (const locale of ['en', 'en_US', 'en_GB', 'en-AU', 'fr', '', null, undefined]) {
		assert.equal(resolveExampleLocale(locale), 'en')
		assert.equal(welcomeExampleTitle(locale), WELCOME_EXAMPLE_TITLE_EN)
		assert.equal(welcomeExampleFilename(locale), WELCOME_EXAMPLE_FILENAME_EN)
	}
})

test('buildExampleSheets (de) produces four valid, error-free sheets with expected core results', () => {
	const now = new Date('2026-12-09T12:00:00Z')
	const docs = buildExampleSheets({ now, timezone: 'Europe/Vienna', locale: 'de' })

	assert.equal(docs.length, 4)
	assert.deepEqual(docs.map(doc => doc.title), EXPECTED_TITLES_DE)
	assert.equal(safeFilename(docs[0].title), WELCOME_EXAMPLE_FILENAME)
	assert.ok(docs.every(doc => doc.settings.numberFormat === 'de-AT'))

	const evaluated = docs.map(doc => assertSheetEvaluatesCleanly(doc, now))
	assertEverySectionHasDescription(evaluated, 'de')

	// Sheet 1: structure, basics, line references, percentages, rounding, conditionals
	const welcomeRows = evaluated[0][0].rows
	assert.equal(welcomeRows[0].source, '# Willkommen in CoCalculator')
	assert.equal(welcomeRows[0].kind, 'heading')
	assert.equal(welcomeRows[1].source, '')
	assert.equal(welcomeRows[2].kind, 'callout')
	assert.equal(welcomeRows[3].source, '')
	assert.equal(welcomeRows[4].kind, 'toc')

	const infoCalloutIndex = welcomeRows.findIndex(r => r.kind === 'callout' && r.source.includes('Gut zu wissen: Dateien, Teilen & Beispiele'))
	assert.ok(infoCalloutIndex > 0, 'Missing collapsed info callout in Sheet 1')
	assert.equal(welcomeRows[infoCalloutIndex - 1].source, '')
	const infoFollowUpRow = welcomeRows[infoCalloutIndex + 1]
	assert.equal(infoFollowUpRow?.kind, 'note')
	assert.match(infoFollowUpRow?.source || '', /ein- und ausklappen/i)
	assert.match(infoFollowUpRow?.source || '', /Farben/i)

	const honorarRow = welcomeRows.find(r => r.source.startsWith('Honorar:'))
	assert.equal(honorarRow?.result, '260,00 €')
	assert.match(honorarRow?.source || '', /\/\/.*farblich/i)
	const honorarId = docs[0].containers[0].lineIds[honorarRow.index]
	assert.equal(docs[0].containers[0].lineColors[honorarId], 'blue')
	assert.ok(docs[0].containers[0].lineNotes[honorarId]?.trim().length > 0)

	const overviewIdx = welcomeRows.findIndex(r => r.kind === 'heading' && r.source === '## 4. Weitere Funktionen im Überblick')
	assert.ok(overviewIdx > 0, 'Missing section 4 overview heading in Sheet 1')
	const stepsHeadingIdx = welcomeRows.findIndex(r => r.kind === 'heading' && r.source === '## 5. Erste Schritte zum Ausprobieren')
	assert.ok(stepsHeadingIdx > overviewIdx, 'Missing renumbered section 5 heading in Sheet 1')
	const overviewBullets = welcomeRows.slice(overviewIdx + 2, stepsHeadingIdx - 1)
	assert.equal(overviewBullets.length, 6)
	for (const bullet of overviewBullets) {
		assert.equal(bullet.kind, 'note', `Overview bullet should be a note: ${bullet.source}`)
		assert.equal(bullet.error || '', '')
		const lineId = docs[0].containers[0].lineIds[bullet.index]
		const formats = docs[0].containers[0].inlineNotes[lineId] || []
		assert.ok(formats.some(f => f.type === 'format' && f.bold === true), `Missing bold label format on: ${bullet.source}`)
	}

	assert.equal(welcomeRows.find(r => r.source.startsWith('Zwischensumme:'))?.result, '308,50 €')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Gesamt mit Zeilenbezug:'))?.result, '308,50 €')
	assert.equal(welcomeRows.find(r => r.source === '120 EUR mit 15% Rabatt')?.result, '102,00 €')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Kassenrundung:'))?.result, '19,95 €')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Abrechnungszeit:'))?.result, '90 min')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Status:'))?.result, 'Mengenrabatt aktiv')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Endpreis:'))?.result, '270,00 €')

	// Sheet 2: two areas, input fields, timer, currency rates, table formulas, tag summaries, area total
	const [projectC1, projectC2] = evaluated[1]
	assert.equal(projectC1.rows[0].source, '')
	assert.equal(projectC2.rows[0].source, '')
	assert.equal(projectC1.rows.filter(r => r.kind === 'timer').length, 2)
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Erfasste Zeit gesamt:'))?.result, '90 min')
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Bisherige Timer-Kosten:'))?.result, '135,00 €')
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Budget in USD:'))?.result, '4.882,50 USD')
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Budget in CHF:'))?.result, '4.239,00 CHF')
	const projectTableRows = projectC2.rows.filter(r => r.kind.startsWith('table-'))
	assert.equal(projectTableRows.length, 5)
	for (const row of projectTableRows) {
		assert.equal(docs[1].containers[1].tableWidths[docs[1].containers[1].lineIds[row.index]], 'full')
	}
	const tableFooter = projectC2.rows.find(r => r.kind === 'table-footer')
	assert.equal(tableFooter.table.cells[2].result, '3.564,00 €')
	assert.equal(projectC2.rows.find(r => r.source.startsWith('Summe Design:'))?.result, '1.080,00 €')
	assert.equal(projectC2.rows.find(r => r.source.startsWith('Summe Entwicklung:'))?.result, '2.160,00 €')
	assert.equal(projectC2.rows.find(r => r.source.startsWith('Durchschnitt Entwicklung:'))?.result, '1.080,00 €')
	assert.equal(projectC2.totalText, '3.240,00 €')

	// Sheet 3: trackers, progress bars, counters, and 3 charts
	const trackerRows = evaluated[2][0].rows
	assert.equal(trackerRows[0].source, '')
	const chartRows = trackerRows.filter(r => r.kind === 'chart')
	assert.equal(chartRows.length, 3)
	assert.ok(chartRows[0].chart.trend?.series?.[0]?.entryCount >= 5)
	assert.equal(chartRows[1].chart.total, '1.760,00 €')
	assert.equal(chartRows[2].chart.items.length, 2)
	assert.ok(trackerRows.some(r => r.kind === 'bar' && !r.error))
	assert.equal(trackerRows.filter(r => r.kind === 'counter').length, 2)

	// Sheet 4: units, energy, calendar, workdays, math functions
	const unitRows = evaluated[3][0].rows
	assert.equal(unitRows[0].source, '')
	assert.equal(unitRows.find(r => r.source === '2 kg + 500 g')?.result, '2,5 kg')
	assert.equal(unitRows.find(r => r.source.startsWith('Downloadzeit für 1 GB:'))?.result, '80 s')
	assert.equal(unitRows.find(r => r.source.startsWith('Stromkosten:'))?.result, '2,24 €')
	assert.equal(unitRows.find(r => r.source.startsWith('Nachtschicht:'))?.result, '8,5 h')
	assert.equal(unitRows.find(r => r.source.startsWith('Feierabend:'))?.result, '16:45')
	assert.equal(unitRows.find(r => r.source.startsWith('Hypotenuse:'))?.result, '5')

	for (const doc of docs) {
		assertSheetEvaluatesCleanly(cloneDocument(doc), now)
	}
})

test('buildExampleSheets (en) produces four valid, error-free sheets with expected core results', () => {
	const now = new Date('2026-12-09T12:00:00Z')
	const docs = buildExampleSheets({ now, timezone: 'America/New_York', locale: 'en_US' })

	assert.equal(docs.length, 4)
	assert.deepEqual(docs.map(doc => doc.title), EXPECTED_TITLES_EN)
	assert.equal(safeFilename(docs[0].title), WELCOME_EXAMPLE_FILENAME_EN)
	assert.ok(docs.every(doc => doc.settings.numberFormat === 'en-US'))

	const evaluated = docs.map(doc => assertSheetEvaluatesCleanly(doc, now))
	assertEverySectionHasDescription(evaluated, 'en')

	// Sheet 1: structure, basics, line references, percentages, rounding, conditionals
	const welcomeRows = evaluated[0][0].rows
	assert.equal(welcomeRows[0].source, '# Welcome to CoCalculator')
	assert.equal(welcomeRows[0].kind, 'heading')
	assert.equal(welcomeRows[1].source, '')
	assert.equal(welcomeRows[2].kind, 'callout')
	assert.equal(welcomeRows[3].source, '')
	assert.equal(welcomeRows[4].kind, 'toc')

	const infoCalloutIndex = welcomeRows.findIndex(r => r.kind === 'callout' && r.source.includes('Good to know: Files, Sharing & Examples'))
	assert.ok(infoCalloutIndex > 0, 'Missing collapsed info callout in English Sheet 1')
	assert.equal(welcomeRows[infoCalloutIndex - 1].source, '')
	const infoFollowUpRow = welcomeRows[infoCalloutIndex + 1]
	assert.equal(infoFollowUpRow?.kind, 'note')
	assert.match(infoFollowUpRow?.source || '', /collapsed or expanded/i)
	assert.match(infoFollowUpRow?.source || '', /colors/i)

	const feeRow = welcomeRows.find(r => r.source.startsWith('Fee:'))
	assert.equal(feeRow?.result, '260.00 USD')
	assert.match(feeRow?.source || '', /\/\/.*color/i)
	const feeId = docs[0].containers[0].lineIds[feeRow.index]
	assert.equal(docs[0].containers[0].lineColors[feeId], 'blue')
	assert.ok(docs[0].containers[0].lineNotes[feeId]?.trim().length > 0)

	const overviewIdx = welcomeRows.findIndex(r => r.kind === 'heading' && r.source === '## 4. More Features at a Glance')
	assert.ok(overviewIdx > 0, 'Missing section 4 overview heading in English Sheet 1')
	const stepsHeadingIdx = welcomeRows.findIndex(r => r.kind === 'heading' && r.source === '## 5. First Steps to Try')
	assert.ok(stepsHeadingIdx > overviewIdx, 'Missing renumbered section 5 heading in English Sheet 1')
	const overviewBullets = welcomeRows.slice(overviewIdx + 2, stepsHeadingIdx - 1)
	assert.equal(overviewBullets.length, 6)
	for (const bullet of overviewBullets) {
		assert.equal(bullet.kind, 'note', `Overview bullet should be a note: ${bullet.source}`)
		assert.equal(bullet.error || '', '')
		const lineId = docs[0].containers[0].lineIds[bullet.index]
		const formats = docs[0].containers[0].inlineNotes[lineId] || []
		assert.ok(formats.some(f => f.type === 'format' && f.bold === true), `Missing bold label format on: ${bullet.source}`)
	}

	assert.equal(welcomeRows.find(r => r.source.startsWith('Subtotal:'))?.result, '308.50 USD')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Total with row reference:'))?.result, '308.50 USD')
	assert.equal(welcomeRows.find(r => r.source.startsWith('20% of 150 USD:'))?.result, '30.00 USD')
	assert.equal(welcomeRows.find(r => r.source.startsWith('15% discount:'))?.result, '102.00 USD')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Share of 80:'))?.result, '31.25 %')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Change from 80 to 100:'))?.result, '25 %')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Cash rounding:'))?.result, '19.95 USD')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Billing time:'))?.result, '90 min')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Status:'))?.result, 'Volume discount active')
	assert.equal(welcomeRows.find(r => r.source.startsWith('Final price:'))?.result, '270.00 USD')

	// Sheet 2: two areas, input fields, 2 timers, currency rates, full-width table, tag summaries, area total
	const [projectC1, projectC2] = evaluated[1]
	assert.equal(projectC1.rows[0].source, '')
	assert.equal(projectC2.rows[0].source, '')
	assert.equal(projectC1.rows.filter(r => r.kind === 'timer').length, 2)
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Total tracked time:'))?.result, '90 min')
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Timer cost so far:'))?.result, '135.00 USD')
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Budget in EUR:'))?.result, '4,149.00 €')
	assert.equal(projectC1.rows.find(r => r.source.startsWith('Budget in GBP:'))?.result, '3,546.00 GBP')
	const projectTableRows = projectC2.rows.filter(r => r.kind.startsWith('table-'))
	assert.equal(projectTableRows.length, 5)
	for (const row of projectTableRows) {
		assert.equal(docs[1].containers[1].tableWidths[docs[1].containers[1].lineIds[row.index]], 'full')
	}
	const tableFooter = projectC2.rows.find(r => r.kind === 'table-footer')
	assert.equal(tableFooter.table.cells[2].result, '3,564.00 USD')
	assert.equal(projectC2.rows.find(r => r.source.startsWith('Design total:'))?.result, '1,080.00 USD')
	assert.equal(projectC2.rows.find(r => r.source.startsWith('Development total:'))?.result, '2,160.00 USD')
	assert.equal(projectC2.rows.find(r => r.source.startsWith('Development average:'))?.result, '1,080.00 USD')
	assert.equal(projectC2.totalText, '3,240.00 USD')

	// Sheet 3: trackers, progress bars, counters, and 3 charts
	const trackerRows = evaluated[2][0].rows
	assert.equal(trackerRows[0].source, '')
	const chartRows = trackerRows.filter(r => r.kind === 'chart')
	assert.equal(chartRows.length, 3)
	assert.ok(chartRows[0].chart.trend?.series?.[0]?.entryCount >= 5)
	assert.equal(chartRows[1].chart.total, '1,760.00 USD')
	assert.equal(chartRows[2].chart.items.length, 2)
	assert.ok(trackerRows.some(r => r.kind === 'bar' && !r.error))
	assert.equal(trackerRows.filter(r => r.kind === 'counter').length, 2)

	// Sheet 4: units, energy, calendar, workdays, math functions
	const unitRows = evaluated[3][0].rows
	assert.equal(unitRows[0].source, '')
	assert.equal(unitRows.find(r => r.source === '2 kg + 500 g')?.result, '2.5 kg')
	assert.equal(unitRows.find(r => r.source.startsWith('Download time for 1 GB:'))?.result, '80 s')
	assert.equal(unitRows.find(r => r.source.startsWith('Electricity cost:'))?.result, '2.24 USD')
	assert.equal(unitRows.find(r => r.source.startsWith('Weekday today:'))?.result, 'Wednesday')
	assert.equal(unitRows.find(r => r.source.startsWith('Night shift:'))?.result, '8.5 h')
	assert.equal(unitRows.find(r => r.source.startsWith('Clock out:'))?.result, '16:45')
	assert.equal(unitRows.find(r => r.source.startsWith('Average:'))?.result, '12.5')
	assert.equal(unitRows.find(r => r.source.startsWith('Range:'))?.result, '1.3')
	assert.equal(unitRows.find(r => r.source.startsWith('Hypotenuse:'))?.result, '5')

	for (const doc of docs) {
		assertSheetEvaluatesCleanly(cloneDocument(doc), now)
	}
})

test('buildExampleSheets evaluates cleanly across boundary dates for DE and EN (Monday, Sunday, year boundary, leap day)', () => {
	const boundaryDates = [
		{ now: new Date('2026-12-07T09:00:00Z'), expectedDe: '5,5 km', expectedEn: '5.5 km' }, // Monday
		{ now: new Date('2026-12-13T21:00:00Z'), expectedDe: '21 km', expectedEn: '21 km' }, // Sunday
		{ now: new Date('2026-01-01T10:00:00Z'), expectedDe: '10 km', expectedEn: '10 km' }, // Jan 1 (Thursday)
		{ now: new Date('2026-12-31T22:00:00Z'), expectedDe: '10 km', expectedEn: '10 km' }, // Dec 31 (Thursday)
		{ now: new Date('2024-02-29T12:00:00Z'), expectedDe: '10 km', expectedEn: '10 km' }, // Leap day (Thursday)
	]

	for (const { now, expectedDe, expectedEn } of boundaryDates) {
		const deDocs = buildExampleSheets({ now, timezone: 'Europe/Vienna', locale: 'de' })
		for (const doc of deDocs) assertSheetEvaluatesCleanly(doc, now)
		const deSheet3 = calculate(deDocs[2].containers, deDocs[2].settings, { now, chartColors: deDocs[2].chartColors })[0]
		assert.equal(deSheet3.rows.find(r => r.source.startsWith('Laufstrecke diese Woche:'))?.result, expectedDe)

		const enDocs = buildExampleSheets({ now, timezone: 'America/New_York', locale: 'en' })
		for (const doc of enDocs) assertSheetEvaluatesCleanly(doc, now)
		const enSheet3 = calculate(enDocs[2].containers, enDocs[2].settings, { now, chartColors: enDocs[2].chartColors })[0]
		assert.equal(enSheet3.rows.find(r => r.source.startsWith('Running distance this week:'))?.result, expectedEn)
	}
})

test('createExampleSheets writes 04 to 01 with descending mtimes for both locales and skips existing files', async () => {
	const now = new Date('2026-12-09T16:00:00Z')

	// German
	const deCalls = []
	const fakeDeIds = new Map([
		['/CoCalculator/04 Beispiel – Einheiten, Termine & Technik.cocalc', '104'],
		['/CoCalculator/03 Beispiel – Tracker, Zähler & Diagramme.cocalc', '103'],
		['/CoCalculator/02 Beispiel – Projektkalkulation & Formular.cocalc', '102'],
		[`/CoCalculator/${WELCOME_EXAMPLE_FILENAME}`, '101'],
	])

	const firstDe = await createExampleSheets('/CoCalculator/', {
		now,
		timezone: 'Europe/Vienna',
		locale: 'de_DE',
		writer: async (path, doc, { mtime, appFolder }) => {
			deCalls.push({ path, title: doc.title, mtime, appFolder })
			return { status: 'created', meta: { fileId: fakeDeIds.get(path), path, name: path.split('/').at(-1), etag: 'e-' + fakeDeIds.get(path), size: 123 } }
		},
	})

	assert.equal(firstDe.total, 4)
	assert.equal(firstDe.locale, 'de')
	assert.equal(firstDe.created.length, 4)
	assert.equal(firstDe.skipped.length, 0)
	assert.equal(firstDe.welcomeFileId, '101')
	assert.equal(firstDe.welcomeFilename, WELCOME_EXAMPLE_FILENAME)
	assert.deepEqual(deCalls.map(c => c.title), [...EXPECTED_TITLES_DE].reverse())
	assert.ok(deCalls[3].mtime > deCalls[2].mtime && deCalls[2].mtime > deCalls[1].mtime && deCalls[1].mtime > deCalls[0].mtime)
	assert.ok(deCalls.every(c => c.appFolder === '/CoCalculator'))

	// English
	const enCalls = []
	const fakeEnIds = new Map([
		['/CoCalculator/04 Example – Units, Dates & Technical.cocalc', '204'],
		['/CoCalculator/03 Example – Trackers, Counters & Charts.cocalc', '203'],
		['/CoCalculator/02 Example – Project Estimate & Form.cocalc', '202'],
		[`/CoCalculator/${WELCOME_EXAMPLE_FILENAME_EN}`, '201'],
	])

	const firstEn = await createExampleSheets('/CoCalculator/', {
		now,
		timezone: 'America/New_York',
		locale: 'en_GB',
		writer: async (path, doc, { mtime, appFolder }) => {
			enCalls.push({ path, title: doc.title, mtime, appFolder })
			return { status: 'created', meta: { fileId: fakeEnIds.get(path), path, name: path.split('/').at(-1), etag: 'e-' + fakeEnIds.get(path), size: 123 } }
		},
	})

	assert.equal(firstEn.total, 4)
	assert.equal(firstEn.locale, 'en')
	assert.equal(firstEn.created.length, 4)
	assert.equal(firstEn.skipped.length, 0)
	assert.equal(firstEn.welcomeFileId, '201')
	assert.equal(firstEn.welcomeFilename, WELCOME_EXAMPLE_FILENAME_EN)
	assert.deepEqual(enCalls.map(c => c.title), [...EXPECTED_TITLES_EN].reverse())
	assert.ok(enCalls[3].mtime > enCalls[2].mtime && enCalls[2].mtime > enCalls[1].mtime && enCalls[1].mtime > enCalls[0].mtime)

	// Existing sheets are skipped without overwriting.
	const existing = new Set(['/CoCalculator/02 Example – Project Estimate & Form.cocalc', `/CoCalculator/${WELCOME_EXAMPLE_FILENAME_EN}`])
	const secondCalls = []
	const second = await createExampleSheets('Finanzen/Rechnen', {
		now,
		timezone: 'America/New_York',
		locale: 'en',
		writer: async (path, doc, options) => {
			secondCalls.push({ path, options })
			const normalizedExisting = path.replace('/Finanzen/Rechnen', '/CoCalculator')
			if (existing.has(normalizedExisting)) return { status: 'exists', path }
			return { status: 'created', meta: { fileId: '300', path, name: path.split('/').at(-1), etag: 'e300', size: 100 } }
		},
	})

	assert.equal(second.created.length, 2)
	assert.equal(second.skipped.length, 2)
	assert.equal(second.welcomeFileId, '')
	assert.ok(secondCalls.every(c => c.path.startsWith('/Finanzen/Rechnen/')))
})
