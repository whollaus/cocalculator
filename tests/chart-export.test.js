import { readFileSync } from 'node:fs'
import { register, setLanguage, unregister } from '@nextcloud/l10n'
import test from 'node:test'
import assert from 'node:assert/strict'
import Decimal from 'decimal.js'
import { chartFilename, chartToCsv, chartToSvg, chartToTableData, chartToTsv, csvFormulaSafe, encodeNextcloudPath, nextcloudCopyName, nextcloudFilePath } from '../src/services/chart-export.js'

// The existing fixtures describe a German spreadsheet export.
const messages = JSON.parse(readFileSync(new URL('../l10n/de.json', import.meta.url))).translations
setLanguage('de')
register('cocalculator', messages)

test('English export headings follow the account language and preserve row values', () => {
	const chart = { mode: 'share', total: '12 EUR', items: [{ label: 'Umsatz', text: '12 EUR', percent: 100 }] }
	const german = chartToTableData(chart)
	try {
		unregister('cocalculator')
		setLanguage('en')
		const english = chartToTableData(chart)
		assert.deepEqual(english.headers, ['Item label', 'Value', 'Proportion'])
		assert.deepEqual(english.rows[0], german.rows[0])
		assert.equal(english.rows.at(-1)[0], 'Total')
	} finally {
		setLanguage('de')
		register('cocalculator', messages)
	}
})

test('chartFilename creates clean and safe filenames from chart titles', () => {
	assert.equal(chartFilename({ title: 'Umsatz & Gewinn' }, 'png'), 'umsatz-gewinn.png')
	assert.equal(chartFilename({ title: 'Kosten/Monat (März & April)' }, 'svg'), 'kosten-monat-märz-april.svg')
	assert.equal(chartFilename({ title: '' }, 'png'), 'diagramm.png')
	assert.equal(chartFilename(null, 'png'), 'diagramm.png')
})

test('chartToSvg generates valid XML SVG for horizontal bars', () => {
	const chart = {
		title: 'Projektkosten',
		subtitle: 'Gesamt 2026',
		mode: 'compare',
		appearance: 'bars',
		items: [
			{ id: '1', label: 'Personal', text: '1.200 €', width: 60, percent: 60 },
			{ id: '2', label: 'Material & Werkzeug', text: '800 €', width: 40, percent: 40 }
		]
	}

	const svg = chartToSvg(chart)
	assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>'))
	assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'))
	assert.ok(svg.includes('Projektkosten'))
	assert.ok(svg.includes('Material &amp; Werkzeug'))
	assert.ok(svg.includes('1.200 €'))
	assert.ok(svg.includes('</svg>'))
})

test('chartToSvg generates valid SVG for donut charts with total in center', () => {
	const chart = {
		title: 'Budget-Anteile',
		total: '10.000 €',
		mode: 'share',
		appearance: 'donut',
		items: [
			{ id: '1', label: 'Marketing', text: '6.000 €', width: 60, percent: 60 },
			{ id: '2', label: 'Entwicklung', text: '4.000 €', width: 40, percent: 40 }
		]
	}

	const svg = chartToSvg(chart)
	assert.ok(svg.includes('Budget-Anteile'))
	assert.ok(svg.includes('10.000 €'))
	assert.ok(svg.includes('Marketing'))
	assert.ok(svg.includes('pathLength="100"'))
	assert.ok(svg.includes('stroke-dasharray="60.00 40.00"'))
})

test('chartToSvg generates valid SVG for column charts', () => {
	const chart = {
		title: 'Monatsvergleich',
		mode: 'compare',
		appearance: 'columns',
		items: [
			{ id: '1', label: 'Januar', text: '100', width: 50 },
			{ id: '2', label: 'Februar', text: '200', width: 100 }
		]
	}

	const svg = chartToSvg(chart)
	assert.ok(svg.includes('Monatsvergleich'))
	assert.ok(svg.includes('Januar'))
	assert.ok(svg.includes('Februar'))
	assert.ok(svg.includes('100'))
	assert.ok(svg.includes('200'))
})

