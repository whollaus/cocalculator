import { noteMarkdown } from './markdown.js'
import { trailingCommentIndex } from './tags.js'

// Shared presentation model; user content is always rendered as text, never HTML.
export function noteBlocks(text) {
	let fenced = false
	return text.split('\n').map(text => {
		if (/^\s*```/.test(text)) { fenced = !fenced; return { text, kind: 'fence' } }
		if (fenced) return { text, kind: 'code' }
		if (/^\s*(?:---|___|\*\*\*)\s*$/.test(text)) return { text, kind: 'rule' }
		const commentFrom = trailingCommentIndex(text)
		const contentText = commentFrom >= 0 ? text.slice(0, commentFrom) : text
		const markdown = noteMarkdown(contentText)
		const quote = /^\s*>[ \t]?/.exec(contentText)
		const footnote = markdown.footnoteDef
		return { text, commentFrom, kind: markdown.heading ? `heading-${markdown.heading.level}` : markdown.list ? 'list' : quote ? 'quote' : footnote ? 'footnote' : commentFrom === 0 ? 'comment' : 'paragraph',
			prefix: markdown.heading?.to || markdown.list?.to || quote?.[0].length || footnote?.contentFrom || 0, markdown }
	})
}

export function inlineNoteParts(text) {
	const commentFrom = trailingCommentIndex(text)
	if (commentFrom >= 0) {
		const beforeParts = inlineNoteParts(text.slice(0, commentFrom))
		const commentText = text.slice(commentFrom)
		return [...beforeParts, { tag: 'span', class: 'cm-line-comment', children: [commentText] }]
	}
	const { links, formats, emojis = [], footnotes = [] } = noteMarkdown(text)
	const formatTags = { bold: 'strong', italic: 'em', code: 'code', mark: 'mark', strike: 'del', underline: 'u', sub: 'sub', sup: 'sup' }
	const ranges = [...links.map(link => ({ ...link, tag: 'a', innerFrom: link.labelFrom, innerTo: link.labelTo })),
		...formats.map(format => ({ ...format, tag: formatTags[format.type] || 'span', innerFrom: format.from + (format.openDelimiter ?? format.delimiter), innerTo: format.to - (format.closeDelimiter ?? format.delimiter) })),
		...emojis.map(e => ({ ...e, tag: 'span', isEmoji: true, innerFrom: e.from, innerTo: e.to })),
		...footnotes.map(fn => ({ ...fn, tag: 'sup', isFootnote: true, innerFrom: fn.from, innerTo: fn.to }))]
		.sort((a, b) => a.from - b.from || b.to - a.to)
	function parts(from, to) {
		const output = []
		let cursor = from
		for (const range of ranges) {
			if (range.from < cursor || range.to > to) continue
			if (range.from > cursor) output.push(text.slice(cursor, range.from))
			if (range.isEmoji) {
				output.push({ tag: 'span', class: 'annotation-emoji', children: [range.emoji] })
			} else if (range.isFootnote) {
				output.push({ tag: 'sup', class: 'annotation-footnote', 'data-footnote-id': range.id, children: [`[${range.id}]`] })
			} else {
				output.push({ tag: range.tag, href: range.url, children: range.tag === 'code' || range.innerFrom === range.from && range.innerTo === range.to ? [text.slice(range.innerFrom, range.innerTo)] : parts(range.innerFrom, range.innerTo) })
			}
			cursor = range.to
		}
		if (cursor < to) output.push(text.slice(cursor, to))
		return output
	}
	return parts(0, text.length)
}
