import { translate as t } from '@nextcloud/l10n'
import { isPaletteColor, PALETTE_COLORS } from './color-palette.js'

export const DARK_SURFACE_COLORS = Object.freeze([
	{ id: 'graphite', label: 'Graphit' },
	{ id: 'slate', label: 'Schiefer' },
	{ id: 'midnight', label: 'Nachtblau' },
	{ id: 'aubergine', label: 'Dunkelviolett' },
])
export const SURFACE_COLORS = Object.freeze([...PALETTE_COLORS, ...DARK_SURFACE_COLORS])
export const isDarkSurfaceColor = color => DARK_SURFACE_COLORS.some(choice => choice.id === color)
const isSurfacePaletteColor = color => isPaletteColor(color) || isDarkSurfaceColor(color)

// null/undefined inherits the sheet; "none" explicitly keeps an area neutral.
export const effectiveAreaColor = (sheet, area) => area === 'none' ? null : isSurfacePaletteColor(area) ? area : isSurfacePaletteColor(sheet) ? sheet : null
export const surfaceColorClass = color => isSurfacePaletteColor(color) ? `surface-colored surface-color-${color}${isDarkSurfaceColor(color) ? ' surface-dark' : ''}` : ''
export const isSurfaceColor = (color, area = false) => color == null || isSurfacePaletteColor(color) || area && color === 'none'

export function navigationToggleDarkSurface({ ready = true, panel = null, locked = false, hasTopNotice = false, sheetColor = null, topLeftAreaColor = null } = {}) {
	if (!ready || panel || locked) return false
	if (hasTopNotice) return isDarkSurfaceColor(sheetColor)
	return isDarkSurfaceColor(effectiveAreaColor(sheetColor, topLeftAreaColor))
}

export function validateSurfaceColor(color, area = false) {
	if (!isSurfaceColor(color, area)) throw new Error(area ? t('cocalculator', 'Invalid area color.') : t('cocalculator', 'Invalid sheet color.'))
}
