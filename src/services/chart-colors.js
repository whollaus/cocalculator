import { translate as t } from '@nextcloud/l10n'
// Categorical chart fills, independent of Nextcloud success/warning text colors.
// The first six colors follow Paul Tol's bright scheme; further shades support
// the existing 24-source limit without repeating a fill. Many categories still
// need labels and linked highlighting; color alone is not an identifier.
// https://sronpersonalpages.nl/~pault/
export const CHART_PALETTE = [
	['#4477aa', '#77aadd'], ['#ee6677', '#ff8899'], ['#228833', '#339944'],
	['#ccbb44', '#ddcc77'], ['#66ccee', '#88ddff'], ['#aa3377', '#bb5599'],
	['#44aa99', '#66ccbb'], ['#ee7733', '#ffaa66'], ['#8877bb', '#aa99dd'],
	['#888888', '#bbbbbb'], ['#999933', '#bbbb55'], ['#cc6677', '#dd99aa'],
	['#6688cc', '#99bbff'], ['#aa7744', '#ccaa77'], ['#559966', '#88bb99'],
	['#bb66aa', '#ee99dd'], ['#3399bb', '#66bbdd'], ['#cc9966', '#eebb88'],
	['#7777aa', '#aaaacc'], ['#bb7755', '#dd9977'], ['#669999', '#99bbbb'],
	['#aa8855', '#ddbb88'], ['#9988aa', '#ccbbee'], ['#779944', '#aacc77'],
]

export const CHART_PALETTES = [
	{
		id: 'default',
		label: 'Standard Bunt',
		detail: 'Kontrastreich & bunt',
		sampleColors: ['#4477aa', '#ee6677', '#228833', '#ccbb44'],
		colors: CHART_PALETTE,
	},
	{
		id: 'blue',
		label: 'Nextcloud Blau',
		detail: 'Nuancen von Blau bis Schiefergrau',
		sampleColors: ['#0082c9', '#3b82f6', '#0284c7', '#475569'],
		colors: [
			['#0082c9', '#3fa9f5'], ['#3b82f6', '#60a5fa'], ['#0284c7', '#38bdf8'],
			['#1d4ed8', '#93c5fd'], ['#475569', '#94a3b8'], ['#0f766e', '#2dd4bf'],
			['#0369a1', '#7dd3fc'], ['#334155', '#64748b'], ['#2563eb', '#bfdbfe'],
			['#0e7490', '#67e8f9'], ['#52606d', '#cbd5e1'], ['#1e40af', '#dbeafe'],
			['#4338ca', '#818cf8'], ['#0d9488', '#5eead4'], ['#1e3a8a', '#93c5fd'],
			['#52525b', '#a1a1aa'], ['#0891b2', '#38bdf8'], ['#374151', '#9ca3af'],
			['#38bdf8', '#93c5fd'], ['#1f2937', '#6b7280'], ['#6366f1', '#a5b4fc'],
			['#155e75', '#22d3ee'], ['#4b5563', '#d1d5db'], ['#29437d', '#6d8dc8'],
		],
	},
	{
		id: 'pastel',
		label: 'Pastell / Sanft',
		detail: 'Dezente und weiche Farbtöne',
		sampleColors: ['#7aa6c2', '#e8929e', '#7cb88b', '#dfbf76'],
		colors: [
			['#7aa6c2', '#a3c4dc'], ['#e8929e', '#f4b8c1'], ['#7cb88b', '#a5d4b1'],
			['#dfbf76', '#ebd39f'], ['#98c8dc', '#bde0ee'], ['#c286ab', '#dba8c9'],
			['#78b8ac', '#a3d4cb'], ['#e29e73', '#f0be9e'], ['#a69cc2', '#c6bee0'],
			['#9fa9a3', '#c6cec9'], ['#b2b576', '#cfd29f'], ['#cf9696', '#e4b6b6'],
			['#82a0cc', '#abc0df'], ['#c99a70', '#e0bca0'], ['#7aa887', '#a3c5ad'],
			['#c58ba2', '#ddb0c3'], ['#6fa5bb', '#9ac5d6'], ['#d4ab82', '#e6c8ab'],
			['#9590bb', '#b9b5d6'], ['#889895', '#b0bcb9'], ['#baa879', '#d4c7a5'],
			['#bb8e9f', '#d5b3c0'], ['#719da6', '#98c0c8'], ['#a39b85', '#c8c2b3'],
		],
	},
	{
		id: 'status',
		label: 'Ampel / Status',
		detail: 'Grün, Gelb, Rot für Budgets & Ziele',
		sampleColors: ['#228833', '#eeaa22', '#ee4444', '#4477aa'],
		colors: [
			['#228833', '#44aa55'], ['#eeaa22', '#ffcc44'], ['#ee4444', '#ff6666'],
			['#4477aa', '#6699cc'], ['#888888', '#aaaaaa'], ['#66bbbb', '#88dddd'],
			['#aa3377', '#cc5599'], ['#ee7733', '#ff9955'], ['#339966', '#55bb88'],
			['#cc3333', '#ee5555'], ['#ccbb44', '#ddcc77'], ['#5577aa', '#7799cc'],
			['#2e7d32', '#4caf50'], ['#f57c00', '#ffb74d'], ['#c62828', '#ef5350'],
			['#1565c0', '#64b5f6'], ['#616161', '#9e9e9e'], ['#00838f', '#26c6da'],
			['#6a1b9a', '#ab47bc'], ['#d84315', '#ff7043'], ['#558b2f', '#8bc34a'],
			['#ad1457', '#ec407a'], ['#f9a825', '#fbc02d'], ['#283593', '#5c6bc0'],
		],
	},
]

