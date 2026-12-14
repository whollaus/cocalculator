import { translate as t } from '@nextcloud/l10n'
import { isPaletteColor } from './color-palette.js'

// The sheet reader and the editor share these checks. Keep editor commands
// and undo history in the editor extensions so the library can load without them.
// Most edits have no metadata of this kind. Preserve row order in the stored
// object when entries exist so serialization and revision hashes stay stable.
export function filterRowMetadata(metadata, ids, valid) {
	if (!Object.keys(metadata).length) return {}
	return Object.fromEntries(ids.filter(id => Object.hasOwn(metadata, id) && valid(metadata[id]))
		.map(id => [id, metadata[id]]))
}

export function colorsForIds(colors = {}, ids) {
	return filterRowMetadata(colors, ids, isPaletteColor)
}

export function validateLineColors(colors, ids) {
	if (!colors || typeof colors !== 'object' || Array.isArray(colors)
		|| Object.entries(colors).some(([id, color]) => !ids.includes(id) || !isPaletteColor(color))) {
		throw new Error(t('cocalculator', 'Invalid saved row colors.'))
	}
}

// White, the header gray and a clear fill are table fills, not palette accents.
// A missing entry keeps page white for headers, data rows and footers.
// The explicit header fill uses sidebar gray; clear leaves the table transparent.
export const TABLE_FILL_WHITE = 'white'
export const TABLE_FILL_HEADER = 'header'
export const TABLE_FILL_CLEAR = 'clear'
export const isTableColor = color => color === TABLE_FILL_WHITE || color === TABLE_FILL_HEADER || color === TABLE_FILL_CLEAR || isPaletteColor(color)

export function tableColorsForIds(colors = {}, ids) {
	return filterRowMetadata(colors, ids, isTableColor)
}

export function validateTableColors(colors, ids) {
	if (!colors || typeof colors !== 'object' || Array.isArray(colors)
		|| Object.entries(colors).some(([id, color]) => !ids.includes(id) || !isTableColor(color))) {
		throw new Error(t('cocalculator', 'Invalid saved table colors.'))
	}
}

// A missing entry keeps the gray separator. none hides that frame without
// removing its width, so neighboring rows stay aligned. A palette border is
// drawn stronger than the pale table fill.
export const TABLE_BORDER_NONE = 'none'
export const isTableBorder = border => border === TABLE_BORDER_NONE || isPaletteColor(border)

export function tableBordersForIds(borders = {}, ids) {
	return filterRowMetadata(borders, ids, isTableBorder)
}

export function validateTableBorders(borders, ids) {
	if (!borders || typeof borders !== 'object' || Array.isArray(borders)
		|| Object.entries(borders).some(([id, border]) => !ids.includes(id) || !isTableBorder(border))) {
		throw new Error(t('cocalculator', 'Invalid saved table borders.'))
	}
}

// Normal is the implicit default and is not stored.
export const isTableWidth = width => ['narrow', 'wide', 'full'].includes(width)

export function tableWidthsForIds(widths = {}, ids) {
	return filterRowMetadata(widths, ids, isTableWidth)
}

export function validateTableWidths(widths, ids) {
	if (!widths || typeof widths !== 'object' || Array.isArray(widths)
		|| Object.entries(widths).some(([id, width]) => !ids.includes(id) || !isTableWidth(width))) {
		throw new Error(t('cocalculator', 'Invalid saved table widths.'))
	}
}

export function collapsedSectionsForIds(sections = {}, ids = []) {
	return filterRowMetadata(sections, ids, collapsed => collapsed === true)
}

export function validateCollapsedSections(sections, ids) {
	if (!sections || typeof sections !== 'object' || Array.isArray(sections)
		|| Object.entries(sections).some(([id, val]) => !ids.includes(id) || typeof val !== 'boolean')) {
		throw new Error(t('cocalculator', 'Invalid saved collapsed sections.'))
	}
}
