// A code row is one sheet line. Newlines live inside the second JSON string,
// so the block keeps a single line number and does not join the calculation.
import { MAX_LINE_CHARS } from '../document.js'

export const DEFAULT_CODE_LANGUAGE = 'plain'

export const CODE_LANGUAGES = [
	{ id: 'plain', label: 'Standard' },
	{ id: 'html', label: 'HTML' },
	{ id: 'css', label: 'CSS' },
	{ id: 'js', label: 'JavaScript' },
	{ id: 'ts', label: 'TypeScript' },
	{ id: 'json', label: 'JSON' },
	{ id: 'php', label: 'PHP' },
	{ id: 'sql', label: 'SQL' },
	{ id: 'py', label: 'Python' },
	{ id: 'shell', label: 'Shell' },
	{ id: 'xml', label: 'XML' },
	{ id: 'yaml', label: 'YAML' },
	{ id: 'go', label: 'Go' },
	{ id: 'java', label: 'Java' },
	{ id: 'ruby', label: 'Ruby' },
]

const LANGUAGE_ALIASES = {
	plain: 'plain', standard: 'plain', default: 'plain', text: 'plain', txt: 'plain', md: 'plain', markdown: 'plain',
	html: 'html', htm: 'html',
	css: 'css', scss: 'css', sass: 'css', less: 'css',
	js: 'js', javascript: 'js', node: 'js',
	ts: 'ts', typescript: 'ts',
	json: 'json',
	php: 'php',
	sql: 'sql', mysql: 'sql', pgsql: 'sql', postgres: 'sql', sqlite: 'sql',
	py: 'py', python: 'py',
	shell: 'shell', sh: 'shell', bash: 'shell', zsh: 'shell', git: 'shell', terminal: 'shell', cli: 'shell',
	xml: 'xml', svg: 'xml',
	yaml: 'yaml', yml: 'yaml',
	go: 'go', golang: 'go',
	java: 'java',
	ruby: 'ruby', rb: 'ruby',
}

const words = text => new Set(text.split(' '))
const JS_KEYWORDS = words('const let var function return if else for while do switch case break continue class extends new this super import export from default async await try catch finally throw typeof instanceof of in true false null undefined void delete')
const TS_KEYWORDS = new Set([...JS_KEYWORDS, ...words('type interface implements public private protected readonly enum namespace abstract declare as keyof infer is satisfies override accessor module')])
const PHP_KEYWORDS = words('abstract and array as break case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum extends final fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield true false null')
const SHELL_KEYWORDS = words('if then else elif fi for do done while until case esac function in select time coproc')
const PY_KEYWORDS = words('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield')
const SQL_KEYWORDS = words('select from where and or not insert into values update set delete join left right inner outer full cross on group by order having limit offset as create table drop alter index primary key foreign references null is in between like distinct union all exists case when then else end asc desc count sum avg min max begin commit rollback database schema view constraint unique check default int integer varchar text boolean date')
const GO_KEYWORDS = words('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil')
const JAVA_KEYWORDS = words('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record sealed permits yield')
const RUBY_KEYWORDS = words('alias and begin break case class def do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield')
const YAML_WORDS = words('true false null yes no on off')

const LANGUAGE_RULES = {
	plain: { keywords: new Set(), hash: true, slash: true, slashNeedsGap: true, block: true, tick: true, dollar: true, braceVar: true },
	js: { keywords: JS_KEYWORDS, slash: true, block: true, tick: true },
	ts: { keywords: TS_KEYWORDS, slash: true, block: true, tick: true },
	php: { keywords: PHP_KEYWORDS, hash: true, slash: true, block: true, dollar: true, php: true, ignoreCase: true },
	shell: { keywords: SHELL_KEYWORDS, hash: true, dollar: true, braceVar: true, command: true, shellSep: true },
	py: { keywords: PY_KEYWORDS, hash: true, triple: true },
	sql: { keywords: SQL_KEYWORDS, block: true, dash: true, ignoreCase: true },
	go: { keywords: GO_KEYWORDS, slash: true, block: true, tick: true },
	java: { keywords: JAVA_KEYWORDS, slash: true, block: true },
	ruby: { keywords: RUBY_KEYWORDS, hash: true },
}

