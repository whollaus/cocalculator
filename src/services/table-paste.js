import { translate as t } from '@nextcloud/l10n'
import { TABLE_CELL_MAX, TABLE_COLUMN_MAX, TABLE_COLUMN_MIN, tableCell, tableSource, readTableSource } from './table-rows.js'
import { MAX_CALC_LINES, MAX_CONTAINER_CHARS } from '../document.js'

export class TablePasteError extends Error {}

function checkedRows(rows, minRows = 2, rectangular = false) {
	if (!rows || rows.length < minRows) return null
	if (rows.length > MAX_CALC_LINES) throw new TablePasteError(t('cocalculator', 'The pasted table has too many rows.'))
	const width = Math.max(...rows.map(row => row.length))
	if (width < TABLE_COLUMN_MIN) return null
	if (width > TABLE_COLUMN_MAX) throw new TablePasteError(t('cocalculator', 'A table can have up to {max} columns.', { max: TABLE_COLUMN_MAX }))
	if (rectangular && rows.some(row => row.length !== width && !(row.length === 1 && row[0] === ''))) return null
	return rows.map(row => {
		const cells = row.map(value => {
			// Keep whitespace and quoted newlines; never silently truncate pasted cells.
			if (value.length > TABLE_CELL_MAX) throw new TablePasteError(t('cocalculator', 'A table cell can contain up to {max} characters.', { max: TABLE_CELL_MAX }))
			if (tableCell(value) !== value) throw new TablePasteError(t('cocalculator', 'This table cell contains unsupported control characters.'))
			return tableCell(value)
		})
		while (cells.length < width) cells.push('')
		return cells
	})
}

// Read records before splitting lines: spreadsheet cells may themselves contain
// quoted newlines, delimiters and doubled quotes. Only the final record terminator
// is ignored, while interior empty records are retained.
function delimitedRows(text, delimiter) {
	if (typeof text !== 'string' || !text.includes(delimiter)) return null
	if (text.length > MAX_CONTAINER_CHARS) throw new TablePasteError(t('cocalculator', 'The pasted table data is too large.'))
	const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
	const rows = []
	let row = [], cell = '', quoted = false, closed = false, separated = false
	const field = () => { row.push(cell); cell = ''; closed = false }
	for (let index = 0; index < source.length; index++) {
		const char = source[index]
		if (quoted) {
			if (char === '"' && source[index + 1] === '"') { cell += '"'; index++ }
			else if (char === '"') { quoted = false; closed = true }
			else cell += char
		} else if (char === delimiter) {
			separated = true
			field()
		} else if (char === '\n') {
			field(); rows.push(row); row = []
		} else if (char === '"' && !cell && !closed) quoted = true
		else if (closed) {
			if (char !== ' ') return null
		} else cell += char
	}
	if (quoted || !separated) return null
	if (cell || row.length || !source.endsWith('\n')) { field(); rows.push(row) }
	return rows
}

export function parseTsvTable(text, { minRows = 2 } = {}) {
	const rows = delimitedRows(text, '\t')
	// Tabs used only to indent otherwise single-column code are not a table.
	if (rows?.some(row => row.length < TABLE_COLUMN_MIN && row[0] !== '')) return null
	return checkedRows(rows, minRows)
}

export function parseCsvTable(text) {
	for (const delimiter of [';', ',']) {
		const rows = delimitedRows(text, delimiter)
		// A semicolon inside a quoted comma-CSV cell is not a delimiter.
		const parsed = checkedRows(rows, 2, true)
		if (parsed) return parsed
	}
	return null
}

export function parseMarkdownTable(text) {
	if (typeof text !== 'string' || !text.includes('|')) return null
	if (text.length > MAX_CONTAINER_CHARS) throw new TablePasteError(t('cocalculator', 'The pasted table data is too large.'))
	const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
	const rows = []
	for (const line of lines) {
		if (/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(line)) continue
		if (!line.includes('|')) return null
		const cells = line.replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'))
		if (cells.length < TABLE_COLUMN_MIN) return null
		rows.push(cells)
	}
	return checkedRows(rows)
}

export function parseTableData(text, options) {
	if (!text || typeof text !== 'string') return null
	if (text.length > MAX_CONTAINER_CHARS) throw new TablePasteError(t('cocalculator', 'The pasted table data is too large.'))
	// Native copied source rows contain semicolons too. They must remain source,
	// not be reinterpreted as an unrelated CSV table on paste.
	if (text.split(/\r?\n/).some(line => readTableSource(line))) return null
	return parseTsvTable(text, options) || parseMarkdownTable(text) || parseCsvTable(text)
}

// Tabs unambiguously indicate spreadsheet columns even in a single-row paste.
// Plain multiline text remains one cell, rather than unexpectedly creating rows.
export function parseTableCellClipboard(text) {
	if (typeof text !== 'string') return null
	// Commas/semicolons in a cell are ordinary text (including decimal numbers
	// on several lines). CSV auto-import belongs to the plain editor, not a cell.
	const rows = parseTsvTable(text, { minRows: 1 }) || (/^\s*\|?\s*:?-+:?\s*\|/m.test(text) ? parseMarkdownTable(text) : null)
	if (!rows && text.includes('\t')) throw new TablePasteError(t('cocalculator', 'The table data on the clipboard is invalid.'))
	return rows
}

/**
 * Converts parsed rows into CoCalculator source lines:
 * tabellenkopf(...)
 * tabellenzeile(...)
 * tabellensumme(...)
 */
export function tableDataToBlockSource(rows) {
	if (!Array.isArray(rows) || rows.length < 2) return null

	const headerCells = rows[0]
	const dataRows = rows.slice(1)
	const colCount = headerCells.length

	// If the last row is a static summary row (e.g. "Gesamt", "Summe", "Total"),
	// drop it so tabellensumme() computes the sum live without double-counting!
	const lastRow = dataRows[dataRows.length - 1]
	const firstCell = String(lastRow?.[0] || '').trim().toLowerCase()
	const isSummaryRow = ['gesamt', 'summe', 'total'].includes(firstCell)

	const effectiveDataRows = isSummaryRow && dataRows.length > 1
		? dataRows.slice(0, -1)
		: dataRows

	const lines = []
	lines.push(tableSource('header', headerCells))
	for (const row of effectiveDataRows) {
		lines.push(tableSource('row', row))
	}
	lines.push(tableSource('footer', Array(colCount).fill('')))

	return lines.join('\n')
}

/**
 * Converts pasted clipboard text directly into a table block source string,
 * or returns null if not table data.
 */
export function parseTableClipboardToBlock(text) {
	const rows = parseTableData(text)
	if (!rows) return null
	return tableDataToBlockSource(rows)
}
