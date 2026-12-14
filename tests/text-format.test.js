import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, isolateHistory, moveLineDown, undo, redo } from '@codemirror/commands'
import { DOCUMENT_VERSION, createDocument, setContainerText, serializeDocument, parseDocument, cloneDocument } from '../src/document.js'
import { calculate } from '../src/engine.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { inlineNotesExtension, restoreInlineNotes, pasteInlineNotes } from '../src/services/inline-notes.js'
import { inlineClipboard, readInlineClipboard, freshInlineContent, inputFieldToken } from '../src/services/inline-annotations.js'
import { applyTextFormat, isTextFormat, selectedTextFormat } from '../src/services/text-format.js'
import { presetLayout } from '../src/services/area-layout.js'
import { planRowMove } from '../src/services/row-moves.js'
import { planReferenceDeletion } from '../src/services/reference-deletion.js'
import { fillingTransactionAllowed } from '../src/services/input-fields.js'

const format = (from = 0, to = 2, style = { bold: true }, id = 'style') => ({ id, type: 'format', from, to, ...style })
const label = { id: 'label', from: 0, to: 2, title: 'Stunden', description: '' }
const styles = ranges => ranges.filter(isTextFormat).map(({ id, ...rest }) => rest)
function editor(text = '50+70\n20\n', initial = { one: [format()] }) {
	const ids = lineIdentityExtension(['one', 'two', 'empty']), inline = inlineNotesExtension(initial, ids.field)
	const target = { state: EditorState.create({ doc: text, extensions: [ids.extension, inline.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	target.apply = spec => target.dispatch(target.state.update(spec))
	target.ranges = () => target.state.field(inline.field)
	target.ids = () => target.state.field(ids.field)
	target.field = inline.field
	return target
}
function sheet(text = '50+70') {
	const doc = createDocument()
	setContainerText(doc.containers[0], text, text.split('\n').map((_, index) => `row${index}`))
	return doc
}

test('overlapping styles combine; toggling and clearing preserve other styles and annotations', () => {
	let ranges = applyTextFormat([label], 0, 5, { bold: true })
	ranges = applyTextFormat(ranges, 1, 4, { italic: true, small: true, color: 'red' })
	assert.equal(ranges.find(range => range.id === 'label'), label)
	assert.deepEqual(selectedTextFormat(ranges, 0, 5), { bold: true })
	assert.deepEqual(selectedTextFormat(ranges, 1, 4), { bold: true, italic: true, small: true, color: 'red' })
	ranges = applyTextFormat(ranges, 2, 3, { bold: false })
	assert.deepEqual(selectedTextFormat(ranges, 2, 3), { italic: true, small: true, color: 'red' })
	ranges = applyTextFormat(ranges, 1, 4, { small: false })
	assert.deepEqual(selectedTextFormat(ranges, 2, 3), { italic: true, color: 'red' })
	assert.deepEqual(selectedTextFormat(ranges, 0, 5), {})
	ranges = applyTextFormat(ranges, 0, 5, null)
	assert.deepEqual(ranges, [label])
})
test('partial selections copy their style and complete labels, with independent pasted identities', () => {
	const target = editor(undefined, { one: [label, format(0, 5, { small: true, color: 'blue', underline: true })] })
	const payload = inlineClipboard(target.state.doc, target.ids(), target.ranges(), 1, 4)
	assert.equal(payload.text, '0+7')
	assert.deepEqual(styles(payload.ranges), [{ type: 'format', from: 0, to: 3, small: true, color: 'blue', underline: true }])
	const parsed = readInlineClipboard(JSON.stringify(payload), payload.text)
	assert.notEqual(parsed.ranges[0].id, target.ranges().one[1].id)
	const complete = inlineClipboard(target.state.doc, target.ids(), target.ranges(), 0, 5)
	assert.equal(readInlineClipboard(JSON.stringify(complete), complete.text).ranges.length, 2)
	target.apply({ changes: { from: 6, to: 8, insert: parsed.text }, effects: pasteInlineNotes.of({ position: 6, ranges: parsed.ranges }), annotations: isolateHistory.of('full') })
	assert.equal(selectedTextFormat(target.ranges().two, 0, 3).color, 'blue')
	undo(target); assert.equal(target.ranges().two, undefined)
	redo(target); assert.equal(selectedTextFormat(target.ranges().two, 0, 3).underline, true)
	assert.equal(selectedTextFormat(target.ranges().two, 0, 3).small, true)
})
test('pasting formatting and annotations together retains both and preserves surrounding styles', () => {
	const target = editor(undefined, { one: [format(0, 5)] })
	target.apply({ effects: pasteInlineNotes.of({ position: 1, ranges: [{ ...label, from: 0, to: 2 }, format(0, 2, { italic: true }, 'pasted')] }) })
	assert.equal(target.ranges().one.find(range => range.id === 'label').from, 1)
	assert.deepEqual(selectedTextFormat(target.ranges().one, 1, 3), { italic: true })
	assert.deepEqual(selectedTextFormat(target.ranges().one, 0, 1), { bold: true })
	assert.deepEqual(selectedTextFormat(target.ranges().one, 3, 5), { bold: true })
})
test('copying styled numeric fields remaps tokens and surrounding formatting without losing either range', () => {
	const token = inputFieldToken('field'), text = `${token}+50`
	const field = { id: 'field', type: 'input', from: 0, to: token.length, title: 'Zeit', description: '', value: '4' }
	const copied = freshInlineContent(text, [field, format(0, text.length, { italic: true, background: 'blue' })])
	assert.equal(copied.text, `${inputFieldToken(copied.ranges[0].id)}+50`)
	assert.equal(copied.ranges[1].to, copied.text.length)
	const doc = sheet(copied.text); doc.containers[0].inlineNotes = { row0: copied.ranges }
	assert.equal(calculate(parseDocument(serializeDocument(doc)).containers)[0].rows[0].result, '54')
})
test('format-only undo/redo persists exact formulas, stable IDs and calculation results', () => {
	const target = editor(undefined, {})
	target.apply({ effects: restoreInlineNotes.of({ one: [format(0, 5, { bold: true, strike: true, small: true, background: 'orange', href: 'https://example.org/' })] }), annotations: isolateHistory.of('full') })
	assert.equal(target.state.doc.toString(), '50+70\n20\n')
	assert.deepEqual(target.ids(), ['one', 'two', 'empty'])
	undo(target); assert.deepEqual(target.ranges(), {})
	redo(target); assert.equal(target.ranges().one[0].strike, true)
	assert.equal(target.ranges().one[0].small, true)
	const doc = sheet(); doc.containers[0].inlineNotes = { row0: target.ranges().one }
	const saved = parseDocument(serializeDocument(doc))
	assert.equal(saved.version, DOCUMENT_VERSION)
	assert.equal(saved.containers[0].text, doc.containers[0].text)
	assert.equal(calculate(saved.containers)[0].totalText, '120')
	assert.deepEqual(saved.containers[0].inlineNotes, doc.containers[0].inlineNotes)
	const copy = cloneDocument(doc)
	assert.deepEqual(copy.containers[0].inlineNotes[copy.containers[0].lineIds[0]], doc.containers[0].inlineNotes.row0)
})
test('typing, replacements, splitting and joining follow styled text and undo restores the original', () => {
	const target = editor(undefined, { one: [format(0, 5)] })
	target.apply({ changes: { from: 2, insert: '\n' }, annotations: isolateHistory.of('full') })
	assert.deepEqual(styles(target.ranges().one), [{ type: 'format', from: 0, to: 2, bold: true }])
	assert.equal(Object.values(target.ranges()).flat().length, 2)
	undo(target); assert.deepEqual(target.ranges().one, [format(0, 5)])
	target.apply({ changes: { from: 0, to: 2, insert: '125' } })
	assert.equal(target.ranges().one[0].to, 6)
	target.apply({ changes: { from: 0, to: 6 }, annotations: isolateHistory.of('full') })
	assert.deepEqual(target.ranges(), {})
	undo(target); assert.equal(target.ranges().one[0].to, 6)
	const joined = editor('A\n50\n', { two: [format()] })
	joined.apply({ changes: { from: 1, to: 2 } })
	assert.deepEqual(styles(joined.ranges().one), [{ type: 'format', from: 1, to: 3, bold: true }])
})
test('row moves and reference freezing map formatting with the preserved source identity', () => {
	const target = editor()
	moveLineDown(target); assert.equal(target.ranges().one[0].bold, true)
	undo(target); assert.deepEqual(target.ids(), ['one', 'two', 'empty'])
	const doc = sheet('preis=50\npreis*2')
	doc.containers[0].inlineNotes = { row1: [format(0, 5)] }
	doc.containers.push({ id: 'second', alias: 'c2', title: '', text: '', lineIds: ['blank'], inlineNotes: {} })
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	const moved = planRowMove(doc, { sourceId: doc.containers[0].id, targetId: 'second', rowIds: ['row1'], beforeLine: 1 })
	assert.equal(moved.containers[1].inlineNotes.row1[0].to, 8)
	const referenced = sheet('50\n@{row0}+2')
	referenced.containers[0].inlineNotes = { row1: [format(0, 7)] }
	const frozen = planReferenceDeletion(referenced, { containerId: referenced.containers[0].id, text: '@{row0}+2', lineIds: ['row1'] })
	assert.deepEqual(styles(frozen.containers[0].inlineNotes.row1), [{ type: 'format', from: 0, to: 4, bold: true }])
	const copy = cloneDocument(referenced), area = copy.containers[0]
	assert.equal(area.text.split('\n')[1].slice(area.inlineNotes[area.lineIds[1]][0].from, area.inlineNotes[area.lineIds[1]][0].to), `@{${area.lineIds[0]}}`)
})
test('untrusted style metadata rejects CSS injection, unsafe links, overlaps and empty styles', () => {
	for (const bad of [{ color: 'red; background: url(x)' }, { background: '#fff' }, { href: 'javascript:alert(1)' }, { href: 'data:text/html,test' }, { href: 'https://example.org/' + 'x'.repeat(2048) }, { bold: false }, { underline: 'yes' }, { small: false }, { small: '10px' }, { fontSize: '10px' }, { style: 'color:red' }, {}]) {
		const doc = sheet(); doc.containers[0].inlineNotes = { row0: [format(0, 2, bad)] }
		assert.throws(() => serializeDocument(doc), /Anmerkungen/)
		assert.equal(readInlineClipboard(JSON.stringify({ text: '50', ranges: [format(0, 2, bad)] }), '50'), null)
	}
	const doc = sheet(); doc.containers[0].inlineNotes = { row0: [format(0, 3), format(1, 4, { italic: true }, 'other')] }
	assert.throws(() => serializeDocument(doc), /Anmerkungen/)
	const legacy = sheet(); legacy.version = 6
	assert.equal(parseDocument(JSON.stringify(legacy)).version, DOCUMENT_VERSION)
	assert.equal(legacy.version, 6)
})
test('locked forms reject style changes and history that modifies template formatting', () => {
	const target = editor()
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: restoreInlineNotes.of({ one: [format(0, 2, { color: 'green' })] }) }), target.field), false)
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: restoreInlineNotes.of({ one: [format(0, 2, { small: true })] }) }), target.field), false)
	assert.equal(fillingTransactionAllowed(target.state.update({ effects: restoreInlineNotes.of(target.ranges()) }), target.field), true)
})
