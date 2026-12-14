import test from 'node:test'
import assert from 'node:assert/strict'
import { createDocument, setContainerText, parseDocument, serializeDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { chartColors } from '../src/services/chart-colors.js'
import { planRowMove, createMoveHistory } from '../src/services/row-moves.js'
import { presetLayout, captureStructure, structureFingerprint } from '../src/services/area-layout.js'
function fixture(lines,ids,config,colors) {
 const doc=createDocument();setContainerText(doc.containers[0],[...lines,chartSource({...emptyChart(),...config})].join('\n'),[...ids,'chart'])
 doc.containers.push({...createDocument().containers[0],alias:'c2'})
 doc.layout=presetLayout(doc.containers.map(area=>area.id),'column');doc.chartColors={chart:colors};return doc
}
function rendered(doc) {
 const chart=calculate(doc.containers,doc.settings,{chartColors:doc.chartColors}).flatMap(area=>area.rows).find(row=>row.id==='chart').chart
 assert.equal(chart.error,'')
 const palette=chartColors(chart.items,chart.colorAssignments)
 return Object.fromEntries(chart.items.map(item=>[item.id,{color:palette.get(item.id),text:item.text}]))
}
function move(doc,ids,source=0,target=1) {
 const plan=planRowMove(doc,{sourceId:doc.containers[source].id,targetId:doc.containers[target].id,rowIds:ids,beforeLine:1})
 assert.deepEqual(plan.issues,[]);doc.containers=plan.containers
}
test('diagram and individual sources retain colors through cross-area moves, undo/redo and reload',()=>{
 const doc=fixture(['Alpha = 1','Beta = 2'],['a','b'],{mode:'share',sources:[{id:'a'},{id:'b'}]},{a:4,b:1,removed:0})
 const original=rendered(doc), palette=JSON.stringify(doc.chartColors)
 const history=createMoveHistory(10,structureFingerprint)
 for(const ids of [['chart'],['a']]) {
  const before=captureStructure(doc);move(doc,ids);history.record({before,after:captureStructure(doc)})
  assert.deepEqual(rendered(doc),original);assert.equal(JSON.stringify(doc.chartColors),palette)
 }
 for(const direction of ['undo','undo','redo','redo']) {
  const entry=history.step(direction,doc);assert(entry)
  const contents=(direction==='undo'?entry.before:entry.after).containers
  doc.containers=doc.containers.map(area=>({...area,...contents.find(next=>next.id===area.id)}))
  assert.deepEqual(rendered(doc),original)
 }
 assert.deepEqual(rendered(parseDocument(serializeDocument(doc))),original)
})
test('automatic timer groups retain colors even when a source move changes their traversal order',()=>{
 const doc=fixture(['timer("Erster")','timer("Zweiter")'],['a','b'],{mode:'share',selection:'timers'},{a:4,b:2})
 doc.containers[0].timers={a:{elapsedMs:60000,startedAt:null},b:{elapsedMs:120000,startedAt:null}}
 const original=rendered(doc);move(doc,['a']);assert.deepEqual(rendered(doc),original)
 move(doc,['chart']);assert.deepEqual(rendered(parseDocument(serializeDocument(doc))),original)
})
test('table-column sum colors keep their identities when the table block moves',()=>{
 const doc=fixture(['tabellenkopf("A"; "B")','tabellenzeile("1"; "2")','tabellensumme()'],['header','data','footer'],{mode:'share',sources:[{id:'footer_c1'},{id:'footer_c2'}]},{footer_c1:5,footer_c2:0})
 const original=rendered(doc);move(doc,['header','data','footer'])
 assert.deepEqual(rendered(parseDocument(serializeDocument(doc))),original)
})