test('chartToSvg generates valid SVG for progress rings', () => {
	const chart = {
		title: 'Ziele 2026',
		mode: 'progress',
		appearance: 'rings',
		items: [
			{ id: '1', label: 'Budget', text: '75 €', targetText: '100 €', width: 75, percent: 75 }
		]
	}

	const svg = chartToSvg(chart)
	assert.ok(svg.includes('Ziele 2026'))
	assert.ok(svg.includes('Budget'))
	assert.ok(svg.includes('75 %'))
	assert.ok(svg.includes('75 € / 100 €'))
})

test('chartToSvg generates valid SVG for stacked share bar', () => {
	const chart = {
		title: 'Verteilung',
		mode: 'share',
		appearance: 'bars',
		items: [
			{ id: '1', label: 'Fix', text: '70 €', width: 70, percent: 70 },
			{ id: '2', label: 'Variabel', text: '30 €', width: 30, percent: 30 }
		]
	}

	const svg = chartToSvg(chart)
	assert.ok(svg.includes('Verteilung'))
	assert.ok(svg.includes('Fix'))
	assert.ok(svg.includes('Variabel'))
	assert.ok(svg.includes('70 € · 70.0 %'))
})

test('chartToSvg generates valid SVG for trend charts with curves and markers', () => {
	const chart = {
		title: 'Gewinnverlauf',
		mode: 'trend',
		appearance: 'line',
		trend: {
			avg: new Decimal(150),
			showAverage: true,
			points: [
				{ ratioX: 0, value: 100, label: '01. Jan', hasEntry: true },
				{ ratioX: 0.5, value: 150, label: '15. Jan', hasEntry: true },
				{ ratioX: 1, value: 200, label: '31. Jan', hasEntry: true }
			]
		},
		items: [{ id: 's0', label: 'Gewinnverlauf' }]
	}

	const svg = chartToSvg(chart)
	assert.ok(svg.includes('Gewinnverlauf'))
	assert.ok(svg.includes('01. Jan'))
	assert.ok(svg.includes('31. Jan'))
	assert.ok(svg.includes('<circle cx='))
	assert.ok(svg.includes('stroke-dasharray="3 3"')) // average line
})

test('nextcloudFilePath constructs valid Nextcloud file paths', () => {
	assert.equal(nextcloudFilePath('/Photos', 'chart.png'), '/Photos/chart.png')
	assert.equal(nextcloudFilePath('', 'chart.png'), '/chart.png')
	assert.equal(nextcloudFilePath('/', 'chart.png'), '/chart.png')
	assert.equal(nextcloudFilePath('/Documents/Reports/', 'übersicht.png'), '/Documents/Reports/übersicht.png')
	assert.equal(nextcloudFilePath('relative/path', 'test.svg'), '/relative/path/test.svg')
})

test('encodeNextcloudPath encodes URI segments safely', () => {
	assert.equal(encodeNextcloudPath('/Photos/Work/chart.png'), '/Photos/Work/chart.png')
	assert.equal(encodeNextcloudPath('/Ordner mit Leerzeichen/test (1).png'), '/Ordner%20mit%20Leerzeichen/test%20(1).png')
})

test('nextcloudCopyName appends -2, -3 etc. before file extension on conflict', () => {
	assert.equal(nextcloudCopyName('diagramm.png', 0), 'diagramm.png')
	assert.equal(nextcloudCopyName('diagramm.png', 1), 'diagramm-2.png')
	assert.equal(nextcloudCopyName('diagramm.png', 2), 'diagramm-3.png')
	assert.equal(nextcloudCopyName('diagramm.png', 3), 'diagramm-4.png')
	assert.equal(nextcloudCopyName('umsatz.2026.svg', 1), 'umsatz.2026-2.svg')
	assert.equal(nextcloudCopyName('datei_ohne_endung', 1), 'datei_ohne_endung-2')
})

