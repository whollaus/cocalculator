import { keyboardFixture } from './module-keyboard.mjs'
import { setContainerText } from '../../src/document.js'
import { counterSource } from '../../src/services/counter-rows.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'

export function counterFixture() {
	const doc = keyboardFixture(), area = doc.containers[0]
	doc.title = 'Zähler – Bedienung, Schritte und Diagramme'
	const ids = Array.from({length: 6}, () => crypto.randomUUID())
	const lines = [
		counterSource({title:'Besucher'}),
		counterSource({title:'Restbestand',value:'100',step:'-5'}),
		counterSource({title:'Dezimalschritte',value:'0',step:'0.1'}),
		chartSource({...emptyChart(),title:'Zählervergleich',appearance:'columns',sources:ids.slice(0,3).map(id=>({id}))}),
		`@{${ids[1]}} * 2`,
		'// Neue Zähler über /zähler, /zaehler oder /counter sowie über das Zeilenmenü einfügen.',
	]
	setContainerText(area,lines.join('\n')+'\n'+area.text,[...ids,...area.lineIds])
	return doc
}
