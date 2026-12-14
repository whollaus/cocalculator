import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { calculate } from '../src/engine.js'
import { cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { readTableSource, tableCell, tableCellAtVerticalEdge, tableSource } from '../src/services/table-rows.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { copiedLineText, lineInsertionChange } from '../src/services/line-clipboard.js'

test('cell breaks are JSON escapes within one source line, including trailing blank lines', () => {
	const text = 'Erste Zeile\nZweite "Zeile"; \\ Test\n\n'
	for (const role of ['header', 'row']) {
		const source = tableSource(role, [text, '12 EUR'])
		assert.equal(source.split('\n').length, 1)
		assert.equal(readTableSource(source).cells[0], text)
		assert.equal(readTableSource(source).cells[1], '12 EUR')
	}
	assert.equal(tableCell('A\r\nB\rC'), 'A\nB\nC')
	assert.equal(tableCell('A\tB\u0000\nC'), 'AB\nC')
	assert.equal(readTableSource('tabellenzeile("A\\tB"; "")'), null)
	assert.equal(readTableSource('tabellenzeile("A\nB"; "")'), null)
})

test('multiline text grows one table row without changing the neighboring sum', () => {
	const lines = [
		tableSource('header', ['Beschreibung\nDetails', 'Preis']),
		tableSource('row', ['Hotel\n2 Nächte\ninkl. Frühstück', '=2 * 90 EUR']),
		tableSource('row', ['Taxi\nHin- und Rückfahrt', '30 EUR']),
		tableSource('footer', ['', '']),
	]
	const result = calculate([{ id: 'area', alias: 'c1', text: lines.join('\n'), lineIds: ['head', 'hotel', 'taxi', 'sum'] }], {})[0]
	assert.equal(result.rows.length, 4)
	assert.equal(result.rows[1].id, 'hotel')
	assert.equal(result.rows[1].table.cells[0].source, 'Hotel\n2 Nächte\ninkl. Frühstück')
	assert.equal(result.rows[1].table.cells[0].error, '')
	assert.equal(result.rows[3].table.cells[1].result, '210,00 €')
})

test('saving and cloning retain breaks, row identities and independent appearance', () => {
	const doc = createDocument(), area = doc.containers[0]
	const source = tableSource('row', ['Erste Zeile\nZweite Zeile\n', '42'])
	setContainerText(area, source, ['ten'], {}, {}, {}, {}, { ten: 'clear' }, { ten: 'none' }, { ten: 'full' })
	const saved = parseDocument(serializeDocument(doc)).containers[0]
	assert.equal(saved.text, source)
	assert.deepEqual(saved.lineIds, ['ten'])
	assert.deepEqual(saved.tableColors, { ten: 'clear' })
	assert.deepEqual(saved.tableBorders, { ten: 'none' })
	assert.deepEqual(saved.tableWidths, { ten: 'full' })
	const clone = cloneDocument(doc).containers[0]
	assert.equal(clone.text, source)
	assert.equal(clone.lineIds.length, 1)
	assert.notEqual(clone.lineIds[0], 'ten')
})

test('undo, redo and row copying preserve internal breaks without adding source rows', () => {
	const first = tableSource('row', ['Erste Zeile', '42'])
	const next = tableSource('row', ['Erste Zeile\nZweite Zeile', '42'])
	const ids = lineIdentityExtension(['ten', 'eleven'])
	const target = { state: EditorState.create({ doc: `${first}\n10`, extensions: [ids.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.dispatch(target.state.update({ changes: { from: 0, to: first.length, insert: next }, userEvent: 'input.type', annotations: isolateHistory.of('full') }))
	assert.equal(target.state.doc.lines, 2)
	assert.deepEqual(target.state.field(ids.field), ['ten', 'eleven'])
	assert.equal(undo(target), true)
	assert.equal(target.state.doc.line(1).text, first)
	assert.equal(redo(target), true)
	assert.equal(target.state.doc.line(1).text, next)
	const copied = copiedLineText(target.state.doc, 1)
	const edit = lineInsertionChange(target.state.doc, 1, copied, 'below')
	target.dispatch(target.state.update({ changes: edit.changes, userEvent: 'input.paste.line' }))
	assert.equal(target.state.doc.lines, 3)
	assert.equal(target.state.doc.line(2).text, next)
	assert.equal(readTableSource(target.state.doc.line(2).text).cells[0], 'Erste Zeile\nZweite Zeile')
	assert.notEqual(target.state.field(ids.field)[1], 'ten')
})

test('vertical navigation stays inside cell lines and only leaves at the outer edge', () => {
	const text = 'eins\nzwei\ndrei'
	assert.equal(tableCellAtVerticalEdge(text, 2, 2, -1), true)
	assert.equal(tableCellAtVerticalEdge(text, 2, 2, 1), false)
	assert.equal(tableCellAtVerticalEdge(text, 7, 7, -1), false)
	assert.equal(tableCellAtVerticalEdge(text, 7, 7, 1), false)
	assert.equal(tableCellAtVerticalEdge(text, 12, 12, -1), false)
	assert.equal(tableCellAtVerticalEdge(text, 12, 12, 1), true)
	assert.equal(tableCellAtVerticalEdge(text, 0, text.length, 1), false)
	assert.equal(tableCellAtVerticalEdge('eins\n', 5, 5, 1), true)
	assert.equal(tableCellAtVerticalEdge('', 0, 0, -1), true)
	assert.equal(tableCellAtVerticalEdge('eins', 2, 2, 1), true)
})
