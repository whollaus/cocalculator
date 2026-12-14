import { translate as t } from '@nextcloud/l10n'
import { calculationRows, isVariableBlock, rewriteVariableBlock } from './variable-blocks.js'
import { isTableExpression, readTableSource, TABLE_CELL_MAX } from './table-rows.js'

// Moves and renames must follow formula users inside widgets as well as regular
// lines. Keep positions relative to decoded text until applying the edits.
export function variableEditAreas(areas) {
	return areas.map(area => ({
		id: area.id, alias: area.alias, error: area.error,
		rows: calculationRows(area.rows).flatMap(row => {
			if (row.table?.role !== 'row') return row
			const formulas = row.table.cells.flatMap((cell, index) => {
				if (!cell.source.trimStart().startsWith('=')) return []
				const expressionFrom = cell.source.indexOf('=') + 1
				return [{ ...cell, id: row.id + '#' + index, kind: 'calculation', index: row.index,
					expressionFrom, expression: cell.source.slice(expressionFrom) }]
			})
			return [row, ...formulas]
		}),
	}))
}

export function definitionsByArea(areas) {
	const definitions = new Map()
	for (const area of areas) {
		const exact = new Map(), normalized = new Map()
		for (const row of area.rows) {
			if (!row.name) continue
			exact.set(row.name, row)
			const lower = row.name.toLowerCase()
			if (!normalized.has(lower)) normalized.set(lower, row)
		}
		definitions.set(area.alias.toLowerCase(), { exact, normalized })
	}
	return definitions
}

export function binding(definitions, alias, name) {
	const parts = name.split('.')
	const area = definitions.get((parts.length === 2 ? parts[0] : alias).toLowerCase())
	const variable = parts.at(-1), lower = variable.toLowerCase()
	return area?.exact.get(variable) || area?.exact.get(lower) || area?.normalized.get(lower)
}

export function rewriteWidgetVariables(source, id, edits) {
	if (isVariableBlock(source)) return rewriteVariableBlock(source, id, edits)
	if (!isTableExpression(source)) return source
	const table = readTableSource(source)
	if (table?.role !== 'row') return source
	let column = 0
	// Preserve separators, spacing, comments, escaped quotes and empty arguments.
	const end = source.length - table.suffix.length
	return source.slice(0, end).replace(/"(?:\\.|[^"\\])*"|;/g, token => {
		if (token === ';') { column++; return token }
		const changes = edits.get(id + '#' + column)
		if (!changes?.length) return token
		let cell = table.cells[column]
		for (const edit of [...changes].sort((a, b) => b.from - a.from)) {
			cell = cell.slice(0, edit.from) + edit.insert + cell.slice(edit.to)
		}
		if (cell.length > TABLE_CELL_MAX) throw new Error(t('cocalculator', 'The formula exceeds the cell size limit.'))
		return JSON.stringify(cell)
	}) + table.suffix
}
