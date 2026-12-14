import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState, Text } from '@codemirror/state'
import { history, isolateHistory, undo, redo } from '@codemirror/commands'
import { compileTemplate, defaultTemplates, MAX_TEMPLATES, parseTemplates, planTemplateDelete, planTemplateSave, serializeTemplates, templateInsertionChange, updatedDefaultTemplates, validateTemplates } from '../src/services/calculation-templates.js'
import { calculate } from '../src/engine.js'
import { createDocument, parseDocument, serializeDocument, setContainerText } from '../src/document.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { inlineNotesExtension, pasteInlineNotes } from '../src/services/inline-notes.js'
import { inputFieldToken, validInlineRanges } from '../src/services/inline-annotations.js'

function area(compiled, values = []) {
	const lines = compiled.text.split('\n'), lineIds = lines.map((_, i) => `row-${i}`), inlineNotes = {}
	for (const [index, range] of compiled.ranges.entries()) {
		const before = compiled.text.slice(0, range.from), line = before.split('\n').length - 1
		const offset = before.lastIndexOf('\n') + 1
		;(inlineNotes[lineIds[line]] ||= []).push({ ...range, from: range.from - offset, to: range.to - offset, value: values[index] ?? range.value })
	}
	return { id: 'area', alias: 'c1', text: compiled.text, lineIds, inlineNotes }
}

