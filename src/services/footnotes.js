export const FOOTNOTE_REF_PATTERN = /(?<!\\)\[\^([a-zA-Z0-9_-]+)\]/g
export const FOOTNOTE_DEF_PATTERN = /^\s*\[\^([a-zA-Z0-9_-]+)\]:\s*([\s\S]*)$/

/**
 * Checks whether a line starts with a footnote definition [^id]: ...
 * @param {string} text
 * @returns {boolean}
 */
export function isFootnoteDefinition(text) {
	if (!text || !text.includes('[^')) return false
	return FOOTNOTE_DEF_PATTERN.test(text)
}

/**
 * Parses a footnote definition line into its components.
 * @param {string} text
 * @returns {{ id: string, content: string, label: string, raw: string, from: number, to: number, contentFrom: number } | null}
 */
export function parseFootnoteDefinition(text) {
	if (!text) return null
	const match = FOOTNOTE_DEF_PATTERN.exec(text)
	if (!match) return null
	const id = match[1]
	const content = match[2]
	const labelMatch = /^\s*\[\^[^\]]+\]:\s*/.exec(text)
	const contentFrom = labelMatch ? labelMatch[0].length : 0
	return {
		id,
		content,
		label: text.slice(0, contentFrom),
		raw: text,
		from: 0,
		to: text.length,
		contentFrom,
	}
}

/**
 * Finds all footnote references [^id] in the given text.
 * @param {string} text
 * @returns {Array<{ id: string, raw: string, from: number, to: number }>}
 */
export function findFootnoteReferences(text) {
	if (!text || !text.includes('[^')) return []
	const results = []
	for (const match of text.matchAll(FOOTNOTE_REF_PATTERN)) {
		results.push({
			id: match[1],
			raw: match[0],
			from: match.index,
			to: match.index + match[0].length,
		})
	}
	return results
}

/**
 * Scans lines or text and collects all footnote definitions indexed by id.
 * @param {string[]|string} input
 * @returns {Record<string, { id: string, content: string, lineIndex: number, lineText: string }>}
 */
export function collectFootnoteDefinitions(input) {
	const lines = Array.isArray(input) ? input : String(input || '').split('\n')
	const map = {}
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		const def = parseFootnoteDefinition(line)
		if (def && !map[def.id]) {
			map[def.id] = {
				id: def.id,
				content: def.content,
				lineIndex: i,
				lineText: line,
			}
		}
	}
	return map
}

/**
 * Determines the next available integer footnote ID (e.g. '1', '2', '3'...)
 * @param {string|string[]} input
 * @returns {string}
 */
export function nextAvailableFootnoteId(input) {
	const text = Array.isArray(input) ? input.join('\n') : String(input || '')
	const usedNumbers = new Set()
	const numPattern = /\[\^(\d+)\]/g
	for (const match of text.matchAll(numPattern)) {
		const n = parseInt(match[1], 10)
		if (Number.isInteger(n) && n > 0) {
			usedNumbers.add(n)
		}
	}
	let next = 1
	while (usedNumbers.has(next)) {
		next++
	}
	return String(next)
}

/**
 * Formats a footnote reference.
 * @param {string|number} id
 * @returns {string}
 */
export function formatFootnoteReference(id) {
	return `[^${id}]`
}

/**
 * Formats a footnote definition.
 * @param {string|number} id
 * @param {string} [content='']
 * @returns {string}
 */
export function formatFootnoteDefinition(id, content = '') {
	return `[^${id}]: ${content}`
}

/**
 * Calculates CodeMirror changes and selection to insert a footnote reference
 * at a given range (e.g. from slash command) and append its definition at the
 * end of the document.
 *
 * @param {{ length: number, lines: number, line: Function }} doc
 * @param {{ from: number, to: number, id: string|number, content?: string }} options
 * @returns {{ changes: Array<{ from: number, to: number, insert: string }>, selection: { anchor: number } }}
 */
export function insertFootnotePlan(doc, { from, to, id, content = '' }) {
	const footnoteId = String(id || '1').trim().replace(/[^a-zA-Z0-9_-]/g, '') || '1'
	const rawRef = formatFootnoteReference(footnoteId)
	const trimmedContent = (content || '').trim()
	const defLine = formatFootnoteDefinition(footnoteId, trimmedContent)

	const hasPrecedingSpace = from > 0 && (typeof doc.sliceString === 'function' ? doc.sliceString(from - 1, from) : '') === ' '
	const refInsert = hasPrecedingSpace ? rawRef : (' ' + rawRef)
	const cursorAnchor = hasPrecedingSpace ? (from - 1) : from

	if (to >= doc.length) {
		return {
			changes: [{ from, to, insert: refInsert + '\n' + defLine }],
			selection: { anchor: cursorAnchor },
		}
	}

	const lastLine = doc.line(doc.lines)
	if (lastLine.text.trim() === '' && lastLine.from >= to) {
		return {
			changes: [
				{ from, to, insert: refInsert },
				{ from: lastLine.from, to: lastLine.to, insert: defLine },
			],
			selection: { anchor: cursorAnchor },
		}
	}

	return {
		changes: [
			{ from, to, insert: refInsert },
			{ from: doc.length, to: doc.length, insert: '\n' + defLine },
		],
		selection: { anchor: cursorAnchor },
	}
}

