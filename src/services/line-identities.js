import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'
import { createLineId } from './line-references.js'

export const restoreLineIds = StateEffect.define()

export function mapLineIds(transaction, ids) {
	// Grouped history events apply their snapshots from newest to oldest.
	// The final effect contains the identity state matching the restored text.
	const restored = transaction.effects.filter(effect => effect.is(restoreLineIds)).at(-1)
	if (restored) return restored.value
	if (!transaction.docChanged) return ids
	const old = transaction.startState.doc, next = transaction.newDoc
	const changes = []
	transaction.changes.iterChangedRanges((from, to, newFrom, newTo) => changes.push({ from, to, newFrom, newTo }))
	// Edits confined to single lines keep all identities unless they clear a source.
	if (ids.length === old.lines && old.lines === next.lines && changes.every(({ from, to, newFrom, newTo }) => {
		const previous = old.lineAt(from), edited = next.lineAt(newFrom)
		return to <= previous.to && newTo <= edited.to && previous.number === edited.number
			&& (!previous.text.trim() || Boolean(edited.text.trim()))
	})) return ids
	const oldNumbers = new Map(ids.map((id, index) => [id, index + 1]))
	const mapped = Array(next.lines).fill(null)
	const deleted = []
	for (let number = 1; number <= old.lines; number++) {
		const line = old.line(number), id = ids[number - 1]
		if (!id) continue
		const removed = changes.some(change => change.from <= line.from && change.to > line.to
			|| change.from < line.from && change.to >= line.to)
		if (removed) { deleted.push({ id, text: line.text }); continue }
		const position = transaction.changes.mapPos(line.from, 1)
		const index = next.lineAt(position).number - 1
		// Joining onto an empty line keeps the identity of the content being joined.
		if (!mapped[index] || !old.line(oldNumbers.get(mapped[index])).text && line.text) mapped[index] = id
	}
	if (transaction.isUserEvent('move.line')) {
		for (const change of changes) {
			for (let number = next.lineAt(change.newFrom).number; number <= next.lineAt(change.newTo).number; number++) {
				const line = next.line(number)
				const match = deleted.findIndex(item => item.text === line.text)
				if (match >= 0 && !mapped[number - 1]) mapped[number - 1] = deleted.splice(match, 1)[0].id
			}
		}
	}
	// A cleared row is a deleted source, even when its newline remains.
	// Typing a new calculation into that blank row must not adopt its old references.
	for (let index = 0; index < mapped.length; index++) {
		const id = mapped[index]
		if (id && old.line(oldNumbers.get(id)).text.trim() && !next.line(index + 1).text.trim()) mapped[index] = null
	}
	return mapped.map(id => id || createLineId())
}

export function lineIdentityExtension(initialIds) {
	const field = StateField.define({
		create: state => Array.from({ length: state.doc.lines }, (_, index) => initialIds[index] || createLineId()),
		update: (ids, transaction) => mapLineIds(transaction, ids),
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged
		? [restoreLineIds.of(transaction.startState.field(field))] : [])] }
}
