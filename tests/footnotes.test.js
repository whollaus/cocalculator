import test from 'node:test'
import assert from 'node:assert/strict'
import {
	isFootnoteDefinition,
	parseFootnoteDefinition,
	findFootnoteReferences,
	collectFootnoteDefinitions,
	nextAvailableFootnoteId,
	formatFootnoteReference,
	formatFootnoteDefinition,
	insertFootnotePlan,
} from '../src/services/footnotes.js'
import { noteMarkdown } from '../src/services/markdown.js'
import { inlineNoteParts, noteBlocks } from '../src/services/note-content.js'
import { calculate } from '../src/engine.js'

test('isFootnoteDefinition detects valid footnote definition lines', () => {
	assert.ok(isFootnoteDefinition('[^1]: Dies ist die erste Fußnote.'))
	assert.ok(isFootnoteDefinition('[^quelle]: Destatis 2026'))
	assert.ok(isFootnoteDefinition('  [^note_2]: Eingerückte Definition'))
	assert.ok(!isFootnoteDefinition('[^1] Nur eine Referenz'))
	assert.ok(!isFootnoteDefinition('Text [^1]: nicht am Zeilenanfang'))
	assert.ok(!isFootnoteDefinition('preis = 100'))
	assert.ok(!isFootnoteDefinition(''))
})

test('parseFootnoteDefinition extracts id, content, and positions', () => {
	const parsed = parseFootnoteDefinition('[^ref-1]: Erklärung mit Details')
	assert.ok(parsed)
	assert.equal(parsed.id, 'ref-1')
	assert.equal(parsed.content, 'Erklärung mit Details')
	assert.equal(parsed.label, '[^ref-1]: ')
	assert.equal(parsed.contentFrom, 10)
	assert.equal(parseFootnoteDefinition('Keine Fußnote'), null)
})

test('findFootnoteReferences finds all footnote references in text', () => {
	const text = 'Erstes Ergebnis[^1] und zweiter Punkt[^bignote] mit weiterem[^1].'
	const refs = findFootnoteReferences(text)
	assert.equal(refs.length, 3)
	assert.deepEqual(refs.map(r => [r.id, r.raw]), [
		['1', '[^1]'],
		['bignote', '[^bignote]'],
		['1', '[^1]'],
	])
	assert.equal(text.slice(refs[0].from, refs[0].to), '[^1]')
	assert.equal(text.slice(refs[1].from, refs[1].to), '[^bignote]')
})

test('collectFootnoteDefinitions collects definitions indexed by id', () => {
	const lines = [
		'Titel des Dokuments',
		'Wert = 100 // Erläuterung[^1]',
		'[^1]: Erste Fußnote',
		'[^2]: Zweite Fußnote',
	]
	const map = collectFootnoteDefinitions(lines)
	assert.ok(map['1'])
	assert.equal(map['1'].content, 'Erste Fußnote')
	assert.equal(map['1'].lineIndex, 2)
	assert.ok(map['2'])
	assert.equal(map['2'].content, 'Zweite Fußnote')
	assert.equal(map['2'].lineIndex, 3)
	assert.equal(map['3'], undefined)
})

test('nextAvailableFootnoteId finds the next unused integer footnote id', () => {
	assert.equal(nextAvailableFootnoteId('Keine Fußnoten'), '1')
	assert.equal(nextAvailableFootnoteId('Hinweis[^1] und mehr'), '2')
	assert.equal(nextAvailableFootnoteId('Hinweis[^1] und [^2]'), '3')
	assert.equal(nextAvailableFootnoteId('Hinweis[^2]'), '1')
	assert.equal(nextAvailableFootnoteId(['[^1]: Definition', '[^2]: Definition']), '3')
})

test('formatFootnoteReference and formatFootnoteDefinition generate standard GFM syntax', () => {
	assert.equal(formatFootnoteReference('1'), '[^1]')
	assert.equal(formatFootnoteDefinition('1', 'Inhalt'), '[^1]: Inhalt')
})

test('noteMarkdown identifies footnote references and definitions', () => {
	const refLine = 'Wichtige Aussage[^1] mit Details.'
	const parsedRef = noteMarkdown(refLine)
	assert.equal(parsedRef.footnotes.length, 1)
	assert.equal(parsedRef.footnotes[0].id, '1')
	assert.equal(parsedRef.footnoteDef, null)

	const defLine = '[^1]: Definition der Fußnote.'
	const parsedDef = noteMarkdown(defLine)
	assert.ok(parsedDef.footnoteDef)
	assert.equal(parsedDef.footnoteDef.id, '1')
	assert.equal(parsedDef.footnoteDef.content, 'Definition der Fußnote.')
	// Ensure label [^1]: is not extracted as an inline footnote reference
	assert.equal(parsedDef.footnotes.length, 0)
})

test('inlineNoteParts formats footnote reference as superscript badge', () => {
	const text = 'Siehe Hinweis[^1]!'
	const parts = inlineNoteParts(text)
	const fnPart = parts.find(p => p.tag === 'sup' && p.class === 'annotation-footnote')
	assert.ok(fnPart)
	assert.deepEqual(fnPart.children, ['[1]'])
})

