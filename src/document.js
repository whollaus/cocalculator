import { translate as t } from '@nextcloud/l10n'
import { MAX_CONTAINERS, presetLayout, remapLayoutAreas, validateLayout } from './services/area-layout.js'
export { MAX_CONTAINERS } from './services/area-layout.js'
import { createLineIds, LINE_ID_PATTERN, parseReferenceId, referenceOccurrences, referenceToken } from './services/line-references.js'
import { MAX_CONTAINER_CHARS } from './services/source-constraints.js'
import { readVariableBlock, variableBlockSource } from './services/variable-blocks.js'
import { MAX_LINE_NOTE_CHARS, notesForIds } from './services/annotations.js'
import { inlineNotesForIds, mapInlineEdits, validateInlineNotes } from './services/inline-annotations.js'
import { maskTags } from './services/tags.js'
import {
	colorsForIds, validateLineColors,
	tableColorsForIds, validateTableColors,
	tableBordersForIds, validateTableBorders,
	tableWidthsForIds, validateTableWidths,
	collapsedSectionsForIds, validateCollapsedSections,
} from './services/row-metadata.js'
import { DEFAULT_SHEET_ICON, isSheetIcon } from './services/sheet-icons.js'
import { validateSurfaceColor } from './services/surface-colors.js'
import { validateCurrencyRates, copyCurrencyRates } from './services/currency-rates.js'
import { readCounterSource } from './services/counter-rows.js'
import { readTimerSource, stopTimers, timersForIds, validateTimers } from './services/timer-rows.js'
import { validateChartColors } from './services/chart-colors.js'
import { readChartSource } from './services/chart-rows.js'
import { readTableSource } from './services/table-rows.js'

export const DOCUMENT_FORMAT = 'cocalculator'
export const DOCUMENT_VERSION = 12
export const ENGINE_VERSION = 13
export const MAX_DOCUMENT_BYTES = 1_000_000
export { MAX_CALC_LINES, MAX_CONTAINER_CHARS, MAX_LINE_CHARS } from './services/source-constraints.js'
export const MAX_LINE_TOKENS = 400

const uuid = () => globalThis.crypto?.randomUUID?.() ?? `local-${Date.now()}-${Math.random().toString(16).slice(2)}`

export function createDocument() {
	const container = { id: uuid(), alias: 'c1', title: '', note: '', color: null, showTotal: false, collapsed: false, text: '', lineIds: createLineIds(''), lineNotes: {}, inlineNotes: {}, lineColors: {}, tableColors: {}, tableBorders: {}, tableWidths: {}, timers: {}, collapsedSections: {} }
	return {
		format: DOCUMENT_FORMAT,
		version: DOCUMENT_VERSION,
		engineVersion: ENGINE_VERSION,
		currencyRates: {},
		id: uuid(),
		title: '',
		icon: DEFAULT_SHEET_ICON,
		color: null,
		updatedAt: new Date().toISOString(),
		settings: {
			formLocked: false,
			numberFormat: 'de-AT',
			rounding: 'half-away-from-zero',
			timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
		},
		layout: presetLayout([container.id]),
		containers: [container],
	}
}

export const hasContent = document => Boolean(document.title.trim()) || document.containers.some(container =>
	container.text.trim() || container.title.trim() || container.note?.trim()
	|| Object.keys(container.lineNotes || {}).length || Object.keys(container.lineColors || {}).length)

