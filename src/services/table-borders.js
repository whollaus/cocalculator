import { translate as t } from '@nextcloud/l10n'
import { isTableBorder, tableBordersForIds } from './row-metadata.js'
import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'

export { TABLE_BORDER_NONE, isTableBorder, tableBordersForIds, validateTableBorders } from './row-metadata.js'

export const restoreTableBorders = StateEffect.define()
export const changeTableBorder = StateEffect.define()

// The frame follows the same stable identities and history as the source row.
export function tableBordersExtension(initialBorders, identities) {
	const field = StateField.define({
		create: state => tableBordersForIds(initialBorders, state.field(identities)),
		update: (borders, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreTableBorders)).at(-1)
			let next = restored ? restored.value : borders
			if (transaction.docChanged || restored) next = tableBordersForIds(next, ids)
			for (const effect of transaction.effects.filter(effect => effect.is(changeTableBorder))) {
				const { id, position, border } = effect.value
				if (border !== null && !isTableBorder(border)) throw new Error(t('cocalculator', 'Invalid table border.'))
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (!ids.includes(target)) continue
				next = { ...next }
				if (border === null) delete next[target]
				else next[target] = border
			}
			return next
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeTableBorder) || effect.is(restoreTableBorders))
		? [restoreTableBorders.of(transaction.startState.field(field))] : [])] }
}
