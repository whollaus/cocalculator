import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'
import { inlineNotesForIds, inputFieldToken, isInputField, mapInlineRange, validInlineRanges } from './inline-annotations.js'
import { createLineId } from './line-references.js'
import { applyTextFormat, isTextFormat, TEXT_FORMAT_KEYS } from './text-format.js'

export const restoreInlineNotes = StateEffect.define()
export const changeInlineNote = StateEffect.define()
export const pasteInlineNotes = StateEffect.define()

export function mapInlineNotes(notes, transaction, oldIds, ids) {
	if (!Object.keys(notes).length) return notes
	if (transaction.isUserEvent('move.line')) return inlineNotesForIds(notes, ids, transaction.newDoc.toString().split('\n'))
	const entries = new Map()
	for (const [id, ranges] of Object.entries(notes)) {
		const number = oldIds.indexOf(id) + 1
		if (!number) continue
		const line = transaction.startState.doc.line(number)
		for (const range of ranges) {
			const mapped = mapInlineRange({ ...range, from: line.from + range.from, to: line.from + range.to }, transaction.changes)
			if (!mapped) continue
			const target = transaction.newDoc.lineAt(mapped.from)
			// An annotation covers one logical line. Splitting its content removes
			// that label rather than silently describing only half; undo restores it.
			if (transaction.newDoc.lineAt(mapped.to).number !== target.number) {
				if (isTextFormat(mapped)) {
					for (let number = target.number; number <= transaction.newDoc.lineAt(mapped.to).number; number++) {
						const part = transaction.newDoc.line(number), targetId = ids[number - 1]
						const from = Math.max(part.from, mapped.from) - part.from, to = Math.min(part.to, mapped.to) - part.from
						if (from < to) entries.set(targetId, [...(entries.get(targetId) || []), { ...mapped, id: number === target.number ? mapped.id : createLineId(), from, to }])
					}
				}
				continue
			}
			if (isInputField(mapped) && transaction.newDoc.sliceString(mapped.from, mapped.to) !== inputFieldToken(mapped.id)) continue
			const targetId = ids[target.number - 1]
			const next = entries.get(targetId) || []
			next.push({ ...mapped, from: mapped.from - target.from, to: mapped.to - target.from })
			entries.set(targetId, next)
		}
	}
	return inlineNotesForIds(Object.fromEntries([...entries].map(([id, ranges]) => [id, ranges.sort((a, b) => a.from - b.from)])), ids, transaction.newDoc.toString().split('\n'))
}

export function inlineNotesExtension(initialNotes, identities) {
	const field = StateField.define({
		create: state => inlineNotesForIds(initialNotes, state.field(identities), state.doc.toString().split('\n')),
		update: (notes, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreInlineNotes)).at(-1)
			let next = restored ? inlineNotesForIds(restored.value, ids, transaction.newDoc.toString().split('\n'))
				: transaction.docChanged ? mapInlineNotes(notes, transaction, transaction.startState.field(identities), ids) : notes
			for (const effect of transaction.effects) {
				if (effect.is(changeInlineNote)) {
					const { lineId, note, remove } = effect.value
					const index = ids.indexOf(lineId)
					if (index < 0) continue
					const ranges = (next[lineId] || []).filter(range => range.id !== (remove || note?.id))
					if (note) ranges.push({ ...note })
					ranges.sort((a, b) => a.from - b.from)
					if (!validInlineRanges(ranges, transaction.newDoc.line(index + 1).length, new Set(), transaction.newDoc.line(index + 1).text)) continue
					next = Object.fromEntries([...Object.entries(next).filter(([id]) => id !== lineId), ...(ranges.length ? [[lineId, ranges]] : [])])
				} else if (effect.is(pasteInlineNotes)) {
					const { position, ranges } = effect.value
					for (const range of ranges) {
						const from = position + range.from, to = position + range.to
						if (from < 0 || to > transaction.newDoc.length) continue
						const line = transaction.newDoc.lineAt(from)
						if (transaction.newDoc.lineAt(to).number !== line.number) continue
						const id = ids[line.number - 1]
						const local = { ...range, from: from - line.from, to: to - line.from }
						const existing = next[id] || []
						const combined = isTextFormat(local)
							? applyTextFormat(existing, local.from, local.to, Object.fromEntries(TEXT_FORMAT_KEYS.map(key => [key, local[key] || null])))
							: [...existing.filter(note => isTextFormat(note) || note.to <= local.from || note.from >= local.to), local].sort((a, b) => a.from - b.from)
						if (validInlineRanges(combined, line.length, new Set(), line.text)) next = { ...next, [id]: combined }
					}
				}
			}
			return next
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeInlineNote) || effect.is(pasteInlineNotes) || effect.is(restoreInlineNotes))
		? [restoreInlineNotes.of(transaction.startState.field(field))] : [])] }
}
