import { translate as t } from '@nextcloud/l10n'
// Table rows are ordinary source lines. A block is the contiguous header, data
// rows and footer; sums are derived and never stored beside the line.
import { tableRowPixels, tableWidthRatio } from './table-layout.js'

export const TABLE_COLUMN_MIN = 2
export const TABLE_COLUMN_MAX = 100
export const TABLE_CELL_MAX = 180
const TABLE_LINE_MAX = 30000

export const FOOTER_KINDS = {
	sum: { id: 'sum', label: 'Summe', symbol: '∑', fnDe: 'tabellensumme', fnEn: 'tablefooter' },
	average: { id: 'average', label: 'Durchschnitt', symbol: 'Ø', fnDe: 'tabellendurchschnitt', fnEn: 'tableaverage' },
	median: { id: 'median', label: 'Median', symbol: 'x̃', fnDe: 'tabellenmedian', fnEn: 'tablemedian' },
	min: { id: 'min', label: 'Minimum', symbol: 'Min', fnDe: 'tabellenminimum', fnEn: 'tablemin' },
	max: { id: 'max', label: 'Maximum', symbol: 'Max', fnDe: 'tabellenmaximum', fnEn: 'tablemax' },
	count: { id: 'count', label: 'Anzahl', symbol: '#', fnDe: 'tabellenanzahl', fnEn: 'tablecount' },
}

export const FOOTER_OPTIONS = Object.values(FOOTER_KINDS)

const ROLES = new Map([
	['tabellenkopf', 'header'],
	['tableheader', 'header'],
	['tabellenzeile', 'row'],
	['tablerow', 'row'],
	['tabellensumme', 'footer'],
	['tablefooter', 'footer'],
	['tabellendurchschnitt', 'footer'],
	['tableaverage', 'footer'],
	['tabellenmedian', 'footer'],
	['tablemedian', 'footer'],
	['tabellenminimum', 'footer'],
	['tablemin', 'footer'],
	['tabellenmaximum', 'footer'],
	['tablemax', 'footer'],
	['tabellenanzahl', 'footer'],
	['tablecount', 'footer'],
])

const FOOTER_FN_KINDS = new Map([
	['tabellensumme', 'sum'],
	['tablefooter', 'sum'],
	['tabellendurchschnitt', 'average'],
	['tableaverage', 'average'],
	['tabellenmedian', 'median'],
	['tablemedian', 'median'],
	['tabellenminimum', 'min'],
	['tablemin', 'min'],
	['tabellenmaximum', 'max'],
	['tablemax', 'max'],
	['tabellenanzahl', 'count'],
	['tablecount', 'count'],
])

