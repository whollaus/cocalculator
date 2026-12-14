import { translate as t } from '@nextcloud/l10n'
import { paletteLabel } from './palette-labels.js'
import { ChangeSet, Text } from '@codemirror/state'
import { createLineId, LINE_ID_PATTERN } from './line-references.js'
import { isTextFormat, validTextFormat } from './text-format.js'

export const MAX_INLINE_TITLE = 120
export const MAX_INLINE_DESCRIPTION = 10_000
export const MAX_INLINE_PER_LINE = 100
export const INLINE_CLIPBOARD_TYPE = 'application/x-cocalculator-inline-notes+json'
export const MAX_INPUT_VALUE = 120
export const inputFieldToken = id => `?{${id}}`
export const isInputField = range => range.type === 'input'
// Retain the title button's editable hit area for fields with no visible title.
export const inputFieldTitle = title => title.trim() || '\u00a0'
export const INLINE_NOTE_COLORS = [
	{ id: 'gray', label: paletteLabel('gray'), value: '#3a4150', darkValue: '#bbc2cf' },
	{ id: 'blue', label: paletteLabel('blue'), value: '#0b85d0', darkValue: '#79bce5' },
	{ id: 'green', label: paletteLabel('green'), value: '#10a66a', darkValue: '#7ccead' },
	{ id: 'orange', label: paletteLabel('orange'), value: '#f98e1c', darkValue: '#fcc182' },
	{ id: 'red', label: paletteLabel('red'), value: '#e14d42', darkValue: '#ef9d97' },
	{ id: 'purple', label: paletteLabel('purple'), value: '#7a52f5', darkValue: '#b6a0fa' },
]
// Only palette IDs are stored. Never interpolate imported metadata into CSS.
export function inlineNoteColorStyle(color = 'gray') {
	const option = INLINE_NOTE_COLORS.find(option => option.id === color) || INLINE_NOTE_COLORS[0]
	return `--inline-note-light-color: ${option.value}; --inline-note-dark-color: ${option.darkValue}`
}
export const copyInlineNotes = (notes = {}) => Object.fromEntries(Object.entries(notes).map(([id, ranges]) => [id, ranges.map(range => ({ ...range }))]))
export const sameInlineNotes = (left = {}, right = {}) => {
	const keys = Object.keys(left)
	return keys.length === Object.keys(right).length && keys.every(id => Object.hasOwn(right, id) && JSON.stringify(left[id]) === JSON.stringify(right[id]))
}
export const freshInlineRanges = ranges => ranges.map(range => ({ ...range, id: createLineId() }))

// Copies are independent fields. Remap their source tokens together with the
// metadata; annotation offsets after a token must follow its new length, too.
export function freshInlineContent(text, ranges = []) {
	const fresh = freshInlineRanges(ranges)
	const edits = ranges.flatMap((range, index) => isInputField(range)
		? [{ from: range.from, to: range.to, insert: inputFieldToken(fresh[index].id) }] : [])
	const changes = ChangeSet.of(edits, text.length)
	return { text: changes.apply(Text.of(text.split('\n'))).toString(), ranges: fresh.map(range => mapInlineRange(range, changes)) }
}

export function validInlineRanges(ranges, length, seen = new Set(), text, limit = MAX_INLINE_PER_LINE) {
	if (!Array.isArray(ranges) || ranges.length > limit) return false
	let end = 0, formatEnd = 0, previousFrom = 0
	for (const range of ranges) {
		if (!range || typeof range.id !== 'string' || !LINE_ID_PATTERN.test(range.id) || seen.has(range.id)
			|| !Number.isInteger(range.from) || !Number.isInteger(range.to) || range.from < previousFrom || range.from < 0 || range.to <= range.from || range.to > length) return false
		previousFrom = range.from
		seen.add(range.id)
		if (isTextFormat(range)) {
			if (range.from < formatEnd || !validTextFormat(range)) return false
			formatEnd = range.to
			continue
		}
		if (range.from < end
			|| typeof range.title !== 'string' || !isInputField(range) && !range.title.trim() || range.title.length > MAX_INLINE_TITLE || /[\r\n]/.test(range.title)
			|| typeof range.description !== 'string' || range.description.length > MAX_INLINE_DESCRIPTION
			|| (range.color !== undefined && !INLINE_NOTE_COLORS.some(option => option.id === range.color))
			|| (range.type !== undefined && !['note', 'input'].includes(range.type))
			|| (isInputField(range) && (typeof range.value !== 'string' || range.value.length > MAX_INPUT_VALUE || /[\r\n]/.test(range.value)
				|| text !== undefined && text.slice(range.from, range.to) !== inputFieldToken(range.id)))) return false
		end = range.to
	}
	return true
}

