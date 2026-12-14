import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'
import { notesForIds, updatedNote } from './annotations.js'

export const restoreLineNotes = StateEffect.define()
export const changeLineNote = StateEffect.define()

export function lineNotesExtension(initialNotes, identities) {
	const field = StateField.define({
		create: state => notesForIds(initialNotes, state.field(identities)),
		update: (notes, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreLineNotes)).at(-1)
			let next = restored ? restored.value : notes
			if (transaction.docChanged || restored) next = notesForIds(next, ids)
			for (const effect of transaction.effects.filter(effect => effect.is(changeLineNote))) {
				const { id, position, text } = effect.value
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (ids.includes(target)) next = updatedNote(next, target, text)
			}
			return next
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeLineNote) || effect.is(restoreLineNotes))
		? [restoreLineNotes.of(transaction.startState.field(field))] : [])] }
}
