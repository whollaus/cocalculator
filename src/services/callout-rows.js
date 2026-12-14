import { PALETTE_COLORS, isPaletteColor } from './color-palette.js'

export const CALLOUT_TYPE_MAP = {
	// Blue (Information / Note)
	info: 'blue',
	note: 'blue',
	blue: 'blue',

	// Green (Tip / Success)
	tip: 'green',
	hint: 'green',
	success: 'green',
	check: 'green',
	done: 'green',
	green: 'green',

	// Orange (Warning / Caution)
	warning: 'orange',
	caution: 'orange',
	attention: 'orange',
	orange: 'orange',

	// Red (Error / Danger / Bug)
	error: 'red',
	danger: 'red',
	failure: 'red',
	fail: 'red',
	missing: 'red',
	bug: 'red',
	red: 'red',

	// Purple (Question / FAQ / Example)
	faq: 'purple',
	question: 'purple',
	help: 'purple',
	example: 'purple',
	purple: 'purple',

	// Gray (Quote / Summary)
	quote: 'gray',
	cite: 'gray',
	abstract: 'gray',
	summary: 'gray',
	tldr: 'gray',
	gray: 'gray',
}

export const COLOR_TO_CALLOUT_TYPE = {
	blue: 'info',
	green: 'tip',
	orange: 'warning',
	red: 'error',
	purple: 'faq',
	gray: 'gray',
}

export const CALLOUT_COLORS = PALETTE_COLORS

export const isQuoteType = type => type === 'quote' || type === 'cite'

export function calloutColorForType(type) {
	if (!type || typeof type !== 'string') return 'blue'
	const normalized = type.trim().toLowerCase()
	return Object.hasOwn(CALLOUT_TYPE_MAP, normalized) ? CALLOUT_TYPE_MAP[normalized] : 'blue'
}

