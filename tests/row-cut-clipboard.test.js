import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState, EditorSelection } from '@codemirror/state'
import { createDocument, setContainerText, serializeDocument, parseDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { planRowCut, planRowCutPaste, createMoveHistory } from '../src/services/row-moves.js'
import { captureStructure, structureFingerprint, presetLayout } from '../src/services/area-layout.js'
import { wholeCutRows, cutPasteLine, matchesRowCut } from '../src/services/row-cut-clipboard.js'

function fixture() {
 const doc = createDocument()
 setContainerText(doc.containers[0], ['Alpha = 2', 'Beta = 4', chartSource({ ...emptyChart(), mode: 'share', sources: [{id:'a'}, {id:'b'}] })].join('\n'), ['a','b','chart'])
 doc.containers.push({...createDocument().containers[0], alias:'c2'})
 doc.layout=presetLayout(doc.containers.map(area=>area.id),'column')
 doc.chartColors = {chart:{a:4,b:1,removed:0}}
 return doc
}
function chart(doc) {
 return calculate(doc.containers, doc.settings, {chartColors:doc.chartColors}).flatMap(area=>area.rows).find(row=>row.id==='chart').chart
}
function restore(doc, snapshot) {
 doc.containers = doc.containers.map(area=>({...area,...snapshot.containers.find(next=>next.id===area.id)}))
}

test('cut/paste restores the original chart source and palette across areas, history and reload', () => {
 const doc=fixture(), original=chart(doc), history=createMoveHistory(10,structureFingerprint)
 const before=captureStructure(doc), cut=planRowCut(doc,doc.containers[0].id,['a'])
 doc.containers=cut.containers;history.record({before,after:captureStructure(doc)})
 assert(!doc.containers.some(area=>area.lineIds.includes('a')))
 assert.deepEqual(doc.chartColors.chart,original.colorAssignments)
 const afterCut=captureStructure(doc), paste=planRowCutPaste(doc,cut.ticket,doc.containers[1].id,1)
 assert.deepEqual(paste.issues,[])
 doc.containers=paste.containers;history.record({before:afterCut,after:captureStructure(doc)})
 assert.deepEqual(chart(doc).items.map(item=>[item.id,item.text]),original.items.map(item=>[item.id,item.text]))
 assert.deepEqual(chart(doc).colorAssignments,original.colorAssignments)
 assert.equal(planRowCutPaste(doc,cut.ticket,doc.containers[0].id,1),null,'repeated paste cannot duplicate source identities')
 for(const direction of ['undo','undo','redo','redo']) {
  const entry=history.step(direction,doc);assert(entry)
  restore(doc,direction==='undo'?entry.before:entry.after)
  const ids=doc.containers.flatMap(area=>area.lineIds)
  assert.equal(new Set(ids).size,ids.length)
  assert.deepEqual(doc.chartColors.chart,original.colorAssignments)
 }
 assert.deepEqual(chart(parseDocument(serializeDocument(doc))).colorAssignments,original.colorAssignments)
})

test('cut tickets retain timer state and annotations while keeping intervening edits', () => {
 const doc=fixture(), source=doc.containers[0], target=doc.containers[1]
 setContainerText(source,'timer("Zeit")\nNotiz',['timer','note'])
 source.timers={timer:{elapsedMs:120000,startedAt:null}}
 source.lineNotes={timer:'Beschreibung'};source.lineColors={timer:'blue'}
 const cut=planRowCut(doc,source.id,['timer']);doc.containers=cut.containers
 setContainerText(doc.containers[1],'Neue Notiz',['new'])
 const paste=planRowCutPaste(doc,cut.ticket,target.id,2);doc.containers=paste.containers
 assert.equal(doc.containers[1].text,'Neue Notiz\ntimer("Zeit")')
 assert.deepEqual(doc.containers[1].timers.timer,source.timers.timer)
 assert.equal(doc.containers[1].lineNotes.timer,'Beschreibung')
 assert.equal(doc.containers[1].lineColors.timer,'blue')
})

test('whole table cuts retain column sum identities and chart colors', () => {
 const doc=fixture(), source=doc.containers[0]
 setContainerText(source,['tabellenkopf("A"; "B")','tabellenzeile("1"; "2")','tabellensumme()',chartSource({...emptyChart(), mode:'share',sources:[{id:'footer_c1'},{id:'footer_c2'}]})].join('\n'),['header','data','footer','chart'])
 doc.chartColors={chart:{footer_c1:3,footer_c2:0}}
 const original=chart(doc), cut=planRowCut(doc,source.id,['header','data','footer']);doc.containers=cut.containers
 doc.containers=planRowCutPaste(doc,cut.ticket,doc.containers[1].id,1).containers
 const result=chart(parseDocument(serializeDocument(doc)))
 assert.equal(result.error,'');assert.deepEqual(result.items.map(i=>[i.id,i.text]),original.items.map(i=>[i.id,i.text]))
 assert.deepEqual(result.colorAssignments,original.colorAssignments)
})

test('same-area cut/paste and cross-area variable bindings are preserved', () => {
 const doc=fixture();setContainerText(doc.containers[0],'Alpha = 2\nAlpha * 3',['a','calc'])
 const cut=planRowCut(doc,doc.containers[0].id,['a']);doc.containers=cut.containers
 const paste=planRowCutPaste(doc,cut.ticket,doc.containers[1].id,1)
 assert.equal(paste.containers[0].text,'c2.Alpha * 3')
 const local=planRowCutPaste(doc,cut.ticket,doc.containers[0].id,2)
 assert.deepEqual(local.containers[0].lineIds,['calc','a'])
})

test('cut/paste preserves intentional blank rows and can restore a source after its empty area was removed', () => {
 const doc=fixture(), source=doc.containers[0], target=doc.containers[1]
 setContainerText(source,'Alpha = 2\n\n',['a','blank1','blank2'])
 const cut=planRowCut(doc,source.id,['a']);doc.containers=cut.containers
 assert.equal(doc.containers[0].text,'\n')
 assert.deepEqual(doc.containers[0].lineIds,['blank1','blank2'])
 doc.containers=doc.containers.filter(area=>area.id!==source.id)
 doc.layout=presetLayout(doc.containers.map(area=>area.id),'column')
 const paste=planRowCutPaste(doc,cut.ticket,target.id,1)
 assert.equal(paste.containers[0].text,'Alpha = 2')
 assert.deepEqual(paste.containers[0].lineIds,['a'])
})

test('tickets cannot reuse an undone source or another sheet and clipboard matches are exact', () => {
 const doc=fixture(), cut=planRowCut(doc,doc.containers[0].id,['a'])
 assert.equal(planRowCutPaste(doc,cut.ticket,doc.containers[1].id,1),null)
 assert.equal(planRowCutPaste({...doc,id:'different',containers:cut.containers},cut.ticket,doc.containers[1].id,1),null)
 const ticket={...cut.ticket,token:'local-token',allowPlain:false}
 assert(matchesRowCut(ticket,ticket.text,'local-token'))
 assert(!matchesRowCut(ticket,ticket.text,''));assert(!matchesRowCut(ticket,ticket.text,'foreign-token'))
 assert(!matchesRowCut(ticket,ticket.text+'x','local-token'))
 assert(matchesRowCut({...ticket,allowPlain:true},ticket.text,''))
})

test('only complete row selections and row-boundary paste positions carry identities', () => {
 const {doc}=EditorState.create({doc:'Alpha = 2\nBeta = 4\n'}),ids=['a','b','input']
 assert.deepEqual(wholeCutRows(doc,EditorSelection.cursor(3),ids),['a'])
 assert.deepEqual(wholeCutRows(doc,EditorSelection.range(0,doc.length),ids),['a','b'])
 assert.deepEqual(wholeCutRows(doc,EditorSelection.range(0,doc.line(1).to),ids),['a'])
 assert.deepEqual(wholeCutRows(doc,EditorSelection.range(0,doc.line(2).from),ids),['a'])
 assert.equal(wholeCutRows(doc,EditorSelection.range(1,doc.line(2).from),ids),null)
 assert.equal(wholeCutRows(doc,EditorSelection.range(0,3),ids),null)
 assert.equal(wholeCutRows(doc,EditorSelection.cursor(doc.length),ids),null)
 assert.equal(cutPasteLine(doc,EditorSelection.cursor(doc.length)),3)
 assert.equal(cutPasteLine(doc,EditorSelection.cursor(3)),null)
 assert.equal(cutPasteLine(doc,EditorSelection.range(0,doc.line(1).to)),null)
})
