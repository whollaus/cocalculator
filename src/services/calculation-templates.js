import { translate as t } from '@nextcloud/l10n'
import { ChangeSet, Text } from '@codemirror/state'
import { calculationRows } from './variable-blocks.js'
import { calculate, expressionVariableReferences, numericInputError } from '../engine.js'
import { MAX_CALC_LINES, MAX_CONTAINER_CHARS, MAX_LINE_CHARS } from '../document.js'
import { createLineId, LINE_ID_PATTERN } from './line-references.js'
import { inlinePasteChange, inputFieldTitle, inputFieldToken, mapInlineRange, MAX_INLINE_PER_LINE, MAX_INLINE_TITLE, MAX_INPUT_VALUE } from './inline-annotations.js'

export const MAX_TEMPLATES = 100
export const MAX_TEMPLATE_SOURCE = 20_000
export const MAX_TEMPLATE_DESCRIPTION = 1_000
export const MAX_TEMPLATE_BYTES = 1_000_000
const currencies = new Set(['EUR', 'USD', 'CHF', 'GBP'])

function originalTemplates() {
	return [
		{ id: 'dreisatz-direkt', title: 'Dreisatz: direkt', description: 'Mehr Menge → mehr Ergebnis. Beispiel: 3 Stück kosten 12; wie viel kosten 5 Stück?', source: '# Dreisatz: direkt\na = form("Bekannte Menge") // z. B. 3 Stück\nb = form("Bekannter Wert") // z. B. 12 Euro\nc = form("Neue Menge") // z. B. 5 Stück\nx = b / a * c\nErgebnis: x' },
		{ id: 'dreisatz-umgekehrt', title: 'Dreisatz: umgekehrt', description: 'Mehr Helfer → weniger Zeit. Beispiel: 3 Personen brauchen 8 Stunden; wie lange brauchen 6 Personen?', source: '# Dreisatz: umgekehrt\na = form("Bekannte Anzahl") // z. B. 3 Personen\nb = form("Bekannter Wert") // z. B. 8 Stunden\nc = form("Neue Anzahl") // z. B. 6 Personen\nx = a * b / c\nErgebnis: x' },
		{ id: 'prozentwert', title: 'Prozentwert', description: 'Einen Anteil berechnen. Beispiel: 20 % von 150 ergeben 30. Den Prozentsatz ohne %-Zeichen eingeben.', source: '# Prozentwert\na = form("Grundwert") // z. B. 150\nb = form("Prozentsatz") // z. B. 20 für 20 %\nx = a * b / 100\nAnteil: x' },
		{ id: 'rabatt', title: 'Rabatt', description: 'Preis nach einem prozentualen Rabatt. Beispiel: 80 mit 10 % Rabatt ergeben 72.', source: '# Rabatt\npreis = form("Preis") // z. B. 80\nrabatt = form("Rabatt in %") // z. B. 10\nendpreis = preis * (1 - rabatt / 100)\nPreis nach Rabatt: endpreis' },
		{ id: 'mwst-brutto', title: 'MwSt.: Netto → Brutto', description: 'Zum Nettobetrag die Steuer hinzufügen. Beispiel: 100 mit 20 % ergeben 120. Den passenden Steuersatz selbst eingeben.', source: '# Netto → Brutto\nnetto = form("Nettobetrag") // z. B. 100\nsteuersatz = form("Steuersatz in %") // z. B. 20\nbrutto = netto * (1 + steuersatz / 100)\nBruttobetrag: brutto' },
		{ id: 'mwst-netto', title: 'MwSt.: Brutto → Netto', description: 'Den Nettobetrag aus einem Bruttobetrag berechnen. Beispiel: 120 mit 20 % ergeben 100.', source: '# Brutto → Netto\nbrutto = form("Bruttobetrag") // z. B. 120\nsteuersatz = form("Steuersatz in %") // z. B. 20\nnetto = brutto / (1 + steuersatz / 100)\nNettobetrag: netto' },
	]
}

export function defaultTemplates() {
	return originalTemplates().map(template => ({ ...template, source: template.source.replace(/form\("([^"\n]+)"\) \/\/ ([^\n]*)/g,
		(_match, title, example) => `form() // ${title}: ${example}`) }))
}

