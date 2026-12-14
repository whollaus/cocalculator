import { translate as t } from '@nextcloud/l10n'
import { PALETTE_COLORS } from './color-palette.js'
import { SURFACE_COLORS } from './surface-colors.js'

const colorNames = {
	gray: t('cocalculator', 'Gray'),
	blue: t('cocalculator', 'Blue'),
	green: t('cocalculator', 'Green'),
	orange: t('cocalculator', 'Orange'),
	red: t('cocalculator', 'Red'),
	purple: t('cocalculator', 'Purple'),
	graphite: t('cocalculator', 'Graphite'),
	slate: t('cocalculator', 'Slate'),
	midnight: t('cocalculator', 'Midnight blue'),
	aubergine: t('cocalculator', 'Dark purple'),
}
export const paletteLabel = id => colorNames[id]
export const MENU_SURFACE_COLORS = SURFACE_COLORS.map(color => ({ ...color, label: paletteLabel(color.id) }))
export const MENU_COLORS = PALETTE_COLORS.map(color => ({ ...color, label: colorNames[color.id] }))
