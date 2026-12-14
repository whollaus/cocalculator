import { createDocument, setContainerText } from '../../src/document.js'
import { presetLayout } from '../../src/services/area-layout.js'
import { tableSource } from '../../src/services/table-rows.js'

export function tableCrossSheetFixture(target = false) {
	const doc = createDocument(), area = doc.containers[0]
	doc.title = `Tabellen – Blattübergreifend – ${target ? 'Ziel' : 'Quelle'}`
	const variables = createDocument().containers[0]
	variables.alias = 'c2'; variables.title = 'Variablen dieses Blatts'
	setContainerText(variables, `preis = ${target ? 30 : 10}\n`)
	doc.containers.push(variables)
	doc.layout = presetLayout(doc.containers.map(container => container.id))
	if (!target) {
		setContainerText(area, [tableSource('header', ['Posten', 'Wert', 'Zellbezug']), tableSource('row', ['Posten A', '=c2.preis * 2', '0']), tableSource('row', ['Posten B', '0', '0']), 'tabellensumme()', '', '0', ''].join('\n'))
		const ids = area.lineIds, lines = area.text.split('\n')
		lines[1] = tableSource('row', ['Posten A', '=c2.preis * 2', `=@{${ids[2]}_c2} + 1`])
		lines[2] = tableSource('row', ['Posten B', `=@{${ids[1]}_c2} + 5`, `=@{${ids[2]}_c2} * 2`])
		lines[5] = `@{${ids[3]}_c2} * 2`
		setContainerText(area, lines.join('\n'), ids)
		area.tableColors[ids[1]] = 'blue'; area.tableBorders[ids[1]] = 'green'
		for (const id of ids.slice(0, 4)) area.tableWidths[id] = 'wide'
	}
	return doc
}
