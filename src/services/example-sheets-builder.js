import { createDocument, setContainerText } from '../document.js'
import { inputFieldTitle, inputFieldToken } from './inline-annotations.js'
import { createLineId, referenceToken } from './line-references.js'

export function createAreaBuilder() {
	const keyToId = new Map()
	const rows = []
	const id = key => {
		if (!keyToId.has(key)) keyToId.set(key, createLineId())
		return keyToId.get(key)
	}
	const ref = key => referenceToken(id(key))
	const add = spec => {
		const rowSpec = typeof spec === 'string' ? { text: spec } : spec
		const rowId = rowSpec.key ? id(rowSpec.key) : createLineId()
		rows.push({ ...rowSpec, id: rowId })
		return rowId
	}
	const apply = container => {
		const lines = []
		const lineIds = []
		const lineNotes = {}
		const inlineNotes = {}
		const lineColors = {}
		const timers = {}
		const tableColors = {}
		const tableWidths = {}

		for (const row of rows) {
			let text = row.text ?? ''
			const annotations = []

			if (Array.isArray(row.inputs) && row.inputs.length) {
				for (const input of row.inputs) {
					const marker = `{{${input.placeholder}}}`
					const index = text.indexOf(marker)
					if (index < 0) throw new Error(`Missing input placeholder ${marker}`)
					const fieldId = createLineId()
					const token = inputFieldToken(fieldId)
					text = text.slice(0, index) + token + text.slice(index + marker.length)
					annotations.push({
						id: fieldId,
						from: index,
						to: index + token.length,
						type: 'input',
						title: inputFieldTitle(input.title || ''),
						description: '',
						value: String(input.value ?? ''),
					})
				}
			}

			if (Array.isArray(row.inlineNotes) && row.inlineNotes.length) {
				for (const note of row.inlineNotes) {
					const index = text.indexOf(note.match)
					if (index < 0) throw new Error(`Missing inline note target "${note.match}"`)
					annotations.push({
						id: createLineId(),
						from: index,
						to: index + note.match.length,
						type: 'note',
						title: note.title,
						description: note.description || '',
						color: note.color || 'blue',
					})
				}
			}

			if (Array.isArray(row.formats) && row.formats.length) {
				for (const format of row.formats) {
					const index = text.indexOf(format.match)
					if (index < 0) throw new Error(`Missing format target "${format.match}"`)
					const style = Object.fromEntries(Object.entries(format).filter(([key, val]) => key !== 'match' && val !== undefined))
					annotations.push({
						id: createLineId(),
						from: index,
						to: index + format.match.length,
						type: 'format',
						...style,
					})
				}
			}

			if (annotations.length) {
				annotations.sort((a, b) => a.from - b.from || a.to - b.to)
				inlineNotes[row.id] = annotations
			}
			if (row.note) lineNotes[row.id] = row.note
			if (row.color) lineColors[row.id] = row.color
			if (row.tableColor) tableColors[row.id] = row.tableColor
			if (row.tableWidth) tableWidths[row.id] = row.tableWidth
			if (row.timer) timers[row.id] = { elapsedMs: row.timer.elapsedMs, startedAt: row.timer.startedAt ?? null }

			lines.push(text)
			lineIds.push(row.id)
		}

		setContainerText(container, lines.join('\n'), lineIds, lineNotes, inlineNotes, lineColors, timers, tableColors, {}, tableWidths)
	}

	return { id, ref, add, apply }
}

export function createBaseDocument({ title, icon, now, timezone, numberFormat = 'de-AT' }) {
	const doc = createDocument()
	const timestamp = now.toISOString()
	doc.title = title
	doc.icon = icon
	doc.color = null
	doc.updatedAt = timestamp
	doc.settings.numberFormat = numberFormat
	doc.settings.formLocked = false
	if (timezone) doc.settings.timezone = timezone
	return doc
}
