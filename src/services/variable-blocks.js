import { translate as t } from '@nextcloud/l10n'
import { isPaletteColor } from './color-palette.js'
import { createLineId, LINE_ID_PATTERN, MAX_CALC_LINES, MAX_CONTAINER_CHARS, MAX_LINE_CHARS } from './source-constraints.js'

export const newVariableEntry = () => ({ id: createLineId(), name: '', expression: '' })
export const newVariableBlock = () => ({ title: '', collapsed: false, entries: [] })
export const isVariableBlock = source => /^\s*variables\(\{/.test(source)
const singleLine = (value, limit) => typeof value === 'string' && value.length <= limit && !/[\r\n\u2028\u2029]/.test(value)

// Only source fields belong in a sheet. Each entry keeps its identity on edits
// and is qualified by the line ID so a copied block can reuse its local IDs.
// Preserve the optional color of earlier blocks on edits. New blocks have no color.
export function variableBlockSource({ title, color, collapsed, entries }) {
	return 'variables(' + JSON.stringify({
		title, color, collapsed, entries: entries.map(({ id, name, expression }) => ({ id, name, expression })),
	}) + ')'
}

export function readVariableBlock(source) {
	if (!isVariableBlock(source) || source.length > MAX_CONTAINER_CHARS || !source.trimEnd().endsWith(')')) return null
	try {
		const block = JSON.parse(source.trim().slice('variables('.length, -1))
		if (!singleLine(block.title, 180) || (block.color !== undefined && !isPaletteColor(block.color)) || typeof block.collapsed !== 'boolean'
			|| !Array.isArray(block.entries) || block.entries.length > MAX_CALC_LINES) return null
		const seen = new Set()
		for (const entry of block.entries) {
			if (!entry || typeof entry.id !== 'string' || !LINE_ID_PATTERN.test(entry.id) || seen.has(entry.id)
				|| !singleLine(entry.name, MAX_LINE_CHARS) || !singleLine(entry.expression, MAX_LINE_CHARS)) return null
			seen.add(entry.id)
		}
		return block
	} catch { return null }
}

export const variableEntryId = (lineId, entryId) => lineId + ':' + entryId

// Calculations, moves and F2 work with individual definitions. Only the editor
// and line metadata address the enclosing physical row.
export function calculationRows(rows) {
	return rows.some(row => row.definitions) ? rows.flatMap(row => row.definitions || row) : rows
}

// Keep hints local to the block. A missing reference inside a longer formula
// or a failed dependency still needs its original calculation diagnostic.
export function variableEntryResult(row) {
	if (row.error) {
		if (!row.name || row.nameError) return { nameError: row.error }
		const text = row.expression.trim()
		const reference = row.variableReferences?.[0]
		if (row.ast?.type === 'ref' && reference?.line === null && reference.name === text && !text.includes('.')) {
			return { valueError: t('cocalculator', 'Unknown variable “{name}”. Enter a number, a formula or "{name}" for text.', { name: text }, { escape: false, sanitize: false }) }
		}
		if (!row.ast && /^[\p{L}\p{M}]+(?: +[\p{L}\p{M}]+)+$/u.test(text)) {
			return { valueError: t('cocalculator', 'Put text in double quotes, for example "{text}".', { text }, { escape: false, sanitize: false }) }
		}
		return { valueError: row.error }
	}
	const showResult = row.variableReferences?.length || row.references?.length || !['number', 'unit', 'percent', 'string', 'boolean'].includes(row.ast?.type)
	return { preview: showResult ? row.result : '' }
}

export function rewriteVariableBlock(source, lineId, replacements) {
	const block = readVariableBlock(source)
	if (!block) return source
	let changed = false
	for (const entry of block.entries) {
		const edits = replacements.get(variableEntryId(lineId, entry.id))
		if (!edits?.length) continue
		changed = true
		// Coordinates refer to the unescaped "name = expression" definition.
		const expressionFrom = entry.name.length + 3
		for (const edit of [...edits].sort((a, b) => b.from - a.from)) {
			const key = edit.from < expressionFrom ? 'name' : 'expression'
			const offset = key === 'name' ? 0 : expressionFrom
			entry[key] = entry[key].slice(0, edit.from - offset) + edit.insert + entry[key].slice(edit.to - offset)
		}
	}
	if (!changed) return source
	const next = variableBlockSource(block)
	if (!readVariableBlock(next)) throw new Error(t('cocalculator', 'The variable block exceeds the calculation limits.'))
	return next
}
