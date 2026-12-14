import { keyboardFixture } from './module-keyboard.mjs'
import { setContainerText } from '../../src/document.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'
import { writeHabitSource, toISODate } from '../../src/services/habit-rows.js'

// New synthetic sheet only; reuse the module keyboard fixture's four tracker types.
export function betaModulesFixture() {
 const doc = keyboardFixture(), area = doc.containers[0]
 doc.title = 'Beta-Prüfung – Diagramme, Tracker und Export'
 const lines = area.text.split('\n').slice(0,4), ids = area.lineIds.slice(0,4)
 const add = text => { lines.push(text); ids.push(crypto.randomUUID()); return ids.at(-1) }
 const today = toISODate(new Date())
 const second = add(writeHabitSource({ title:'Zweiter Zahlenkalender', entries:{[today]:8}, options:{mode:'week',valueType:'number',unit:'km',target:20} }))
 const values = ['Positiv = 120 €','Negativ = -80 €','Null = 0 €','Überziel = 300 €'].map(add)
 const base = {...emptyChart(),metric:'gesamt'}
 const configs = [
  ...['bars','columns'].map(appearance=>({...base,mode:'compare',appearance,title:`Vergleich ${appearance}`,sources:values.map(id=>({id}))})),
  ...['bars','donut'].map(appearance=>({...base,mode:'share',appearance,title:`Anteile ${appearance}`,sources:[values[0],values[3]].map(id=>({id}))})),
  ...['bars','rings'].map(appearance=>({...base,mode:'progress',appearance,title:`Fortschritt ${appearance}`,sources:[values[0],values[3]].map(id=>({id,target:{value:'200 €'}}))})),
  ...['area','line'].map(appearance=>({...base,mode:'trend',appearance,title:`Verlauf ${appearance}`,sources:[{id:ids[1]},{id:second}],cumulative:appearance==='line'})),
  {...base,title:'Zwei Zeiträume',metric:'woche',appearance:'columns',sources:[{id:ids[1]}],periods:['woche','vorwoche']},
  ...['weekday','month','quarter'].map(breakdown=>({...base,title:`Zeitabschnitte ${breakdown}`,breakdown,appearance:'columns',sources:[{id:ids[1]}]})),
 ]
 configs.forEach(c=>add(chartSource(c)))
 add('// Eigenständiges Beta-Testblatt – Änderungen hier sind Testdaten.')
 setContainerText(area,lines.join('\n'),ids)
 return doc
}
