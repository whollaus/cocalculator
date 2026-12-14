import { parse } from '../engine.js'

// Canonical bar rows are ordinary source text, so clipboard, history, sharing
// and encrypted saves retain their configuration without additional metadata.
export const BAR_COLORS = ['gray', 'blue', 'green', 'orange', 'red', 'purple']
export const isBarExpression = source => /^(?:balken|bar)\s*\(/iu.test(source.trim())

export function formatBarValueSource(value) {
	if (!value || typeof value !== 'string' || !value.trim()) return ''
	const trimmed = value.trim()
	if (/^"(?:\\.|[^"\\])*"$/.test(trimmed)) return trimmed
	if (/\{[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?\}/u.test(trimmed)) {
		return JSON.stringify(trimmed)
	}
	try {
		parse(trimmed)
		return trimmed
	} catch {
		return JSON.stringify(trimmed)
	}
}

export const barSource = ({ expression, label, color = 'blue', value = '' }) => {
	const val = formatBarValueSource(value)
	const cleanLabel = typeof label === 'string' ? label : ''
	return `balken(${expression.trim()}; ${JSON.stringify(cleanLabel)}; ${JSON.stringify(color)}${val ? `; ${val}` : ''})`
}

// Locate literal placeholders in the original JSON string. Escaped braces stay
// literal; positions refer to source, never to the shorter decoded string.
export function barLabelParts(token) {
	const parts = [], pattern = /\{([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?)\}/gu
	let start = 1
	for (const match of token.raw.matchAll(pattern)) {
		parts.push({ text: JSON.parse(`"${token.raw.slice(start, match.index)}"`) })
		parts.push({ type: 'ref', name: match[1], from: token.from + match.index + 1, to: token.from + match.index + match[0].length - 1 })
		start = match.index + match[0].length
	}
	parts.push({ text: JSON.parse(`"${token.raw.slice(start, -1)}"`) })
	return parts
}

export function readBarSource(source) {
	const prefix = /^(\s*)(?:balken|bar)\s*\(/iu.exec(source)
	if (!prefix) return null
	let depth = 1, quoted = false, escaped = false, start = prefix[0].length
	const args = []
	for (let i = start; i < source.length; i++) {
		const char = source[i]
		if (quoted) {
			if (escaped) escaped = false
			else if (char === '\\') escaped = true
			else if (char === '"') quoted = false
			continue
		}
		if (char === '"') quoted = true
		else if (char === '(') depth++
		else if (char === ')' && --depth === 0) {
			args.push(source.slice(start, i).trim())
			try {
				if (args.length < 2 || args.length > 4) return null
				const label = JSON.parse(args[1])
				if (typeof label !== 'string') return null
				let color = 'blue', value = ''
				if (args.length >= 3) {
					const candidate = JSON.parse(args[2])
					if (!BAR_COLORS.includes(candidate)) return null
					color = candidate
				}
				if (args.length === 4) {
					try {
						const valParsed = JSON.parse(args[3])
						value = typeof valParsed === 'string' ? valParsed : args[3]
					} catch {
						value = args[3]
					}
				}
				const suffix = source.slice(i + 1)
				if (suffix.trim() && !/^(?:\/\/|#)/.test(suffix.trim())) return null
				return { expression: args[0], label, color, value, prefix: prefix[1], suffix }
			} catch { return null }
		} else if (char === ';' && depth === 1) { args.push(source.slice(start, i).trim()); start = i + 1 }
	}
	return null
}
