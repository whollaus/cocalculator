import { fileIdFromText, fileReferencePath } from './file-references.js'
import { markdownList } from './markdown-lists.js'
import { EMOJI_SHORTCODE_PATTERN, emojiForCode } from './emojis.js'
import { FOOTNOTE_REF_PATTERN, findFootnoteReferences, parseFootnoteDefinition, isFootnoteDefinition } from './footnotes.js'

export { FOOTNOTE_REF_PATTERN, isFootnoteDefinition, parseFootnoteDefinition }

export function safeNoteUrl(value) {
	try {
		const url = new URL(String(value || '').trim())
		return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : ''
	} catch {
		return ''
	}
}

function overlaps(range, ranges) {
	return ranges.some(other => range.from < other.to && range.to > other.from)
}

function collectEmphasis(text, from, to, formats) {
	const part = text.slice(from, to)
	const matched = []

	const addFormat = (range) => {
		if (!overlaps(range, matched)) {
			matched.push(range)
			return true
		}
		return false
	}

	// 1. Bold: **text** or __text__
	for (const pattern of [/\*\*([^*\n]+)\*\*/g, /__([^_\n]+)__/g]) {
		for (const match of part.matchAll(pattern)) {
			const start = from + match.index
			addFormat({ type: 'bold', from: start, to: start + match[0].length, delimiter: 2 })
		}
	}

	// 2. Strikethrough: ~~text~~
	for (const match of part.matchAll(/~~([^~\n]+)~~/g)) {
		const start = from + match.index
		addFormat({ type: 'strike', from: start, to: start + match[0].length, delimiter: 2 })
	}

	// 3. Mark / Highlight: ==text== or ::text::
	for (const pattern of [/==([^=\n]+)==/g, /::([^:\n]+)::/g]) {
		for (const match of part.matchAll(pattern)) {
			const start = from + match.index
			addFormat({ type: 'mark', from: start, to: start + match[0].length, delimiter: 2 })
		}
	}

	// 4. Subscript: <sub>text</sub>
	for (const match of part.matchAll(/<sub>([^<\n]+)<\/sub>/gi)) {
		const start = from + match.index
		addFormat({ type: 'sub', from: start, to: start + match[0].length, delimiter: 5, openDelimiter: 5, closeDelimiter: 6 })
	}

	// 5. Superscript: <sup>text</sup>
	for (const match of part.matchAll(/<sup>([^<\n]+)<\/sup>/gi)) {
		const start = from + match.index
		addFormat({ type: 'sup', from: start, to: start + match[0].length, delimiter: 5, openDelimiter: 5, closeDelimiter: 6 })
	}

	// 6. Underline: <u>text</u>
	for (const match of part.matchAll(/<u>([^<\n]+)<\/u>/gi)) {
		const start = from + match.index
		addFormat({ type: 'underline', from: start, to: start + match[0].length, delimiter: 3, openDelimiter: 3, closeDelimiter: 4 })
	}

	// 7. Italic: *text* (excluding **)
	for (const match of part.matchAll(/(?<!\*)\*([^*\n]+)\*(?!\*)/g)) {
		const start = from + match.index
		addFormat({ type: 'italic', from: start, to: start + match[0].length, delimiter: 1 })
	}

	matched.sort((a, b) => a.from - b.from)
	for (const range of matched) formats.push(range)
}

