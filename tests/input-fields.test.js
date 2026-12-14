import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorSelection, EditorState } from '@codemirror/state'
import { deleteCharBackward, deleteCharForward, history, isolateHistory, undo, redo } from '@codemirror/commands'
import { DOCUMENT_VERSION, ENGINE_VERSION, createDocument, setContainerText, parseDocument, serializeDocument, cloneDocument, validateDocument } from '../src/document.js'
import { calculate, numericInputError, numericInputValue, expressionVariableReferences } from '../src/engine.js'
import { inputFieldTitle, inputFieldToken, freshInlineContent, inlineClipboard, readInlineClipboard } from '../src/services/inline-annotations.js'
import { inlineNotesExtension, changeInlineNote, restoreInlineNotes } from '../src/services/inline-notes.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { clearedFormContents, formFieldState, fillingTransactionAllowed, inlineDefinitionEdit, inputLiteral, touchesInputDefinition } from '../src/services/input-fields.js'
import { tableSource } from '../src/services/table-rows.js'
import { planRowMove } from '../src/services/row-moves.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'
import { createMoveHistory } from '../src/services/row-moves.js'

const field = (value = '50', id = 'hours', from = 0) => ({ id, type: 'input', from, to: from + inputFieldToken(id).length, title: 'Stunden', description: 'Laut Angebot', color: 'blue', value })
function sheet(value = '50', suffix = '*70') {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, `${inputFieldToken('hours')}${suffix}\n@{row0}+5`, ['row0', 'row1'], {}, { row0: [field(value)] })
	return doc
}
function editor() {
	const ids = lineIdentityExtension(['row0', 'row1', 'empty']), inline = inlineNotesExtension({ row0: [field()] }, ids.field)
	const target = { state: EditorState.create({ doc: '?{hours}*70\n@{row0}+5\n', extensions: [ids.extension, inline.extension, history()] }) }
	target.dispatch = tr => { target.state = tr.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.notes = () => target.state.field(inline.field)
	return { target, inline, ids }
}

function selectionEditor(locked = false) {
	const ids = lineIdentityExtension(['first', 'hoursRow', 'third', 'otherRow', 'empty'])
	const inline = inlineNotesExtension({ hoursRow: [field()], otherRow: [field('12', 'other')] }, ids.field)
	const target = { state: EditorState.create({ doc: '10\n?{hours}*70\n20\n?{other}+1\n', extensions: [ids.extension, inline.extension, history(),
		EditorState.readOnly.of(locked), EditorState.transactionFilter.of(transaction => locked && !fillingTransactionAllowed(transaction, inline.field)
			|| touchesInputDefinition(transaction, inline.field, ids.field) ? [] : transaction)] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.notes = () => target.state.field(inline.field)
	return { target, inline, ids }
}

test('numeric fields and dependent row references update without changing formula source', () => {
	const doc = sheet(), source = doc.containers[0].text
	assert.equal(calculate(doc.containers)[0].rows[0].result, '3.500')
	doc.containers[0].inlineNotes.row0[0].value = '12,5'
	const result = calculate(doc.containers)[0]
	assert.equal(result.rows[0].result, '875'); assert.equal(result.rows[1].result, '880')
	assert.equal(doc.containers[0].text, source)
	assert.deepEqual(expressionVariableReferences('?{hours}*preis'), [{ name: 'preis', from: 9, to: 14 }])
})
test('a field label binds its entered value before or after its row and across areas', () => {
	const doc = createDocument(), area = doc.containers[0]
	const price = { ...field('8', 'price'), title: 'preis' }
	setContainerText(area, 'preis * 2\n?{price} + preis', ['use', 'input'], {}, { input: [price] })
	const other = { id: 'other', alias: 'c2', text: ['c1.preis + 1', tableSource('row', ['=c1.preis', 'c1.preis'])].join('\n') }
	for (const [input, doubled, incremented] of [['8', '16', '9'], ['0', '0', '1'], ['2,5', '5', '3,5']]) {
		area.inlineNotes.input[0].value = input
		const [local, remote] = calculate([area, other])
		assert.deepEqual(local.rows.map(row => row.result), [doubled, doubled])
		assert.equal(remote.rows[0].result, incremented)
		assert.equal(remote.rows[1].table.cells[0].result, input)
		assert.equal(remote.rows[1].table.cells[1].result, 'c1.preis')
		assert.equal(local.symbols.find(symbol => symbol.name === 'preis').value, input)
		assert.equal(local.rows[0].variableReferences[0].id, 'input')
	}
	area.inlineNotes.input[0].value = ''
	const [empty] = calculate([area])
	assert.match(empty.rows[0].error, /Eingabe fehlt: preis/)
	assert.deepEqual([...empty.rows[1].namedInputIds], ['price'])
})

test('duplicate field labels are ambiguous and explicit assignments keep precedence', () => {
	const doc = createDocument(), area = doc.containers[0]
	const fields = [{ ...field('8', 'a'), title: 'preis' }, { ...field('3', 'b', 7), title: 'Preis' }]
	setContainerText(area, '?{a} + ?{b}\npreis * 2', ['input', 'use'], {}, { input: fields })
	const [ambiguous] = calculate([area])
	assert.equal(ambiguous.rows[0].result, '11')
	assert.match(ambiguous.rows[1].error, /mehrfach|mehr als einmal/i)
	assert.deepEqual(ambiguous.symbols, [])
	assert.equal(ambiguous.rows[0].namedInputIds, undefined)
	area.text += '\nPREIS = 4'
	area.inlineNotes.input[1].title = 'Preis pro Stück'
	const [shadowed] = calculate([area])
	assert.equal(shadowed.rows[1].result, '8')
	assert.equal(shadowed.rows[0].namedInputIds, undefined)
	area.text = '?{a} + ?{b}\npreis * 2'
	assert.equal(calculate([area])[0].rows[1].result, '16')
})
test('empty and invalid fields block rows, references and sums; zero remains a valid input', () => {
	for (const input of ['', ' ', '1.5', '1+2', 'Infinity', '@{row1}', 'sqrt(4)']) {
		const result = calculate(sheet(input).containers)[0]
		assert.ok(result.rows[0].error); assert.ok(result.rows[1].error); assert.ok(result.error)
		assert.equal(result.totalText, '—')
	}
	assert.match(calculate(sheet('').containers)[0].rows[0].error, /Eingabe fehlt: Stunden/)
	const result = calculate(sheet('0').containers)[0]
	assert.equal(result.rows[0].result, '0'); assert.equal(result.rows[1].result, '5'); assert.equal(result.error, null)
})
test('field input uses exact signed decimal values and locale rules, preserving operator precedence on removal', () => {
	assert.equal(numericInputValue('-1.234,50').n.toString(), '-1234.5')
	assert.equal(numericInputValue('+1,234.50', { numberFormat: 'en-US' }).n.toString(), '1234.5')
	assert.equal(numericInputValue('1e-9').n.toString(), '1e-9')
	assert.ok(numericInputError('1,5', { numberFormat: 'en-US' }))
	assert.equal(calculate(sheet('-5', '^2').containers)[0].rows[0].result, '25')
	assert.equal(inputLiteral(field('-5')), '(-5)')
	assert.equal(inputLiteral(field('')), '')
})
test('form definitions survive file/draft round trips, duplication and migration from version 5', () => {
	const doc = sheet(''), saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.version, DOCUMENT_VERSION); assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.deepEqual(saved.containers[0].inlineNotes, doc.containers[0].inlineNotes)
	const copy = cloneDocument(doc)
	assert.notEqual(copy.containers[0].lineIds[0], 'row0')
	assert.equal(copy.containers[0].inlineNotes[copy.containers[0].lineIds[0]][0].value, '')
	assert.match(calculate(copy.containers)[0].rows[1].error, /Eingabe fehlt/)
	const legacy = createDocument(); legacy.version = 5; legacy.engineVersion = 3
	setContainerText(legacy.containers[0], '50+70', ['row0'])
	legacy.containers[0].inlineNotes = { row0: [{ id: 'label', from: 0, to: 2, title: 'Zeit', description: '' }] }
	const migrated = parseDocument(JSON.stringify(legacy))
	assert.deepEqual(migrated.containers, legacy.containers); assert.equal(calculate(migrated.containers)[0].totalText, '120')
})
test('untitled fields retain source, editable metadata, values and clipboard copies through persistence', () => {
	for (const title of ['', '   ', '\u00a0']) {
		assert.equal(inputFieldTitle(title), '\u00a0')
		const doc = sheet('12,5')
		doc.containers[0].inlineNotes.row0[0].title = title
		const saved = parseDocument(serializeDocument(doc))
		assert.equal(saved.containers[0].inlineNotes.row0[0].title, title)
		assert.equal(calculate(saved.containers)[0].rows[0].result, '875')
		const copied = freshInlineContent(saved.containers[0].text.split('\n')[0], saved.containers[0].inlineNotes.row0)
		assert.equal(copied.ranges[0].title, title)
		assert.equal(copied.ranges[0].value, '12,5')
		assert.notEqual(copied.ranges[0].id, 'hours')
		saved.containers[0].inlineNotes.row0[0].value = ''
		assert.equal(calculate(saved.containers)[0].rows[0].error, 'Eingabe fehlt')
	}
})
test('imported fields require a matching token, bounded value, unique ID and valid type', () => {
	for (const change of [{ value: null }, { value: 'a'.repeat(121) }, { value: '1\n2' }, { id: 'different' }, { type: 'expression' }]) {
		const doc = sheet(); Object.assign(doc.containers[0].inlineNotes.row0[0], change)
		assert.throws(() => validateDocument(doc), /Anmerkungen/)
	}
	const doc = sheet(); doc.containers[0].inlineNotes = {}
	assert.match(calculate(doc.containers)[0].rows[0].error, /Eingabefeld fehlt/)
})
test('clearing and refilling values has metadata undo/redo without deleting the field', () => {
	const { target } = editor(), source = target.state.doc.toString()
	target.apply({ effects: changeInlineNote.of({ lineId: 'row0', note: field('') }), annotations: isolateHistory.of('full') })
	assert.equal(target.notes().row0[0].value, ''); assert.equal(target.state.doc.toString(), source)
	undo(target); assert.equal(target.notes().row0[0].value, '50')
	redo(target); assert.equal(target.notes().row0[0].value, '')
})
test('annotation conversion creates an atomic token and preserves neighboring annotations through removal and undo', () => {
	const { target } = editor()
	const label = { id: 'other', from: 9, to: 11, title: 'Preis', description: '' }
	target.apply({ effects: changeInlineNote.of({ lineId: 'row0', note: label }) })
	target.apply({ changes: { from: 0, to: 8, insert: '(50)' }, effects: changeInlineNote.of({ lineId: 'row0', remove: 'hours' }), annotations: isolateHistory.of('full') })
	assert.equal(target.notes().row0.length, 1); assert.equal(target.notes().row0[0].id, 'other'); assert.equal(target.notes().row0[0].from, 5)
	undo(target); assert.equal(target.notes().row0[0].id, 'hours')
	const original = { id: 'new', from: 0, to: 2, title: 'Zeit', description: '' }
	const edit = inlineDefinitionEdit('50*70', original, { ...original, type: 'input', value: '' })
	assert.equal(edit.changes.insert, '?{new}'); assert.equal(edit.note.value, ''); assert.equal(edit.note.to, 6)
	assert.throws(() => inlineDefinitionEdit('?{hours}', field(''), { ...field(''), type: 'note' }), /gültige Zahl/)
})
test('row and rich text clipboard copies remap field tokens and all following annotation offsets together', () => {
	const text = '?{hours}*70', ranges = [field(), { id: 'other', from: 9, to: 11, title: 'Preis', description: '' }]
	const fresh = freshInlineContent(text, ranges)
	assert.notEqual(fresh.ranges[0].id, 'hours')
	assert.equal(fresh.text.slice(fresh.ranges[0].from, fresh.ranges[0].to), inputFieldToken(fresh.ranges[0].id))
	assert.equal(fresh.text.slice(fresh.ranges[1].from, fresh.ranges[1].to), '70')
	const { target, ids } = editor()
	const payload = inlineClipboard(target.state.doc, target.state.field(ids.field), target.notes(), 0, 11)
	const pasted = readInlineClipboard(JSON.stringify(payload), payload.text)
	assert.equal(pasted.ranges[0].value, '50'); assert.equal(pasted.text.slice(0, pasted.ranges[0].to), inputFieldToken(pasted.ranges[0].id))
	assert.equal(readInlineClipboard(JSON.stringify({ ...payload, ranges: [{ ...field(), id: 'forged' }] }), payload.text), null)
})
test('filling accepts only values, rejects formula/definition/history changes, and protects atomic tokens while editing', () => {
	const { target, inline, ids } = editor()
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: changeInlineNote.of({ lineId: 'row0', note: field('0') }) }), inline.field), true)
	assert.equal(fillingTransactionAllowed(target.state.update({ changes: { from: 9, to: 11, insert: '90' } }), inline.field), false)
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: changeInlineNote.of({ lineId: 'row0', note: { ...field(), title: 'Andere Definition' } }) }), inline.field), false)
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: restoreInlineNotes.of({ row0: [field('')] }) }), inline.field), true)
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: restoreInlineNotes.of({}) }), inline.field), false)
	assert.equal(touchesInputDefinition(target.state.update({ changes: { from: 0, to: 8 } }), inline.field, ids.field), true)
	assert.equal(touchesInputDefinition(target.state.update({ changes: { from: 0, to: 12 }, userEvent: 'delete.line' }), inline.field, ids.field), false)
})