export const CHART_PALETTE_IDS = CHART_PALETTES.map(p => p.id)
export const getChartPalette = id => CHART_PALETTES.find(p => p.id === id) || CHART_PALETTES[0]

// Append assignments without recycling removed sources. The registry lives in
// the sheet, outside formula text, so dynamic groups and undo keep their colors.
// Seed legacy charts in their previous sorted order to preserve current colors.
export function extendChartColors(items, assignments = {}) {
	const missing = [...new Set(items.map(item => item.id))].filter(id => !Object.hasOwn(assignments, id)).sort()
	if (!missing.length) return assignments
	let next = Math.max(-1, ...Object.values(assignments)) + 1
	return Object.fromEntries([...Object.entries(assignments), ...missing.map(id => [id, next++])])
}

export function chartColors(items, assignments = {}, paletteId = 'default') {
	const palette = getChartPalette(paletteId).colors
	const colors = extendChartColors(items, assignments)
	return new Map(items.map(({ id }) => {
		if (id === '_other' && assignments[id] === undefined) {
			return [id, { '--chart-light-color': '#888888', '--chart-dark-color': '#bbbbbb' }]
		}
		const index = colors[id]
		const hue = (index * 137.508) % 360
		const [light, dark] = palette[index % palette.length] || [`hsl(${hue} 50% 60%)`, `hsl(${hue} 55% 72%)`]
		return [id, { '--chart-light-color': light, '--chart-dark-color': dark }]
	}))
}

export function validateChartColors(registry) {
	if (registry === undefined) return
	const object = value => value && typeof value === 'object' && !Array.isArray(value)
	const lineId = /^[a-zA-Z0-9_-]{1,80}$/
	const sourceId = /^[a-zA-Z0-9_-]{1,80}(?::[a-zA-Z0-9_:-]{1,100})?$/
	if (!object(registry) || Object.entries(registry).some(([id, colors]) =>
		!lineId.test(id) || !object(colors) || Object.entries(colors).some(([key, index]) =>
			!sourceId.test(key) || !Number.isSafeInteger(index) || index < 0 || index > 1000000)
		|| new Set(Object.values(colors)).size !== Object.keys(colors).length)) {
		throw new Error(t('cocalculator', 'Invalid stored chart colors.'))
	}
}