test('chartToTableData extracts rows and columns for compare, share and progress charts', () => {
	const compareChart = {
		title: 'Kostenstellen',
		mode: 'compare',
		items: [
			{ id: '1', label: 'Büro', text: '500 €' },
			{ id: '2', label: 'Reise', text: '300 €', detail: '3 Fahrten' }
		]
	}
	const compareData = chartToTableData(compareChart)
	assert.deepEqual(compareData.headers, ['Bezeichnung', 'Wert', 'Details'])
	assert.deepEqual(compareData.rows, [
		['Büro', '500 €', ''],
		['Reise', '300 €', '3 Fahrten']
	])

	const shareChart = {
		title: 'Verteilung',
		mode: 'share',
		total: '1.000 €',
		items: [
			{ id: '1', label: 'Essen', text: '600 €', percent: 60 },
			{ id: '2', label: 'Freizeit', text: '400 €', percent: 40 }
		]
	}
	const shareData = chartToTableData(shareChart)
	assert.deepEqual(shareData.headers, ['Bezeichnung', 'Wert', 'Anteil'])
	assert.deepEqual(shareData.rows, [
		['Essen', '600 €', '60.0 %'],
		['Freizeit', '400 €', '40.0 %'],
		['Gesamt', '1.000 €', '100.0 %']
	])

	const progressChart = {
		title: 'Budget',
		mode: 'progress',
		items: [
			{ id: '1', label: 'Marketing', text: '750 €', targetText: '1.000 €', percent: 75 }
		]
	}
	const progressData = chartToTableData(progressChart)
	assert.deepEqual(progressData.headers, ['Bezeichnung', 'Ist-Wert', 'Ziel-Wert', 'Fortschritt'])
	assert.deepEqual(progressData.rows, [
		['Marketing', '750 €', '1.000 €', '75.0 %']
	])
})

test('chartToTableData handles single and multi-series trend charts', () => {
	const singleTrend = {
		title: 'Gewinn',
		mode: 'trend',
		trend: {
			cumulative: true,
			points: [
				{ iso: '2026-03-01', deltaText: '100 €', cumText: '100 €', hasEntry: true },
				{ iso: '2026-03-02', deltaText: '50 €', cumText: '150 €', hasEntry: true }
			]
		}
	}
	const singleData = chartToTableData(singleTrend)
	assert.deepEqual(singleData.headers, ['Datum', 'Tageswert', 'Kumuliert'])
	assert.deepEqual(singleData.rows, [
		['2026-03-01', '100 €', '100 €'],
		['2026-03-02', '50 €', '150 €']
	])

	const multiTrend = {
		title: 'Vergleich Tracker',
		mode: 'trend',
		trend: {
			series: [
				{ label: 'Projekt A', points: [{ iso: '2026-03-01', deltaText: '10 h' }, { iso: '2026-03-02', deltaText: '8 h' }] },
				{ label: 'Projekt B', points: [{ iso: '2026-03-01', deltaText: '4 h' }, { iso: '2026-03-02', deltaText: '5 h' }] }
			]
		}
	}
	const multiData = chartToTableData(multiTrend)
	assert.deepEqual(multiData.headers, ['Datum', 'Projekt A', 'Projekt B'])
	assert.deepEqual(multiData.rows, [
		['2026-03-01', '10 h', '4 h'],
		['2026-03-02', '8 h', '5 h']
	])
})

test('chartToTsv formats clean tab-separated lines for clipboard pasting', () => {
	const chart = {
		mode: 'compare',
		items: [
			{ id: '1', label: 'Einnahmen', text: '2.500 €' },
			{ id: '2', label: 'Ausgaben', text: '1.200 €' }
		]
	}
	const tsv = chartToTsv(chart)
	assert.equal(tsv, 'Bezeichnung\tWert\nEinnahmen\t2.500 €\nAusgaben\t1.200 €')
})