export const isCalloutExpression = source => /^(?:callout|infobox|info)\s*\(/iu.test(String(source || '').trim())

export function normalizeCalloutText(text) {
	return String(text ?? '')
		.replace(/\r\n?/g, '\n')
		.replace(/[\u2028\u2029]/g, '\n')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
}

function skipSpace(source, index) {
	let i = index
	while (i < source.length && (source[i] === ' ' || source[i] === '\t')) i++
	return i
}

function readJsonStringAt(source, index) {
	if (source[index] !== '"') return null
	let escaped = false
	for (let i = index + 1; i < source.length; i++) {
		const char = source[i]
		if (escaped) { escaped = false; continue }
		if (char === '\\') { escaped = true; continue }
		if (char === '"') {
			try {
				const value = JSON.parse(source.slice(index, i + 1))
				if (typeof value !== 'string') return null
				return { value, next: i + 1 }
			} catch { return null }
		}
		if (char === '\n' || char === '\r' || char === '\u2028' || char === '\u2029') return null
	}
	return null
}

export function calloutSource({ type = 'info', color = 'blue', title = '', text = '', collapsed = false } = {}) {
	const t = (type && CALLOUT_TYPE_MAP[type.toLowerCase()] === color) ? type.toLowerCase() : (COLOR_TO_CALLOUT_TYPE[color] || 'info')
	const cleanTitle = typeof title === 'string' ? title.replace(/[\r\n]+/g, ' ').trim() : ''
	const cleanText = typeof text === 'string' ? normalizeCalloutText(text) : ''
	const isCollapsed = cleanTitle.length > 0 && Boolean(collapsed)
	if (isQuoteType(type) && color !== 'gray' && isPaletteColor(color)) {
		return `callout(${JSON.stringify({ type, color, title: cleanTitle, text: cleanText, collapsed: isCollapsed })})`
	}
	if (isCollapsed) {
		return `callout(${JSON.stringify(t)}, ${JSON.stringify(cleanTitle)}, ${JSON.stringify(cleanText)}, true)`
	}
	if (cleanText) {
		return `callout(${JSON.stringify(t)}, ${JSON.stringify(cleanTitle)}, ${JSON.stringify(cleanText)})`
	}
	if (cleanTitle) {
		return `callout(${JSON.stringify(t)}, ${JSON.stringify(cleanTitle)})`
	}
	return `callout(${JSON.stringify(t)})`
}

export function readCalloutSource(source) {
	const text = String(source || '').trim()
	if (!text) return null

	// 1. Function syntax: callout(...) / infobox(...) / info(...)
	const funcMatch = /^(\s*)(?:callout|infobox|info)\s*\(/iu.exec(text)
	if (funcMatch) {
		let index = skipSpace(text, funcMatch[0].length)
		// Check for single object argument: callout({ ... })
		if (text[index] === '{') {
			const closeIndex = text.lastIndexOf('}')
			if (closeIndex > index) {
				try {
					const obj = JSON.parse(text.slice(index, closeIndex + 1))
					if (obj && typeof obj === 'object') {
						const rawType = typeof obj.type === 'string' ? obj.type.toLowerCase().trim() : (typeof obj.color === 'string' ? obj.color.toLowerCase().trim() : 'info')
						const color = typeof obj.color === 'string' && isPaletteColor(obj.color.toLowerCase().trim()) ? obj.color.toLowerCase().trim() : calloutColorForType(rawType)
						const type = isQuoteType(rawType) ? rawType : COLOR_TO_CALLOUT_TYPE[color] || 'info'
						const title = typeof obj.title === 'string' ? obj.title.trim() : ''
						const bodyText = typeof obj.text === 'string' ? normalizeCalloutText(obj.text) : ''
						const collapsed = Boolean(title) && Boolean(obj.collapsed || obj.fold === '-')
						return {
							type,
							color,
							title,
							text: bodyText,
							collapsed,
							hasText: bodyText.trim().length > 0,
						}
					}
				} catch {}
			}
		}

		// Positional arguments: (typeOrColor, title, text, collapsed)
		const arg1 = readJsonStringAt(text, index)
		if (!arg1) return null
		const typeOrColor = arg1.value.toLowerCase().trim()
		const color = calloutColorForType(typeOrColor)
		const type = isQuoteType(typeOrColor) ? typeOrColor : COLOR_TO_CALLOUT_TYPE[color] || 'info'
		index = skipSpace(text, arg1.next)

		let title = ''
		let bodyText = ''
		let collapsed = false

		if (text[index] === ',') {
			index = skipSpace(text, index + 1)
			const arg2 = readJsonStringAt(text, index)
			if (arg2) {
				title = arg2.value.trim()
				index = skipSpace(text, arg2.next)

				if (text[index] === ',') {
					index = skipSpace(text, index + 1)
					const arg3 = readJsonStringAt(text, index)
					if (arg3) {
						bodyText = normalizeCalloutText(arg3.value)
						index = skipSpace(text, arg3.next)

						if (text[index] === ',') {
							index = skipSpace(text, index + 1)
							if (text.slice(index).startsWith('true')) {
								collapsed = true
								index += 4
							} else if (text.slice(index).startsWith('false')) {
								collapsed = false
								index += 5
							} else {
								const arg4 = readJsonStringAt(text, index)
								if (arg4) {
									collapsed = arg4.value === '-' || arg4.value === 'true'
									index = arg4.next
								}
							}
							index = skipSpace(text, index)
						}
					}
				}
			}
		}

		if (text[index] !== ')') return null
		const isCollapsed = Boolean(title) && collapsed
		return {
			type,
			color,
			title,
			text: bodyText,
			collapsed: isCollapsed,
			hasText: bodyText.trim().length > 0,
		}
	}

	// 2. Legacy markdown: > [!type][+-] Title
	const legacy = readCalloutHeader(text)
	if (legacy) {
		return {
			type: legacy.type,
			color: legacy.color,
			title: legacy.title,
			text: '',
			collapsed: legacy.collapsed,
			hasText: false,
		}
	}

	return null
}

export const CALLOUT_HEADER_PATTERN = /^\s*>\s*\[!([a-zA-Z0-9_-]+)\]([+-]?)(?:[ \t]+(.*))?$/u

export function isCalloutHeader(source) {
	return CALLOUT_HEADER_PATTERN.test(String(source || '').trim())
}

export function readCalloutHeader(source) {
	const match = CALLOUT_HEADER_PATTERN.exec(String(source || '').trim())
	if (!match) return null
	const typeRaw = match[1]
	const foldRaw = match[2] // '+' or '-' or ''
	const title = (match[3] ?? '').trim()
	const color = calloutColorForType(typeRaw)
	const collapsed = Boolean(title) && foldRaw === '-'
	return {
		type: typeRaw.toLowerCase(),
		color,
		fold: foldRaw,
		collapsed,
		title,
	}
}

export function isCalloutContinuation(source) {
	const text = String(source || '')
	if (!/^\s*>/u.test(text)) return false
	return !isCalloutHeader(text)
}

export function isQuoteStart(lines, index) {
	if (!lines || index < 0 || index >= lines.length) return false
	const line = lines[index]
	const text = String(line || '').trim()
	if (!text.startsWith('>')) return false
	if (isCalloutHeader(text) || isCalloutExpression(text)) return false
	const content = text.replace(/^>\s?/, '').trim()
	if (!content) return false
	if (index > 0) {
		const prev = String(lines[index - 1] || '').trim()
		if (prev.startsWith('>')) return false
	}
	return true
}

export function stripCalloutPrefix(source) {
	return String(source || '').replace(/^\s*>\s?/u, '')
}

export function formatCalloutSource({ type, color = 'blue', fold = '', collapsed = false, title = '', text = '' }) {
	const t = (type && CALLOUT_TYPE_MAP[type.toLowerCase()] === color) ? type.toLowerCase() : (COLOR_TO_CALLOUT_TYPE[color] || 'info')
	const cleanTitle = typeof title === 'string' ? title.trim() : ''
	const f = (cleanTitle && collapsed) ? '-' : (cleanTitle && fold === '+' ? '+' : (cleanTitle && fold === '-' ? '-' : ''))
	const header = `> [!${t}]${f}${cleanTitle ? ` ${cleanTitle}` : ''}`
	const cleanText = typeof text === 'string' ? text : ''
	if (!cleanText.trim()) return header
	const lines = cleanText.split('\n')
	const body = lines.map(line => line ? `> ${line}` : '>').join('\n')
	return `${header}\n${body}`
}

export function parseCalloutBlock(lines, startIndex) {
	if (!lines || startIndex < 0 || startIndex >= lines.length) return null
	const line = lines[startIndex]

	// 1. Single-line expression
	if (isCalloutExpression(line)) {
		const parsed = readCalloutSource(line)
		if (!parsed) return null
		return {
			startIndex,
			endIndex: startIndex,
			header: {
				type: parsed.type,
				color: parsed.color,
				fold: parsed.collapsed ? '-' : '+',
				collapsed: parsed.collapsed,
				title: parsed.title,
			},
			text: parsed.text,
			hasText: parsed.hasText,
		}
	}

	// 2. Legacy markdown block
	const header = readCalloutHeader(line)
	if (header) {
		const continuationLines = []
		let endIndex = startIndex
		for (let i = startIndex + 1; i < lines.length; i++) {
			if (isCalloutContinuation(lines[i])) {
				continuationLines.push(stripCalloutPrefix(lines[i]))
				endIndex = i
			} else {
				break
			}
		}
		const text = continuationLines.join('\n')
		return {
			startIndex,
			endIndex,
			header,
			text,
			hasText: continuationLines.length > 0 && text.trim().length > 0,
		}
	}

	// 3. Markdown quote block: > Text that is a quote
	if (isQuoteStart(lines, startIndex)) {
		const firstText = stripCalloutPrefix(line)
		const continuationLines = [firstText]
		let endIndex = startIndex
		for (let i = startIndex + 1; i < lines.length; i++) {
			if (isCalloutContinuation(lines[i])) {
				continuationLines.push(stripCalloutPrefix(lines[i]))
				endIndex = i
			} else {
				break
			}
		}
		const text = continuationLines.join('\n')
		return {
			startIndex,
			endIndex,
			header: {
				type: 'quote',
				color: 'gray',
				fold: '',
				collapsed: false,
				title: '',
			},
			text,
			hasText: text.trim().length > 0,
		}
	}

	return null
}
