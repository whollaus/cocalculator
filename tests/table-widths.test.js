import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { changeTableWidth, restoreTableWidths, tableWidthsExtension } from '../src/services/table-widths.js'
import { tableRowPixels, tableWidthRatio } from '../src/services/table-layout.js'
import { readTableSource, resizeTableLine, tableBlockSource, tableEndOverhang, tableSource } from '../src/services/table-rows.js'
import { calculate } from '../src/engine.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { inlineNotesExtension } from '../src/services/inline-notes.js'
import { fillingTransactionAllowed } from '../src/services/input-fields.js'
import { captureContents, planRowMove } from '../src/services/row-moves.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'

function editor(initial = {}) {
	const ids = lineIdentityExtension(['one', 'two', 'empty']), widths = tableWidthsExtension(initial, ids.field)
	const inline = inlineNotesExtension({}, ids.field)
	const target = { state: EditorState.create({ doc: 'tabellenzeile("a"; "1")\n10\n', extensions: [ids.extension, widths.extension, inline.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update({ ...spec, annotations: isolateHistory.of('full') }))
	target.widths = () => target.state.field(widths.field)
	return { target, inline, ids }
}

test('width presets distribute cells evenly and saturate at the full available width', () => {
	for (const [mode, ratios] of [
		['narrow', [3 / 8, 5 / 8, 7 / 8]],
		[null, [3 / 6, 5 / 6, 1]],
		['wide', [3 / 4, 1, 1]],
		['full', [1, 1, 1]],
	]) {
		for (const [index, count] of [3, 5, 7].entries()) assert.equal(tableWidthRatio(count, mode), ratios[index])
		assert.equal(tableWidthRatio(8, mode), 1)
	}
	assert.equal(tableRowPixels(3, 'full', 900), 900)
	assert.equal(tableRowPixels(3, null, 900), 450)
})

test('narrow screens grow a short row before scrolling and keep cells usable with 100px min width', () => {
	assert.equal(tableRowPixels(3, 'narrow', 320), 300)
	assert.equal(tableRowPixels(3, null, 320), 300)
	assert.equal(tableRowPixels(4, null, 320), 400)
	assert.equal(tableRowPixels(8, null, 320), 800)
	assert.equal(tableRowPixels(8, 'full', 320), 800)
	assert.equal(tableRowPixels(3, null, 1200), 600)
	assert.equal(tableRowPixels(52, null, 1200), 5200)
	assert.equal(tableRowPixels(100, null, 1200), 10000)
})

test('free right corners follow displayed widths, including equal widths on small screens', () => {
	const lines = [tableSource('header', ['a', 'b', 'c']), tableSource('row', ['1', '2', '3']), tableSource('footer', ['', '', ''])]
	const widths = ['narrow', 'full', 'wide']
	assert.deepEqual(tableEndOverhang(lines, widths, 1200).get(1), { top: true, bottom: true })
	assert.equal(tableEndOverhang(lines, widths, 200).size, 0)
	const uneven = [tableSource('row', Array(7).fill('1')), tableSource('row', Array(8).fill('2'))]
	assert.equal(tableEndOverhang(uneven, [], 1000).size, 0)
	assert.deepEqual(tableEndOverhang(uneven, [], 320).get(1), { top: true, bottom: false })
})

test('up to 100 columns survive parsing, edits and sums, and a 101st column is rejected', () => {
	const lines = tableBlockSource(8).split('\n')
	assert.ok(lines.every(line => readTableSource(line).cells.length === 8))
	lines[1] = tableSource('row', Array.from({ length: 8 }, (_, i) => `=${i + 1} * 2`))
	const result = calculate([{ id: 'area', alias: 'c1', text: lines.join('\n'), lineIds: ['h', 'r', 'f'] }], {})[0]
	assert.equal(result.rows[2].table.cells.length, 8)
	assert.equal(result.rows[2].table.cells[7].result, '16')
	assert.equal(resizeTableLine(lines, 1, 9)?.count, 9)
	assert.equal(resizeTableLine(lines, 1, 101), null)
	const short = resizeTableLine(lines, 1, 7).changes[0].text
	assert.equal(readTableSource(short).cells[6], '=7 * 2')
	assert.deepEqual(readTableSource(resizeTableLine([short], 0, 8).changes[0].text).cells.slice(-2), ['=7 * 2', ''])
	assert.equal(readTableSource(`tabellenzeile(${Array(101).fill('""').join('; ')})`), null)

	const lines100 = tableBlockSource(100).split('\n')
	assert.ok(lines100.every(line => readTableSource(line).cells.length === 100))
	lines100[1] = tableSource('row', Array.from({ length: 100 }, (_, i) => `${i + 1}`))
	const result100 = calculate([{ id: 'area', alias: 'c1', text: lines100.join('\n'), lineIds: ['h', 'r', 'f'] }], {})[0]
	assert.equal(result100.rows[2].table.cells.length, 100)
	assert.equal(result100.rows[2].table.cells[99].result, '100')
})

test('width saves independently of fill and border; legacy sheets default to normal', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, tableSource('row', ['Test', '12']), ['one'], {}, {}, { one: 'red' }, {}, { one: 'clear' }, { one: 'blue' }, { one: 'full' })
	const saved = parseDocument(serializeDocument(doc)).containers[0]
	assert.deepEqual(saved.tableWidths, { one: 'full' })
	assert.deepEqual(saved.tableBorders, { one: 'blue' })
	assert.deepEqual(saved.tableColors, { one: 'clear' })
	assert.deepEqual(saved.lineColors, { one: 'red' })
	delete area.tableWidths
	assert.deepEqual(parseDocument(serializeDocument(doc)).containers[0].tableWidths, {})
	for (const value of ['normal', 'invalid', 8]) {
		area.tableWidths = { one: value }
		assert.throws(() => serializeDocument(doc), /Tabellenbreiten/)
	}
})

test('width changes undo and redo, normal removes metadata, and locked sheets reject changes', () => {
	const { target, inline } = editor()
	for (const effect of [changeTableWidth.of({ id: 'one', width: 'wide' }), restoreTableWidths.of({ one: 'full' })]) {
		assert.equal(fillingTransactionAllowed(target.state.update({ effects: effect }), inline.field), false)
	}
	target.apply({ effects: changeTableWidth.of({ id: 'one', width: 'wide' }), userEvent: 'input.table-width' })
	assert.deepEqual(target.widths(), { one: 'wide' })
	assert.equal(undo(target), true)
	assert.deepEqual(target.widths(), {})
	assert.equal(redo(target), true)
	assert.deepEqual(target.widths(), { one: 'wide' })
	target.apply({ effects: changeTableWidth.of({ id: 'one', width: null }), userEvent: 'input.table-width' })
	assert.deepEqual(target.widths(), {})
	assert.throws(() => target.apply({ effects: changeTableWidth.of({ id: 'one', width: 'normal' }) }), /Tabellenbreite/)
})

test('inserted rows and sums inherit width atomically without altering the originating row', () => {
	for (const kind of ['above', 'below', 'sum']) {
		const { target, ids } = editor({ one: 'wide' })
		const line = target.state.doc.line(1), text = tableSource(kind === 'sum' ? 'footer' : 'row', ['', ''])
		const at = kind === 'above' ? line.from : line.to
		const insert = kind === 'above' ? `${text}\n` : `\n${text}`
		target.apply({ changes: { from: at, insert }, effects: changeTableWidth.of({ position: kind === 'above' ? at : at + 1, width: target.widths().one }), userEvent: 'input.complete' })
		const next = target.state.field(ids.field)[kind === 'above' ? 0 : 1]
		assert.notEqual(next, 'one')
		assert.deepEqual(target.widths(), { one: 'wide', [next]: 'wide' })
		assert.equal(undo(target), true)
		assert.deepEqual(target.widths(), { one: 'wide' })
		assert.equal(redo(target), true)
		assert.deepEqual(target.widths(), { one: 'wide', [next]: 'wide' })
	}
})

test('moving, cloning and structural history retain independent row widths', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'tabellenzeile("Test"; "12")\n10', ['one', 'two'], {}, {}, {}, {}, {}, {}, { one: 'wide' })
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '', lineIds: ['blank'] })
	doc.layout = presetLayout(doc.containers.map(item => item.id))
	const before = captureStructure(doc), content = captureContents(doc.containers), fingerprint = structureFingerprint(doc)
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'other', rowIds: ['one'], beforeLine: 1 })
	assert.deepEqual(moved.containers[0].tableWidths, {})
	assert.deepEqual(moved.containers[1].tableWidths, { one: 'wide' })
	const cloned = cloneDocument(doc).containers[0]
	assert.deepEqual(cloned.tableWidths, { [cloned.lineIds[0]]: 'wide' })
	area.tableWidths.one = 'full'
	assert.deepEqual(before.containers[0].tableWidths, { one: 'wide' })
	assert.deepEqual(content[0].tableWidths, { one: 'wide' })
	assert.notEqual(structureFingerprint(doc), fingerprint)
})

test('deleting a source removes its width and undo restores it', () => {
	const { target } = editor({ one: 'full', two: 'narrow' })
	target.apply({ changes: { from: 0, to: target.state.doc.line(1).to + 1 }, userEvent: 'delete.line' })
	assert.deepEqual(target.widths(), { two: 'narrow' })
	assert.equal(undo(target), true)
	assert.deepEqual(target.widths(), { one: 'full', two: 'narrow' })
})
