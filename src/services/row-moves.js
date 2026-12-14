import { translate as t } from '@nextcloud/l10n'
import { calculate, expressionVariableReferences, formatValue } from '../engine.js'
import { snapshotDocument, validateDocument, serializeDocument, MAX_CALC_LINES } from '../document.js'
import { copyInlineNotes, mapInlineEdits } from './inline-annotations.js'
import { createLineId, readableReferenceSource, referenceLabel } from './line-references.js'
import { booleanLiteral } from './conditionals.js'
import { calendarQuery, temporalName } from './calendar-calculations.js'
import { simpleUnit } from './units.js'
import { binding, definitionsByArea, rewriteWidgetVariables, variableEditAreas } from './variable-bindings.js'
import { copyTimers } from './timer-rows.js'

export const captureContents = containers => containers.map(({ id, alias, text, lineIds, lineNotes, inlineNotes, lineColors, tableColors, tableBorders, tableWidths, timers, collapsedSections }) => ({ id, alias, text, lineIds: [...lineIds], lineNotes: { ...lineNotes }, inlineNotes: copyInlineNotes(inlineNotes), lineColors: { ...lineColors }, tableColors: { ...(tableColors || {}) }, tableBorders: { ...(tableBorders || {}) }, tableWidths: { ...(tableWidths || {}) }, timers: copyTimers(timers), collapsedSections: { ...(collapsedSections || {}) } }))
export const contentsFingerprint = containers => JSON.stringify(captureContents(containers))

export function selectedRowIds(doc, ranges, ids) {
	const selected = new Set()
	for (const range of ranges) {
		const first = doc.lineAt(range.from).number
		const lastLine = doc.lineAt(range.to)
		const last = range.to > range.from && range.to === lastLine.from ? lastLine.number - 1 : lastLine.number
		for (let line = first; line <= last; line++) if (ids[line - 1]) selected.add(ids[line - 1])
	}
	return ids.filter(id => selected.has(id))
}

function sourceRows(container) {
	return container.text.split('\n').map((text, index) => ({ text, id: container.lineIds[index], note: container.lineNotes?.[container.lineIds[index]], inline: container.inlineNotes?.[container.lineIds[index]], color: container.lineColors?.[container.lineIds[index]], tableColor: container.tableColors?.[container.lineIds[index]] || null, tableBorder: container.tableBorders?.[container.lineIds[index]] || null, tableWidth: container.tableWidths?.[container.lineIds[index]] || null, timer: container.timers?.[container.lineIds[index]] || null, collapsedSection: Boolean(container.collapsedSections?.[container.lineIds[index]]) }))
}

function assignRows(container, rows) {
	if (!rows.length) rows = [{ text: '', id: createLineId() }]
	container.text = rows.map(row => row.text).join('\n')
	container.lineIds = rows.map(row => row.id)
	container.lineNotes = Object.fromEntries(rows.filter(row => row.note).map(row => [row.id, row.note]))
	container.inlineNotes = Object.fromEntries(rows.filter(row => row.inline?.length).map(row => [row.id, row.inline]))
	container.lineColors = Object.fromEntries(rows.filter(row => row.color).map(row => [row.id, row.color]))
	container.tableColors = Object.fromEntries(rows.filter(row => row.tableColor).map(row => [row.id, row.tableColor]))
	container.tableBorders = Object.fromEntries(rows.filter(row => row.tableBorder).map(row => [row.id, row.tableBorder]))
	container.tableWidths = Object.fromEntries(rows.filter(row => row.tableWidth).map(row => [row.id, row.tableWidth]))
	container.timers = Object.fromEntries(rows.filter(row => row.timer).map(row => [row.id, { elapsedMs: row.timer.elapsedMs, startedAt: row.timer.startedAt ?? null }]))
	container.collapsedSections = Object.fromEntries(rows.filter(row => row.collapsedSection).map(row => [row.id, true]))
}

