import { translate as t } from '@nextcloud/l10n'
import { colorsForIds } from './row-metadata.js'
import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'
import { PALETTE_COLORS, isPaletteColor } from './color-palette.js'

export { colorsForIds, validateLineColors } from './row-metadata.js'

export const LINE_COLORS = PALETTE_COLORS
const validColor = isPaletteColor
export const lineColorClass = color => isPaletteColor(color) ? `row-colored row-color-${color}` : ''

export const restoreLineColors = StateEffect.define()
export const changeLineColor = StateEffect.define()

// Presentation follows the same stable identities and history as source rows.
export function lineColorsExtension(initialColors, identities) {
	const field = StateField.define({
		create: state => colorsForIds(initialColors, state.field(identities)),
		update: (colors, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreLineColors)).at(-1)
			let next = restored ? restored.value : colors
			if (transaction.docChanged || restored) next = colorsForIds(next, ids)
			for (const effect of transaction.effects.filter(effect => effect.is(changeLineColor))) {
				const { id, position, color } = effect.value
				if (color !== null && !validColor(color)) throw new Error(t('cocalculator', 'Invalid row color.'))
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (!ids.includes(target)) continue
				next = { ...next }
				if (color === null) delete next[target]
				else next[target] = color
			}
			return next
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeLineColor) || effect.is(restoreLineColors))
		? [restoreLineColors.of(transaction.startState.field(field))] : [])] }
}
