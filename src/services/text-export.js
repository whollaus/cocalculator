import { translate as t } from '@nextcloud/l10n'
import { readBarSource } from './bar-rows.js'
import { readCalloutSource } from './callout-rows.js'
import { readCodeSource } from './code-rows.js'
import { readCounterSource } from './counter-rows.js'
import { isInputField } from './inline-annotations.js'
import { readableReferenceSource } from './line-references.js'
import { readTimerSource } from './timer-rows.js'

const INPUT_TOKEN_RE = /\?\{([a-zA-Z0-9_-]{1,80})\}/g

export function resolveTokens(text, inlineRanges = [], referenceTargets = []) {
	let result = String(text ?? '')
	if (Array.isArray(inlineRanges) && inlineRanges.length) {
		result = result.replace(INPUT_TOKEN_RE, (_token, id) => {
			const field = inlineRanges.find(range => range.id === id && isInputField(range))
			if (!field) return '…'
			const val = String(field.value ?? '').trim()
			if (val) return val
			const title = String(field.title ?? '').trim()
			return title ? `[${title}]` : '…'
		})
	}
	result = readableReferenceSource(result, referenceTargets)
	return result.replace(/\u2028/g, '\n')
}

function cleanCellText(source, referenceTargets) {
	return resolveTokens(String(source ?? '').trim(), [], referenceTargets)
}

function formatTableRow(row, referenceTargets) {
	const table = row.table
	if (!table) return resolveTokens(row.source, [], referenceTargets).trimEnd()
	if (table.role === 'header') {
		return (table.cells || []).map(cell => cell.source.trim()).join(' | ')
	}
	const cells = (table.cells || []).map(cell => {
		if (cell.isLabel) return String(cell.label || t('cocalculator', 'Sum'))
		if (cell.error) return `${cleanCellText(cell.source, referenceTargets)} (!)`
		return (cell.result || cell.source).trim()
	})
	const line = cells.join(' | ')
	const numericCells = (table.cells || []).filter(cell => cell.value && !cell.error)
	if (numericCells.length > 1 && row.result && !row.error && row.result !== '—') {
		return `${line} = ${row.result}`
	}
	return line
}

function formatChartRow(row) {
	const chart = row.chart
	if (!chart || chart.error) return null
	const title = String(chart.title || t('cocalculator', 'Chart')).trim() || t('cocalculator', 'Chart')
	const items = Array.isArray(chart.items) ? chart.items : []
	if (!items.length) return chart.empty ? `${title}: ${chart.empty}` : title
	const lines = [title]
	for (const item of items) {
		const value = item.targetText ? `${item.text} / ${item.targetText}` : item.text
		lines.push(`- ${item.label}: ${value}`)
	}
	return lines.join('\n')
}

