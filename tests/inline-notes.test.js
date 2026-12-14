import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, moveLineDown, redo, undo } from '@codemirror/commands'
import { DOCUMENT_VERSION, ENGINE_VERSION, createDocument, setContainerText, serializeDocument, parseDocument, cloneDocument, validateDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { changeInlineNote, inlineNotesExtension, pasteInlineNotes } from '../src/services/inline-notes.js'
import { freshInlineRanges, inlineClipboard, inlineNoteColorStyle, inlinePasteChange, mapInlineEdits, readInlineClipboard } from '../src/services/inline-annotations.js'
import { planRowMove } from '../src/services/row-moves.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { lineInsertionChange } from '../src/services/line-clipboard.js'

const note = (from = 0, to = 2, id = 'label') => ({ id, from, to, title: 'Stunden', description: 'Laut Angebot vom 12. September' })
function editor(text = '50+70*60\n20\n', initial = { one: [note()] }) {
	const identities = lineIdentityExtension(['one', 'two', 'input']), notes = inlineNotesExtension(initial, identities.field)
	const target = { state: EditorState.create({ doc: text, extensions: [identities.extension, notes.extension, history()] }) }
	target.dispatch = tr => { target.state = tr.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.notes = () => target.state.field(notes.field)
	target.ids = () => target.state.field(identities.field)
	return target
}
function sheet(text = '50+70*60') {
	const document = createDocument()
	setContainerText(document.containers[0], text, text.split('\n').map((_, i) => `row${i}`))
	document.containers[0].inlineNotes = { row0: [note()] }
	return document
}
test('inline title and description edits have independent undo/redo without changing calculations or IDs', () => {
	const target = editor()
	target.apply({ effects: changeInlineNote.of({ lineId: 'one', note: { ...note(), title: 'Arbeitszeit' } }), annotations: isolateHistory.of('full') })
	assert.equal(target.state.doc.toString(), '50+70*60\n20\n')
	assert.deepEqual(target.ids(), ['one', 'two', 'input'])
	assert.equal(target.notes().one[0].title, 'Arbeitszeit')
	assert.equal(undo(target), true); assert.equal(target.notes().one[0].title, 'Stunden')
	assert.equal(redo(target), true); assert.equal(target.notes().one[0].title, 'Arbeitszeit')
	target.apply({ effects: changeInlineNote.of({ lineId: 'one', remove: 'label' }), annotations: isolateHistory.of('full') })
	assert.deepEqual(target.notes(), {})
	undo(target); assert.equal(target.notes().one[0].title, 'Arbeitszeit')
})
test('annotation colors survive saving, duplication, clipboard and undo independently of source text', () => {
	const colored = { ...note(), color: 'blue' }, target = editor(undefined, { one: [colored] })
	target.apply({ effects: changeInlineNote.of({ lineId: 'one', note: { ...colored, color: 'green' } }), annotations: isolateHistory.of('full') })
	assert.equal(target.notes().one[0].color, 'green')
	undo(target); assert.equal(target.notes().one[0].color, 'blue')
	redo(target); assert.equal(target.notes().one[0].color, 'green')
	assert.equal(target.state.doc.toString(), '50+70*60\n20\n')
	const document = sheet(); document.containers[0].inlineNotes.row0 = [colored]
	assert.equal(parseDocument(serializeDocument(document)).containers[0].inlineNotes.row0[0].color, 'blue')
	const copied = cloneDocument(document).containers[0]
	assert.equal(copied.inlineNotes[copied.lineIds[0]][0].color, 'blue')
	const payload = inlineClipboard(target.state.doc, target.ids(), target.notes(), 0, 2)
	assert.equal(readInlineClipboard(JSON.stringify(payload), '50').ranges[0].color, 'green')
	const invalid = { ...payload, ranges: [{ ...colored, color: 'red; background: url(https://example.invalid)' }] }
	assert.equal(readInlineClipboard(JSON.stringify(invalid), '50'), null)
	assert.equal(inlineNoteColorStyle(invalid.ranges[0].color), inlineNoteColorStyle())
})
test('replacing an annotated value keeps the label while boundary typing stays outside', () => {
	const target = editor()
	target.apply({ changes: { from: 0, to: 2, insert: '125' }, userEvent: 'input.type', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.notes().one[0], note(0, 3))
	undo(target); assert.deepEqual(target.notes().one[0], note())
	target.apply({ changes: { from: 0, insert: '(' } }); assert.deepEqual(target.notes().one[0], note(1, 3))
	target.apply({ changes: { from: 3, insert: ')' } }); assert.deepEqual(target.notes().one[0], note(1, 3))
	target.apply({ changes: { from: 2, insert: '0' } }); assert.deepEqual(target.notes().one[0], note(1, 4))
})
test('deletions, line splits and joins map or remove labels, with complete restoration on undo', () => {
	const target = editor()
	target.apply({ changes: { from: 0, to: 2 }, annotations: isolateHistory.of('full') }); assert.deepEqual(target.notes(), {})
	undo(target); assert.deepEqual(target.notes().one, [note()])
	target.apply({ changes: { from: 1, insert: '\n' }, annotations: isolateHistory.of('full') }); assert.deepEqual(target.notes(), {})
	undo(target); assert.deepEqual(target.notes().one, [note()])
	const joined = editor('A\n50\n', { two: [note()] })
	joined.apply({ changes: { from: 1, to: 2 } }); assert.deepEqual(joined.notes().one, [note(1, 3)])
})
test('Alt row moves keep range offsets with the source identity', () => {
	const target = editor()
	assert.equal(moveLineDown(target), true)
	assert.deepEqual(target.ids(), ['two', 'one', 'input'])
	assert.deepEqual(target.notes().one, [note()])
	assert.equal(target.state.doc.line(2).text, '50+70*60')
	undo(target); assert.deepEqual(target.ids(), ['one', 'two', 'input']); assert.deepEqual(target.notes().one, [note()])
})
test('row clipboard pastes attach fresh labels to fresh rows and undo source and metadata together', () => {
	const target = editor(), edit = lineInsertionChange(target.state.doc, 2, '50+70*60', 'below')
	target.apply({ changes: edit.changes, effects: pasteInlineNotes.of({ position: edit.anchor - '50+70*60'.length, ranges: freshInlineRanges(target.notes().one) }), annotations: isolateHistory.of('full') })
	const id = target.ids()[2]
	assert.notEqual(id, 'one'); assert.notEqual(target.notes()[id][0].id, 'label')
	assert.equal(target.notes()[id][0].title, 'Stunden')
	undo(target); assert.deepEqual(target.notes(), { one: [note()] }); assert.equal(target.state.doc.toString(), '50+70*60\n20\n')
})
test('text clipboard carries fully selected labels, validates untrusted input and handles Unicode offsets', () => {
	const target = editor('😀50+70\n', { one: [note(2, 4)] })
	const payload = inlineClipboard(target.state.doc, target.ids(), target.notes(), 2, 7)
	assert.equal(payload.text, '50+70'); assert.deepEqual(payload.ranges, [note()])
	assert.equal(inlineClipboard(target.state.doc, target.ids(), target.notes(), 3, 7), null)
	const read = readInlineClipboard(JSON.stringify(payload), payload.text)
	assert.notEqual(read.ranges[0].id, payload.ranges[0].id)
	assert.equal(readInlineClipboard(JSON.stringify(payload), 'different text'), null)
	assert.equal(readInlineClipboard('{', '50'), null)
	assert.equal(readInlineClipboard(JSON.stringify({ ...payload, ranges: [note(0, 99)] }), payload.text), null)
	target.apply({ changes: { from: 2, insert: '10' }, effects: pasteInlineNotes.of({ position: 2, ranges: read.ranges }) })
	assert.equal(target.notes().one.length, 2)
})
test('pasting annotated text into an annotated value replaces the old label', () => {
	const target = editor()
	target.apply({ changes: { from: 0, to: 2, insert: '70' }, effects: pasteInlineNotes.of({ position: 0, ranges: [{ ...note(0, 2, 'new'), title: 'Tage' }] }) })
	assert.equal(target.notes().one[0].title, 'Tage'); assert.equal(target.notes().one.length, 1)
})
test('annotated paste at the final input row preserves atomic undo and redo without a normalization loop', () => {
	const target = editor()
	target.apply({ selection: { anchor: target.state.doc.length } })
	const payload = { text: '50', ranges: freshInlineRanges([note()]), linewise: false }
	const edit = inlinePasteChange(target.state.doc, target.state.selection.main, payload)
	target.apply({ changes: edit.changes, selection: edit.selection, effects: pasteInlineNotes.of({ position: edit.position, ranges: payload.ranges }), annotations: isolateHistory.of('full') })
	assert.equal(target.state.doc.toString(), '50+70*60\n20\n50\n')
	assert.equal(Object.keys(target.notes()).length, 2)
	assert.equal(undo(target), true); assert.equal(target.state.doc.toString(), '50+70*60\n20\n'); assert.deepEqual(target.notes(), { one: [note()] })
	assert.equal(redo(target), true); assert.equal(target.state.doc.toString(), '50+70*60\n20\n50\n'); assert.equal(Object.keys(target.notes()).length, 2)
})
test('file round trips, recovery snapshots and version 4 migration leave source calculations unchanged', () => {
	const document = sheet(), saved = parseDocument(serializeDocument(document))
	assert.equal(saved.version, DOCUMENT_VERSION); assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.deepEqual(saved.containers[0].inlineNotes, document.containers[0].inlineNotes)
	assert.equal(calculate(saved.containers)[0].totalText, '4.250')
	const legacy = sheet(); legacy.version = 4; delete legacy.containers[0].inlineNotes
	assert.deepEqual(parseDocument(JSON.stringify(legacy)).containers[0].inlineNotes, {})
	assert.equal(legacy.version, 4)
})
test('invalid metadata cannot describe foreign rows, overlap, cross lines or exceed input limits', () => {
	for (const bad of [null, [], { unknown: [note()] }, { row0: [note(0, 99)] }, { row0: [note(), note(1, 4, 'second')] },
		{ row0: [{ ...note(), title: ' ' }] }, { row0: [{ ...note(), title: 'x'.repeat(121) }] }, { row0: [{ ...note(), description: 'x'.repeat(10001) }] }, { row0: [{ ...note(), title: 'Two\nlines' }] },
		{ row0: [{ ...note(), color: '#ffffff' }] }, { row0: [{ ...note(), color: null }] }]) {
		const document = sheet(); document.containers[0].inlineNotes = bad
		assert.throws(() => validateDocument(document), /Anmerkungen/)
	}
})
test('duplicated source reference tokens remap their labels and subsequent offsets', () => {
	const document = sheet('10\n@{row0}+50')
	document.containers[0].inlineNotes.row1 = [note(0, 7, 'reference'), note(8, 10, 'number')]
	const copy = cloneDocument(document), area = copy.containers[0]
	const ranges = area.inlineNotes[area.lineIds[1]], text = area.text.split('\n')[1]
	assert.equal(text.slice(ranges[0].from, ranges[0].to), `@{${area.lineIds[0]}}`)
	assert.equal(text.slice(ranges[1].from, ranges[1].to), '50')
	assert.equal(calculate(copy.containers)[0].rows[1].result, '60')
})
test('cross-area moves preserve labels when variable qualification changes source length', () => {
	const document = sheet('preis = 50\npreis*70')
	document.containers[0].inlineNotes = { row1: [note(0, 5), note(6, 8, 'days')] }
	document.containers.push({ id: 'target', alias: 'c2', title: '', text: '', lineIds: ['empty'] })
	document.layout = presetLayout(document.containers.map(area => area.id))
	const before = captureStructure(document)
	const plan = planRowMove(document, { sourceId: document.containers[0].id, targetId: 'target', rowIds: ['row1'], beforeLine: 1 })
	assert.equal(plan.containers[1].text, 'c1.preis*70')
	assert.deepEqual(plan.containers[1].inlineNotes.row1, [note(0, 8), note(9, 11, 'days')])
	assert.equal(calculate(plan.containers)[1].rows[0].result, '3.500')
	document.containers[0].inlineNotes.row1[0].title = 'Changed'
	assert.notEqual(structureFingerprint(document), structureFingerprint(before))
	assert.equal(before.containers[0].inlineNotes.row1[0].title, 'Stunden')
})
test('preserving deleted reference values maps the labels onto fixed literals', () => {
	const document = sheet('10\n@{row0}+50')
	document.containers[0].inlineNotes = { row1: [note(0, 7, 'reference'), note(8, 10, 'number')] }
	const plan = planReferenceDeletion(document, { containerId: document.containers[0].id, text: '@{row0}+50', lineIds: ['row1'] })
	assert.equal(plan.containers[0].text, '(10)+50')
	assert.deepEqual(plan.containers[0].inlineNotes.row1, [note(0, 4, 'reference'), note(5, 7, 'number')])
	assert.deepEqual(mapInlineEdits([note(2, 4)], 'x+50', [{ from: 0, to: 1, insert: 'name' }]), [note(5, 7)])
})