test('csvFormulaSafe neutralizes dangerous spreadsheet formula prefixes but preserves negative numbers', () => {
	assert.equal(csvFormulaSafe('Kaffee & Kuchen'), 'Kaffee & Kuchen')
	assert.equal(csvFormulaSafe('-150 €'), '-150 €')
	assert.equal(csvFormulaSafe('-42'), '-42')
	assert.equal(csvFormulaSafe('+100'), '+100')
	assert.equal(csvFormulaSafe('=SUMME(A1:A5)'), "'=SUMME(A1:A5)")
	assert.equal(csvFormulaSafe('@cmd'), "'@cmd")
	assert.equal(csvFormulaSafe('-cmd|/C'), "'-cmd|/C")
	assert.equal(csvFormulaSafe('+calc'), "'+calc")
	assert.equal(csvFormulaSafe(''), '')
})

test('chartToCsv outputs semicolon-delimited CSV with UTF-8 BOM and escaped quotes', () => {
	const chart = {
		mode: 'compare',
		items: [
			{ id: '1', label: 'Projekt "Alpha"; Test', text: '1.000 €' },
			{ id: '2', label: 'Standard', text: '-200 €' }
		]
	}
	const csv = chartToCsv(chart)
	assert.ok(csv.startsWith('\uFEFF'))
	assert.ok(csv.includes('"Projekt ""Alpha""; Test";1.000 €\r\n'))
	assert.ok(csv.includes('Standard;-200 €\r\n'))
})



test('CSV and clipboard exports escape complete formula payloads, including numeric prefixes', () => {
 for (const label of ['=1+1', '-1+SUM(A1:A2)', '+1+2', '|cmd', '!A1', '  |cmd', ' !A1', '\t=1+1', '  @SUM(A1)', '＝1+1', '\r-42+1']) {
  assert.ok(csvFormulaSafe(label).startsWith("'"), label)
  const chart={mode:'compare',items:[{label,text:'-150 €'}]}
  assert.ok(chartToCsv(chart).includes(csvFormulaSafe(label)))
  assert.ok(chartToTsv(chart).split('\n')[1].startsWith("'"), 'TSV: '+label)
 }
 for(const value of ['-42','-150 €','+100','-1.234,56 €','-1.5e-3','12,5']) assert.equal(csvFormulaSafe(value),value)
})

test('export geometry preserves negative/zero values and stacked-bar coordinates', () => {
 const c={title:'Geometry',mode:'compare',appearance:'columns',zero:40,items:[
  {id:'a',label:'negative',text:'-40',start:0,width:40},
  {id:'b',label:'positive',text:'60',start:40,width:60},
  {id:'c',label:'zero',text:'0',start:40,width:0},
 ]}
 const svg=chartToSvg(c)
 const rects=[...svg.matchAll(/<rect data-export="column"[^>]+/g)].map(([s])=>Object.fromEntries([...s.matchAll(/(y|height)="([\d.]+)"/g)].map(([,k,v])=>[k,Number(v)])))
 const zero=Number(svg.match(/data-export="zero"[^>]*y1="([\d.]+)"/)[1])
 assert.equal(rects[0].y,zero)
 assert.equal(rects[1].y+rects[1].height,zero)
 assert.equal(rects[2].height,0)
 const share=chartToSvg({mode:'share',appearance:'bars',items:[{id:'a',label:'A',text:'40',percent:40},{id:'b',label:'B',text:'60',percent:60}]})
 assert.match(share,/<rect x="0.0" y="0" width="233.6"/)
 assert.match(share,/<rect x="233.6" y="0" width="350.4"/)
 const bars=chartToSvg({...c,appearance:'bars'})
 assert.match(bars,/<rect x="261.6"[^>]*width="0.0"[^>]*height="10"/)
})

