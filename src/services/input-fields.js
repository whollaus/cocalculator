import { translate as t } from '@nextcloud/l10n'
import { numericInputError } from '../engine.js'
import { inputFieldToken, isInputField } from './inline-annotations.js'
import { changeInlineNote, pasteInlineNotes, restoreInlineNotes } from './inline-notes.js'
import { changeLineNote, restoreLineNotes } from './line-notes.js'
import { changeLineColor, restoreLineColors } from './line-colors.js'
import { changeTableColor, restoreTableColors } from './table-colors.js'
import { changeTableBorder, restoreTableBorders } from './table-borders.js'
import { changeTableWidth, restoreTableWidths } from './table-widths.js'

export { clearedFormContents, formFieldState } from './form-contents.js'

export function inlineDefinitionEdit(text, original, next, settings = {}) {
	const wasInput = isInputField(original), input = isInputField(next)
	if (wasInput === input) return { note: next }
	const insert = input ? inputFieldToken(next.id) : inputLiteral(original, settings)
	if (!input && !insert) throw new Error(t('cocalculator', 'Enter a valid number or remove the field first.'))
	return { changes: { from: original.from, to: original.to, insert },
		note: { ...next, to: next.from + insert.length,
			...(input ? { value: next.value ?? (numericInputError(text.slice(original.from, original.to), settings) ? '' : text.slice(original.from, original.to).trim()) } : {}) } }
}

export function inputLiteral(field, settings = {}) {
	return numericInputError(field.value, settings) ? '' : `(${field.value.trim()})`
}

function sameDefinitions(before, after) {
	const strip = notes => Object.fromEntries(Object.entries(notes).sort(([a], [b]) => a.localeCompare(b)).map(([id, ranges]) => [id, ranges.map(range => isInputField(range) ? { ...range, value: '' } : range)]))
	return JSON.stringify(strip(before)) === JSON.stringify(strip(after))
}

// Filling is an editing mode, not a permission boundary. Reject formula changes
// and definition changes, including undo of an earlier template edit.
export function fillingTransactionAllowed(transaction, field) {
	if (transaction.docChanged) return false
	const before = transaction.startState.field(field)
	for (const effect of transaction.effects) {
		if (effect.is(changeLineNote) || effect.is(restoreLineNotes) || effect.is(changeLineColor) || effect.is(restoreLineColors) || effect.is(changeTableColor) || effect.is(restoreTableColors) || effect.is(changeTableBorder) || effect.is(restoreTableBorders) || effect.is(changeTableWidth) || effect.is(restoreTableWidths) || effect.is(pasteInlineNotes)) return false
		if (effect.is(restoreInlineNotes) && !sameDefinitions(before, effect.value)) return false
		if (effect.is(changeInlineNote)) {
			const { lineId, note, remove } = effect.value
			const old = before[lineId]?.find(range => range.id === note?.id)
			if (remove || !old || !isInputField(old) || !note || !sameDefinitions({ row: [old] }, { row: [note] })) return false
		}
	}
	return true
}

export function touchesInputDefinition(transaction, field, identities) {
	if (!transaction.docChanged || ['input.inline-note', 'delete.inline-note', 'move.line', 'undo', 'redo', 'delete.line', 'delete.cut.line'].some(event => transaction.isUserEvent(event))) return false
	const ids = transaction.startState.field(identities), notes = transaction.startState.field(field)
	let touched = false
	transaction.changes.iterChangedRanges((from, to, newFrom, newTo) => {
		// An explicit selection may delete complete fields together with its
		// surrounding text. Cursor-only deletion still protects the field, and
		// incomplete token edits must never leave a broken definition behind.
		const selectedDeletion = transaction.isUserEvent('delete') && newFrom === newTo
			&& transaction.startState.selection.ranges.some(selection => !selection.empty && selection.from < to && selection.to > from)
		for (const [id, ranges] of Object.entries(notes)) {
			const number = ids.indexOf(id) + 1
			if (!number) continue
			const line = transaction.startState.doc.line(number)
			// Cutting a complete row is an explicit structural action.
			if (transaction.isUserEvent('delete.cut') && from <= line.from && to >= line.to) continue
			if (ranges.some(range => {
				if (!isInputField(range)) return false
				const start = line.from + range.from, end = line.from + range.to
				if (selectedDeletion && from <= start && to >= end) return false
				return from < end && to > start || from === to && from > start && from < end
			})) touched = true
		}
	})
	return touched
}