export function canonicalLanguage(value) {
	return LANGUAGE_ALIASES[String(value || '').trim().toLocaleLowerCase('en')] || null
}

export function codeLanguageFromQuery(query) {
	const text = String(query || '').trim().toLocaleLowerCase('en')
	if (!text || text === 'code') return DEFAULT_CODE_LANGUAGE
	return LANGUAGE_ALIASES[text] || DEFAULT_CODE_LANGUAGE
}

export const isCodeExpression = source => /^code\s*\(/iu.test(String(source || '').trim())

// Drop characters that would split the sheet line or are not meaningful in source.
export function normalizeCode(text) {
	return String(text ?? '')
		.replace(/\r\n?/g, '\n')
		.replace(/[\u2028\u2029]/g, '\n')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
}

export function codeSource(language, text) {
	const canonical = canonicalLanguage(language) || DEFAULT_CODE_LANGUAGE
	return `code(${JSON.stringify(canonical)}, ${JSON.stringify(normalizeCode(text))})`
}

export function codeSourceFits(language, text) {
	const source = codeSource(language, text)
	return source.length <= MAX_LINE_CHARS ? source : null
}

export const FENCED_CODE_BLOCK_PATTERN = /^\s*```([a-zA-Z0-9_-]*)[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?```\s*$/

export function parseFencedCodeBlock(text) {
	const match = FENCED_CODE_BLOCK_PATTERN.exec(String(text || '').trim())
	if (!match) return null
	const rawLang = match[1]
	const language = codeLanguageFromQuery(rawLang)
	const code = normalizeCode(match[2] ?? '')
	return { language, text: code }
}

export function transformFencedCodeBlocks(source) {
	if (!source || !source.includes('```')) return source
	const pattern = /(?:^|\r?\n)[ \t]*```([a-zA-Z0-9_-]*)[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?```[ \t]*(?=\r?\n|$)/g
	return source.replace(pattern, (match, lang, code) => {
		const prefix = match.startsWith('\r\n') ? '\r\n' : match.startsWith('\n') ? '\n' : ''
		const language = codeLanguageFromQuery(lang)
		const singleLine = codeSource(language, code ?? '')
		return prefix + singleLine
	})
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

export function readCodeSource(source) {
	const text = String(source || '')
	const prefix = /^(\s*)code\s*\(/iu.exec(text)
	if (!prefix) return null
	let index = skipSpace(text, prefix[0].length)
	const language = readJsonStringAt(text, index)
	const canonical = language && canonicalLanguage(language.value)
	if (!canonical) return null
	index = skipSpace(text, language.next)
	if (text[index] !== ',') return null
	index = skipSpace(text, index + 1)
	const body = readJsonStringAt(text, index)
	if (!body || normalizeCode(body.value) !== body.value) return null
	index = skipSpace(text, body.next)
	if (text[index] !== ')') return null
	const suffix = text.slice(index + 1)
	if (suffix.trim() && !/^(?:\/\/|#)/.test(suffix.trim())) return null
	return { language: canonical, text: body.value, prefix: prefix[1], suffix }
}

function pushToken(tokens, type, text) {
	if (!text) return
	const last = tokens.at(-1)
	if (last && last.type === type) last.text += text
	else tokens.push({ type, text })
}

function scanString(source, index) {
	const quote = source[index]
	let i = index + 1
	while (i < source.length) {
		if (source[i] === '\\' && i + 1 < source.length) { i += 2; continue }
		if (source[i] === quote) return i + 1
		i++
	}
	return source.length
}

function scanNumber(source, index) {
	let i = index
	if (source.slice(i, i + 2).toLowerCase() === '0x') {
		i += 2
		const start = i
		while (i < source.length && /[0-9a-fA-F]/.test(source[i])) i++
		return i > start ? i : index + 1
	}
	while (i < source.length && /[0-9_]/.test(source[i])) i++
	if (source[i] === '.' && /[0-9]/.test(source[i + 1] || '')) {
		i++
		while (i < source.length && /[0-9_]/.test(source[i])) i++
	}
	return i
}

function commentToLine(tokens, source, index) {
	let end = index
	while (end < source.length && source[end] !== '\n') end++
	pushToken(tokens, 'comment', source.slice(index, end))
	return end
}

function highlightProgram(source, lang) {
	const rules = LANGUAGE_RULES[lang] || LANGUAGE_RULES.plain
	const tokens = []
	let i = 0
	let lineStart = true
	const ident = char => /[\p{L}\p{N}_]/u.test(char || '')
	const gapBefore = () => lineStart || /\s/.test(source[i - 1] || '')
	while (i < source.length) {
		const char = source[i]
		if (char === '\n') { pushToken(tokens, '', char); i++; lineStart = true; continue }
		if (lineStart && (char === ' ' || char === '\t')) { pushToken(tokens, '', char); i++; continue }
		if (rules.php && source.slice(i, i + 5).toLowerCase() === '<?php') {
			pushToken(tokens, 'tag', source.slice(i, i + 5))
			i += 5
			lineStart = false
			continue
		}
		if (rules.php && source.startsWith('<?=', i)) { pushToken(tokens, 'tag', '<?='); i += 3; lineStart = false; continue }
		if (rules.php && source.startsWith('?>', i)) { pushToken(tokens, 'tag', '?>'); i += 2; lineStart = false; continue }
		if (rules.block && source.startsWith('/*', i)) {
			const close = source.indexOf('*/', i + 2)
			const end = close < 0 ? source.length : close + 2
			pushToken(tokens, 'comment', source.slice(i, end))
			i = end
			lineStart = source[end - 1] === '\n'
			continue
		}
		if (rules.dash && source.startsWith('--', i)) { i = commentToLine(tokens, source, i); lineStart = false; continue }
		if (rules.hash && char === '#' && gapBefore()) { i = commentToLine(tokens, source, i); lineStart = false; continue }
		if (rules.slash && source.startsWith('//', i) && (!rules.slashNeedsGap || gapBefore())) { i = commentToLine(tokens, source, i); lineStart = false; continue }
		if (rules.triple && (source.startsWith('"""', i) || source.startsWith("'''", i))) {
			const quote = source.slice(i, i + 3)
			const close = source.indexOf(quote, i + 3)
			const end = close < 0 ? source.length : close + 3
			pushToken(tokens, 'string', source.slice(i, end))
			i = end
			lineStart = source[end - 1] === '\n'
			continue
		}
		if (char === '"' || char === "'" || (rules.tick && char === '`')) {
			const end = scanString(source, i)
			pushToken(tokens, 'string', source.slice(i, end))
			i = end
			lineStart = source[end - 1] === '\n'
			continue
		}
		if (rules.dollar && char === '$') {
			if (rules.braceVar && source[i + 1] === '{') {
				const close = source.indexOf('}', i + 2)
				const end = close < 0 ? i + 2 : close + 1
				pushToken(tokens, 'variable', source.slice(i, end))
				i = end
				lineStart = false
				continue
			}
			if (ident(source[i + 1])) {
				let end = i + 1
				while (end < source.length && ident(source[end])) end++
				if (end > i + 1) {
					pushToken(tokens, 'variable', source.slice(i, end))
					i = end
					lineStart = false
					continue
				}
			}
		}
		if (/[0-9]/.test(char) && !ident(source[i - 1])) {
			const end = scanNumber(source, i)
			pushToken(tokens, 'number', source.slice(i, end))
			i = end
			lineStart = false
			continue
		}
		if (/[\p{L}_]/u.test(char)) {
			let end = i + 1
			while (end < source.length && ident(source[end])) end++
			const word = source.slice(i, end)
			const lookup = rules.ignoreCase ? word.toLowerCase() : word
			const type = rules.keywords.has(lookup) ? 'keyword' : rules.command && lineStart ? 'tag' : ''
			pushToken(tokens, type, word)
			i = end
			lineStart = false
			continue
		}
		if (rules.shellSep && (char === ';' || char === '|' || char === '&')) {
			pushToken(tokens, '', char)
			i++
			lineStart = true
			continue
		}
		pushToken(tokens, '', char)
		i++
		lineStart = false
	}
	return tokens
}

function highlightCss(source) {
	const tokens = []
	let i = 0
	let depth = 0
	const identChar = char => /[\p{L}\p{N}_-]/u.test(char || '')
	while (i < source.length) {
		const char = source[i]
		if (source.startsWith('/*', i)) {
			const close = source.indexOf('*/', i + 2)
			const end = close < 0 ? source.length : close + 2
			pushToken(tokens, 'comment', source.slice(i, end))
			i = end
			continue
		}
		if (char === '"' || char === "'") {
			const end = scanString(source, i)
			pushToken(tokens, 'string', source.slice(i, end))
			i = end
			continue
		}
		if (char === '#' && /[0-9a-fA-F]/.test(source[i + 1] || '')) {
			let end = i + 1
			while (end < source.length && /[0-9a-fA-F]/.test(source[end]) && end - i <= 8) end++
			const length = end - i - 1
			if ((length === 3 || length === 4 || length === 6 || length === 8) && !/[0-9a-fA-F]/.test(source[end] || '')) {
				pushToken(tokens, 'number', source.slice(i, end))
				i = end
				continue
			}
		}
		if (char === '@' && /[\p{L}_]/u.test(source[i + 1] || '')) {
			let end = i + 1
			while (end < source.length && identChar(source[end])) end++
			pushToken(tokens, 'keyword', source.slice(i, end))
			i = end
			continue
		}
		if (char === '!' && source.slice(i + 1, i + 10).toLowerCase() === 'important' && !identChar(source[i + 10])) {
			pushToken(tokens, 'keyword', source.slice(i, i + 10))
			i += 10
			continue
		}
		if (/[0-9]/.test(char) && !identChar(source[i - 1])) {
			const end = scanNumber(source, i)
			pushToken(tokens, 'number', source.slice(i, end))
			i = end
			continue
		}
		if (/[\p{L}_-]/u.test(char)) {
			let end = i + 1
			while (end < source.length && identChar(source[end])) end++
			let look = end
			while (source[look] === ' ' || source[look] === '\t') look++
			const property = depth > 0 && source[look] === ':'
			pushToken(tokens, property ? 'attr' : '', source.slice(i, end))
			i = end
			continue
		}
		if (char === '{') depth++
		else if (char === '}') depth = Math.max(0, depth - 1)
		pushToken(tokens, '', char)
		i++
	}
	return tokens
}

function highlightJson(source) {
	const tokens = []
	let i = 0
	const ident = char => /[\p{L}\p{N}_]/u.test(char || '')
	while (i < source.length) {
		const char = source[i]
		if (char === '"') {
			const end = scanString(source, i)
			let look = end
			while (look < source.length && /\s/.test(source[look])) look++
			pushToken(tokens, source[look] === ':' ? 'attr' : 'string', source.slice(i, end))
			i = end
			continue
		}
		if (/[0-9]/.test(char) && !ident(source[i - 1]) && source[i - 1] !== '-') {
			const end = scanNumber(source, i)
			pushToken(tokens, 'number', source.slice(i, end))
			i = end
			continue
		}
		if (/[\p{L}_]/u.test(char)) {
			let end = i + 1
			while (end < source.length && ident(source[end])) end++
			const word = source.slice(i, end)
			pushToken(tokens, word === 'true' || word === 'false' || word === 'null' ? 'keyword' : '', word)
			i = end
			continue
		}
		pushToken(tokens, '', char)
		i++
	}
	return tokens
}

function highlightYamlLine(tokens, line) {
	let i = 0
	while (i < line.length && (line[i] === ' ' || line[i] === '\t')) { pushToken(tokens, '', line[i]); i++ }
	if (line[i] === '#') { pushToken(tokens, 'comment', line.slice(i)); return }
	if (line[i] === '-' && (line[i + 1] === ' ' || line[i + 1] === undefined)) {
		pushToken(tokens, '', '-')
		i++
		if (line[i] === ' ') { pushToken(tokens, '', ' '); i++ }
	}
	if (line[i] === '"' || line[i] === "'") {
		const end = scanString(line, i)
		let look = end
		while (line[look] === ' ' || line[look] === '\t') look++
		if (line[look] === ':') {
			pushToken(tokens, 'attr', line.slice(i, end))
			i = end
		}
	} else if (/[\p{L}_]/u.test(line[i] || '')) {
		let end = i + 1
		while (end < line.length && /[\p{L}\p{N}_-]/u.test(line[end])) end++
		let look = end
		while (line[look] === ' ' || line[look] === '\t') look++
		if (line[look] === ':') {
			pushToken(tokens, 'attr', line.slice(i, end))
			i = end
		}
	}
	const ident = char => /[\p{L}\p{N}_]/u.test(char || '')
	while (i < line.length) {
		const char = line[i]
		if (char === '#' && (i === 0 || /\s/.test(line[i - 1] || ''))) { pushToken(tokens, 'comment', line.slice(i)); return }
		if (char === '"' || char === "'") {
			const end = scanString(line, i)
			pushToken(tokens, 'string', line.slice(i, end))
			i = end
			continue
		}
		if (/[0-9]/.test(char) && !ident(line[i - 1])) {
			const end = scanNumber(line, i)
			pushToken(tokens, 'number', line.slice(i, end))
			i = end
			continue
		}
		if (/[\p{L}_]/u.test(char)) {
			let end = i + 1
			while (end < line.length && ident(line[end])) end++
			const word = line.slice(i, end)
			pushToken(tokens, YAML_WORDS.has(word.toLowerCase()) ? 'keyword' : '', word)
			i = end
			continue
		}
		pushToken(tokens, '', char)
		i++
	}
}

function highlightYaml(source) {
	const tokens = []
	const lines = source.split('\n')
	lines.forEach((line, index) => {
		highlightYamlLine(tokens, line)
		if (index < lines.length - 1) pushToken(tokens, '', '\n')
	})
	return tokens
}

function highlightTag(tokens, tag) {
	if (tag.startsWith('<!')) { pushToken(tokens, 'comment', tag); return }
	let i = 0
	if (tag.startsWith('</')) { pushToken(tokens, 'tag', '</'); i = 2 }
	else if (tag.startsWith('<')) { pushToken(tokens, 'tag', '<'); i = 1 }
	const name = /^[\p{L}_:][\p{L}\p{N}_:.-]*/u.exec(tag.slice(i))
	if (name) { pushToken(tokens, 'tag', name[0]); i += name[0].length }
	while (i < tag.length) {
		const char = tag[i]
		if (/\s/.test(char)) { pushToken(tokens, '', char); i++; continue }
		if (char === '"' || char === "'") {
			const end = scanString(tag, i)
			pushToken(tokens, 'string', tag.slice(i, end))
			i = end
			continue
		}
		if (char === '/' || char === '>') { pushToken(tokens, 'tag', char); i++; continue }
		if (char === '=') { pushToken(tokens, '', char); i++; continue }
		const attr = /^[\p{L}_:][\p{L}\p{N}_:.-]*/u.exec(tag.slice(i))
		if (attr) { pushToken(tokens, 'attr', attr[0]); i += attr[0].length; continue }
		pushToken(tokens, '', char)
		i++
	}
}

function highlightHtml(source) {
	const tokens = []
	let i = 0
	while (i < source.length) {
		if (source.startsWith('<!--', i)) {
			const close = source.indexOf('-->', i + 4)
			const end = close < 0 ? source.length : close + 3
			pushToken(tokens, 'comment', source.slice(i, end))
			i = end
			continue
		}
		if (source[i] === '<') {
			const close = source.indexOf('>', i + 1)
			const end = close < 0 ? source.length : close + 1
			highlightTag(tokens, source.slice(i, end))
			i = end
			continue
		}
		let end = i + 1
		while (end < source.length && source[end] !== '<') end++
		pushToken(tokens, '', source.slice(i, end))
		i = end
	}
	return tokens
}

export function highlightCode(language, text) {
	const source = String(text ?? '')
	const lang = canonicalLanguage(language)
	if (!source) return []
	if (!lang) return [{ type: '', text: source }]
	if (lang === 'html' || lang === 'xml') return highlightHtml(source)
	if (lang === 'css') return highlightCss(source)
	if (lang === 'json') return highlightJson(source)
	if (lang === 'yaml') return highlightYaml(source)
	return highlightProgram(source, lang)
}

// Mark decorations cannot cross a newline. Split each token there.
export function codeHighlightRanges(language, text) {
	const source = String(text ?? '')
	const ranges = []
	let pos = 0
	for (const token of highlightCode(language, source)) {
		const parts = token.text.split('\n')
		for (let index = 0; index < parts.length; index++) {
			const part = parts[index]
			if (token.type && part) ranges.push({ from: pos, to: pos + part.length, type: token.type })
			pos += part.length
			if (index < parts.length - 1) pos += 1
		}
	}
	return pos === source.length ? ranges : []
}
