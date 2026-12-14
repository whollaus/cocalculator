import { createDocument, setContainerText } from '../../src/document.js'
import { tableSource } from '../../src/services/table-rows.js'

// Create a new sheet; never reset an existing acceptance sheet.
export function tableClipboardFixture() {
	const doc = createDocument(), area = doc.containers[0]
	doc.title = 'Tabellen – Zwischenablage und Verlauf'
	setContainerText(area, [
		tableSource('header', ['Position', 'Betrag', 'Notiz']),
		tableSource('row', ['Beispiel A', '12', 'Behalten A']),
		tableSource('row', ['Beispiel B', '8', 'Behalten B']),
		'tabellensumme()',
		'Nach der Tabelle',
		'',
	].join('\n'))
	area.tableColors[area.lineIds[1]] = 'blue'
	area.tableBorders[area.lineIds[1]] = 'green'
	return doc
}
