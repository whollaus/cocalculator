export const PALETTE_COLORS = Object.freeze([
	{ id: 'gray', label: 'Grau' }, { id: 'blue', label: 'Blau' },
	{ id: 'green', label: 'Grün' }, { id: 'orange', label: 'Orange' },
	{ id: 'red', label: 'Rot' }, { id: 'purple', label: 'Violett' },
])

export const isPaletteColor = color => typeof color === 'string' && PALETTE_COLORS.some(option => option.id === color)