function inlineCodeRanges(text) {
	const code = []
	for (const match of text.matchAll(/`([^`\n]+)`/g)) {
		code.push({ type: 'code', from: match.index, to: match.index + match[0].length, delimiter: 1 })
	}
	return code
}

export function noteLinks(text, origin = globalThis.location?.origin || '', code = inlineCodeRanges(text)) {
	const links = []
	// Do not restart a greedy label/URL match at every unmatched opener.
	for (const match of text.matchAll(/\[([^\[\]]+)\]\(([^()\s]+)\)/g)) {
		const fileId = fileIdFromText(match[2], origin)
		const url = fileId ? fileReferencePath(fileId) : safeNoteUrl(match[2])
		const range = { from: match.index, to: match.index + match[0].length }
		if (!url || overlaps(range, code)) continue
		links.push({ ...range, labelFrom: range.from + 1, labelTo: range.from + 1 + match[1].length, url, fileId, markdown: true })
	}
	for (const match of text.matchAll(/https?:\/\/[^\s<")]+/g)) {
		const value = match[0].replace(/[),.;]+$/, '')
		const range = { from: match.index, to: match.index + value.length }
		if (!value || overlaps(range, [...code, ...links])) continue
		const url = safeNoteUrl(value)
		if (url) links.push({ ...range, labelFrom: range.from, labelTo: range.to, url, fileId: fileIdFromText(value, origin), markdown: false })
	}
	return links.sort((a, b) => a.from - b.from)
}

export function noteMarkdown(text, origin = globalThis.location?.origin || '') {
	const list = markdownList(text)
	const headingMatch = /^(\s*)(#{1,3})[ \t]+/.exec(text)
	const heading = headingMatch ? { level: headingMatch[2].length, from: headingMatch[1].length, to: headingMatch[0].length } : null
	const code = inlineCodeRanges(text)
	const links = noteLinks(text, origin, code)
	const emojis = []
	for (const match of text.matchAll(EMOJI_SHORTCODE_PATTERN)) {
		const codeStr = match[1]
		const emoji = emojiForCode(codeStr)
		if (emoji) {
			const range = { from: match.index, to: match.index + match[0].length }
			if (!overlaps(range, code)) {
				emojis.push({ ...range, code: codeStr, emoji })
			}
		}
	}
	const footnoteDef = parseFootnoteDefinition(text)
	const footnotes = []
	for (const fn of findFootnoteReferences(text)) {
		if (!overlaps(fn, code)) {
			if (footnoteDef && fn.from >= footnoteDef.from && fn.to <= footnoteDef.contentFrom) {
				continue
			}
			footnotes.push(fn)
		}
	}
	const formats = [...code]
	const protectedRanges = [...code, ...links, ...emojis, ...footnotes].sort((a, b) => a.from - b.from)
	let cursor = list?.to || 0
	for (const range of protectedRanges) {
		collectEmphasis(text, cursor, range.from, formats)
		if (range.markdown) collectEmphasis(text, range.labelFrom, range.labelTo, formats)
		cursor = range.to
	}
	collectEmphasis(text, cursor, text.length, formats)
	return { heading, list, links, formats, emojis, footnotes, footnoteDef }
}

function splitPrefix(text) {
	const list = markdownList(text)
	if (list) return { prefix: text.slice(0, list.to), content: list.content }
	const match = /^(\s*(?:#{1,3}|>)\s+)/.exec(text)
	return match ? { prefix: match[0], content: text.slice(match[0].length) } : { prefix: '', content: text }
}

export function toggleEmphasis(rawText, marker, beforeText = '', afterText = '', closeMarker = marker) {
	const openSize = marker.length
	const closeSize = closeMarker.length
	const boundary = beforeText.endsWith(marker) && afterText.startsWith(closeMarker)
		&& (marker !== '*' || (!beforeText.endsWith('**') && !afterText.startsWith('**')))
	if (!rawText) {
		return boundary
			? { action: 'unwrap-boundary', beforeChars: openSize, afterChars: closeSize }
			: { action: 'insert', insert: marker + closeMarker, cursorOffset: openSize }
	}
	const { prefix, content } = splitPrefix(rawText)
	const leading = /^\s*/.exec(content)[0]
	const trailing = /\s*$/.exec(content)[0]
	const inner = content.slice(leading.length, content.length - trailing.length)
	if (inner.startsWith(marker) && inner.endsWith(closeMarker) && inner.length > openSize + closeSize) {
		const unwrapped = inner.slice(openSize, -closeSize)
		return { action: 'replace', insert: prefix + leading + unwrapped + trailing, selectionStart: prefix.length + leading.length, selectionLength: unwrapped.length }
	}
	if (!prefix && boundary) {
		return { action: 'unwrap-boundary', beforeChars: openSize, afterChars: closeSize }
	}
	return { action: 'replace', insert: prefix + leading + marker + inner + closeMarker + trailing, selectionStart: prefix.length + leading.length + openSize, selectionLength: inner.length }
}

export function toggleLink(rawText) {
	const { prefix, content } = splitPrefix(rawText)
	const leading = /^\s*/.exec(content)[0]
	const trailing = /\s*$/.exec(content)[0]
	const inner = content.slice(leading.length, content.length - trailing.length)
	const offset = prefix.length + leading.length
	const existing = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(inner)
	if (existing) return { insert: prefix + leading + existing[1] + trailing, selectionStart: offset, selectionEnd: offset + existing[1].length }
	const url = safeNoteUrl(inner)
	const label = url ? 'Link' : inner || 'Link'
	const href = url || 'https://'
	const insert = prefix + leading + `[${label}](${href})` + trailing
	return url || !inner
		? { insert, selectionStart: offset + 1, selectionEnd: offset + 1 + label.length }
		: { insert, selectionStart: offset + label.length + 3, selectionEnd: offset + label.length + 3 + href.length }
}

export function smartPasteUrl(rawText, pastedText) {
	const url = String(pastedText || '').trim()
	if (!rawText || !/^(?:https?:\/\/|mailto:)/i.test(url) || !safeNoteUrl(url)) return null
	const { prefix, content } = splitPrefix(rawText)
	const leading = /^\s*/.exec(content)[0]
	const trailing = /\s*$/.exec(content)[0]
	const inner = content.slice(leading.length, content.length - trailing.length)
	if (!inner || inner.includes('\n') || /^\[[^\]]+\]\([^)]+\)$/.test(inner)) return null
	return prefix + leading + `[${inner}](${url})` + trailing
}