test('Backspace and Delete remove selected rows containing fields and restore all field metadata through undo/redo', () => {
	for (const command of [deleteCharBackward, deleteCharForward]) for (const reversed of [false, true]) {
		const { target, ids } = selectionEditor(), source = target.state.doc.toString(), notes = structuredClone(target.notes())
		const originalIds = [...target.state.field(ids.field)], end = target.state.doc.line(3).to
		target.apply({ selection: EditorSelection.range(reversed ? end : 0, reversed ? 0 : end) })
		assert.equal(command(target), true)
		assert.equal(target.state.doc.toString(), '\n?{other}+1\n')
		assert.deepEqual(target.notes(), { otherRow: [field('12', 'other')] })
		const saved = createDocument()
		setContainerText(saved.containers[0], target.state.doc.toString(), target.state.field(ids.field), {}, target.notes())
		assert.deepEqual(parseDocument(serializeDocument(saved)).containers[0].inlineNotes, target.notes())
		assert.equal(undo(target), true)
		assert.equal(target.state.doc.toString(), source)
		assert.deepEqual(target.notes(), notes)
		assert.deepEqual(target.state.field(ids.field), originalIds)
		assert.equal(redo(target), true)
		assert.equal(target.state.doc.toString(), '\n?{other}+1\n')
		assert.deepEqual(target.notes(), { otherRow: [field('12', 'other')] })
	}
})

