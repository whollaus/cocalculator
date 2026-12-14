import { formatValue, isSummableValue, sumValues } from '../engine.js'

// Selection endpoints at the start of a line do not include that next line.
// Store source alongside stable IDs so async result refreshes cannot briefly
// summarize a different/previous row after editing or undoing selected text.
export function selectedSourceLines(doc, ranges, ids) {
	const selected = new Set()
	for (const range of ranges) {
		if (range.from === range.to) continue
		const first = doc.lineAt(range.from).number
		const end = doc.lineAt(range.to)
		const last = range.to === end.from ? end.number - 1 : end.number
		for (let number = first; number <= last; number++) selected.add(number)
	}
	return [...selected].sort((a, b) => a - b).map(number => ({ id: ids[number - 1], source: doc.line(number).text, number }))
}

/** Whole selected rows, with the automatic total's exclusion rules. */
export function selectionStatistics(rows, lines, settings = {}) {
	if (lines.length < 2) return null
	const current = new Map(rows.map(row => [row.id, row]))
	const values = lines.flatMap(line => {
		const row = current.get(line.id)
		return row?.source === line.source && (row.kind === 'calculation' || ['timer', 'counter'].includes(row.kind)) && !row.error && isSummableValue(row.value) ? [row.value] : []
	})
	if (!values.length) return null
	const result = { count: values.length, selectedCount: lines.length, excludedCount: lines.length - values.length, sum: null, sumText: '—', error: '' }
	try {
		const sum = sumValues(values)
		return { ...result, sum, sumText: formatValue(sum, settings) }
	} catch (error) { return { ...result, error: error.message } }
}
