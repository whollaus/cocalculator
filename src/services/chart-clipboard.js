import { readChartSource } from './chart-rows.js'
import { validateChartColors } from './chart-colors.js'

export const CHART_CLIPBOARD_TYPE = 'application/x-cocalculator-chart-colors+json'

// Only complete diagram rows carry colors; partial formula/text copies stay text.
export function chartClipboard(doc, ids, registry, from, to, linewise = false) {
	const charts = []
	for (let number = doc.lineAt(from).number; number <= doc.lineAt(to).number; number++) {
		const line = doc.line(number), colors = registry[ids[number - 1]]
		if (line.from < from || line.to > to || !readChartSource(line.text) || !colors) continue
		charts.push({ line: doc.sliceString(from, line.from).split('\n').length - 1, colors: { ...colors } })
	}
	return charts.length ? { text: doc.sliceString(from, to), charts, linewise } : null
}

export function readChartClipboard(source, text) {
	if (!source || source.length > 1_000_000 || typeof text !== 'string' || text.length > 100_000) return null
	try {
		const payload = JSON.parse(source)
		if (payload.text !== text || !Array.isArray(payload.charts) || !payload.charts.length || payload.charts.length > 1000) return null
		const lines = text.split('\n'), seen = new Set(), charts = []
		for (const entry of payload.charts) {
			if (!entry || !Number.isInteger(entry.line) || entry.line < 0 || entry.line >= lines.length || seen.has(entry.line) || !readChartSource(lines[entry.line]) || !entry.colors) return null
			validateChartColors({ chart: entry.colors })
			seen.add(entry.line)
			charts.push({ line: entry.line, colors: { ...entry.colors } })
		}
		return { text, linewise: payload.linewise === true, charts }
	} catch { return null }
}

// New chart row IDs belong to the destination editor; source references stay
// unchanged just like the pasted formula. Never attach colors to a merged row.
export function pastedChartColors(doc, ids, position, text, charts) {
	const lines = text.split('\n'), offsets = [0]
	for (const line of lines) offsets.push(offsets.at(-1) + line.length + 1)
	return charts.flatMap(entry => {
		const start = position + offsets[entry.line]
		if (start > doc.length) return []
		const line = doc.lineAt(start)
		return line.from === start && line.text === lines[entry.line] && readChartSource(line.text)
			? [{ id: ids[line.number - 1], colors: { ...entry.colors } }] : []
	})
}
