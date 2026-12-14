import { translate as t } from '@nextcloud/l10n'
import { readTableSource } from './table-rows.js'
import { isTableColor, changeTableColor } from './table-colors.js'
import { isTableBorder, changeTableBorder } from './table-borders.js'
import { isTableWidth, changeTableWidth } from './table-widths.js'
import { ChangeSet, Text } from '@codemirror/state'
import { createLineId, LINE_ID_PATTERN, parseReferenceId, referenceOccurrences, referenceToken } from './line-references.js'
import { mapLineIds, restoreLineIds } from './line-identities.js'

export const TABLE_CLIPBOARD_TYPE = 'application/x-cocalculator-table-rows'
const appearances = { color: isTableColor, border: isTableBorder, width: isTableWidth }

// The row menu writes plain text to the system clipboard. Only the exact row
// still held by this sheet may supply its missing appearance metadata.
export function copiedLineTableClipboard(copiedLine, text) {
	if (!copiedLine || text !== `${copiedLine.text}\n` || !readTableSource(copiedLine.text)) return null
	return readTableClipboard(JSON.stringify({ text, sheetId: copiedLine.sheetId, rows: [{ offset: 0, id: copiedLine.id,
		color: copiedLine.tableColor ?? null, border: copiedLine.tableBorder ?? null,
		width: copiedLine.tableWidth ?? null,
	}] }), text)
}

export function tableClipboard(doc, ids, colors, borders, widths, from, to, linewise = false, sheetId) {
	const text = doc.sliceString(from, to), rows = [], lines = []
	if (text.length > 100_000) return null
	for (let number = doc.lineAt(from).number; number <= doc.lineAt(to).number; number++) {
		const line = doc.line(number)
		if (line.from < from || line.to > to || !line.text.trim()) continue
		const id = ids[number - 1]
		lines.push({ offset: line.from - from, id })
		if (!readTableSource(line.text)) continue
		rows.push({ offset: line.from - from, id, color: colors[id] || null, border: borders[id] || null, width: widths[id] || null })
	}
	return rows.length ? { text, rows, lines, linewise, sheetId } : null
}

export function readTableClipboard(source, text) {
	if (typeof source !== 'string' || source.length > 300_000 || typeof text !== 'string' || text.length > 100_000) return null
	try {
		const payload = JSON.parse(source)
		if (payload.text !== text || !Array.isArray(payload.rows) || !payload.rows.length || payload.rows.length > 1000) return null
		if (payload.sheetId != null && (typeof payload.sheetId !== 'string' || !payload.sheetId.length || payload.sheetId.length > 240)) return null
		const offsets = new Set(), ids = new Set()
		for (const row of payload.rows) {
			if (!row || !Number.isInteger(row.offset) || row.offset < 0 || row.offset >= text.length || offsets.has(row.offset)) return null
			if (row.offset && text[row.offset - 1] !== '\n') return null
			if (!readTableSource(text.slice(row.offset).split('\n', 1)[0])) return null
			if (Object.entries(appearances).some(([key, valid]) => row[key] != null && !valid(row[key]))) return null
			if (row.id != null && (typeof row.id !== 'string' || !LINE_ID_PATTERN.test(row.id) || ids.has(row.id))) return null
			if (row.id) ids.add(row.id)
			offsets.add(row.offset)
		}
		const lines = payload.lines ?? payload.rows.filter(row => row.id).map(({ offset, id }) => ({ offset, id }))
		if (!Array.isArray(lines) || lines.length > 1000) return null
		const lineOffsets = new Set(), lineIds = new Set()
		for (const line of lines) {
			if (!line || !Number.isInteger(line.offset) || line.offset < 0 || line.offset >= text.length || line.offset && text[line.offset - 1] !== '\n'
				|| typeof line.id !== 'string' || !LINE_ID_PATTERN.test(line.id) || lineIds.has(line.id) || lineOffsets.has(line.offset)) return null
			lineIds.add(line.id); lineOffsets.add(line.offset)
		}
		if (payload.rows.some(row => row.id && !lines.some(line => line.offset === row.offset && line.id === row.id))) return null
		return { text, rows: payload.rows.map(({ offset, id, color, border, width }) => ({ offset, ...(id ? { id } : {}), color, border, width })), lines: lines.map(({ offset, id }) => ({ offset, id })), linewise: payload.linewise === true, ...(payload.sheetId ? { sheetId: payload.sheetId } : {}) }
	} catch { return null }
}

