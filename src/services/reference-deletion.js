import { translate as t } from '@nextcloud/l10n'
import { mapInlineEdits } from './inline-annotations.js'
import { calculationRows, rewriteVariableBlock } from './variable-blocks.js'
import { parseReferenceId } from './line-references.js'
import { calculate, formatSourceValue } from '../engine.js'
import { serializeDocument, snapshotDocument, setContainerText } from '../document.js'

// Capture values from the original sheet, then replace only calculation tokens
// that survive the proposed deletion. Notes and trailing comments stay verbatim.
export function planReferenceDeletion(document, { containerId, text, lineIds, lineNotes, inlineNotes, lineColors, tableColors, tableBorders, tableWidths }) {
	const candidate = snapshotDocument(document)
	const source = candidate.containers.find(area => area.id === containerId)
	if (!source) throw new Error(t('cocalculator', 'The calculation area no longer exists.'))
	const removed = new Set(source.lineIds.filter(id => !lineIds.includes(id)))
	setContainerText(source, text, [...lineIds], lineNotes, inlineNotes, lineColors, source.timers || {}, tableColors ?? source.tableColors ?? {}, tableBorders ?? source.tableBorders ?? {}, tableWidths ?? source.tableWidths ?? {})
	const before = calculate(document.containers, document.settings, { currencyRates: document.currencyRates })
	const originalRows = new Map(before.flatMap(area => calculationRows(area.rows).map(row => [row.id, row])))
	const after = calculate(candidate.containers, candidate.settings, { currencyRates: candidate.currencyRates })
	let replaced = 0
	for (const area of after) {
		const container = candidate.containers.find(item => item.id === area.id)
		const lines = container.text.split('\n')
		const edits = new Map()
		for (const row of calculationRows(area.rows)) {
			const references = (row.references || []).filter(reference => {
				const parsed = parseReferenceId(reference.id)
				return removed.has(reference.id) || (parsed.column !== null && removed.has(parsed.lineId))
			})
			for (const reference of references.sort((a, b) => b.sourceFrom - a.sourceFrom)) {
				const parsed = parseReferenceId(reference.id)
				const target = originalRows.get(parsed.lineId)
				let targetVal = target?.value
				if (parsed.column !== null && target?.table?.cells) {
					targetVal = target.table.cells[parsed.column - 1]?.value
				}
				if (!targetVal || target.error) throw new Error(t('cocalculator', 'At least one source has no valid result. Its value cannot be copied.'))
				const literal = formatSourceValue(targetVal, document.settings)
				const from = reference.sourceFrom, to = from + reference.to - reference.from
				if (row.entryId) {
					if (!edits.has(row.id)) edits.set(row.id, [])
					edits.get(row.id).push({ from, to, insert: '(' + literal + ')' })
					replaced++
					continue
				}
				if (container.inlineNotes?.[row.id]) container.inlineNotes[row.id] = mapInlineEdits(container.inlineNotes[row.id], lines[row.index], [{ from, to, insert: `(${literal})` }])
				lines[row.index] = lines[row.index].slice(0, from) + `(${literal})` + lines[row.index].slice(to)
				replaced++
			}
		}
		if (edits.size) for (const row of area.rows) {
			if (row.block) lines[row.index] = rewriteVariableBlock(lines[row.index], row.id, edits)
		}
		container.text = lines.join('\n')
	}
	if (!replaced) throw new Error(t('cocalculator', 'The affected references no longer exist.'))
	serializeDocument(candidate)
	for (const area of calculate(candidate.containers, candidate.settings, { currencyRates: candidate.currencyRates })) for (const row of calculationRows(area.rows)) {
		if (row.kind !== 'chart' && row.error && !originalRows.get(row.id)?.error) throw new Error(t('cocalculator', 'Copying the value would cause a calculation error: {area} · line {line}: {error}', { area: area.alias, line: row.index + 1, error: row.error }, { escape: false }))
	}
	return { containers: candidate.containers, replaced }
}
