import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, undo, redo, isolateHistory } from '@codemirror/commands'
import { calculate } from '../src/engine.js'
import { createDocument, setContainerText, serializeDocument, parseDocument, cloneDocument, sheetTitle } from '../src/document.js'
import { counterSource, readCounterSource, counterInput, incrementCounter } from '../src/services/counter-rows.js'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { chartToCsv, chartToSvg } from '../src/services/chart-export.js'
import { selectionStatistics } from '../src/services/selection-statistics.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { referenceLabel } from '../src/services/line-references.js'
const area = lines => ({id:'a',alias:'c1',text:lines.join('\n'),lineIds:lines.map((_,i)=>'row'+i)})

test('counter source preserves exact signed decimals, title, indentation and comments', () => {
	const source=counterSource({title:'Autos "heute" ) # Test',value:'100.25',step:'-0.5'})
	assert.deepEqual(readCounterSource('  '+source+' // behalten'),{title:'Autos "heute" ) # Test',value:'100.25',step:'-0.5',prefix:'  ',suffix:' // behalten'})
	assert.equal(readCounterSource(counterSource()).value,'0')
	assert.equal(readCounterSource(counterSource()).step,'1')
	assert.equal(readCounterSource(source.replace('zaehler','zähler')).step,'-0.5')
	assert.equal(readCounterSource(source.replace('zaehler','counter')).step,'-0.5')
	assert.equal(counterInput('−0,25'),'-0.25')
	assert.equal(counterInput('+0.50'),'0.5')
	assert.equal(counterInput('-0'),'0')
	assert.equal(referenceLabel(source),'Autos "heute" ) # Test')
	assert.equal(referenceLabel(counterSource()),'Zähler')
})

test('invalid, nonfinite, expression and oversized counter data fail closed', () => {
	for(const input of ['', 'NaN', 'Infinity', '1+2', '1.000,5', '1e10000', '9'.repeat(41), '0.'+'0'.repeat(40)+'1']) assert.throws(()=>counterInput(input),undefined,input)
	for(const source of ['zaehler({})','zaehler({"title":"x","value":1,"step":"1"})','zaehler({"title":"x","value":"1","step":"1","__proto__":{}})',counterSource()+' + 1']) assert.equal(readCounterSource(source),null)
	assert.throws(()=>incrementCounter({value:'9'.repeat(40),step:'1'}))
	const broken=calculate([area(['zaehler({})'])])[0].rows[0]
	assert.equal(broken.kind,'counter');assert.match(broken.error,/ungültig/)
})

test('positive, negative, fractional and zero steps remain exact over repeated changes', () => {
	let config={value:'0',step:'0.1'}
	for(let i=0;i<100;i++)config.value=incrementCounter(config)
	assert.equal(config.value,'10')
	config.step='-0.25';for(let i=0;i<44;i++)config.value=incrementCounter(config)
	assert.equal(config.value,'-1')
	assert.equal(incrementCounter({value:'-1',step:'0'}),'-1')
	assert.equal(incrementCounter({value:'100',step:'-10'}),'90')
})

test('counter values participate in stable references, totals, selection and chart exports', () => {
	const doc=area([counterSource({title:'Besucher',value:'12.5'}),counterSource({title:'Korrektur',value:'-2.5',step:'-0.5'}),'subtotal()','@{row0} * 2',chartSource({...emptyChart(),title:'Zählervergleich',sources:[{id:'row0'},{id:'row1'}],appearance:'columns'})])
	const result=calculate([doc])[0]
	assert.equal(result.rows[2].result,'10')
	assert.equal(result.rows[3].result,'25')
	assert.equal(result.totalText,'35')
	assert.equal(selectionStatistics(result.rows,result.rows.slice(0,2).map(r=>({id:r.id,source:r.source}))).sumText,'10')
	assert.equal(result.chartSources[0].type,'counter');assert.equal(result.chartSources[0].label,'Besucher')
	const chart=result.rows[4].chart
	assert.equal(chart.error,'');assert.equal(chart.items[0].text,'12,5')
	assert.match(chartToCsv(chart),/Besucher;12,5/)
	assert.doesNotMatch(chartToSvg(chart),/NaN|Infinity/)
})

test('source round trips and sheet copies retain counter settings without metadata maps', () => {
	const doc=createDocument(),text=counterSource({title:'Restbestand',value:'100',step:'-5'})
	setContainerText(doc.containers[0],text,['counter'])
	assert.equal(sheetTitle(doc),'Restbestand')
	const parsed=parseDocument(serializeDocument(doc)),copy=cloneDocument(parsed)
	assert.equal(parsed.containers[0].text,text);assert.equal(copy.containers[0].text,text)
	assert.notEqual(copy.containers[0].lineIds[0],parsed.containers[0].lineIds[0])
})

test('each increment is undoable and retains the row identity', () => {
	const initial=counterSource(),identities=lineIdentityExtension(['counter'])
	let state=EditorState.create({doc:initial,extensions:[history(),identities.extension]})
	const dispatch=transaction=>{state=transaction.state}
	for(let i=1;i<=3;i++)dispatch(state.update({changes:{from:0,to:state.doc.length,insert:counterSource({value:String(i)})},annotations:isolateHistory.of('full')}))
	assert.equal(readCounterSource(state.doc.toString()).value,'3')
	assert.equal(undo({state,dispatch}),true);assert.equal(readCounterSource(state.doc.toString()).value,'2')
	assert.equal(redo({state,dispatch}),true);assert.equal(readCounterSource(state.doc.toString()).value,'3')
	assert.deepEqual(state.field(identities.field),['counter'])
})