test('selected complete fields can be deleted or cut without allowing partial tokens, cursor deletion or typed replacement', () => {
	for (const userEvent of ['delete.selection', 'delete.backward', 'delete.forward', 'delete.cut']) {
		const { target } = selectionEditor(), line = target.state.doc.line(2)
		target.apply({ selection: EditorSelection.range(line.from, line.from + 8) })
		target.apply({ changes: { from: line.from, to: line.from + 8 }, userEvent })
		assert.equal(target.state.doc.line(2).text, '*70')
		assert.deepEqual(target.notes(), { otherRow: [field('12', 'other')] })
	}
	const { target } = selectionEditor(), source = target.state.doc.toString(), line = target.state.doc.line(2)
	target.apply({ selection: EditorSelection.range(line.from + 1, line.from + 7) })
	target.apply({ changes: { from: line.from + 1, to: line.from + 7 }, userEvent: 'delete.selection' })
	assert.equal(target.state.doc.toString(), source)
	target.apply({ selection: EditorSelection.cursor(line.from + 8) })
	deleteCharBackward(target)
	assert.equal(target.state.doc.toString(), source)
	target.apply({ selection: EditorSelection.range(line.from, line.from + 8) })
	target.apply({ changes: { from: line.from, to: line.from + 8, insert: '7' }, userEvent: 'input.type' })
	assert.equal(target.state.doc.toString(), source)
	assert.equal(target.notes().hoursRow[0].value, '50')
})

