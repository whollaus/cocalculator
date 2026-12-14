import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { tableClipboard, readTableClipboard, copiedLineTableClipboard, prepareTableClipboard, pastedTableIdentityEffect, pastedTableEffects } from '../src/services/table-clipboard.js'
import { readTableSource, tableSource } from '../src/services/table-rows.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { tableColorsExtension } from '../src/services/table-colors.js'
import { tableBordersExtension } from '../src/services/table-borders.js'
import { tableWidthsExtension } from '../src/services/table-widths.js'
import { createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { inlinePasteChange } from '../src/services/inline-annotations.js'
import { tablePersistenceFixture } from './browser/table-persistence-fixture.mjs'

const source = [tableSource('header', ['Name', 'Wert']), tableSource('row', ['A\nB', '12']), tableSource('row', ['C', '8'])].join('\n')
function copied() {
	return tableClipboard(EditorState.create({ doc: source }).doc, ['a', 'b', 'c'], { b: 'blue' }, { b: 'green' }, { c: 'wide' }, 0, source.length)
}

test('multi-row clipboard restores independent identities and all table appearance in one undo step', () => {
	const payload = readTableClipboard(JSON.stringify(copied()), source)
	const ids = lineIdentityExtension(['empty']), colors = tableColorsExtension({}, ids.field), borders = tableBordersExtension({}, ids.field), widths = tableWidthsExtension({}, ids.field)
	const target = { state: EditorState.create({ doc: '', extensions: [ids.extension, colors.extension, borders.extension, widths.extension, history()] }) }
	target.dispatch = tr => { target.state = tr.state }
	const snapshot = () => ({ text: target.state.doc.toString(), ids: target.state.field(ids.field), colors: target.state.field(colors.field), borders: target.state.field(borders.field), widths: target.state.field(widths.field) })
	const before = snapshot()
	target.dispatch(target.state.update({ changes: { from: 0, insert: source }, effects: pastedTableEffects(0, payload), userEvent: 'input.paste', annotations: isolateHistory.of('full') }))
	const after = snapshot()
	assert.equal(after.text, source)
	assert.equal(new Set(after.ids).size, 3)
	assert.deepEqual(after.colors, { [after.ids[1]]: 'blue' })
	assert.deepEqual(after.borders, { [after.ids[1]]: 'green' })
	assert.deepEqual(after.widths, { [after.ids[2]]: 'wide' })
	for (let i = 0; i < 3; i++) {
		assert.equal(undo(target), true); assert.deepEqual(snapshot(), before)
		assert.equal(redo(target), true); assert.deepEqual(snapshot(), after)
	}
})

test('clipboard metadata cannot attach to different text, partial lines or invalid appearance', () => {
	const payload = copied()
	assert.equal(readTableClipboard(JSON.stringify(payload), source + 'x'), null)
	for (const patch of [{ offset: 1 }, { offset: -1 }, { id: '__proto__' }, { color: 'url(javascript:evil)' }, { border: 'unknown' }, { width: '2000px' }]) {
		assert.equal(readTableClipboard(JSON.stringify({ ...payload, rows: [{ ...payload.rows[0], ...patch }] }), source), null)
	}
	assert.equal(readTableClipboard(JSON.stringify({ ...payload, rows: [payload.rows[0], payload.rows[0]] }), source), null)
	assert.equal(readTableClipboard(JSON.stringify({ ...payload, lines: [payload.lines[0], payload.lines[0]] }), source), null)
	assert.equal(tableClipboard(EditorState.create({ doc: source }).doc, ['a', 'b', 'c'], {}, {}, {}, 1, 5), null)
})

test('row-menu text fallback accepts only the exact local table row and validated appearance', () => {
	const row = { text: tableSource('row', ['Hotel', '=2 * 90 EUR']), tableColor: 'clear', tableBorder: 'none', tableWidth: 'wide' }
	const text = `${row.text}\n`
	assert.deepEqual(copiedLineTableClipboard(row, text)?.rows, [{ offset: 0, color: 'clear', border: 'none', width: 'wide' }])
	assert.equal(copiedLineTableClipboard(null, text), null)
	assert.equal(copiedLineTableClipboard(row, text + '\n'), null)
	assert.equal(copiedLineTableClipboard(row, text.replace('90', '99')), null)
	assert.equal(copiedLineTableClipboard({ text: 'ordinary text' }, 'ordinary text\n'), null)
	assert.equal(copiedLineTableClipboard({ ...row, tableWidth: 'invalid' }, text), null)
})

function persistentEditor(doc) {
	const area = doc.containers[0]
	const ids = lineIdentityExtension(area.lineIds), colors = tableColorsExtension(area.tableColors, ids.field), borders = tableBordersExtension(area.tableBorders, ids.field), widths = tableWidthsExtension(area.tableWidths, ids.field)
	const target = { state: EditorState.create({ doc: area.text, extensions: [ids.extension, colors.extension, borders.extension, widths.extension, history()] }) }
	target.dispatch = tr => { target.state = tr.state }
	target.save = () => {
		setContainerText(area, target.state.doc.toString(), target.state.field(ids.field), {}, {}, {}, {}, target.state.field(colors.field), target.state.field(borders.field), target.state.field(widths.field))
		return parseDocument(serializeDocument(doc))
	}
	target.paste = payload => {
		payload = prepareTableClipboard(payload, doc.id)
		const edit = inlinePasteChange(target.state.doc, { from: target.state.doc.length, to: target.state.doc.length, empty: true }, payload)
		target.dispatch(target.state.update({ changes: edit.changes, effects: [pastedTableIdentityEffect(target.state.doc, target.state.field(ids.field), edit, payload), ...pastedTableEffects(edit.position, payload)], annotations: isolateHistory.of('full'), userEvent: 'input.paste' }))
	}
	return target
}

test('complete table copies retain formulas, fills, borders and widths through save, reload and independent edits', () => {
	const original = tablePersistenceFixture(), sourceArea = original.containers[0], sourceDoc = EditorState.create({ doc: sourceArea.text }).doc
	const payload = readTableClipboard(JSON.stringify(tableClipboard(sourceDoc, sourceArea.lineIds, sourceArea.tableColors, sourceArea.tableBorders, sourceArea.tableWidths, 0, sourceDoc.length)), sourceArea.text)
	for (const sameSheet of [true, false]) {
		const target = persistentEditor(sameSheet ? parseDocument(serializeDocument(original)) : createDocument())
		target.paste(payload)
		let saved = target.save(), area = saved.containers[0]
		const offset = sameSheet ? sourceDoc.lines - 1 : 0
		for (let i = 0; i < 4; i++) {
			const id = area.lineIds[offset + i], sourceId = sourceArea.lineIds[i]
			assert.notEqual(id, sourceId)
			for (const key of ['tableColors', 'tableBorders', 'tableWidths']) assert.equal(area[key][id], sourceArea[key][sourceId])
			assert.equal(area.text.split('\n')[offset + i], sourceArea.text.split('\n')[i])
		}
		assert.equal(calculate(saved.containers, saved.settings)[0].rows[offset + 3].table.cells[1].result, '195,00 €')
		const persisted = serializeDocument(saved)
		assert.equal(undo(target), true)
		assert.equal(target.save().containers[0].text, sameSheet ? sourceArea.text : '')
		assert.equal(redo(target), true)
		assert.equal(serializeDocument(target.save()), persisted)
		// Re-create the editor from disk, then edit the copied formula only.
		const reloaded = persistentEditor(parseDocument(persisted)), line = reloaded.state.doc.line(offset + 2)
		reloaded.dispatch(reloaded.state.update({ changes: { from: line.from, to: line.to, insert: line.text.replace('=2 * 90 EUR', '=3 * 90 EUR') }, userEvent: 'input.type' }))
		saved = reloaded.save()
		const results = calculate(saved.containers, saved.settings)[0].rows
		assert.equal(results[offset + 3].table.cells[1].result, '285,00 €')
		if (sameSheet) assert.equal(results[3].table.cells[1].result, '195,00 €')
		assert.deepEqual(saved.containers[0].tableColors, area.tableColors)
		assert.deepEqual(saved.containers[0].tableBorders, area.tableBorders)
		assert.deepEqual(saved.containers[0].tableWidths, area.tableWidths)
	}
})

test('a row-menu copy pasted by shortcut survives save and reload with its original formula and appearance', () => {
	const doc = tablePersistenceFixture(), area = doc.containers[0], id = area.lineIds[1]
	const row = { text: area.text.split('\n')[1], tableColor: area.tableColors[id], tableBorder: area.tableBorders[id], tableWidth: area.tableWidths[id] }
	const target = persistentEditor(createDocument())
	target.paste(copiedLineTableClipboard(row, `${row.text}\n`))
	const saved = target.save(), pasted = saved.containers[0], newId = pasted.lineIds[0]
	assert.equal(pasted.text, `${row.text}\n`)
	assert.equal(pasted.tableColors[newId], 'blue')
	assert.equal(pasted.tableBorders[newId], 'green')
	assert.equal(pasted.tableWidths[newId], 'wide')
	assert.equal(calculate(saved.containers, saved.settings)[0].rows[0].table.cells[1].result, '180,00 €')
})

test('cross-sheet paste uses target variables and rebinds internal cells and footer references after reload', () => {
	const source = createDocument(), area = source.containers[0]
	setContainerText(area, ['preis = 10', tableSource('header', ['Position', 'Wert']), tableSource('row', ['A', '=preis * 2']), tableSource('row', ['B', '=@{cell-a_c2} + 1']), 'tabellensumme()', '@{footer_c2} * 2', ''].join('\n'), ['price', 'head', 'cell-a', 'cell-b', 'footer', 'result', 'blank'])
	const doc = EditorState.create({ doc: area.text }).doc
	const payload = readTableClipboard(JSON.stringify(tableClipboard(doc, area.lineIds, {}, {}, {}, doc.line(2).from, doc.length, false, source.id)), doc.sliceString(doc.line(2).from))
	for (const variable of ['preis = 20', '']) {
		const targetDoc = createDocument()
		setContainerText(targetDoc.containers[0], variable + '\n')
		const target = persistentEditor(targetDoc), before = serializeDocument(target.save())
		target.paste(payload)
		const saved = target.save(), pasted = saved.containers[0], rows = calculate(saved.containers, saved.settings)[0].rows
		assert.ok(pasted.text.includes(`@{${pasted.lineIds[2]}_c2} + 1`))
		assert.ok(pasted.text.includes(`@{${pasted.lineIds[4]}_c2} * 2`))
		assert.ok(pasted.text.includes('=preis * 2'))
		assert.ok(!pasted.text.includes('preis = 10'))
		if (variable) {
			assert.equal(rows[2].table.cells[1].result, '40')
			assert.equal(rows[3].table.cells[1].result, '41')
			assert.equal(rows[4].table.cells[1].result, '81')
			assert.equal(rows[5].result, '162')
		} else assert.match(rows[2].table.cells[1].error, /nicht definiert/)
		const after = serializeDocument(saved)
		assert.equal(undo(target), true); assert.equal(serializeDocument(target.save()), before)
		assert.equal(redo(target), true); assert.equal(serializeDocument(target.save()), after)
		assert.equal(serializeDocument(persistentEditor(parseDocument(after)).save()), after)
	}
})

test('external references cannot accidentally bind to reused IDs in another sheet; labels stay literal', () => {
	const text = [tableSource('header', ['@{outside}', 'Wert']), tableSource('row', ['@{outside}', '=@{outside} + 1', '="@{outside}"']) + ' // @{outside}'].join('\n')
	const doc = EditorState.create({ doc: text }).doc
	const payload = tableClipboard(doc, ['head', 'row'], {}, {}, {}, 0, text.length, false, 'source-sheet')
	const same = prepareTableClipboard(payload, 'source-sheet')
	assert.equal(same.text, text)
	const other = prepareTableClipboard(payload, 'target-sheet')
	assert.equal(other.missingReferences, 1)
	assert.ok(other.text.startsWith(tableSource('header', ['@{outside}', 'Wert'])))
	assert.deepEqual(readTableSource(other.text.split('\n')[1]).cells.filter((_, index) => index !== 1), ['@{outside}', '="@{outside}"'])
	assert.ok(other.text.endsWith('// @{outside}'))
	const targetDoc = createDocument()
	setContainerText(targetDoc.containers[0], '999\n', ['outside', 'blank'])
	const target = persistentEditor(targetDoc)
	target.paste(payload)
	const saved = target.save()
	assert.match(calculate(saved.containers, saved.settings)[0].rows[2].table.cells[1].error, /gelöscht oder fehlt/)
})

test('ordinary source rows copied with a table also receive new reference identities', () => {
	const text = ['7', tableSource('header', ['Posten', 'Wert']), tableSource('row', ['Ergebnis', '=@{ordinary} + 1']), ''].join('\n')
	const doc = EditorState.create({ doc: text }).doc
	const payload = readTableClipboard(JSON.stringify(tableClipboard(doc, ['ordinary', 'head', 'row', 'blank'], {}, {}, {}, 0, text.length, false, 'file-1:same-document')), text)
	const target = persistentEditor(createDocument())
	target.paste(payload)
	const saved = target.save(), area = saved.containers[0]
	assert.ok(area.text.includes(`@{${area.lineIds[0]}} + 1`))
	assert.notEqual(area.lineIds[0], 'ordinary')
	assert.equal(calculate(saved.containers, saved.settings)[0].rows[2].table.cells[1].result, '8')
	const rowOnly = copiedLineTableClipboard({ text: text.split('\n')[2], id: 'row', sheetId: 'file-1:same-document' }, text.split('\n')[2] + '\n')
	assert.equal(prepareTableClipboard(rowOnly, 'file-2:same-document').missingReferences, 1)
})
