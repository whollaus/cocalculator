import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const inspect = `
import { readFileSync } from 'node:fs'
import { register, setLanguage } from '@nextcloud/l10n'
const language = process.argv[1]
setLanguage(language)
if (language === 'de') register('cocalculator', JSON.parse(readFileSync('l10n/de.json', 'utf8')).translations)
const { calculate } = await import('./src/engine.js')
const { chartSource, emptyChart } = await import('./src/services/chart-rows.js')
const { chartToTableData } = await import('./src/services/chart-export.js')
const { groupedChartPeriods, CHART_METRICS } = await import('./src/services/chart-periods.js')
const options = { ...emptyChart(), sources: [{ id: 'value' }] }
const source = chartSource(options)
const lines = ['20 + 4', source, chartSource({ ...options, sources: [{ id: 'missing' }] })]
const [sheet] = calculate([{ id: 'area', alias: 'c1', text: lines.join('\\n'), lineIds: ['value', 'chart', 'missing-chart'] }])
const chart = sheet.rows[1].chart
const group = groupedChartPeriods([{ id: 'eigen', label: CHART_METRICS.eigen }])[0]
process.stdout.write(JSON.stringify({ source, total: chart.total, row: chart.items[0].label, csv: chartToTableData(chart).headers,
	period: group.options[0].label, group: group.label, missing: sheet.rows[2].chart.error }))
`

test('charts keep identical source bytes and values while their labels follow the account language', () => {
	const [en, de] = ['en', 'de'].map(language => {
		const run = spawnSync(process.execPath, ['--input-type=module', '-e', inspect, language], {
			cwd: new URL('../', import.meta.url), encoding: 'utf8',
		})
		assert.equal(run.status, 0, run.stderr)
		return JSON.parse(run.stdout)
	})
	assert.equal(en.source, de.source)
	assert.equal(en.total, de.total)
	assert.deepEqual([en.row, de.row], ['Row 1', 'Zeile 1'])
	assert.deepEqual([en.csv.slice(0, 2), de.csv.slice(0, 2)], [['Item label', 'Value'], ['Bezeichnung', 'Wert']])
	assert.deepEqual([en.period, de.period], ['Custom period', 'Eigener Zeitraum'])
	assert.deepEqual([en.group, de.group], ['Custom selection', 'Gezielt auswählen'])
	assert.deepEqual([en.missing, de.missing], ['A selected source is missing. Edit the selection.', 'Eine ausgewählte Quelle fehlt. Bitte die Auswahl bearbeiten.'])
})