// Upgrade only complete, untouched supplied examples. Never restore deleted
// entries or replace a user-edited title, description or source.
export function updatedDefaultTemplates(templates) {
	const originals = originalTemplates(), updated = defaultTemplates()
	return templates.map(template => {
		const index = originals.findIndex(original => ['id', 'title', 'description', 'source'].every(key => original[key] === template[key]))
		return index < 0 ? template : updated[index]
	})
}

// This is a text macro, not JavaScript. Quoted titles use JSON string syntax;
// initial values are numeric literals or quoted, locale-specific numbers.
function expandForms(source, settings) {
	const ranges = [], lines = []
	let offset = 0
	for (const [index, line] of source.split('\n').entries()) {
		let output = '', cursor = 0, fields = 0
		const protectedSpans = [...line.matchAll(/(`+)[^\n]*?\1(?!`)|\[[^\]]*\]\([^)]*\)/g)]
			.map(match => ({ from: match.index, to: match.index + match[0].length }))
		while (cursor < line.length) {
			const protectedSpan = protectedSpans.find(span => cursor >= span.from && cursor < span.to)
			if (protectedSpan) { output += line.slice(cursor, protectedSpan.to); cursor = protectedSpan.to; continue }
			if (/^\s*(?:#+(?:\s|$)|\/\/)/.test(line) || line.slice(cursor, cursor + 2) === '//' && (cursor === 0 || /\s/.test(line[cursor - 1]))) {
				output += line.slice(cursor); break
			}
			const rest = line.slice(cursor)
			if (/^form\s*\(/.test(rest) && !/[\p{L}\p{N}_.]/u.test(line[cursor - 1] || '')) {
				const match = /^form\s*\(\s*(?:("(?:[^"\\\r\n]|\\[^\r\n])*")\s*(?:,\s*("(?:[^"\\\r\n]|\\[^\r\n])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*)?)?\)/.exec(rest)
				const fail = () => { throw new Error(t('cocalculator', 'Row {row}: use form(), form("Label") or form("Label", number).', { row: index + 1 }, { escape: false, sanitize: false })) }
				if (!match) fail()
				let title, value = ''
				try {
					title = match[1] ? JSON.parse(match[1]) : ''
					if (match[2]) value = match[2].startsWith('"') ? JSON.parse(match[2]) : settings.numberFormat === 'en-US' ? match[2] : match[2].replace('.', ',')
				} catch { fail() }
				if (title.length > MAX_INLINE_TITLE || /[\r\n\x00-\x1f]/.test(title)) throw new Error(t('cocalculator', 'Row {row}: the optional label must be a single line of up to {limit} characters.', { row: index + 1, limit: MAX_INLINE_TITLE }, { escape: false, sanitize: false }))
				if (value.length > MAX_INPUT_VALUE || value && numericInputError(value, settings)) throw new Error(t('cocalculator', 'Row {row}: the initial field value is not a valid number.', { row: index + 1 }, { escape: false, sanitize: false }))
				if (++fields > MAX_INLINE_PER_LINE || ranges.length >= 200) throw new Error(t('cocalculator', 'The template contains too many input fields.'))
				const id = createLineId(), token = inputFieldToken(id), from = offset + output.length
				ranges.push({ id, from, to: from + token.length, type: 'input', title: inputFieldTitle(title), description: '', value })
				output += token; cursor += match[0].length
			} else if (rest[0] === '"' || rest[0] === "'") {
				const quoted = /^("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/.exec(rest)?.[0]
				if (quoted) { output += quoted; cursor += quoted.length } else { output += rest[0]; cursor++ }
			} else { output += rest[0]; cursor++ }
		}
		lines.push(output); offset += output.length + 1
	}
	return { text: lines.join('\n'), ranges }
}

function rowsFor(text, settings) {
	return calculate([{ id: 'template', alias: 'c1', text }], settings)[0].rows
}

// Ask the calculator for definition/reference positions. Never rename words in
// Markdown, labels, comments, field titles, function names or qualified sources.
export function compileTemplate(source, existingText = '', settings = {}) {
	if (typeof source !== 'string' || !source.trim() || source.length > MAX_TEMPLATE_SOURCE) throw new Error(t('cocalculator', 'Enter template content (up to 20,000 characters).'))
	const expanded = expandForms(source.replace(/\r\n?/g, '\n').replace(/\n+$/, ''), settings)
	const rows = rowsFor(expanded.text, settings), existing = calculationRows(rowsFor(existingText, settings))
	const names = rows.filter(row => row.name).map(row => row.name)
	if (new Set(names).size !== names.length) throw new Error(t('cocalculator', 'Define each variable only once in a template.'))
	if (names.some(name => currencies.has(name))) throw new Error(t('cocalculator', 'Currency codes are reserved and cannot be used as variable names.'))
	const occupied = new Set(existing.flatMap(row => [row.name, ...(row.variableReferences || []).map(ref => ref.name)].filter(Boolean)))
	const reserved = new Set([...occupied, ...names, ...rows.flatMap(row => (row.variableReferences || []).map(ref => ref.name))])
	const renamed = new Map()
	for (const name of names) {
		if (!occupied.has(name)) continue
		let suffix = 2
		while (reserved.has(`${name}${suffix}`)) suffix++
		const next = `${name}${suffix}`
		renamed.set(name, next); reserved.add(next)
	}
	const edits = []
	let offset = 0
	for (const row of rows) {
		if (renamed.size && ['calculation', 'definition', 'subtotal', 'total', 'tag-summary', 'bar'].includes(row.kind)) {
			try { expressionVariableReferences(row.expression, settings) }
			catch { throw new Error(t('cocalculator', 'Row {row}: fix the calculation before renaming its variables.', { row: row.index + 1 }, { escape: false, sanitize: false })) }
		}
		if (renamed.has(row.name)) edits.push({ from: offset + row.nameFrom, to: offset + row.nameFrom + row.name.length, insert: renamed.get(row.name) })
		for (const ref of row.variableReferences || []) if (renamed.has(ref.name)) edits.push({ from: offset + ref.sourceFrom, to: offset + ref.sourceTo, insert: renamed.get(ref.name) })
		offset += row.source.length + 1
	}
	edits.sort((a, b) => a.from - b.from)
	const changes = ChangeSet.of(edits, expanded.text.length)
	const text = changes.apply(Text.of(expanded.text.split('\n'))).toString()
	if (text.length > MAX_CONTAINER_CHARS || text.split('\n').length > MAX_CALC_LINES || text.split('\n').some(line => line.length > MAX_LINE_CHARS)) throw new Error(t('cocalculator', 'The inserted template exceeds the calculation limits.'))
	return { text, ranges: expanded.ranges.map(range => mapInlineRange(range, changes)), renamed: Object.fromEntries(renamed) }
}

export function templateInsertionChange(doc, selection, source, settings = {}) {
	const existing = doc.sliceString(0, selection.from) + doc.sliceString(selection.to)
	const compiled = compileTemplate(source, existing, settings)
	const edit = inlinePasteChange(doc, selection, compiled)
	const next = ChangeSet.of(edit.changes, doc.length).apply(doc)
	if (next.length > MAX_CONTAINER_CHARS || next.lines > MAX_CALC_LINES) throw new Error(t('cocalculator', 'This area is too large for the template. Use a different area.'))
	return { ...edit, ranges: compiled.ranges, renamed: compiled.renamed }
}

function validateTemplateSourceSyntax(source, settings = null) {
	try {
		compileTemplate(source, '', settings || {})
	} catch (error) {
		if (!settings) {
			try {
				compileTemplate(source, '', { numberFormat: 'en-US' })
				return
			} catch {
				throw error
			}
		}
		throw error
	}
}

export function validateTemplates(templates, settings = null) {
	if (!Array.isArray(templates) || templates.length > MAX_TEMPLATES) throw new Error(t('cocalculator', 'You can have up to 100 templates.'))
	const ids = new Set(), titles = new Set()
	return templates.map(template => {
		if (!template || typeof template.id !== 'string' || !LINE_ID_PATTERN.test(template.id) || ids.has(template.id)
			|| typeof template.title !== 'string' || !template.title.trim() || template.title.length > 120 || /[\r\n\x00-\x1f]/.test(template.title)
			|| typeof template.description !== 'string' || template.description.length > MAX_TEMPLATE_DESCRIPTION) throw new Error(t('cocalculator', 'Give each template a title, description and content.'))
		const title = template.title.trim(), key = title.toLocaleLowerCase('de')
		if (titles.has(key)) throw new Error(t('cocalculator', 'The template title “{title}” is used more than once.', { title }, { escape: false, sanitize: false }))
		ids.add(template.id); titles.add(key)
		try { validateTemplateSourceSyntax(template.source, settings) } catch (error) {
			throw new Error(`${title}: ${error.message}`)
		}
		return { id: template.id, title, description: template.description, source: template.source }
	})
}

export function planTemplateSave(templates, draft, { isNew = false, settings = null } = {}) {
	if (isNew && templates.length >= MAX_TEMPLATES) {
		return { ok: false, titleError: '', sourceError: '', error: t('cocalculator', 'You can have up to 100 templates.') }
	}
	const id = isNew ? (draft?.id || createLineId()) : String(draft?.id ?? '')
	const title = String(draft?.title ?? '').trim()
	const description = String(draft?.description ?? '')
	const source = String(draft?.source ?? '')

	let titleError = ''
	let sourceError = ''
	if (!title) {
		titleError = t('cocalculator', 'Enter a title for the template.')
	} else if (title.length > 120 || /[\r\n\x00-\x1f]/.test(title)) {
		titleError = t('cocalculator', 'The title must be a single line of up to 120 characters.')
	} else {
		const normalizedKey = title.toLocaleLowerCase('de')
		const duplicate = templates.some(item => item.id !== id && String(item.title ?? '').trim().toLocaleLowerCase('de') === normalizedKey)
		if (duplicate) titleError = t('cocalculator', 'The template title “{title}” is already in use.', { title }, { escape: false, sanitize: false })
	}

	if (description.length > MAX_TEMPLATE_DESCRIPTION) {
		return { ok: false, titleError: '', sourceError: '', error: t('cocalculator', 'The description can contain up to {limit} characters.', { limit: MAX_TEMPLATE_DESCRIPTION }, { escape: false, sanitize: false }) }
	}

	if (!source.trim()) {
		sourceError = t('cocalculator', 'Enter content for the template.')
	} else {
		try {
			validateTemplateSourceSyntax(source, settings)
		} catch (error) {
			sourceError = error.message
		}
	}

	if (titleError || sourceError) {
		return { ok: false, titleError, sourceError, error: '' }
	}

	const entry = { id, title, description, source }
	let nextTemplates
	if (isNew) {
		nextTemplates = [...templates, entry]
	} else {
		if (!templates.some(item => item.id === id)) {
			return { ok: false, titleError: '', sourceError: '', error: t('cocalculator', 'The template could no longer be found.') }
		}
		nextTemplates = templates.map(item => item.id === id ? entry : item)
	}

	try {
		serializeTemplates(nextTemplates, settings)
	} catch (error) {
		return { ok: false, titleError: '', sourceError: '', error: error.message }
	}

	return { ok: true, entry, nextTemplates, titleError: '', sourceError: '', error: '' }
}

export function planTemplateDelete(templates, id) {
	const nextTemplates = templates.filter(item => item.id !== id)
	if (nextTemplates.length === templates.length) {
		return { ok: false, error: t('cocalculator', 'The template could no longer be found.') }
	}
	return { ok: true, nextTemplates }
}

export function serializeTemplates(templates, settings = null) {
	const source = JSON.stringify({ format: 'cocalculator-templates', version: 1, templates: validateTemplates(templates, settings) }, null, 2)
	if (new TextEncoder().encode(source).byteLength > MAX_TEMPLATE_BYTES) throw new Error(t('cocalculator', 'The template library exceeds the 1 MB limit.'))
	return source
}

export function parseTemplates(source) {
	if (typeof source !== 'string' || new TextEncoder().encode(source).byteLength > MAX_TEMPLATE_BYTES) throw new Error(t('cocalculator', 'The template library exceeds the 1 MB limit.'))
	let data
	try { data = JSON.parse(source) } catch { throw new Error(t('cocalculator', 'The template library does not contain valid JSON.')) }
	if (data?.format !== 'cocalculator-templates' || data.version !== 1) throw new Error(t('cocalculator', 'Unsupported template format.'))
	// A library can be used by sheets with either number format. String defaults
	// are validated again using the destination sheet's format when inserted.
	return validateTemplates(data.templates)
}