// Cut tickets stay in memory in the owning sheet. Clipboard text alone never
// supplies row identities or metadata from another document/application.
export function planRowCut(document, sourceId, rowIds) {
	const candidate = snapshotDocument(document)
	const source = candidate.containers.find(area => area.id === sourceId)
	const selected = new Set(rowIds)
	if (!source || !selected.size || selected.size !== rowIds.length || rowIds.some(id => !source.lineIds.includes(id))) throw new Error(t('cocalculator', 'The selected rows no longer exist.'))
	const rows = sourceRows(source), cut = rows.filter(row => selected.has(row.id))
	const beforeLine = rows.findIndex(row => selected.has(row.id)) + 1
	assignRows(source, rows.filter(row => !selected.has(row.id)))
	validateDocument(candidate)
	return { containers: candidate.containers, ticket: { sheetId: document.id, sourceId, beforeLine, rows: cut, text: cut.map(row => row.text).join('\n') + '\n' } }
}

export function planRowCutPaste(document, ticket, targetId, beforeLine) {
	if (!ticket || ticket.sheetId !== document.id || document.containers.some(area => area.lineIds.some(id => ticket.rows.some(row => row.id === id)))) return null
	const candidate = snapshotDocument(document)
	const source = candidate.containers.find(area => area.id === ticket.sourceId)
	const target = candidate.containers.find(area => area.id === targetId)
	if (!target) return null
	const targetRows = target.text === '' ? [] : sourceRows(target)
	if (!Number.isInteger(beforeLine) || beforeLine < 1 || beforeLine > targetRows.length + 1) throw new Error(t('cocalculator', 'Select a complete row as the insertion point.'))
	const movedIds = ticket.rows.map(row => row.id)
	if (source && source !== target) {
		// Reconstruct just the cut rows so the existing move planner can preserve
		// variable bindings too, without rolling back edits made after cutting.
		const rows = source.text === '' ? [] : sourceRows(source)
		rows.splice(Math.min(ticket.beforeLine - 1, rows.length), 0, ...ticket.rows)
		assignRows(source, rows)
		return planRowMove(candidate, { sourceId: source.id, targetId, rowIds: movedIds, beforeLine })
	}
	targetRows.splice(beforeLine - 1, 0, ...ticket.rows)
	assignRows(target, targetRows)
	validateDocument(candidate)
	serializeDocument(candidate)
	return { containers: candidate.containers, movedIds, issues: [] }
}

function moveCalculation(document) {
	return variableEditAreas(calculate(document.containers, document.settings, { currencyRates: document.currencyRates, chartColors: document.chartColors }))
}

const exactValue = row => row.value ? JSON.stringify([row.value.n.toString(), row.value.unit, row.value.percent, row.value.kind, row.value.text, row.value.seconds?.toString()]) : row.error || ''

