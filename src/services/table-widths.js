import { translate as t } from '@nextcloud/l10n'
import { isTableWidth, tableWidthsForIds } from './row-metadata.js'
import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'

export { isTableWidth, tableWidthsForIds, validateTableWidths } from './row-metadata.js'

export const restoreTableWidths = StateEffect.define()
export const changeTableWidth = StateEffect.define()

// The width follows the same stable identities and history as the source row.
export function tableWidthsExtension(initialWidths, identities) {
	const field = StateField.define({
		create: state => tableWidthsForIds(initialWidths, state.field(identities)),
		update: (widths, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreTableWidths)).at(-1)
			let next = restored ? restored.value : widths
			if (transaction.docChanged || restored) next = tableWidthsForIds(next, ids)
			for (const effect of transaction.effects.filter(effect => effect.is(changeTableWidth))) {
				const { id, position, width } = effect.value
				if (width !== null && !isTableWidth(width)) throw new Error(t('cocalculator', 'Invalid table width.'))
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (!ids.includes(target)) continue
				next = { ...next }
				if (width === null) delete next[target]
				else next[target] = width
			}
			return next
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeTableWidth) || effect.is(restoreTableWidths))
		? [restoreTableWidths.of(transaction.startState.field(field))] : [])] }
}
