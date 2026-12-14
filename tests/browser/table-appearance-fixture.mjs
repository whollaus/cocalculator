import { createDocument, setContainerText } from '../../src/document.js'

// Create a NEW sheet; retain the fixture after checking it.
export function tableAppearanceFixture() {
 const doc = createDocument(), area = doc.containers[0]
 doc.title = 'Tabellenprüfung – Rahmen, Farben und Breiten'
 const lines = [
  'tabellenkopf("Position"; "Betrag")',
  'tabellenzeile("Beispiel A"; "12")',
  'tabellenzeile("Beispiel B"; "8")',
  'tabellensumme()', '',
  'tabellenkopf("Ohne Rahmen"; "Wert")',
  'tabellenzeile("Breite Zeile"; "1"; "2"; "3"; "4"; "5")',
  'tabellensumme()', '',
  'tabellenzeile("Einzelne Zeile"; "42")', '',
 ]
 setContainerText(area, lines.join('\n'))
 for(const index of [0,1,2,3,9])area.tableBorders[area.lineIds[index]]='gray'
 area.tableBorders[area.lineIds[5]]='none'
 return doc
}
