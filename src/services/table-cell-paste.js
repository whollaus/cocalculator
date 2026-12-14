import { translate as t } from '@nextcloud/l10n'
import { ChangeSet } from '@codemirror/state'
import { MAX_CALC_LINES, MAX_CONTAINER_CHARS, MAX_LINE_CHARS } from '../document.js'
import { readTableSource, tableSource, tableCell, TABLE_CELL_MAX, TABLE_COLUMN_MAX } from './table-rows.js'
import { TablePasteError } from './table-paste.js'

// Overwrite only the pasted rectangle. Extend data rows before a footer, a new
// header or ordinary text; never consume those following structures.
export function tableCellPasteChanges(doc, number, column, rows) {
	if (!Number.isInteger(number) || number < 1 || number > doc.lines || !Number.isInteger(column) || column < 0 || !rows?.length) return null
	const first = readTableSource(doc.line(number).text)
	if (!first || first.role === 'footer') return null
	if (rows.length > MAX_CALC_LINES) throw new TablePasteError(t('cocalculator', 'The pasted table has too many rows.'))
	if (rows.some(row => !Array.isArray(row) || !row.length || column + row.length > TABLE_COLUMN_MAX)) throw new TablePasteError(t('cocalculator', 'A table can have up to {max} columns.', { max: TABLE_COLUMN_MAX }))
	if (rows.some(row => row.some(cell => typeof cell !== 'string' || cell.length > TABLE_CELL_MAX))) throw new TablePasteError(t('cocalculator', 'A table cell can contain up to {max} characters.', { max: TABLE_CELL_MAX }))
	if (rows.some(row => row.some(cell => tableCell(cell) !== cell))) throw new TablePasteError(t('cocalculator', 'This table cell contains unsupported control characters.'))
	const changes = [], additions = []
	let current = number, extending = false
	for (const values of rows) {
		const line = current <= doc.lines ? doc.line(current) : null
		const parsed = !extending && line ? readTableSource(line.text) : null
		const existing = parsed && (current === number || parsed.role === 'row')
		if (!existing) extending = true
		const cells = existing ? parsed.cells.slice() : Array(Math.max(first.cells.length, column + values.length)).fill('')
		while (cells.length < column + values.length) cells.push('')
		cells.splice(column, values.length, ...values)
		const insert = existing ? `${parsed.prefix}${tableSource(parsed.role, cells)}${parsed.suffix}` : tableSource('row', cells)
		if (insert.length > MAX_LINE_CHARS) throw new TablePasteError(t('cocalculator', 'A pasted table row is too long.'))
		if (existing) {
			if (insert !== line.text) changes.push({ from: line.from, to: line.to, insert })
			current++
		} else additions.push(insert)
	}
	if (additions.length) {
		const atEnd = current > doc.lines
		changes.push({ from: atEnd ? doc.length : doc.line(current).from, insert: atEnd ? `\n${additions.join('\n')}` : `${additions.join('\n')}\n` })
	}
	if (!changes.length) return null
	const next = ChangeSet.of(changes, doc.length).apply(doc)
	if (next.length > MAX_CONTAINER_CHARS || next.lines > MAX_CALC_LINES) throw new TablePasteError(t('cocalculator', 'This area is full. Paste the data into another area.'))
	return changes
}