test('select-all removes every field in an editable sheet but remains blocked in a locked sheet', () => {
	const { target } = selectionEditor(), source = target.state.doc.toString(), notes = structuredClone(target.notes())
	target.apply({ selection: EditorSelection.range(0, target.state.doc.length) })
	deleteCharBackward(target)
	assert.equal(target.state.doc.toString(), '')
	assert.deepEqual(target.notes(), {})
	undo(target)
	assert.equal(target.state.doc.toString(), source)
	assert.deepEqual(target.notes(), notes)
	const locked = selectionEditor(true).target
	locked.apply({ selection: EditorSelection.range(0, locked.state.doc.length) })
	assert.equal(deleteCharBackward(locked), false)
	locked.apply({ changes: { from: 0, to: locked.state.doc.length }, userEvent: 'delete.selection' })
	assert.equal(locked.state.doc.toString(), source)
	assert.deepEqual(locked.notes(), notes)
})
test('moving field rows between areas retains their definitions and dependent references', () => {
	const doc = sheet(), area = doc.containers[0]
	doc.containers.push({ id: 'target', alias: 'c2', title: '', text: '', lineIds: ['empty'], inlineNotes: {} })
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	const moved = planRowMove(doc, { sourceId: area.id, targetId: 'target', rowIds: ['row0'], beforeLine: 1 })
	assert.deepEqual(moved.containers[1].inlineNotes.row0, [field()])
	assert.equal(calculate(moved.containers)[0].rows[0].result, '3.505')
	assert.equal(calculate(moved.containers)[1].rows[0].result, '3.500')
})

