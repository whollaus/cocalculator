import { translate as t } from '@nextcloud/l10n'
// Tags stay in canonical source. Their offsets describe display and a masked
// calculation view of exactly the same length, preserving reference positions.
export function quotedRanges(source) {
	return [...source.matchAll(/"(?:[^"\\\n]|\\[^\n])*"/g)].map(match => ({ from: match.index, to: match.index + match[0].length }))
}

// Pair equal backtick runs in linear time. A backreference regex repeatedly
// splits long unmatched runs and can block editing an imported note.
export function codeSpanRanges(source) {
	const runs = [...source.matchAll(/`+|\n/g)]
	const nextByLength = new Map(), closing = new Map()
	for (let index = runs.length - 1; index >= 0; index--) {
		if (runs[index][0] === '\n') { nextByLength.clear(); continue }
		const length = runs[index][0].length
		if (nextByLength.has(length)) closing.set(index, nextByLength.get(length))
		nextByLength.set(length, index)
	}
	const ranges = []
	for (let index = 0; index < runs.length; index++) {
		const end = closing.get(index)
		if (end === undefined) continue
		ranges.push({ from: runs[index].index, to: runs[end].index + runs[end][0].length })
		index = end
	}
	return ranges
}

export function trailingCommentIndex(source) {
	if (!source || !source.includes('//')) return -1
	const strings = quotedRanges(source)
	const codeRanges = codeSpanRanges(source)
	const urlRanges = [...source.matchAll(/https?:\/\/[^\s<")]+/g)].map(m => ({ from: m.index, to: m.index + m[0].length }))
	const protectedRanges = [...strings, ...codeRanges, ...urlRanges]
	for (const match of source.matchAll(/(^|[^\\])(?<!:)\/\//g)) {
		const index = match.index + match[0].indexOf('//')
		if (!protectedRanges.some(range => index >= range.from && index < range.to)) return index
	}
	return -1
}

export function tagKey(name) {
	const text = name.trim().replace(/^#/, '')
	if (!/^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*$/u.test(text)) throw new Error(t('cocalculator', 'Enter tag names in quotes, such as “travel” or “#travel”'))
	return text.normalize('NFC').toLocaleLowerCase('de')
}

export function lineTags(source) {
	if (!source.includes('#')) return []
	const protectedRanges = [...source.matchAll(/\[[^\[\]]*\]\([^()]*\)/g)]
		.map(match => ({ from: match.index, to: match.index + match[0].length }))
		.concat(codeSpanRanges(source), quotedRanges(source)).sort((left, right) => left.from - right.from)
	let protectedIndex = 0
	return [...source.matchAll(/(?<!\S)#([\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/gu)]
		.filter(match => {
			while (protectedIndex < protectedRanges.length && protectedRanges[protectedIndex].to <= match.index) protectedIndex++
			return !(match.index >= protectedRanges[protectedIndex]?.from && match.index < protectedRanges[protectedIndex]?.to)
		})
		.map(match => ({ name: match[1], key: match[1].normalize('NFC').toLocaleLowerCase('de'), from: match.index, to: match.index + match[0].length }))
}

export function maskTags(source, tags = lineTags(source)) {
	let masked = '', cursor = 0
	for (const tag of tags) {
		masked += source.slice(cursor, tag.from) + ' '.repeat(tag.to - tag.from)
		cursor = tag.to
	}
	return masked + source.slice(cursor)
}

export function uniqueTags(tags) {
	const unique = new Map()
	for (const { name, key } of tags) if (!unique.has(key)) unique.set(key, { name, key })
	return [...unique.values()]
}

export function sheetTags(containers) {
	const tags = []
	for (const { text } of containers) {
		if (!text.includes('#')) continue
		for (const line of text.split('\n')) {
			if (line.includes('#')) tags.push(...lineTags(line))
		}
	}
	return uniqueTags(tags)
}