test('noteBlocks identifies footnote definition blocks', () => {
	const text = 'Absatz\n[^1]: Fußnoten-Erklärung'
	const blocks = noteBlocks(text)
	assert.equal(blocks[0].kind, 'paragraph')
	assert.equal(blocks[1].kind, 'footnote')
})

test('engine calculation treats footnote definition as note and never calculates arithmetic', () => {
	const result = calculate([{ id: 'c1', alias: 'c1', text: '[^1]: 100 * 2\nsumme = subtotal()' }])
	const rows = result[0].rows
	assert.equal(rows[0].kind, 'note')
	assert.equal(rows[0].result, '')
	// The footnote line must not contribute to subtotal (empty subtotal displays '—')
	assert.equal(rows[1].result, '—')
})

test('insertFootnotePlan generates changes for reference and definition at end of document', () => {
	const mockDoc = {
		length: 30,
		lines: 2,
		line(n) {
			if (n === 1) return { from: 0, to: 16, text: 'Zeile 1: 10 + 20' }
			return { from: 17, to: 30, text: 'Zeile 2: /f' }
		},
		sliceString(from, to) {
			const str = 'Zeile 1: 10 + 20\nZeile 2: /f'
			return str.slice(from, to)
		},
	}
	const plan = insertFootnotePlan(mockDoc, { from: 26, to: 28, id: '1', content: 'Erklärung' })
	assert.ok(plan.changes)
	assert.equal(plan.changes.length, 2)
	assert.equal(plan.changes[0].insert, '[^1]')
	assert.equal(plan.changes[1].insert, '\n[^1]: Erklärung')
	// Cursor is positioned before the footnote reference with 1 space gap
	assert.equal(plan.selection.anchor, 25)
})

test('insertFootnotePlan appends definition directly on trailing line and sets cursor with space', () => {
	const mockDoc = {
		length: 28,
		lines: 2,
		line(n) {
			if (n === 1) return { from: 0, to: 16, text: 'Zeile 1: 10 + 20' }
			return { from: 17, to: 28, text: 'Zeile 2: /f' }
		},
		sliceString(from, to) {
			const str = 'Zeile 1: 10 + 20\nZeile 2: /f'
			return str.slice(from, to)
		},
	}
	const plan = insertFootnotePlan(mockDoc, { from: 26, to: 28, id: '2', content: 'Quelle' })
	assert.equal(plan.changes.length, 1)
	assert.equal(plan.changes[0].insert, '[^2]\n[^2]: Quelle')
	assert.equal(plan.selection.anchor, 25)
})

test('insertFootnotePlan inserts leading space and positions cursor before it when no space preceded', () => {
	const mockDoc = {
		length: 15,
		lines: 1,
		line() { return { from: 0, to: 15, text: 'Wort/fussnote' } },
		sliceString(from, to) {
			return 'Wort/fussnote'.slice(from, to)
		},
	}
	const plan = insertFootnotePlan(mockDoc, { from: 4, to: 13, id: '1', content: 'Info' })
	assert.equal(plan.changes.length, 2)
	assert.equal(plan.changes[0].insert, ' [^1]')
	assert.equal(plan.changes[1].insert, '\n[^1]: Info')
	assert.equal(plan.selection.anchor, 4)
})

test('insertFootnotePlan uses empty definition text when content is omitted', () => {
	const mockDoc = {
		length: 20,
		lines: 1,
		line() { return { from: 0, to: 20, text: 'Summe /fussnote' } },
		sliceString(from, to) {
			return 'Summe /fussnote'.slice(from, to)
		},
	}
	const plan = insertFootnotePlan(mockDoc, { from: 6, to: 16, id: '1' })
	assert.ok(plan.changes)
	assert.equal(plan.changes[0].insert, '[^1]')
	assert.equal(plan.changes[1].insert, '\n[^1]: ')
	assert.equal(plan.selection.anchor, 5)
})

test('insertFootnotePlan replaces blank trailing line instead of leaving double newlines', () => {
	const mockDoc = {
		length: 35,
		lines: 3,
		line(n) {
			if (n === 1) return { from: 0, to: 17, text: 'Zeile 1: /f' }
			if (n === 2) return { from: 18, to: 34, text: 'Zeile 2: Rechnung' }
			return { from: 35, to: 35, text: '' }
		},
		sliceString(from, to) {
			const str = 'Zeile 1: /f\nZeile 2: Rechnung\n'
			return str.slice(from, to)
		},
	}
	const plan = insertFootnotePlan(mockDoc, { from: 9, to: 11, id: '1', content: 'Notiz' })
	assert.equal(plan.changes.length, 2)
	assert.equal(plan.changes[0].insert, '[^1]')
	assert.equal(plan.changes[1].from, 35)
	assert.equal(plan.changes[1].to, 35)
	assert.equal(plan.changes[1].insert, '[^1]: Notiz')
	assert.equal(plan.selection.anchor, 8)
})

