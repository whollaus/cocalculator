import { translate as t } from '@nextcloud/l10n'
import { readVariableBlock } from './variable-blocks.js'
import { readCounterSource } from './counter-rows.js'
import { codeSpanRanges, lineTags, maskTags, quotedRanges, trailingCommentIndex } from './tags.js'

import { createLineId } from './source-constraints.js'
export { createLineId, LINE_ID_PATTERN } from './source-constraints.js'
export const createLineIds = text => text.split('\n').map(createLineId)
export const referenceToken = id => `@{${id}}`

export function referenceOccurrences(text) {
	if (!text.includes('@{')) return []
	const strings = quotedRanges(text)
	return [...text.matchAll(/@\{([a-zA-Z0-9_-]{1,80})\}/g)]
		.filter(match => !strings.some(range => match.index >= range.from && match.index < range.to))
		.map(match => ({ id: match[1], from: match.index, to: match.index + match[0].length }))
}

// Markdown links and inline code keep their literal source.
function literalReferenceRanges(text) {
	const code = text.includes('`') ? codeSpanRanges(text) : []
	const links = text.matchAll(/(?:https?:\/\/|mailto:)[^\s<>")]+|\[[^\[\]]*\]\([^()\s]+\)/gi)
	return code.concat(Array.from(links, match => ({ from: match.index, to: match.index + match[0].length })))
}

export function noteReferenceOccurrences(text) {
	const references = referenceOccurrences(text)
	if (!references.length) return references
	const literals = literalReferenceRanges(text)
	return references.filter(ref => !literals.some(range => ref.from >= range.from && ref.from < range.to))
}

export function referenceLabel(source, line = 1) {
	const counter = readCounterSource(source)
	if (counter) return (counter.title || t('cocalculator', 'Counter')).slice(0, 80)
	const assignment = /^\s*([\p{L}_][\p{L}\p{N}_]*)\s*=(?!=)/u.exec(source)
	const label = /^\s*([^:@]+):/.exec(source)
	return (assignment?.[1] || label?.[1]?.trim() || t('cocalculator', 'Row {row}', { row: line }, { escape: false, sanitize: false })).slice(0, 80)
}

function rowTarget(area, areaTitle, row, format, column = 0) {
	const line = row.index + 1
	if (column) {
		const cell = row.table.cells[column - 1]
		const header = cell.header?.trim()
		return {
			id: row.id + '_c' + column, containerId: area.id, alias: area.alias, areaTitle, line,
			label: header ? t('cocalculator', 'Sum of {header}', { header }, { escape: false, sanitize: false }) : t('cocalculator', 'Table total for column {column}', { column }, { escape: false, sanitize: false }),
			source: t('cocalculator', 'Table total: {column}', { column: header || t('cocalculator', 'Column {column}', { column }, { escape: false, sanitize: false }) }, { escape: false, sanitize: false }),
			value: cell.result || (cell.value ? format(cell.value) : ''), error: cell.error || '',
		}
	}
	return {
		id: row.id, containerId: area.id, alias: area.alias, areaTitle, line,
		label: referenceLabel(row.source, line), source: row.source,
		value: row.value && row.kind !== 'bar' ? (row.kind === 'calculation' ? row.result : format(row.value)) : '', error: row.error,
	}
}

export function collectReferenceTargets(areas, containers, format) {
	const targets = []
	for (const [i, area] of areas.entries()) {
		const title = containers[i].title
		for (const row of area.rows) {
			targets.push(rowTarget(area, title, row, format))
			if (row.kind === 'table-footer') for (let column = 1; column <= (row.table?.cells?.length || 0); column++) {
				targets.push(rowTarget(area, title, row, format, column))
			}
		}
	}
	return targets
}

// A visible reference normally needs a single label. Index row positions once
// and build display strings only for the sources actually used by the editor.
export function createReferenceIndex(areas, containers, format, areaIndexes = new WeakMap()) {
	const indexes = areas.map((area, i) => {
		let rows = areaIndexes.get(area)
		if (!rows) {
			rows = new Map()
			for (const row of area.rows) {
				rows.set(row.id, row)
				if (row.kind === 'table-footer') for (let column = 1; column <= (row.table?.cells?.length || 0); column++) {
					rows.set(row.id + '_c' + column, row)
				}
			}
			areaIndexes.set(area, rows)
		}
		return { rows, area, title: containers[i].title }
	})
	const targets = new Map()
	return {
		get(id) {
			if (targets.has(id)) return targets.get(id)
			for (let i = indexes.length - 1; i >= 0; i--) {
				const { rows, area, title } = indexes[i]
				const row = rows.get(id)
				if (!row) continue
				const column = id === row.id ? 0 : Number(id.slice(row.id.length + 2))
				const target = rowTarget(area, title, row, format, column)
				targets.set(id, target)
				return target
			}
		},
		*values() {
			const seen = new Set()
			for (const { rows } of indexes) for (const id of rows.keys()) {
				if (seen.has(id)) continue
				seen.add(id)
				yield this.get(id)
			}
		},
	}
}

export function readableReferenceSource(source, targets) {
	for (const reference of referenceOccurrences(source).reverse()) source = source.slice(0, reference.from) + `[${(Array.isArray(targets) ? targets.find(target => target.id === reference.id) : targets.get(reference.id))?.label || t('cocalculator', 'Missing source')}]` + source.slice(reference.to)
	return source
}

export function referenceCompletion(text, cursor, targets, currentId) {
	if (quotedRanges(text.slice(0, cursor) + '"').some(range => cursor > range.from && cursor < range.to)) return null
	const tags = lineTags(text)
	if (tags.some(tag => cursor > tag.from && cursor <= tag.to)) return null
	text = maskTags(text, tags)
	if (/^\s*(?:#+(?:\s|$)|\/\/|---(?:\s|$))/.test(text)) return null
	const comment = trailingCommentIndex(text)
	if (comment >= 0 && cursor > comment) return null
	const match = /@([\p{L}\p{N}_ .-]*)$/u.exec(text.slice(0, cursor))
	if (!match) return null
	const from = cursor - match[0].length
	// Check the address only at the active @, even on long lines with several references.
	if (/[\p{L}\p{N}_.+-]/u.test(text.charAt(from - 1)) && /^[\p{L}\p{N}-]+\.[\p{L}\p{N}-]+/u.test(text.slice(from + 1))) return null
	if (literalReferenceRanges(text).some(range => from >= range.from && from < range.to)) return null
	const query = match[1].toLocaleLowerCase('de')
	const index = Array.isArray(targets) ? new Map(targets.map(target => [target.id, target])) : targets
	const options = []
	for (const target of index.values()) {
		if (target.id === currentId || !target.value || target.error) continue
		const expression = readableReferenceSource(target.source, index)
		if (!`${target.label} ${target.alias} ${target.areaTitle || ''} ${expression}`.toLocaleLowerCase('de').includes(query)) continue
		options.push({ label: expression, insert: referenceToken(target.id), value: target.value, alias: target.alias,
			line: target.line, expression, source: t('cocalculator', '{area} · row {row}: {source}', { area: target.areaTitle || target.alias, row: target.line, source: expression }, { escape: false, sanitize: false }) })
		if (options.length === 12) break
	}

	return options.length ? { kind: 'reference', from, to: cursor, prefix: match[0], options } : null
}

export function parseReferenceId(id) {
	const match = /^(.*)_c(\d+)$/.exec(id)
	return match ? { lineId: match[1], column: Number(match[2]) } : { lineId: id, column: null }
}

export function indexReferenceUses(uses) {
	const positions = new Map()
	for (const [i, use] of uses.entries()) {
		const { lineId } = parseReferenceId(use.targetId)
		for (const id of new Set([use.targetId, lineId])) {
			if (!positions.has(id)) positions.set(id, [])
			positions.get(id).push(i)
		}
	}
	return {
		forRows(ids) {
			const matching = new Set()
			for (const id of ids) for (const i of positions.get(id) || []) matching.add(i)
			return [...matching].sort((a, b) => a - b).map(i => uses[i])
		},
	}
}

export function survivingReferenceUses(uses, removedIds, containerId, nextText, nextIds) {
	const affected = (Array.isArray(uses) ? indexReferenceUses(uses) : uses).forRows(removedIds)
	if (!affected.length) return []
	const lines = nextText.split('\n')
	const positions = new Map(nextIds.map((id, i) => [id, i]))
	return affected.filter(use => {
		if (use.containerId !== containerId) return true
		if (!positions.has(use.id)) return false
		const line = lines[positions.get(use.id)] || ''
		const source = use.entryId ? readVariableBlock(line)?.entries.find(entry => entry.id === use.entryId)?.expression : line
		return source && referenceOccurrences(source).some(ref => ref.id === use.targetId)
	})
}
