import { createLineId } from './line-references.js'
import { safeNoteUrl } from './markdown.js'

export const isTextFormat = range => range.type === 'format'
export const TEXT_FORMAT_KEYS = ['bold', 'italic', 'underline', 'strike', 'small', 'color', 'background', 'href']
export const TEXT_FORMAT_COLORS = [
	{ id: 'gray', label: 'Grau', text: '#505866', darkText: '#c5ccd8', background: '#e4e7ec', darkBackground: '#3a4150' },
	{ id: 'blue', label: 'Blau', text: '#0878b9', darkText: '#79bce5', background: '#dceffa', darkBackground: '#193e55' },
	{ id: 'green', label: 'Grün', text: '#098452', darkText: '#7ccead', background: '#d9f2e7', darkBackground: '#1b4938' },
	{ id: 'orange', label: 'Orange', text: '#a85a05', darkText: '#fcc182', background: '#ffecd4', darkBackground: '#54391f' },
	{ id: 'red', label: 'Rot', text: '#c52d26', darkText: '#ef9d97', background: '#fce0de', darkBackground: '#552b2b' },
	{ id: 'purple', label: 'Violett', text: '#7144d6', darkText: '#b6a0fa', background: '#ece4fc', darkBackground: '#3e305c' },
]
const attributes = range => Object.fromEntries(TEXT_FORMAT_KEYS.filter(key => range[key] !== undefined).map(key => [key, range[key]]))
const equal = (left, right) => TEXT_FORMAT_KEYS.every(key => left[key] === right[key])

export function validTextFormat(range) {
	return Object.keys(range).every(key => ['id', 'from', 'to', 'type', ...TEXT_FORMAT_KEYS].includes(key))
		&& ['bold', 'italic', 'underline', 'strike', 'small'].every(key => range[key] === undefined || range[key] === true)
		&& ['color', 'background'].every(key => range[key] === undefined || TEXT_FORMAT_COLORS.some(color => color.id === range[key]))
		&& (range.href === undefined || typeof range.href === 'string' && range.href.length <= 2048 && Boolean(safeNoteUrl(range.href)))
		&& TEXT_FORMAT_KEYS.some(key => range[key] !== undefined)
}

// Store disjoint style segments. Combining or removing one style never removes
// other styles, annotations, fields or any part of the calculation source.
export function applyTextFormat(ranges, from, to, patch) {
	const formats = ranges.filter(isTextFormat)
	const boundaries = [...new Set([from, to, ...formats.flatMap(range => [range.from, range.to])])].sort((a, b) => a - b)
	const next = []
	for (let index = 0; index < boundaries.length - 1; index++) {
		const start = boundaries[index], end = boundaries[index + 1]
		const old = formats.find(range => range.from <= start && range.to >= end)
		let style = old ? attributes(old) : {}
		if (start >= from && end <= to) {
			style = patch === null ? {} : { ...style, ...patch }
			for (const key of TEXT_FORMAT_KEYS) if (!style[key]) delete style[key]
		}
		if (!Object.keys(style).length) continue
		const previous = next.at(-1)
		if (previous?.to === start && equal(previous, style)) previous.to = end
		else next.push({ id: createLineId(), type: 'format', from: start, to: end, ...style })
	}
	return [...ranges.filter(range => !isTextFormat(range)), ...next].sort((a, b) => a.from - b.from || a.to - b.to)
}

export function selectedTextFormat(ranges, from, to) {
	const formats = ranges.filter(range => isTextFormat(range) && range.from < to && range.to > from)
	const covered = formats.reduce((size, range) => size + Math.min(to, range.to) - Math.max(from, range.from), 0) === to - from
	return covered && formats.length ? Object.fromEntries(TEXT_FORMAT_KEYS.filter(key => formats[0][key] !== undefined && formats.every(range => range[key] === formats[0][key])).map(key => [key, formats[0][key]])) : {}
}

// CSS is constructed only from our palette and fixed style names.
export function textFormatStyle(format) {
	const declarations = []
	for (const [key, prefix] of [['color', 'text'], ['background', 'background']]) {
		const option = TEXT_FORMAT_COLORS.find(option => option.id === format[key])
		if (option) {
			declarations.push(`--format-${prefix}-light: ${option[key === 'color' ? 'text' : 'background']}`)
			declarations.push(`--format-${prefix}-dark: ${option[key === 'color' ? 'darkText' : 'darkBackground']}`)
		}
	}
	if (format.underline || format.strike || format.href) declarations.push(`text-decoration-line: ${[format.underline || format.href ? 'underline' : '', format.strike ? 'line-through' : ''].filter(Boolean).join(' ')}`)
	return declarations.join('; ')
}