export function planRowMove(document, { sourceId, targetId, rowIds, beforeLine }) {
	const candidate = snapshotDocument(document)
	const source = candidate.containers.find(area => area.id === sourceId)
	const target = candidate.containers.find(area => area.id === targetId)
	if (!source || !target || source === target) throw new Error(t('cocalculator', 'Select a different destination area.'))
	const selected = new Set(rowIds)
	if (!selected.size || selected.size !== rowIds.length || rowIds.some(id => !source.lineIds.includes(id))) throw new Error(t('cocalculator', 'The selected rows no longer exist.'))
	const targetRows = target.text === '' ? [] : sourceRows(target)
	if (!Number.isInteger(beforeLine) || beforeLine < 1 || beforeLine > targetRows.length + 1) throw new Error(t('cocalculator', 'Select an insertion point from 1 to {max}.', { max: targetRows.length + 1 }))
	const moved = sourceRows(source).filter(row => selected.has(row.id))
	assignRows(source, sourceRows(source).filter(row => !selected.has(row.id)))
	targetRows.splice(beforeLine - 1, 0, ...moved)
	assignRows(target, targetRows)
	if (target.text.split('\n').length > MAX_CALC_LINES) throw new Error(t('cocalculator', 'The destination area can contain up to 1,000 rows.'))

	const before = moveCalculation(document)
	const provisional = moveCalculation(candidate)
	const originalDefinitions = definitionsByArea(before)
	const nextDefinitions = definitionsByArea(provisional)
	const nextLocations = new Map(provisional.flatMap(area => area.rows.map(row => [row.id, { alias: area.alias, row }])))
	const replacements = new Map()
	let adjustedReferences = 0
	for (const area of before) for (const row of area.rows) {
		if (!['definition', 'calculation', 'bar'].includes(row.kind) || !row.expression) continue
		let references
		try { references = expressionVariableReferences(row.expression, document.settings) } catch { continue }
		const location = nextLocations.get(row.id)
		if (!location) continue
		for (const reference of references) {
			const original = binding(originalDefinitions, area.alias, reference.name)
			if (!original && !reference.name.includes('.') && (booleanLiteral(reference.name) !== undefined || temporalName(reference.name) || calendarQuery(reference.name) || simpleUnit(reference.name))) continue
			const next = binding(nextDefinitions, location.alias, reference.name)
			let name
			if (original?.id && original.id !== next?.id) {
				const destination = nextLocations.get(original.id)
				name = `${destination.alias}.${original.name}`
			} else if (!original && !reference.name.includes('.') && area.alias !== location.alias) {
				name = `${area.alias}.${reference.name}`
			}
			if (!name || name === reference.name) continue
			const offset = row.expressionFrom
			const edits = replacements.get(row.id) || []
			edits.push({ from: offset + reference.from, to: offset + reference.to, insert: name })
			replacements.set(row.id, edits)
			adjustedReferences++
		}
	}
	for (const area of candidate.containers) {
		area.text = sourceRows(area).map(row => {
			let text = rewriteWidgetVariables(row.text, row.id, replacements)
			if (row.inline?.length) area.inlineNotes[row.id] = mapInlineEdits(row.inline, text, replacements.get(row.id) || [])
			for (const edit of (replacements.get(row.id) || []).sort((a, b) => b.from - a.from)) text = text.slice(0, edit.from) + edit.insert + text.slice(edit.to)
			return text
		}).join('\n')
	}
	validateDocument(candidate)
	serializeDocument(candidate)
	const after = moveCalculation(candidate)
	const previousRows = new Map(before.flatMap(area => area.rows.map(row => [row.id, row])))
	const labels = after.flatMap(area => area.rows.map(row => ({ id: row.id, label: referenceLabel(row.source, row.index + 1) })))
	const issues = [], changes = []
	for (const area of after) {
		for (const row of area.rows) {
			const previous = previousRows.get(row.id)
			if (row.error && !previous?.error) issues.push(t('cocalculator', '{area} · line {line}: {error}', { area: area.alias, line: row.index + 1, error: row.error }, { escape: false }))
			if (previous && (exactValue(previous) !== exactValue(row) || previous.kind !== row.kind)) changes.push({
				id: row.id, source: readableReferenceSource(row.source, labels),
				before: previous.error || formatValue(previous.value, document.settings), after: row.error || formatValue(row.value, document.settings),
				area: area.alias, line: row.index + 1,
			})
		}
		if (area.error && !before.find(previous => previous.id === area.id)?.error) issues.push(`${area.alias}: ${area.error}`)
	}
	return { containers: candidate.containers, movedIds: moved.map(row => row.id), adjustedReferences, changes, issues: [...new Set(issues)] }
}

export function createMoveHistory(limit = 10, fingerprint = contentsFingerprint) {
	const entries = []
	let position = 0
	return {
		clear() { entries.length = 0; position = 0 },
		discardRedo() {
			if (position === entries.length) return false
			entries.splice(position)
			return true
		},
		record(entry) {
			entries.splice(position)
			entries.push(entry)
			if (entries.length > limit) entries.shift()
			position = entries.length
		},
		peek(direction, containers) {
			const entry = entries[direction === 'undo' ? position - 1 : position]
			const expected = direction === 'undo' ? entry?.after : entry?.before
			return expected && fingerprint(containers) === fingerprint(expected) ? entry : null
		},
		step(direction, containers) {
			const entry = this.peek(direction, containers)
			if (entry) position += direction === 'undo' ? -1 : 1
			return entry
		},
	}
}
