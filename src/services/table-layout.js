export const TABLE_WIDTH_OPTIONS = Object.freeze([
	{ id: 'narrow', label: 'Schmal' },
	{ id: 'normal', label: 'Normal (Standard)' },
	{ id: 'wide', label: 'Breit' },
	{ id: 'full', label: 'Volle Breite' },
])

// A row may grow beyond its preferred fraction before scrolling is needed.
export const TABLE_CELL_MIN_WIDTH = 100
export function tableWidthRatio(columns, width) {
	const slots = width === 'narrow' ? 8 : width === 'wide' ? 4 : width === 'full' ? columns : 6
	return Math.min(1, columns / slots)
}

export function tableRowPixels(columns, width, available) {
	return Math.max(columns * TABLE_CELL_MIN_WIDTH, available * tableWidthRatio(columns, width))
}