// Named variables deliberately keep their spelling: the destination sheet owns
// their definitions. Only stable row/cell identities inside this copy are rebound.
export function prepareTableClipboard(payload, sheetId) {
	const remapped = new Map(), external = new Map(), edits = []
	const lines = (payload.lines || payload.rows.filter(row => row.id)).map(line => {
		const newId = createLineId()
		remapped.set(line.id, newId)
		return { offset: line.offset, id: line.id, newId }
	})
	const rows = payload.rows.map(row => {
		const newId = remapped.get(row.id) || createLineId()
		if (row.id) remapped.set(row.id, newId)
		return { ...row, newId }
	})
	const crossSheet = payload.sheetId && sheetId && payload.sheetId !== sheetId
	const rewrite = (source, base = null) => {
		for (const ref of referenceOccurrences(source).reverse()) {
			const parsed = parseReferenceId(ref.id)
			let mapped = remapped.get(ref.id)
			if (!mapped && remapped.has(parsed.lineId)) mapped = `${remapped.get(parsed.lineId)}_c${parsed.column}`
			if (!mapped && crossSheet) {
				// External cell sources were not copied. Keep them visibly missing,
				// even if a duplicated target file happens to reuse the old IDs.
				if (!external.has(ref.id)) external.set(ref.id, createLineId())
				mapped = external.get(ref.id)
			}
			if (mapped) {
				if (base !== null) edits.push({ from: base + ref.from, to: base + ref.to, insert: referenceToken(mapped) })
				source = source.slice(0, ref.from) + referenceToken(mapped) + source.slice(ref.to)
			}
		}
		return source
	}
	let offset = 0
	for (const line of payload.text.split('\n')) {
		const table = readTableSource(line)
		if (table?.role === 'row') {
			// Decode JSON cells first: their expression quotes are distinct from
			// the enclosing source quotes. Do not rewrite labels or comments.
			const body = line.slice(0, line.length - table.suffix.length)
			for (const match of body.matchAll(/"(?:[^"\\]|\\.)*"/g)) {
				const value = JSON.parse(match[0])
				if (!value.trimStart().startsWith('=')) continue
				const next = rewrite(value)
				if (next !== value) edits.push({ from: offset + match.index, to: offset + match.index + match[0].length, insert: JSON.stringify(next) })
			}
		} else if (!table) {
			rewrite(line, offset)
		}
		offset += line.length + 1
	}
	const changes = ChangeSet.of(edits, payload.text.length)
	const text = changes.apply(Text.of(payload.text.split('\n'))).toString()
	for (const line of lines) line.offset = changes.mapPos(line.offset, -1)
	// Rewritten IDs can grow a cell beyond the source limit. Reject atomically.
	for (const row of rows) {
		row.offset = changes.mapPos(row.offset, -1)
		if (!readTableSource(text.slice(row.offset).split('\n', 1)[0])) throw new Error(t('cocalculator', 'The copied cell reference exceeds the maximum cell size.'))
	}
	return { ...payload, text, rows, lines, edits, missingReferences: external.size }
}

export function pastedTableIdentityEffect(doc, ids, edit, payload) {
	const changes = ChangeSet.of(edit.changes, doc.length), newDoc = changes.apply(doc)
	const nextIds = mapLineIds({ startState: { doc }, newDoc, changes, effects: [], docChanged: true, isUserEvent: () => false }, ids)
	for (const row of [...payload.lines, ...payload.rows]) nextIds[newDoc.lineAt(edit.position + row.offset).number - 1] = row.newId
	return restoreLineIds.of(nextIds)
}

export function pastedTableEffects(position, payload) {
	return payload.rows.flatMap(row => [
		changeTableColor.of({ position: position + row.offset, color: row.color ?? null }),
		changeTableBorder.of({ position: position + row.offset, border: row.border ?? null }),
		changeTableWidth.of({ position: position + row.offset, width: row.width ?? null }),
	])
}