test('named field values and multiple fields resolve at their source offsets without double counting sums', () => {
	const doc = createDocument(), area = doc.containers[0]
	setContainerText(area, 'zeit = ?{hours}\nKosten: zeit*?{price}\nsubtotal()\ngesamt = total()', ['a', 'b', 'c', 'd'], {},
		{ a: [field('2,5', 'hours', 7)], b: [field('70', 'price', 13)] })
	assert.equal(validateDocument(doc), doc)
	const result = calculate(doc.containers)[0]
	assert.equal(result.rows[1].result, '175'); assert.equal(result.rows[2].result, '175'); assert.equal(result.totalText, '175')
	assert.equal(result.symbols.find(symbol => symbol.name === 'gesamt').value, '175')
	area.inlineNotes.a[0].value = ''
	assert.ok(calculate(doc.containers)[0].error)
})

test('clearing a form empties all area values and preserves formulas, IDs, definitions, notes, formatting and lock', () => {
	const doc = sheet(), area = doc.containers[0]
	area.lineNotes = { row0: 'Unverändert' }
	area.inlineNotes.row0.push({ id: 'format', type: 'format', from: 0, to: 11, bold: true, background: 'green' })
	area.inlineNotes.row0.push({ id: 'label', from: 9, to: 11, title: 'Preis', description: '' })
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: '?{zero}+?{invalid}', lineIds: ['otherrow'], lineNotes: {}, inlineNotes: { otherrow: [field('0', 'zero'), field('abc', 'invalid', 8)] } })
	doc.settings.formLocked = true
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	assert.deepEqual(formFieldState(doc.containers), { hasFields: true, hasValues: true })
	const original = serializeDocument(doc), contents = clearedFormContents(doc.containers)
	assert.equal(serializeDocument(doc), original)
	for (const [index, next] of contents.entries()) {
		const before = doc.containers[index]
		assert.equal(next.text, before.text)
		assert.deepEqual(next.lineIds, before.lineIds)
		assert.deepEqual(next.lineNotes, before.lineNotes)
		for (const [id, ranges] of Object.entries(next.inlineNotes)) for (const [position, range] of ranges.entries()) {
			assert.deepEqual(range, { ...before.inlineNotes[id][position], ...(range.type === 'input' ? { value: '' } : {}) })
		}
	}
	doc.containers = contents
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.settings.formLocked, true)
	assert.deepEqual(formFieldState(saved.containers), { hasFields: true, hasValues: false })
	assert.ok(calculate(saved.containers)[0].rows[0].error)
	assert.ok(calculate(saved.containers)[0].rows[1].error)
	assert.deepEqual(formFieldState([{ inlineNotes: { a: [{ id: 'note', title: 'Text', value: 'bleibt' }] } }]), { hasFields: false, hasValues: false })
})
test('form reset is one sheet history operation and remains a value-only edit in filling mode', () => {
	const doc = sheet(), before = captureStructure(doc), history = createMoveHistory(10, structureFingerprint)
	doc.containers = clearedFormContents(doc.containers)
	history.record({ kind: 'form', before, after: captureStructure(doc) })
	const undone = history.step('undo', doc)
	assert.equal(undone.kind, 'form')
	doc.containers = undone.before.containers
	assert.equal(doc.containers[0].inlineNotes.row0[0].value, '50')
	const redone = history.step('redo', doc)
	doc.containers = redone.after.containers
	assert.equal(doc.containers[0].inlineNotes.row0[0].value, '')
	const { target, inline } = editor()
	const cleared = clearedFormContents([{ inlineNotes: target.notes(), lineIds: ['row0', 'row1', 'empty'] }])[0].inlineNotes
	const clear = target.state.update({ effects: restoreInlineNotes.of(cleared) })
	assert.equal(fillingTransactionAllowed(clear, inline.field), true)
	target.dispatch(clear)
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: restoreInlineNotes.of({ row0: [field()] }) }), inline.field), true)
})
