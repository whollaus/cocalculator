import { createDocument, setContainerText } from '../../src/document.js'
import { tableSource } from '../../src/services/table-rows.js'

// Upload as a NEW sheet. Keep existing acceptance sheets unchanged.
export function tableKeyboardFixture() {
	const doc = createDocument()
	doc.title = 'Tabellen – Tastaturprüfung'
	setContainerText(doc.containers[0], [
		'Vor der Tabelle',
		tableSource('header', ['Position', 'Betrag']),
		tableSource('row', ['Mehrzeilig\nZweite Zeile', '12']),
		tableSource('row', ['Kurze Zeile', '8']),
		'tabellensumme()',
		'Nach der Tabelle',
		'',
		tableSource('row', ['Letzte Tabelle', '42']),
	].join('\n'))
	return doc
}