test('supplied templates expand to independent numeric fields and calculate their examples', () => {
	const samples = [ [['3', '12', '5'], '20'], [['3', '8', '6'], '4'], [['150', '20'], '30'], [['80', '10'], '72'], [['100', '20'], '120'], [['120', '20'], '100'] ]
	for (const [index, template] of defaultTemplates().entries()) {
		const compiled = compileTemplate(template.source), a = area(compiled, samples[index][0])
		assert.doesNotMatch(compiled.text, /form\(/)
		for (const [id, ranges] of Object.entries(a.inlineNotes)) assert.ok(validInlineRanges(ranges, a.text.split('\n')[a.lineIds.indexOf(id)].length, new Set(), a.text.split('\n')[a.lineIds.indexOf(id)]))
		const result = calculate([a])[0]
		assert.equal(result.rows.at(-1).result, samples[index][1], template.title)
		assert.equal(result.issueCount, 0, template.title)
		assert.equal(result.totalText, samples[index][1], 'definitions are not counted again')
		assert.notEqual(compileTemplate(template.source).ranges[0].id, compiled.ranges[0].id)
	}
})

test('form macros preserve titles, escaped quotes, comments, code, links and optional locale-aware values', () => {
	const source = '# form("heading")\n// form("comment")\n`form("code")`\n[form("link")](https://example.test)\na=form("a \\\"quoted\\\" // title", 1.5) // form("comment")\nb=form("B", "2,5")\nSumme: a+b'
	const compiled = compileTemplate(source)
	assert.equal(compiled.ranges.length, 2)
	assert.equal(compiled.ranges[0].title, 'a "quoted" // title')
	assert.equal(compiled.ranges[0].value, '1,5')
	assert.equal(calculate([area(compiled)])[0].rows.at(-1).result, '4')
	assert.match(compiled.text, /`form\("code"\)`/)
	assert.match(compiled.text, /\/\/ form\("comment"\)/)
	const english = compileTemplate('x=form("X", 1.5)\nx+2', '', { numberFormat: 'en-US' })
	assert.equal(english.ranges[0].value, '1.5')
	assert.equal(calculate([area(english)], { numberFormat: 'en-US' })[0].rows.at(-1).result, '3.5')
})

test('macro parser rejects expressions and oversized or invalid fields without executing code', () => {
	for (const source of ['a=form(3)', 'a=form("X", 1+2)', 'a=form("X", alert(1))', 'a=form("X", "a+2")', 'a=form("\\n")', 'a=form("\\u0000")', 'a=form(\'X\')']) assert.throws(() => compileTemplate(source))
	assert.throws(() => compileTemplate(`a=form("${'X'.repeat(121)}")`), /Beschriftung/)
	assert.throws(() => compileTemplate('form("X")+'.repeat(101)), /viele Eingabefelder/)
	assert.throws(() => compileTemplate('a=2\na=3'), /einmal definiert/)
	assert.throws(() => compileTemplate('EUR=3'), /reserviert/)
})
test('empty or omitted macro titles create editable untitled fields with valid values', () => {
	const compiled = compileTemplate('a=form() // Bekannte Menge\nb=form("", 4)\nc=form(" ", 5)\nd=form("\\u00a0", 0)\nErgebnis: b*c+d')
	assert.equal(compiled.ranges.length, 4)
	assert.ok(compiled.ranges.every(range => range.title === '\u00a0'))
	assert.equal(compiled.ranges[0].value, '')
	assert.equal(calculate([area(compiled)])[0].rows.at(-1).result, '20')
	for (const template of defaultTemplates()) {
		assert.ok(compileTemplate(template.source).ranges.every(range => range.title === '\u00a0'))
		assert.match(template.source, /form\(\) \/\/ \S.+: z\. B\./)
	}
})

test('upgrading supplied templates moves titles to comments without changing personalized or deleted entries', () => {
	const defaults = defaultTemplates(), old = defaults.map(template => ({ ...template,
		source: template.source.replace(/form\(\) \/\/ ([^:\n]+): ([^\n]*)/g, (_match, title, example) => `form("${title}") // ${example}`) }))
	assert.deepEqual(updatedDefaultTemplates(old), defaults)
	old[1].title = 'Meine Vorlage'
	old[2].description = 'Meine Beschreibung'
	old[3].source += '\nEigene Notiz'
	const subset = old.slice(1), upgraded = updatedDefaultTemplates(subset)
	assert.deepEqual(upgraded.slice(0, 3), subset.slice(0, 3))
	assert.deepEqual(upgraded.slice(3), defaults.slice(4))
	assert.equal(upgraded.length, subset.length)
	assert.match(old[0].source, /form\("Bekannte Menge"\)/, 'input catalog is not mutated')
})

test('collision renaming uses engine offsets and keeps prose, field titles, tags, functions and qualified references intact', () => {
	const source = '# a bleibt ein Titel\na=form("a", 4) // a bleibt Kommentar\na2=2\nx=a+a2\nWert a: x #a\nExtern: c2.a + min(a; a2)\nText mit a\n**a**'
	const compiled = compileTemplate(source, 'a=90\na2=80\na3=70\nx=60')
	assert.deepEqual(compiled.renamed, { a: 'a4', a2: 'a22', x: 'x2' })
	assert.match(compiled.text, /x2=a4\+a22/)
	assert.match(compiled.text, /Wert a: x2 #a/)
	assert.match(compiled.text, /c2\.a \+ min\(a4; a22\)/)
	assert.match(compiled.text, /\/\/ a bleibt Kommentar/)
	assert.match(compiled.text, /Text mit a\n\*\*a\*\*/)
	assert.equal(compiled.ranges[0].title, 'a')
	assert.equal(compiled.text.slice(compiled.ranges[0].from, compiled.ranges[0].to), inputFieldToken(compiled.ranges[0].id))
	assert.equal(calculate([area(compiled)])[0].rows.find(row => row.source.startsWith('Wert a:')).result, '6')
	assert.throws(() => compileTemplate('a=4\na + ???', 'a=8'), /sicher angepasst/)
})

test('unresolved existing definitions and references reserve names, including Unicode variables', () => {
	const compiled = compileTemplate('größe = form("Größe", 5)\ngröße+2', 'größe = form("unresolved")\ngröße2+1')
	assert.deepEqual(compiled.renamed, { größe: 'größe3' })
	assert.match(compiled.text, /größe3\+2/)
})

test('inserting a multiline template is one undo step, preserves existing row identity and survives sheet storage', () => {
	const identities = lineIdentityExtension(['before', 'command', 'after', 'blank'])
	const inline = inlineNotesExtension({}, identities.field)
	const target = { state: EditorState.create({ doc: '8\n/vorlage\n9\n', extensions: [identities.extension, inline.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	const row = target.state.doc.line(2)
	const edit = templateInsertionChange(target.state.doc, { from: row.from, to: row.to, empty: false }, defaultTemplates()[0].source)
	target.dispatch(target.state.update({ changes: edit.changes, selection: edit.selection, effects: pasteInlineNotes.of({ position: edit.position, ranges: edit.ranges }), userEvent: 'input.template', annotations: isolateHistory.of('full') }))
	assert.equal(Object.values(target.state.field(inline.field)).flat().length, 3)
	assert.equal(target.state.field(identities.field)[0], 'before')
	assert.equal(target.state.field(identities.field).at(-2), 'after')
	const document = createDocument(), container = document.containers[0]
	setContainerText(container, target.state.doc.toString().replace(/\n$/, ''), target.state.field(identities.field).slice(0, -1), {}, target.state.field(inline.field))
	assert.deepEqual(parseDocument(serializeDocument(document)).containers[0].inlineNotes, container.inlineNotes)
	assert.ok(undo(target))
	assert.equal(target.state.doc.toString(), '8\n/vorlage\n9\n')
	assert.deepEqual(target.state.field(inline.field), {})
	assert.ok(redo(target))
	assert.equal(Object.values(target.state.field(inline.field)).flat().length, 3)
	assert.throws(() => templateInsertionChange(Text.of(['1'.repeat(99_990), '/']), { from: 99_991, to: 99_992, empty: false }, defaultTemplates()[0].source), /Rechenbereich/)
})

test('catalog persistence retains custom edits and explicit deletions, validates IDs and rejects unknown formats', () => {
	const templates = defaultTemplates().slice(2)
	templates[0].title = 'Mein Anteil'
	templates.push({ id: 'custom', title: 'Eigene', description: '', source: 'a=form("A", "1.5")\na+1' })
	assert.deepEqual(parseTemplates(serializeTemplates(templates)), templates)
	assert.deepEqual(parseTemplates(serializeTemplates([])), [])
	assert.equal(defaultTemplates()[2].title, 'Prozentwert')
	assert.throws(() => validateTemplates([...templates, { ...templates[0], id: 'duplicate-title' }]), /mehrfach/)
	assert.throws(() => parseTemplates('{"format":"cocalculator-templates","version":2,"templates":[]}'), /nicht unterstützt/)
	assert.throws(() => serializeTemplates([{ ...templates[0], id: '../not-an-id' }]))
	assert.throws(() => parseTemplates('bad json'), /JSON/)
})

test('planTemplateSave and planTemplateDelete validate, preserve order, and update entries for modals', () => {
	const initial = defaultTemplates().slice(0, 2)

	// Empty title / source produce field-level errors
	const emptyTitle = planTemplateSave(initial, { title: '   ', description: '', source: 'a = 1' }, { isNew: true })
	assert.equal(emptyTitle.ok, false)
	assert.match(emptyTitle.titleError, /Titel/)
	assert.equal(emptyTitle.sourceError, '')

	const emptySource = planTemplateSave(initial, { title: 'Neu', description: '', source: '   ' }, { isNew: true })
	assert.equal(emptySource.ok, false)
	assert.equal(emptySource.titleError, '')
	assert.match(emptySource.sourceError, /Inhalt/)

	// Case-insensitive duplicate title is rejected
	const dupTitle = planTemplateSave(initial, { title: '  dreisatz: DIREKT  ', description: '', source: 'x = 2' }, { isNew: true })
	assert.equal(dupTitle.ok, false)
	assert.match(dupTitle.titleError, /bereits verwendet/)

	// Invalid macro & duplicate variables produce sourceError
	const badMacro = planTemplateSave(initial, { title: 'Neu', description: '', source: 'form(broken' }, { isNew: true })
	assert.equal(badMacro.ok, false)
	assert.match(badMacro.sourceError, /form\(/)

	const dupVar = planTemplateSave(initial, { title: 'Neu', description: '', source: 'a = 1\na = 2' }, { isNew: true })
	assert.equal(dupVar.ok, false)
	assert.match(dupVar.sourceError, /einmal/)

	// Valid create appends entry with generated id and trimmed title
	const created = planTemplateSave(initial, { title: '  Eigene Vorlage  ', description: 'Test', source: 'x = form("Wert", 5)\nx * 2' }, { isNew: true })
	assert.equal(created.ok, true)
	assert.equal(created.nextTemplates.length, 3)
	assert.equal(created.nextTemplates[2].title, 'Eigene Vorlage')
	assert.equal(created.nextTemplates[2].description, 'Test')
	assert.ok(created.entry.id)

	// Valid edit replaces at same index and keeps id
	const edited = planTemplateSave(created.nextTemplates, { id: initial[0].id, title: 'Dreisatz neu', description: 'Geändert', source: 'a = 10\na * 3' }, { isNew: false })
	assert.equal(edited.ok, true)
	assert.equal(edited.nextTemplates.length, 3)
	assert.equal(edited.nextTemplates[0].id, initial[0].id)
	assert.equal(edited.nextTemplates[0].title, 'Dreisatz neu')

	// Max limit prevents adding past MAX_TEMPLATES
	const full = Array.from({ length: MAX_TEMPLATES }, (_, i) => ({ id: `tpl_${i}`, title: `V${i}`, description: '', source: '1 + 1' }))
	const overflow = planTemplateSave(full, { title: 'Extra', description: '', source: '1 + 1' }, { isNew: true })
	assert.equal(overflow.ok, false)
	assert.match(overflow.error, /100/)

	// Delete removes matching item and rejects unknown id
	const deleted = planTemplateDelete(edited.nextTemplates, initial[0].id)
	assert.equal(deleted.ok, true)
	assert.equal(deleted.nextTemplates.length, 2)
	assert.equal(deleted.nextTemplates.some(t => t.id === initial[0].id), false)
	assert.equal(planTemplateDelete(deleted.nextTemplates, 'does-not-exist').ok, false)
})