export function validateInlineNotes(notes, ids, lines, seen = new Set()) {
	if (!notes || typeof notes !== 'object' || Array.isArray(notes)
		|| Object.entries(notes).some(([id, ranges]) => !ids.includes(id) || !validInlineRanges(ranges, lines[ids.indexOf(id)].length, seen, lines[ids.indexOf(id)]))) {
		throw new Error(t('cocalculator', 'Invalid saved annotations.'))
	}
}

export function inlineNotesForIds(notes = {}, ids, lines) {
	if (!Object.keys(notes).length) return {}
	return Object.fromEntries(ids.filter((id, index) => Object.hasOwn(notes, id) && notes[id].length && validInlineRanges(notes[id], lines[index].length, new Set(), lines[index]))
		.map(id => [id, notes[id].map(range => ({ ...range }))]))
}

// Include replacement text when it replaces a boundary; new text typed just
// outside either boundary stays outside. Full replacement retains the label.
export function mapInlineRange(range, changes) {
	let startAssociation = 1, endAssociation = -1
	changes.iterChangedRanges((from, to) => {
		if (from <= range.from && to > range.from) startAssociation = -1
		if (from < range.to && to >= range.to) endAssociation = 1
	})
	const from = changes.mapPos(range.from, startAssociation), to = changes.mapPos(range.to, endAssociation)
	return from < to ? { ...range, from, to } : null
}

export function mapInlineEdits(ranges = [], text, edits) {
	if (!edits.length) return ranges.map(range => ({ ...range }))
	const changes = ChangeSet.of(edits, text.length)
	return ranges.map(range => mapInlineRange(range, changes)).filter(Boolean)
}

// Fully selected ranges accompany ordinary text on the clipboard. Partial
// selections stay plain text, without attaching a misleading description.
export function inlineClipboard(doc, ids, notes, from, to, linewise = false) {
	const ranges = []
	for (let number = doc.lineAt(from).number; number <= doc.lineAt(to).number; number++) {
		const line = doc.line(number)
		for (const range of notes[ids[number - 1]] || []) {
			const start = line.from + range.from, end = line.from + range.to
			if (isTextFormat(range) && start < to && end > from) ranges.push({ ...range, from: Math.max(start, from) - from, to: Math.min(end, to) - from })
			else if (start >= from && end <= to) ranges.push({ ...range, from: start - from, to: end - from })
		}
	}
	ranges.sort((a, b) => a.from - b.from || a.to - b.to)
	return ranges.length ? { text: doc.sliceString(from, to), ranges, linewise } : null
}

export function readInlineClipboard(source, text) {
	if (!source || source.length > 1_000_000) return null
	try {
		const payload = JSON.parse(source)
		if (payload.text !== text || typeof text !== 'string' || text.length > 100_000 || !Array.isArray(payload.ranges) || !payload.ranges.length || payload.ranges.length > 1000) return null
		const lines = text.split('\n'), perLine = new Map()
		if (!validInlineRanges(payload.ranges, text.length, new Set(), text, 1000)) return null
		for (const range of payload.ranges) {
			if (text.slice(range.from, range.to).includes('\n')) return null
			const number = text.slice(0, range.from).split('\n').length - 1
			const count = (perLine.get(number) || 0) + 1
			if (count > MAX_INLINE_PER_LINE || !lines[number]) return null
			perLine.set(number, count)
		}
		return { ...freshInlineContent(text, payload.ranges), linewise: payload.linewise === true }
	} catch { return null }
}

export function inlinePasteChange(doc, selection, payload) {
	const linewise = payload.linewise && selection.empty
	const from = linewise ? doc.lineAt(selection.from).from : selection.from
	const to = linewise ? from : selection.to
	let insert = payload.text + (linewise ? '\n' : '')
	const anchor = from + insert.length
	// Keep the reusable final row in the same isolated history event. A second
	// normalization event would otherwise be repeatedly recreated by undo.
	if (to === doc.length && insert && !insert.endsWith('\n')) insert += '\n'
	return { changes: { from, to, insert }, selection: { anchor }, position: from }
}