const TABLE_EXPRESSION_RE = /^(?:tabellenkopf|tableheader|tabellenzeile|tablerow|tabellensumme|tablefooter|tabellendurchschnitt|tableaverage|tabellenmedian|tablemedian|tabellenminimum|tablemin|tabellenmaximum|tablemax|tabellenanzahl|tablecount)\s*\(/iu
const TABLE_KEYWORD_RE = /^\s*(tabellenkopf|tableheader|tabellenzeile|tablerow|tabellensumme|tablefooter|tabellendurchschnitt|tableaverage|tabellenmedian|tablemedian|tabellenminimum|tablemin|tabellenmaximum|tablemax|tabellenanzahl|tablecount)\s*\(/iu

export const isTableExpression = source => TABLE_EXPRESSION_RE.test(String(source || '').trim())

export function tableKeywordRole(source) {
	const match = TABLE_KEYWORD_RE.exec(String(source || ''))
	return match ? ROLES.get(match[1].toLowerCase()) : null
}

export function tableKeywordFooterKind(source) {
	const match = TABLE_KEYWORD_RE.exec(String(source || ''))
	return match ? (FOOTER_FN_KINDS.get(match[1].toLowerCase()) || 'sum') : null
}

export function invalidTableMessage(role) {
	if (role === 'header') return t('cocalculator', 'Invalid table header.')
	if (role === 'footer') return t('cocalculator', 'Invalid table total.')
	return t('cocalculator', 'Invalid table row.')
}

export function tableCell(value) {
	// JSON.stringify escapes cell breaks, keeping the table on one source line.
	return String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, TABLE_CELL_MAX)
}

// Textareas keep Up/Down inside explicit cell lines until the outer edge.
export function tableCellAtVerticalEdge(text, start, end, direction) {
	if (start == null || end == null || start !== end) return false
	return direction < 0 ? !text.slice(0, start).includes('\n') : !text.slice(end).includes('\n')
}

export function tableSource(role, cells = [], kind = 'sum') {
	if (role === 'footer') {
		const fn = FOOTER_KINDS[kind]?.fnDe || 'tabellensumme'
		const list = cells.slice(0, TABLE_COLUMN_MAX)
		if (!list.length) return `${fn}()`
		return `${fn}(${list.map(() => JSON.stringify('')).join('; ')})`
	}
	const name = role === 'header' ? 'tabellenkopf' : 'tabellenzeile'
	const list = (cells.length ? cells : ['']).slice(0, TABLE_COLUMN_MAX).map(cell => JSON.stringify(tableCell(cell)))
	return `${name}(${list.join('; ')})`
}

export function tableBlockSource(columns) {
	const count = clampColumns(columns)
	const cells = Array(count).fill('')
	return `${tableSource('header', cells)}\n${tableSource('row', cells)}\n${tableSource('footer', cells)}`
}

function clampColumns(count) {
	const value = Number(count)
	if (!Number.isInteger(value)) return 3
	return Math.min(TABLE_COLUMN_MAX, Math.max(TABLE_COLUMN_MIN, value))
}

function parseCell(argument) {
	if (!argument) return ''
	const value = JSON.parse(argument)
	if (typeof value !== 'string' || value.length > TABLE_CELL_MAX || /[\u0000-\u0009\u000b-\u001f\u007f]/.test(value)) return null
	return value
}

export function readTableSource(source) {
	const text = String(source || '')
	if (text.length > TABLE_LINE_MAX) return null
	const prefix = TABLE_KEYWORD_RE.exec(text)
	if (!prefix) return null
	const fn = prefix[1].toLowerCase()
	const role = ROLES.get(fn)
	const kind = FOOTER_FN_KINDS.get(fn) || (role === 'footer' ? 'sum' : null)
	let depth = 1, quoted = false, escaped = false, start = prefix[0].length
	const args = []
	for (let index = start; index < text.length; index++) {
		const char = text[index]
		if (quoted) {
			if (escaped) escaped = false
			else if (char === '\\') escaped = true
			else if (char === '"') quoted = false
			continue
		}
		if (char === '"') { quoted = true; continue }
		if (char === '(') { depth++; continue }
		if (char === ')' && --depth === 0) {
			const suffix = text.slice(index + 1)
			if (suffix.trim() && !/^(?:\/\/|#)/.test(suffix.trim())) return null
			const tail = text.slice(start, index).trim()
			if (args.length || tail) args.push(tail)
			if (args.length > TABLE_COLUMN_MAX) return null
			if (role === 'footer' && !args.length) return { role, ...(kind ? { kind } : {}), cells: [], prefix: prefix[0].match(/^\s*/)[0], suffix }
			if (!args.length) return null
			try {
				const cells = args.map(parseCell)
				if (cells.some(cell => cell === null)) return null
				return { role, ...(kind ? { kind } : {}), cells, prefix: prefix[0].match(/^\s*/)[0], suffix }
			} catch { return null }
		}
		if (depth === 1 && char === ',') return null
		if (depth === 1 && char === ';') { args.push(text.slice(start, index).trim()); start = index + 1 }
	}
	return null
}

export function tableSections(lines) {
	const sections = []
	let current = null
	const flush = () => {
		if (current) {
			current.footer = current.footers?.length ? current.footers[0] : null
			sections.push(current)
		}
		current = null
	}
	lines.forEach((line, index) => {
		const parsed = readTableSource(line)
		if (!parsed) { flush(); return }
		if (parsed.role === 'header') {
			flush()
			current = { start: index, end: index, header: index, rows: [], footers: [], footer: null }
			return
		}
		if (parsed.role === 'footer') {
			if (!current) {
				current = { start: index, end: index, header: null, rows: [], footers: [index], footer: index }
			} else {
				if (!current.footers) current.footers = []
				current.footers.push(index)
				current.footer = current.footers[0]
				current.end = index
			}
			return
		}
		if (!current || (current.footers && current.footers.length > 0)) {
			flush()
			current = { start: index, end: index, header: null, rows: [index], footers: [], footer: null }
			return
		}
		current.rows.push(index)
		current.end = index
	})
	flush()
	return sections
}

// A sum without its own columns follows the widest data row. Zero means there is nothing to sum.
function legacyFooterColumns(section, lines) {
	let widest = 0
	for (const index of section.rows) {
		const row = readTableSource(lines[index])
		if (row) widest = Math.max(widest, row.cells.length)
	}
	return widest ? Math.min(TABLE_COLUMN_MAX, widest) : 0
}

export function footerSumCount(section, lines) {
	const parsed = section?.footer == null ? null : readTableSource(lines[section.footer])
	if (!parsed) return 0
	return parsed.cells.length || legacyFooterColumns(section, lines)
}

export function tableColumnMap(lines) {
	const columns = new Map()
	for (const section of tableSections(lines)) {
		const legacy = legacyFooterColumns(section, lines)
		for (let index = section.start; index <= section.end; index++) {
			const parsed = readTableSource(lines[index])
			if (!parsed) continue
			columns.set(index, parsed.role === 'footer' && !parsed.cells.length ? legacy || TABLE_COLUMN_MIN : parsed.cells.length)
		}
	}
	return columns
}

// The right corner is free when this line extends past the table line beside it.
// The left edge stays put, because every row starts at the same side.
export function tableEndOverhang(lines, widths = [], available = 0) {
	const columns = tableColumnMap(lines)
	const overhang = new Map()
	columns.forEach((_, index) => {
		const extent = i => !columns.has(i) ? 0 : available > 0
			? tableRowPixels(columns.get(i), widths[i], available)
			: tableWidthRatio(columns.get(i), widths[i])
		const own = extent(index), above = extent(index - 1), below = extent(index + 1)
		if ((above && above < own) || (below && below < own)) overhang.set(index, { top: Boolean(above && above < own), bottom: Boolean(below && below < own) })
	})
	return overhang
}

// A new slash line adopts the column count of the table line directly above it.
export function tableColumnsAbove(lines, lineNumber) {
	const index = lineNumber - 2
	if (index < 0 || index >= lines.length) return null
	return tableColumnMap(lines).get(index) || null
}

export function resizeTableLine(lines, lineIndex, nextCount) {
	if (!Number.isInteger(nextCount) || nextCount < TABLE_COLUMN_MIN || nextCount > TABLE_COLUMN_MAX) return null
	const parsed = readTableSource(lines[lineIndex])
	if (!parsed) return null
	const current = tableColumnMap(lines).get(lineIndex)
	if (!current || current === nextCount) return null
	const cells = parsed.role === 'footer'
		? Array(nextCount).fill('')
		: parsed.cells.length >= nextCount
			? parsed.cells.slice(0, nextCount)
			: parsed.cells.concat(Array(nextCount - parsed.cells.length).fill(''))
	const text = `${parsed.prefix}${tableSource(parsed.role, cells, parsed.kind)}${parsed.suffix}`
	if (text === lines[lineIndex]) return null
	return { count: nextCount, changes: [{ index: lineIndex, text }] }
}
