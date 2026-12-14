import { createDocument, setContainerText } from '../../src/document.js'
import { tableSource } from '../../src/services/table-rows.js'

// Upload as a new acceptance sheet, never overwrite an existing user fixture.
export function tablePersistenceFixture() {
	const doc = createDocument(), area = doc.containers[0]
	doc.title = 'Tabellen – Kopieren, Speichern und Neuladen'
	setContainerText(area, [
		tableSource('header', ['Position', 'Betrag', 'Anzahl']),
		tableSource('row', ['Hotel\nZwei Nächte', '=2 * 90 EUR', '=2 + 3']),
		tableSource('row', ['Taxi', '15 EUR', '7']),
		'tabellensumme()',
		'',
	].join('\n'))
	for (const [index, color, border, width] of [
		[0, 'header', 'blue', 'wide'],
		[1, 'blue', 'green', 'wide'],
		[2, 'clear', 'none', 'narrow'],
		[3, 'white', 'purple', 'full'],
	]) {
		const id = area.lineIds[index]
		area.tableColors[id] = color
		area.tableBorders[id] = border
		area.tableWidths[id] = width
	}
	return doc
}