export function formatRowWithResult(row, { inlineNotes = {}, referenceTargets = [], singleLine = false } = {}) {
	if (!row) return ''
	const ranges = (row.id && inlineNotes[row.id]) || []

	switch (row.kind) {
		case 'toc':
			return singleLine ? t('cocalculator', 'Table of contents') : null
		case 'table-header':
		case 'table-row':
		case 'table-footer':
			return formatTableRow(row, referenceTargets)
		case 'bar': {
			const parsed = readBarSource(row.source)
			const label = row.bar?.label || parsed?.label || t('cocalculator', 'Progress bar')
			if (row.result && !row.error) return `${label} = ${row.result}`
			if (row.bar?.fill != null && !row.error) return `${label} (${Math.round(row.bar.fill)} %)`
			return label
		}
		case 'timer': {
			const title = readTimerSource(row.source)?.title || t('cocalculator', 'Timer')
			return row.result && !row.error ? `${title} = ${row.result}` : title
		}
		case 'counter': {
			const title = readCounterSource(row.source)?.title || t('cocalculator', 'Counter')
			return row.result && !row.error ? `${title} = ${row.result}` : title
		}
		case 'habit': {
			const title = row.habitTitle || t('cocalculator', 'Tracker')
			return row.result && !row.error ? `${title} = ${row.result}` : title
		}
		case 'chart':
			return formatChartRow(row)
		case 'code':
			return readCodeSource(row.source)?.text ?? resolveTokens(row.source, ranges, referenceTargets)
		case 'variable-block':
			if (!row.block) return row.source
			return [row.block.title, ...row.block.entries.filter(entry => entry.name || entry.expression)
				.map(entry => resolveTokens(entry.name + ' = ' + entry.expression, [], referenceTargets))].filter(Boolean).join('\n')
		case 'callout': {
			const parsed = readCalloutSource(row.source)
			if (parsed && /^\s*(?:callout|infobox|info)\s*\(/iu.test(row.source || '')) {
				const title = resolveTokens(parsed.title || '', ranges, referenceTargets).trim()
				const body = resolveTokens(parsed.text || '', ranges, referenceTargets).trim()
				if (title && body) return body.includes('\n') ? `${title}\n${body}` : `${title}: ${body}`
				return title || body || ''
			}
			return resolveTokens(row.source, ranges, referenceTargets).trimEnd()
		}
		case 'callout-body':
			return resolveTokens(row.source, ranges, referenceTargets).trimEnd()
		case 'section':
			return String(row.source ?? '').trim()
		default:
			break
	}

	const rawSource = String(row.source ?? '')
	if (!rawSource.trim()) return ''

	if (row.result && row.result !== '—' && !row.error && row.kind !== 'definition') {
		if (Number.isInteger(row.commentFrom) && row.commentFrom >= 0) {
			const codePart = resolveTokens(rawSource.slice(0, row.commentFrom), ranges, referenceTargets).trimEnd()
			const commentPart = resolveTokens(rawSource.slice(row.commentFrom), ranges, referenceTargets).trim()
			return commentPart ? `${codePart} = ${row.result} ${commentPart}` : `${codePart} = ${row.result}`
		}
		return `${resolveTokens(rawSource, ranges, referenceTargets).trimEnd()} = ${row.result}`
	}

	return resolveTokens(rawSource, ranges, referenceTargets).trimEnd()
}

export function selectedLineRangeCoversContent(rows = [], startIndex = 0, endIndex = rows.length - 1) {
	let firstNonEmpty = -1
	let lastNonEmpty = -1
	for (let i = 0; i < rows.length; i++) {
		if (String(rows[i]?.source ?? '').trim()) {
			if (firstNonEmpty < 0) firstNonEmpty = i
			lastNonEmpty = i
		}
	}
	if (firstNonEmpty < 0) return false
	return startIndex <= firstNonEmpty && endIndex >= lastNonEmpty
}

export function formatRowsWithResults(rows = [], { inlineNotes = {}, referenceTargets = [], totalText = '', includeTotal = false, trimEmptyEdges = false } = {}) {
	const list = Array.isArray(rows) ? rows : []
	const singleLine = list.length === 1
	const lines = list
		.map(row => formatRowWithResult(row, { inlineNotes, referenceTargets, singleLine }))
		.filter(line => line !== null)

	if (trimEmptyEdges || (includeTotal && totalText && totalText !== '—')) {
		while (lines.length && lines[lines.length - 1] === '') lines.pop()
	}
	if (trimEmptyEdges) {
		while (lines.length && lines[0] === '') lines.shift()
	}

	if (includeTotal && totalText && totalText !== '—') {
		lines.push(t('cocalculator', 'Grand total: {value}', { value: totalText }, { escape: false, sanitize: false }))
	}

	return lines.join('\n')
}

export function formatAreaWithResults(container, area, { referenceTargets = [], totalText = '', includeTitle = false, fallbackTitle = '' } = {}) {
	const body = formatRowsWithResults(area?.rows || [], {
		inlineNotes: container?.inlineNotes || {},
		referenceTargets,
		totalText,
		includeTotal: Boolean(totalText && totalText !== '—'),
		trimEmptyEdges: true,
	})
	if (!body) return ''
	if (!includeTitle) return body
	const title = String(container?.title ?? '').trim() || String(fallbackTitle ?? '').trim()
	return title ? `${title}\n${body}` : body
}

export function formatSheetWithResults(containers = [], calculatedAreas = [], { sheetTitle = '', referenceTargets = [], areaTotalText = () => '' } = {}) {
	const multiple = containers.length > 1
	const parts = []
	for (let index = 0; index < containers.length; index++) {
		const container = containers[index]
		const area = calculatedAreas[index]
		const totalText = areaTotalText(container, area, index) || ''
		const text = formatAreaWithResults(container, area, {
			referenceTargets,
			totalText,
			includeTitle: multiple,
			fallbackTitle: index === 0 ? (sheetTitle || container?.alias || t('cocalculator', 'Area 1')) : (container?.alias || t('cocalculator', 'Area {area}', { area: index + 1 }, { escape: false, sanitize: false })),
		})
		if (text) parts.push(text)
	}
	return parts.join('\n\n')
}
