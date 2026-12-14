import test from 'node:test'
import assert from 'node:assert/strict'
import { Text } from '@codemirror/state'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { chartClipboard, readChartClipboard, pastedChartColors } from '../src/services/chart-clipboard.js'
import { createDocument, cloneDocument, parseDocument, serializeDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { chartColors } from '../src/services/chart-colors.js'
const formula=chartSource({...emptyChart(),sources:[{id:'b'},{id:'a'}]})
const colors={b:0,a:3,removed:1}
test('complete diagram copy carries an independent snapshot, including reserved colors',()=>{
 const doc=Text.of(['1',formula,'2']), ids=['a','chart','b'], registry={chart:{...colors}}
 const payload=chartClipboard(doc,ids,registry,2,doc.line(2).to,true)
 registry.chart.a=9
 assert.deepEqual(payload.charts,[{line:0,colors}])
 const read=readChartClipboard(JSON.stringify(payload),formula)
 assert.deepEqual(read,payload)
 assert.equal(chartClipboard(doc,ids,registry,3,doc.line(2).to),null)
 const dest=Text.of(['10',formula,''])
 assert.deepEqual(pastedChartColors(dest,['target','copy','blank'],3,formula,read.charts),[{id:'copy',colors}])
 assert.deepEqual(pastedChartColors(Text.of(['x'+formula]),['merged'],1,formula,read.charts),[])
})
test('multi-row clipboard aligns chart metadata to newly assigned destination IDs',()=>{
 const doc=Text.of(['1',formula,'2',formula])
 const payload=chartClipboard(doc,['a','one','b','two'],{one:colors,two:{a:0,b:1}},0,doc.length)
 const read=readChartClipboard(JSON.stringify(payload),payload.text)
 assert.deepEqual(pastedChartColors(doc,['new-a','new-one','new-b','new-two'],0,read.text,read.charts),[{id:'new-one',colors},{id:'new-two',colors:{a:0,b:1}}])
})
test('untrusted clipboard colors must match diagram text and valid unique palette slots',()=>{
 const base={text:formula,charts:[{line:0,colors}]}
 for(const payload of [{...base,text:'other'}, {...base,charts:[{line:1,colors}]}, {...base,charts:[{line:0,colors:{a:-1}}]}, {...base,charts:[{line:0,colors:{a:1,b:1}}]}, {...base,charts:[...base.charts,...base.charts]}])assert.equal(readChartClipboard(JSON.stringify(payload),formula),null)
})
test('whole-sheet copies preserve actual rendered source colors after save/reopen',()=>{
 const doc=createDocument(), area=doc.containers[0]
 area.text=['Alpha = 1','Beta = 2',formula].join('\n');area.lineIds=['a','b','chart'];doc.chartColors={chart:colors}
 const rendered=value=>{const chart=calculate(value.containers,value.settings,{chartColors:value.chartColors})[0].rows[2].chart;const palette=chartColors(chart.items,chart.colorAssignments);return Object.fromEntries(chart.items.map(item=>[item.label,palette.get(item.id)]))}
 const copy=parseDocument(serializeDocument(cloneDocument(doc)))
 assert.deepEqual(rendered(copy),rendered(doc))
 copy.chartColors[copy.containers[0].lineIds[2]][copy.containers[0].lineIds[0]]=12
 assert.equal(doc.chartColors.chart.a,3,'copied registry is independent')
})