const shortTitle = text => String(text || '').trim().replace(/\s+/g, ' ').slice(0, 120)
const technicalTitleLine = line =>
	/^---(?:\s|$)/.test(line)
	|| /^@\{/.test(line)
	|| /(?:^|:\s*)(?:subtotal|total)\(\)\s*$/i.test(line)
	|| /^[\p{L}_][\p{L}\p{N}_]*\s*=/u.test(line)
	|| /^[\p{L}_][\p{L}\p{N}_]*\s*\(/u.test(line)
	|| /^[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?\s*[+\-*/^%]/u.test(line)
	|| /^https?:\/\//i.test(line)

export function sheetTitle(document, emptyTitle = 'Neues Blatt') {
	if (document.title.trim()) return shortTitle(document.title)
	let fallback = ''
	for (const container of document.containers) {
		for (const source of container.text.split('\n')) {
			const line = maskTags(source).trim()
			if (!line) continue
			if (/^#+(?:\s+|$)/.test(line)) {
				const heading = shortTitle(line.replace(/^#+\s*/, ''))
				if (heading) return heading
				continue
			}
			if (line.startsWith('//')) {
				const note = shortTitle(line.slice(2))
				if (note) return note
				continue
			}
			const block = readVariableBlock(line)
			if (block?.title.trim()) return shortTitle(block.title)
			const chart = readChartSource(line)
			if (chart) { if (chart.title.trim()) return shortTitle(chart.title); continue }
			const counter = readCounterSource(line)
			if (counter?.title.trim()) return shortTitle(counter.title)
			const timer = readTimerSource(line)
			if (timer?.title.trim()) return shortTitle(timer.title)
			const table = readTableSource(line)
			if (table?.role === 'header') {
				const label = table.cells.map(cell => shortTitle(cell)).find(Boolean)
				if (label) return label
				continue
			}
			if (table) continue
			if (technicalTitleLine(line)) continue
			const label = /^([^:]+):\s*.+$/.exec(line)?.[1]
			if (label && /\p{L}/u.test(label)) return shortTitle(label)
			if (/\p{L}/u.test(line) && !/^\d/.test(line)) return shortTitle(line)
			fallback ||= shortTitle(line)
		}
	}
	return fallback || emptyTitle
}

export function validateDocument(value) {
	if (!value || value.format !== DOCUMENT_FORMAT || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, DOCUMENT_VERSION].includes(value.version) || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, ENGINE_VERSION].includes(value.engineVersion) || typeof value.id !== 'string' || typeof value.title !== 'string' || typeof value.updatedAt !== 'string' || !Array.isArray(value.containers) || value.containers.length < 1 || value.containers.length > MAX_CONTAINERS) {
		throw new Error(t('cocalculator', 'The sheet uses an unknown or damaged format.'))
	}
	if (value.version >= 9 && !isSheetIcon(value.icon)) throw new Error(t('cocalculator', 'Invalid sheet icon.'))
	if (value.version >= 10) validateSurfaceColor(value.color)
	validateCurrencyRates(value.currencyRates)
	validateChartColors(value.chartColors)
	if (!value.settings || !['de-AT', 'de-DE', 'en-US'].includes(value.settings.numberFormat) || value.settings.rounding !== 'half-away-from-zero' || typeof value.settings.timezone !== 'string') {
		throw new Error(t('cocalculator', 'Invalid calculation settings for this sheet.'))
	}
	if (value.settings.formLocked !== undefined && typeof value.settings.formLocked !== 'boolean') {
		throw new Error(t('cocalculator', 'Invalid sheet lock.'))
	}
	if (value.version < 3 && (!value.layout || value.layout.type !== 'grid' || ![1, 2].includes(value.layout.columns))) {
		throw new Error(t('cocalculator', 'Invalid sheet layout.'))
	}
	const ids = new Set(), aliases = new Set(), lineIds = new Set(), inlineIds = new Set()
	for (const container of value.containers) {
		if (!container || typeof container.id !== 'string' || ids.has(container.id) || typeof container.alias !== 'string' || !/^c[1-9]\d*$/.test(container.alias) || aliases.has(container.alias) || typeof container.title !== 'string' || typeof container.text !== 'string') {
			throw new Error(t('cocalculator', 'The sheet contains an invalid calculation area.'))
		}
		if (container.text.length > MAX_CONTAINER_CHARS) throw new Error(t('cocalculator', 'A calculation area exceeds the size limit.'))
		if (container.note !== undefined && (typeof container.note !== 'string' || container.note.length > MAX_LINE_NOTE_CHARS)) throw new Error(t('cocalculator', 'The area note is invalid or exceeds 10,000 characters.'))
		if (container.showTotal !== undefined && typeof container.showTotal !== 'boolean') throw new Error(t('cocalculator', 'Invalid grand total setting.'))
		if (container.collapsed !== undefined && typeof container.collapsed !== 'boolean') throw new Error(t('cocalculator', 'Invalid collapse setting.'))
		if (value.version >= 10) validateSurfaceColor(container.color, true)
		if (value.version >= 2) {
			if (!Array.isArray(container.lineIds) || container.lineIds.length !== container.text.split('\n').length) {
				throw new Error(t('cocalculator', 'The stored row IDs do not match the sheet.'))
			}
			for (const id of container.lineIds) {
				if (typeof id !== 'string' || !LINE_ID_PATTERN.test(id) || lineIds.has(id)) {
					throw new Error(t('cocalculator', 'The stored row IDs do not match the sheet.'))
				}
				lineIds.add(id)
			}
		}
		if (value.version >= 4 && container.lineNotes !== undefined) {
			if (!container.lineNotes || typeof container.lineNotes !== 'object' || Array.isArray(container.lineNotes)
				|| Object.entries(container.lineNotes).some(([id, text]) => !container.lineIds.includes(id) || typeof text !== 'string' || text.length > MAX_LINE_NOTE_CHARS)) {
				throw new Error(t('cocalculator', 'Invalid stored row annotations.'))
			}
		}
		if (value.version >= 5 && container.inlineNotes !== undefined) validateInlineNotes(container.inlineNotes, container.lineIds, container.text.split('\n'), inlineIds)
		// Older table fills stored clear in the line-color map. Drop it so those sheets still open.
		if (container.lineColors && typeof container.lineColors === 'object' && !Array.isArray(container.lineColors)) {
			for (const [id, color] of Object.entries(container.lineColors)) if (color === 'clear') delete container.lineColors[id]
		}
		if (value.version >= 8 && container.lineColors !== undefined) validateLineColors(container.lineColors, container.lineIds)
		if (container.tableColors === undefined) container.tableColors = {}
		else validateTableColors(container.tableColors, Array.isArray(container.lineIds) ? container.lineIds : [])
		if (container.tableBorders === undefined) container.tableBorders = {}
		else validateTableBorders(container.tableBorders, Array.isArray(container.lineIds) ? container.lineIds : [])
		if (container.tableWidths === undefined) container.tableWidths = {}
		else validateTableWidths(container.tableWidths, Array.isArray(container.lineIds) ? container.lineIds : [])
		if (container.collapsedSections === undefined) container.collapsedSections = {}
		else validateCollapsedSections(container.collapsedSections, Array.isArray(container.lineIds) ? container.lineIds : [])
		if (value.version >= 12) {
			if (container.timers === undefined) container.timers = {}
			validateTimers(container.timers, container.lineIds, container.text.split('\n'))
		}
		ids.add(container.id)
		aliases.add(container.alias)
	}
	if (value.version >= 3) validateLayout(value.layout, [...ids])
	if (value.version === DOCUMENT_VERSION && value.engineVersion === ENGINE_VERSION) return value
	const migrated = JSON.parse(JSON.stringify(value))
	if (value.version === 1) {
		for (const container of migrated.containers) container.lineIds = createLineIds(container.text)
	}
	if (value.version < 3) migrated.layout = presetLayout([...ids], value.layout.columns === 1 ? 'column' : 'grid')
	if (value.version < 4) for (const container of migrated.containers) container.lineNotes = {}
	if (value.version < 5) for (const container of migrated.containers) container.inlineNotes = {}
	if (value.version < 8) for (const container of migrated.containers) container.lineColors = {}
	if (value.version < 9) migrated.icon = DEFAULT_SHEET_ICON
	if (value.version < 10) {
		migrated.color = null
		for (const container of migrated.containers) container.color = null
	}
	if (value.version < 11) migrated.currencyRates = {}
	if (value.version < 12) for (const container of migrated.containers) container.timers = {}
	migrated.version = DOCUMENT_VERSION
	migrated.engineVersion = ENGINE_VERSION
	// Engine version 1 always parsed German numbers, even if en-US was stored.
	// Preserve those established results during the explicit engine migration.
	if (value.engineVersion === 1 && migrated.settings.numberFormat === 'en-US') migrated.settings.numberFormat = 'de-AT'
	return migrated
}

export function parseDocumentJson(source, name) {
	try {
		return JSON.parse(source)
	} catch (cause) {
		const message = name
			? t('cocalculator', 'The file “{name}” does not contain valid JSON.', { name }, { escape: false, sanitize: false })
			: t('cocalculator', 'The file does not contain valid JSON.')
		throw new Error(message, { cause })
	}
}

export function parseDocument(source) {
	return validateDocument(parseDocumentJson(source))
}

export function serializeDocument(document) {
	const source = JSON.stringify(validateDocument(document), null, 2) + '\n'
	if (new TextEncoder().encode(source).byteLength > MAX_DOCUMENT_BYTES) {
		throw new Error(t('cocalculator', 'The sheet exceeds the 1 MB save limit.'))
	}
	return source
}

export function snapshotDocument(document) {
	// Sheets are JSON data; this also unwraps Vue's nested reactive proxies.
	return parseDocument(serializeDocument(document))
}

export function cloneDocument(document) {
	const copy = snapshotDocument(document)
	copy.id = uuid()
	copy.title = t('cocalculator', '{title} – copy', { title: sheetTitle(copy, t('cocalculator', 'New sheet')) }, { escape: false, sanitize: false })
	copy.updatedAt = new Date().toISOString()
	const remappedIds = new Map(copy.containers.flatMap(container => container.lineIds.map(id => [id, uuid()])))
	const areaIds = new Map(copy.containers.map(container => [container.id, uuid()]))
	copy.containers = copy.containers.map(container => ({ ...container, id: areaIds.get(container.id) }))
	copy.layout = remapLayoutAreas(copy.layout, areaIds)
	remapDocumentLineIds(copy, remappedIds)
	for (const container of copy.containers) container.timers = stopTimers(container.timers)
	return copy
}

export function remapDocumentLineIds(document, remappedIds) {
	if (document.chartColors) {
		const sourceId = id => {
			const [source, ...period] = id.split(':')
			const parsed = parseReferenceId(source)
			const mapped = remappedIds.get(source) || (parsed.column !== null && remappedIds.has(parsed.lineId) ? `${remappedIds.get(parsed.lineId)}_c${parsed.column}` : source)
			return [mapped, ...period].join(':')
		}
		document.chartColors = Object.fromEntries(Object.entries(document.chartColors).map(([id, colors]) =>
			[remappedIds.get(id) || id, Object.fromEntries(Object.entries(colors).map(([key, color]) => [sourceId(key), color]))]))
	}
	document.currencyRates = Object.fromEntries(Object.entries(copyCurrencyRates(document.currencyRates)).map(([id, rates]) => [remappedIds.get(id) || id, rates]))
	for (const container of document.containers) {
		container.lineNotes = Object.fromEntries(Object.entries(container.lineNotes || {}).map(([id, text]) => [remappedIds.get(id) || id, text]))
		container.lineColors = Object.fromEntries(Object.entries(container.lineColors || {}).map(([id, color]) => [remappedIds.get(id) || id, color]))
		container.tableColors = Object.fromEntries(Object.entries(container.tableColors || {}).map(([id, color]) => [remappedIds.get(id) || id, color]))
		container.tableBorders = Object.fromEntries(Object.entries(container.tableBorders || {}).map(([id, border]) => [remappedIds.get(id) || id, border]))
		container.tableWidths = Object.fromEntries(Object.entries(container.tableWidths || {}).map(([id, width]) => [remappedIds.get(id) || id, width]))
		container.collapsedSections = Object.fromEntries(Object.entries(container.collapsedSections || {}).map(([id, val]) => [remappedIds.get(id) || id, val]))
		const inline = []
		container.text = container.text.split('\n').map((text, index) => {
			const id = container.lineIds[index]
			const block = readVariableBlock(text)
			if (block) {
				let changed = false
				for (const entry of block.entries) {
					const edits = remappedReferences(entry.expression, remappedIds)
					if (edits.length) changed = true
					for (const edit of edits.reverse()) entry.expression = entry.expression.slice(0, edit.from) + edit.insert + entry.expression.slice(edit.to)
				}
				if (changed) {
					text = variableBlockSource(block)
					if (!readVariableBlock(text)) throw new Error(t('cocalculator', 'The variable block exceeds the calculation limits.'))
				}
			}
			const edits = remappedReferences(text, remappedIds)
			const ranges = mapInlineEdits(container.inlineNotes?.[id], text, edits)
			if (ranges.length) inline.push([remappedIds.get(id) || id, ranges])
			for (const edit of edits.reverse()) text = text.slice(0, edit.from) + edit.insert + text.slice(edit.to)
			return text
		}).join('\n')
		container.inlineNotes = Object.fromEntries(inline)
		container.lineIds = container.lineIds.map(id => remappedIds.get(id) || id)
		container.timers = timersForIds(Object.fromEntries(Object.entries(container.timers || {}).map(([id, state]) => [remappedIds.get(id) || id, state])), container.lineIds, container.text.split('\n'))
	}
}

function remappedReferences(text, remappedIds) {
	const edits = []
	for (const reference of referenceOccurrences(text)) {
		const parsed = parseReferenceId(reference.id)
		if (remappedIds.has(reference.id)) {
			edits.push({ from: reference.from, to: reference.to, insert: referenceToken(remappedIds.get(reference.id)) })
		} else if (parsed.column !== null && remappedIds.has(parsed.lineId)) {
			edits.push({ from: reference.from, to: reference.to, insert: referenceToken(`${remappedIds.get(parsed.lineId)}_c${parsed.column}`) })
		}
	}
	return edits
}

export function setContainerText(container, text, lineIds = createLineIds(text), lineNotes = container.lineNotes || {}, inlineNotes = container.inlineNotes || {}, lineColors = container.lineColors || {}, timers = container.timers || {}, tableColors = container.tableColors || {}, tableBorders = container.tableBorders || {}, tableWidths = container.tableWidths || {}, collapsedSections = container.collapsedSections || {}) {
	const lines = text.split('\n')
	container.text = text
	container.lineIds = lineIds
	container.lineNotes = notesForIds(lineNotes, lineIds)
	container.inlineNotes = inlineNotesForIds(inlineNotes, lineIds, lines)
	container.lineColors = colorsForIds(lineColors, lineIds)
	container.timers = timersForIds(timers, lineIds, lines)
	container.tableColors = tableColorsForIds(tableColors, lineIds)
	container.tableBorders = tableBordersForIds(tableBorders, lineIds)
	container.tableWidths = tableWidthsForIds(tableWidths, lineIds)
	container.collapsedSections = collapsedSectionsForIds(collapsedSections, lineIds)
}

export function safeFilename(title) {
	const base = shortTitle(title)
		.replace(/[\\/:*?"<>|]/g, '-')
		.replace(/^\.+|\.+$/g, '')
		.trim()
	return `${(base || 'Neues Blatt').slice(0, 90)}.cocalc`
}