test('all evaluated beta variants produce finite SVG geometry and nonempty tabular data', async () => {
 const {betaModulesFixture}=await import('./browser/beta-modules-fixture.mjs')
 const {calculate}=await import('../src/engine.js')
 const doc=betaModulesFixture()
 const charts=calculate(doc.containers,doc.settings).flatMap(area=>area.rows).filter(row=>row.chart).map(row=>row.chart)
 assert.equal(charts.length,12)
 for(const chart of charts){
  assert.equal(chart.error,'',chart.title)
  const svg=chartToSvg(chart)
  assert.doesNotMatch(svg,/NaN|Infinity|(?:width|height|r)="-/,chart.title)
  assert.doesNotMatch(svg,/Gesamt: Gesamt:/,chart.title)
  if(chart.items.length===12)assert.ok(Number(svg.match(/width="([0-9]+)"/)[1])>=1256)
  assert.ok(chartToCsv(chart).startsWith('\uFEFF'),chart.title)
  assert.ok(chartToTableData(chart).rows.length>0,chart.title)
 }
 const rings=chartToSvg({mode:'progress',appearance:'rings',items:Array.from({length:24},(_,i)=>({id:String(i),label:'Ziel '+i,text:'1',targetText:'2',percent:50}))})
 assert.doesNotMatch(rings,/r="-/)
 assert.equal(new Set([...rings.matchAll(/<circle cx="[\d.]+" cy="([\d.]+)"/g)].map(m=>m[1])).size,6)
})

test('export filenames fit filesystem limits and breakdown summaries have one prefix', () => {
 assert.ok(Buffer.byteLength(nextcloudCopyName(chartFilename({title:'ü'.repeat(180)}),99))<=255)
 const svg=chartToSvg({mode:'compare',breakdown:'month',total:'Gesamt: 12 km',items:[]})
 assert.match(svg,/Gesamt: 12 km/)
 assert.doesNotMatch(svg,/Gesamt: Gesamt:/)
})

test('cloud export retries collisions without overwriting and stops on failures', async () => {
 const {uploadChartExport}=await import('../src/services/chart-export.js')
 const input={blob:new Blob(['test']),filename:'Prüfung.csv',mimeType:'text/csv',folder:'/Beta Export',uid:'Test User'}
 const calls=[]
 const result=await uploadChartExport(input,{remoteUrl:p=>p,put:async(url,blob,options)=>{
  calls.push(url)
  assert.equal(blob,input.blob)
  assert.equal(options.headers['If-None-Match'],'*')
  assert.equal(options.headers['Content-Type'],'text/csv')
  if(calls.length===1)throw {response:{status:412}}
 }})
 assert.equal(result.path,'/Beta Export/Prüfung-2.csv')
 assert.match(calls[0],/dav\/files\/Test%20User\/Beta%20Export\/Pr%C3%BCfung.csv$/)
 for(const status of [403,404,507,undefined]){
  let count=0
  const error={response:{status},message:'failure'}
  await assert.rejects(uploadChartExport(input,{remoteUrl:p=>p,put:async()=>{count++;throw error}}),e=>e===error)
  assert.equal(count,1)
 }
 let collisions=0
 await assert.rejects(uploadChartExport(input,{remoteUrl:p=>p,put:async()=>{collisions++;throw {response:{status:412}}}}),/Kein freier Dateiname/)
 assert.equal(collisions,100)
})

test('PNG clipboard starts its write before asynchronous image preparation', async t => {
 const {copyPngToClipboard,copyTextToClipboard}=await import('../src/services/chart-export.js')
 const originalNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 const originalItem=Object.getOwnPropertyDescriptor(globalThis,'ClipboardItem')
 t.after(()=>{if(originalNavigator)Object.defineProperty(globalThis,'navigator',originalNavigator);else delete globalThis.navigator;if(originalItem)Object.defineProperty(globalThis,'ClipboardItem',originalItem);else delete globalThis.ClipboardItem})
 let started=false
 Object.defineProperty(globalThis,'ClipboardItem',{configurable:true,value:class {constructor(data){this.data=data}}})
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{write:async items=>{started=true;assert.equal(await items[0].data['image/png'],'png')}}}})
 await copyPngToClipboard(async()=>{assert.equal(started,true);return 'png'})
 const denied=new Error('permission denied')
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{write:async()=>{throw denied},writeText:async()=>{throw denied}}}})
 await assert.rejects(copyPngToClipboard(new Blob()),e=>e===denied)
 await assert.rejects(copyTextToClipboard('test'),e=>e===denied)
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}})
 await assert.rejects(copyPngToClipboard(new Blob()),/nicht unterstützt/)
})
