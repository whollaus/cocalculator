import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, redo, undo } from '@codemirror/commands'
import { calculate } from '../src/engine.js'
import { DOCUMENT_VERSION, ENGINE_VERSION, cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText, validateDocument } from '../src/document.js'
import { MAX_LINE_NOTE_CHARS, sameNotes, updatedNote } from '../src/services/annotations.js'
import { changeLineNote, lineNotesExtension } from '../src/services/line-notes.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { lineDeletionChange } from '../src/services/line-deletion.js'
import { lineInsertionChange } from '../src/services/line-clipboard.js'
import { planRowMove } from '../src/services/row-moves.js'
import { captureStructure, presetLayout, structureFingerprint } from '../src/services/area-layout.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'

function editor(text = '10\n20\n', initialNotes = {}) {
	const identity = lineIdentityExtension(['one', 'two', 'input'])
	const notes = lineNotesExtension(initialNotes, identity.field)
	const target = { state: EditorState.create({ doc: text, extensions: [identity.extension, notes.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.ids = () => target.state.field(identity.field)
	target.notes = () => target.state.field(notes.field)
	return target
}

test('annotation edits preserve calculation source and IDs and support independent undo/redo', () => {
	const target = editor()
	target.apply({ effects: changeLineNote.of({ id: 'one', text: 'Beleg prüfen\nBeim Kunden nachfragen' }), userEvent: 'input.note', annotations: isolateHistory.of('full') })
	assert.equal(target.state.doc.toString(), '10\n20\n')
	assert.deepEqual(target.ids(), ['one', 'two', 'input'])
	assert.equal(target.notes().one, 'Beleg prüfen\nBeim Kunden nachfragen')
	assert.equal(undo(target), true); assert.deepEqual(target.notes(), {})
	assert.equal(redo(target), true); assert.equal(target.notes().one, 'Beleg prüfen\nBeim Kunden nachfragen')
	target.apply({ effects: changeLineNote.of({ id: 'one', text: '  ' }), userEvent: 'input.note', annotations: isolateHistory.of('full') })
	assert.deepEqual(target.notes(), {})
	assert.equal(undo(target), true); assert.equal(target.notes().one, 'Beleg prüfen\nBeim Kunden nachfragen')
})

test('deleting or clearing a row removes its annotation; undo restores both', () => {
	for (const changes of [lineDeletionChange(editor().state.doc, 1), { from: 0, to: 2, insert: '' }]) {
		const target = editor('10\n20\n', { one: 'First', two: 'Second' })
		target.apply({ changes, userEvent: 'delete.line', annotations: isolateHistory.of('full') })
		assert.equal(target.notes().one, undefined)
		assert.equal(target.notes().two, 'Second')
		assert.equal(undo(target), true)
		assert.equal(target.state.doc.toString(), '10\n20\n')
		assert.deepEqual(target.notes(), { one: 'First', two: 'Second' })
		assert.equal(redo(target), true); assert.equal(target.notes().one, undefined)
	}
})

test('internal row paste attaches copied annotations to a fresh identity and undoes together', () => {
	const target = editor('10\n20\n', { one: 'Original' })
	const edit = lineInsertionChange(target.state.doc, 2, '10', 'below')
	target.apply({ changes: edit.changes, effects: changeLineNote.of({ position: edit.anchor, text: 'Original' }), userEvent: 'input.paste.line', annotations: isolateHistory.of('full') })
	const copiedId = target.ids()[2]
	assert.notEqual(copiedId, 'one')
	assert.deepEqual(target.notes(), { one: 'Original', [copiedId]: 'Original' })
	assert.equal(undo(target), true); assert.deepEqual(target.notes(), { one: 'Original' })
	assert.equal(redo(target), true); assert.deepEqual(target.notes(), { one: 'Original', [copiedId]: 'Original' })
})

test('document annotations round-trip, duplicate with remapped IDs, and never enter calculations', () => {
	const document = createDocument(), area = document.containers[0]
	setContainerText(area, '10\n@{one} * 2', ['one', 'two'], { one: '1000 EUR\n<script>alert(1)</script>', two: '@{one} is plain annotation text' })
	const saved = parseDocument(serializeDocument(document))
	assert.equal(saved.version, DOCUMENT_VERSION); assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.deepEqual(saved.containers[0].lineNotes, area.lineNotes)
	assert.equal(calculate(saved.containers)[0].totalText, '30')
	const copy = cloneDocument(document), copied = copy.containers[0]
	assert.deepEqual(Object.values(copied.lineNotes).sort(), Object.values(area.lineNotes).sort())
	assert.equal(copied.lineNotes[copied.lineIds[1]], '@{one} is plain annotation text')
	assert.equal(copied.lineNotes.one, undefined)
	setContainerText(area, '')
	assert.deepEqual(area.lineNotes, {})
})

test('version 3 migration retains tree layout, source and IDs with empty annotations', () => {
	const legacy = createDocument()
	legacy.version = 3
	setContainerText(legacy.containers[0], '5', ['source'])
	delete legacy.containers[0].lineNotes
	const migrated = parseDocument(JSON.stringify(legacy))
	assert.equal(migrated.version, DOCUMENT_VERSION)
	assert.deepEqual(migrated.layout, legacy.layout)
	assert.equal(migrated.containers[0].text, '5')
	assert.deepEqual(migrated.containers[0].lineIds, ['source'])
	assert.deepEqual(migrated.containers[0].lineNotes, {})
	assert.equal(legacy.version, 3)
})

test('annotation validation rejects foreign rows, non-text content and excessive length', () => {
	for (const bad of [{ other: 'Wrong source' }, [], { source: 4 }, { source: 'x'.repeat(MAX_LINE_NOTE_CHARS + 1) }]) {
		const document = createDocument()
		setContainerText(document.containers[0], '10', ['source'])
		document.containers[0].lineNotes = bad
		assert.throws(() => validateDocument(document), /Zeilenanmerkungen/)
	}
	assert.throws(() => updatedNote({}, 'source', 'x'.repeat(MAX_LINE_NOTE_CHARS + 1)), /10.000/)
	assert.equal(sameNotes({ a: 'One', b: 'Two' }, { b: 'Two', a: 'One' }), true)
})

test('cross-area moves and structural history retain annotations with their row identities', () => {
	const document = createDocument(), source = document.containers[0]
	setContainerText(source, '10\n20', ['one', 'two'], { one: 'First', two: 'Second' })
	document.containers.push({ id: 'target', alias: 'c2', title: '', text: '30', lineIds: ['three'], lineNotes: { three: 'Third' } })
	document.layout = presetLayout(document.containers.map(area => area.id))
	const before = captureStructure(document)
	const plan = planRowMove(document, { sourceId: source.id, targetId: 'target', rowIds: ['one'], beforeLine: 1 })
	assert.deepEqual(plan.issues, [])
	assert.deepEqual(plan.containers[0].lineNotes, { two: 'Second' })
	assert.deepEqual(plan.containers[1].lineNotes, { one: 'First', three: 'Third' })
	assert.deepEqual(before.containers[0].lineNotes, { one: 'First', two: 'Second' })
	const changed = { ...document, containers: plan.containers }
	const fingerprint = structureFingerprint(changed)
	changed.containers[1].lineNotes.one = 'Changed'
	assert.notEqual(structureFingerprint(changed), fingerprint)
})

test('preserving referenced source values removes only the deleted source annotation', () => {
	const document = createDocument()
	setContainerText(document.containers[0], '10\n@{source} + 5', ['source', 'use'], { source: 'Source note', use: 'Usage note' })
	const plan = planReferenceDeletion(document, { containerId: document.containers[0].id, text: '@{source} + 5', lineIds: ['use'] })
	assert.deepEqual(plan.containers[0].lineNotes, { use: 'Usage note' })
	assert.equal(calculate(plan.containers)[0].rows[0].result, '15')
})
