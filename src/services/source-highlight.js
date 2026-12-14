import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'

// Presentation only: never changes the sheet text or enters undo history.
export const highlightSource = StateEffect.define()
export const sourceHighlight = StateField.define({
	create: () => Decoration.none,
	update(decorations, transaction) {
		if (transaction.docChanged) decorations = Decoration.none
		for (const effect of transaction.effects) {
			if (effect.is(highlightSource)) decorations = effect.value === null ? Decoration.none
				: Decoration.set([Decoration.line({ class: 'cm-source-highlight' }).range(transaction.state.doc.lineAt(effect.value).from)])
		}
		return decorations
	},
	provide: field => EditorView.decorations.from(field),
})
