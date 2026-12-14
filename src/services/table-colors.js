import { translate as t } from '@nextcloud/l10n'
import { isTableColor, tableColorsForIds } from './row-metadata.js'
import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'

export { TABLE_FILL_WHITE, TABLE_FILL_HEADER, TABLE_FILL_CLEAR, isTableColor, tableColorsForIds, validateTableColors } from './row-metadata.js'

export const restoreTableColors = StateEffect.define()
export const changeTableColor = StateEffect.define()

// The table fill follows the same stable identities and history as the source row.
export function tableColorsExtension(initialColors, identities) {
	const field = StateField.define({
		create: state => tableColorsForIds(initialColors, state.field(identities)),
		update: (colors, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreTableColors)).at(-1)
			let next = restored ? restored.value : colors
			if (transaction.docChanged || restored) next = tableColorsForIds(next, ids)
			for (const effect of transaction.effects.filter(effect => effect.is(changeTableColor))) {
				const { id, position, color } = effect.value
				if (color !== null && !isTableColor(color)) throw new Error(t('cocalculator', 'Invalid table color.'))
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (!ids.includes(target)) continue
				next = { ...next }
				if (color === null) delete next[target]
				else next[target] = color
			}
			return next
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeTableColor) || effect.is(restoreTableColors))
		? [restoreTableColors.of(transaction.startState.field(field))] : [])] }
}
