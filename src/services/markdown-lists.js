import { maskTags } from './tags.js'

// Plain Markdown stays in the sheet; these offsets describe its display and edits.
export function markdownList(text) {
	const task = /^([ \t]*)([-*])[ \t]+\[([ xX])\][ \t]*/.exec(text)
	if (task) return { kind: 'task', from: task[1].length, to: task[0].length, indent: task[1], marker: task[2], checked: task[3].toLowerCase() === 'x', checkFrom: task[0].indexOf('[') + 1, content: text.slice(task[0].length) }
	const item = /^([ \t]*)([-*+]|\d+\.)[ \t]+/.exec(text)
	return item ? { kind: /\d/.test(item[2]) ? 'ordered' : 'bullet', from: item[1].length, to: item[0].length, indent: item[1], marker: item[2], content: text.slice(item[0].length) } : null
}

export function markdownListDepth(indent) {
	if (!indent) return 0
	return Math.max(0, Math.floor(indent.replace(/\t/g, '  ').length / 2))
}

export function isListValue(content) {
	return /^(?:[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*){0,2}|@\{[a-zA-Z0-9_-]{1,80}\})$/u.test(content)
}

export function isMarkdownListNote(text, hasVariable = () => false) {
	const list = markdownList(text)
	if (!list) return false
	if (list.kind !== 'bullet' || list.marker === '*') return true
	// A spaced unary sign is valid calculator input. Use * for numeric bullets.
	const content = maskTags(list.content).split(/\s+\/\//, 1)[0].trim()
	// A hyphen followed by a space and a single reference starts a list; -name negates it.
	if (list.marker === '-' && isListValue(content)) return true
	const operator = /^([\p{L}_][\p{L}\p{N}_]*)\s*([+*/^%-])/u.exec(content)
	const emphasis = operator?.[2] === '*' && /^(?:\*\*[^*\n]+\*\*|\*[^*\n]+\*)(?:\s|$)/.test(content.slice(operator[0].length - 1))
	const afterOp = content.slice(operator?.[0].length || 0)
	const rightWord = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(afterOp.trim())?.[0]
	const isWordJoin = operator?.[2] === '-' && !/\s/.test(content.slice(operator[1].length, operator[0].length)) && /^\p{L}/u.test(afterOp)
	const arithmetic = operator && (
		isWordJoin
			? (hasVariable(operator[1]) && Boolean(rightWord && hasVariable(rightWord)))
			: (hasVariable(operator[1]) || !emphasis && /[\d(@]/.test(afterOp))
	)
	return !/^(?:[\d(+-]|@\{)/.test(content)
		&& !/^[\p{L}_][\p{L}\p{N}_]*\s*\(/u.test(content)
		&& !/^[\p{L}_][\p{L}\p{N}_]*\.[\p{L}_]/u.test(content)
		&& !arithmetic
		&& !hasVariable(content)
}

export function continueMarkdownList(text, cursor, hasVariable) {
	if (!isMarkdownListNote(text, hasVariable)) return null
	return continueNoteList(text, cursor)
}

// Annotation editors contain only notes, so numeric bullets are unambiguous.
export function continueNoteList(text, cursor) {
	const list = markdownList(text)
	if (!list) return null
	if (cursor < list.to || cursor > text.length) return null
	if (!list.content.trim()) return { from: 0, to: text.length, insert: '', anchor: 0, userEvent: 'delete.backward' }
	const marker = list.kind === 'ordered' ? `${BigInt(list.marker.slice(0, -1)) + BigInt(1)}.` : list.marker
	const prefix = `${list.indent}${marker} ${list.kind === 'task' ? '[ ] ' : ''}`
	return { from: cursor, to: cursor, insert: `\n${prefix}`, anchor: cursor + 1 + prefix.length, userEvent: 'input.complete' }
}

export function toggleMarkdownTask(text) {
	const list = markdownList(text)
	return list?.kind === 'task' ? { from: list.checkFrom, to: list.checkFrom + 1, insert: list.checked ? ' ' : 'x' } : null
}

export function indentNoteList(text, cursor = text.length) {
	if (!markdownList(text)) return null
	const insert = '  '
	const anchor = cursor + insert.length
	return { from: 0, to: 0, insert, anchor, userEvent: 'input.complete' }
}

export function outdentNoteList(text, cursor = text.length) {
	if (!markdownList(text)) return null
	const match = /^(\t| {1,2})/.exec(text)
	if (!match) return null
	const removed = match[1].length
	const anchor = Math.max(0, cursor - removed)
	return { from: 0, to: removed, insert: '', removed, anchor, userEvent: 'input.complete' }
}

export function indentMarkdownList(text, cursor = text.length, hasVariable = () => false) {
	if (!isMarkdownListNote(text, hasVariable)) return null
	return indentNoteList(text, cursor)
}

export function outdentMarkdownList(text, cursor = text.length, hasVariable = () => false) {
	if (!isMarkdownListNote(text, hasVariable)) return null
	return outdentNoteList(text, cursor)
}

