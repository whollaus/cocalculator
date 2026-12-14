import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { ENGINE_VERSION, cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText, sheetTitle } from '../src/document.js'
import { lineTags, maskTags, sheetTags, trailingCommentIndex } from '../src/services/tags.js'
import { variableCompletion } from '../src/services/completions.js'
import { referenceCompletion } from '../src/services/line-references.js'
import { continueMarkdownList } from '../src/services/markdown-lists.js'
import { planRowMove } from '../src/services/row-moves.js'
import { presetLayout } from '../src/services/area-layout.js'

const area = text => calculate([{ id: 'one', alias: 'c1', text }])[0]

test('inline tags support Unicode names and keep heading and word boundaries unambiguous', () => {
	const source = '#Todo 5 #Projekt-A +5 #Größe_2, #标题 #2026'
	assert.deepEqual(lineTags(source).map(tag => tag.name), ['Todo', 'Projekt-A', 'Größe_2', '标题', '2026'])
	for (const tag of lineTags(source)) assert.equal(source.slice(tag.from, tag.to), `#${tag.name}`)
	assert.equal(maskTags(source).length, source.length)
	for (const text of ['# Titel', '## Titel', '### Titel', 'Text#Todo', '5+#Todo', '\\#Todo', '#']) assert.deepEqual(lineTags(text), [], text)
})

test('tags leave code, Markdown links and URL fragments intact', () => {
	const source = '` #Code` `` #Code2 ` still `` [ #Link](https://example.com/#Fragment) https://example.com/#URL #Real'
	assert.deepEqual(lineTags(source).map(tag => tag.name), ['Real'])
	assert.equal(maskTags(source), source.slice(0, -5) + '     ')
	assert.equal(area('https://example.com/#Todo').rows[0].kind, 'note')
})

test('tags anywhere in calculations leave exact arithmetic and note classification intact', () => {
	for (const source of ['5+5 #Todo', '#Todo 5+5', '5 #Todo +5', '#A 5 #B +5 #C', 'Aufwand: 5 #Todo +5']) {
		assert.equal(area(source).rows[0].result, '10', source)
		assert.equal(area(source).rows[0].source, source)
	}
	assert.equal(area('0,1 #Todo +0,2').rows[0].result, '0,3')
	assert.equal(area('#Todo 10 EUR +20%').rows[0].result, '12,00 €')
	for (const source of ['Rückruf erledigen #Todo', '#Todo #ProjektA', '# Titel #Todo', '- [ ] Aufgabe #Todo', '* 5 #Todo']) {
		assert.equal(area(source).rows[0].result, '', source)
		assert.equal(area(source).rows[0].error, undefined, source)
	}
	assert.equal(area('# Titel #Todo').rows[0].kind, 'heading')
	assert.ok(area('5 #Todo 5').rows[0].error, 'removing tags must never join adjacent numbers')
})

test('tag masking preserves source offsets for definitions, variables, references, comments and fields', () => {
	const text = '#preis preis = 4\n#Todo 5 + #preis preis + @{definition} + ?{field} // #Review'
	const source = text.split('\n')[1], from = source.indexOf('?{field}')
	const result = calculate([{ id: 'one', alias: 'c1', text, lineIds: ['definition', 'use'], inlineNotes: {
		use: [{ id: 'field', type: 'input', from, to: from + 8, title: 'Zusatz', description: '', value: '2' }],
	} }])[0]
	assert.equal(result.rows[1].result, '15')
	assert.equal(result.rows[0].nameFrom, '#preis '.length)
	assert.equal(source.slice(result.rows[1].variableReferences[0].sourceFrom, result.rows[1].variableReferences[0].sourceTo), 'preis')
	assert.equal(source.slice(result.rows[1].references[0].sourceFrom, result.rows[1].references[0].sourceFrom + 13), '@{definition}')
	assert.equal(result.rows[1].commentFrom, source.indexOf('//'))
	assert.deepEqual(result.symbols.map(symbol => symbol.name), ['preis', 'Zusatz'])
})

test('tagged sums retain section boundaries and rules against double counting', () => {
	const result = area('10 #Todo\nsumme = subtotal() #Review\n#Todo --- Reise\n20 #Todo\n#Review subtotal()\nalles = total() #Review')
	assert.equal(result.rows[1].result, '10')
	assert.equal(result.rows[4].result, '20')
	assert.equal(result.rows[5].result, '30')
	assert.equal(result.totalText, '30')
	assert.deepEqual(result.tags, [{ name: 'Todo', key: 'todo' }, { name: 'Review', key: 'review' }])
	assert.equal(area('preis = 4\n- preis #Todo').rows[1].variableReferences[0].value, '4')
	assert.equal(continueMarkdownList('- preis #Todo', 13, name => name === 'preis').insert, '\n- ')
	assert.equal(continueMarkdownList('- [ ] Aufgabe #Todo', 19).insert, '\n- [ ] ')
})

test('completion preserves insertion offsets around tags and never treats tag names as variables', () => {
	const symbols = [{ alias: 'c1', name: 'preis', line: 1, source: 'preis = 4', value: '4' }]
	const text = '#Todo 5 + #Review pr'
	const proposal = variableCompletion(text, text.length, symbols, 'c1')
	assert.equal(proposal.from, text.lastIndexOf('pr'))
	assert.deepEqual(proposal.options.map(option => option.label), ['preis'])
	for (const source of ['#preis', '5 + #preis']) assert.equal(variableCompletion(source, source.length, symbols, 'c1'), null)
	const targets = [{ id: 'source', label: 'Aufwand', alias: 'c1', line: 1, source: '10 #Todo', value: '10' }]
	const referenceText = '#Todo 5 + #Review @Aufwand'
	assert.equal(referenceCompletion(referenceText, referenceText.length, targets, 'current').from, referenceText.indexOf('@'))
})

test('saved and copied tags remain source text, with derived case-insensitive collections and clean inferred titles', () => {
	const doc = createDocument(), text = '#Todo\n# Reise #ProjektA\n5+5 #todo #Gro\u0308ße\nNotiz #GRÖẞE'
	setContainerText(doc.containers[0], text)
	doc.engineVersion = 4
	const saved = parseDocument(serializeDocument(doc)), copied = cloneDocument(doc)
	for (const sheet of [saved, copied]) {
		assert.equal(sheet.engineVersion, ENGINE_VERSION)
		assert.equal(sheet.containers[0].text, text)
		assert.equal(Object.hasOwn(sheet.containers[0], 'tags'), false)
		assert.deepEqual(sheetTags(sheet.containers), [{ name: 'Todo', key: 'todo' }, { name: 'ProjektA', key: 'projekta' }, { name: 'Gro\u0308ße', key: 'größe' }])
	}
	assert.equal(sheetTitle(saved), 'Reise')
	setContainerText(doc.containers[0], '#Todo #todo #ProjektA')
	assert.deepEqual(sheetTags(doc.containers), [{ name: 'Todo', key: 'todo' }, { name: 'ProjektA', key: 'projekta' }])
	assert.equal(sheetTitle(doc), 'Neues Blatt')
})

test('cross-area moves protect variable sources without rewriting identically named tags', () => {
	const doc = createDocument(), first = doc.containers[0]
	setContainerText(first, '#preis preis = 4\n#preis preis #Todo +5', ['definition', 'use'])
	doc.containers.push({ id: 'other', alias: 'c2', title: '', text: 'preis = 99', lineIds: ['other-price'] })
	doc.layout = presetLayout(doc.containers.map(container => container.id))
	const move = planRowMove(doc, { sourceId: first.id, targetId: 'other', rowIds: ['use'], beforeLine: 2 })
	assert.deepEqual(move.issues, [])
	assert.equal(move.containers[1].text, 'preis = 99\n#preis c1.preis #Todo +5')
	assert.equal(calculate(move.containers)[1].rows[1].result, '9')
	assert.equal(doc.containers[0].text, '#preis preis = 4\n#preis preis #Todo +5')
})

test('code comments with // are recognized on calculations, notes, headings and lists', () => {
	assert.equal(trailingCommentIndex('// ganzzeiliger Kommentar'), 0)
	assert.equal(trailingCommentIndex('   // eingerückter Kommentar'), 3)
	assert.equal(trailingCommentIndex('10 + 20 // am Zeilenende'), 8)
	assert.equal(trailingCommentIndex('Text // Kommentar'), 5)
	assert.equal(trailingCommentIndex('https://example.com'), -1)
	assert.equal(trailingCommentIndex('https://example.com // echter Kommentar'), 20)
	assert.equal(trailingCommentIndex('"hello // world"'), -1)
	assert.equal(trailingCommentIndex('`code // world`'), -1)

	const sheet = area('10 + 20 // Summe\nTextzeile // Notiz\n// Reine Kommentarzeile\n# Titel // Anmerkung\n- Punkt // Info')
	assert.equal(sheet.rows[0].result, '30')
	assert.equal(sheet.rows[0].commentFrom, 8)

	assert.equal(sheet.rows[1].kind, 'note')
	assert.equal(sheet.rows[1].result, '')
	assert.equal(sheet.rows[1].commentFrom, 10)

	assert.equal(sheet.rows[2].kind, 'note')
	assert.equal(sheet.rows[2].result, '')
	assert.equal(sheet.rows[2].commentFrom, 0)

	assert.equal(sheet.rows[3].kind, 'heading')
	assert.equal(sheet.rows[3].result, '')
	assert.equal(sheet.rows[3].commentFrom, 8)

	assert.equal(sheet.rows[4].kind, 'note')
	assert.equal(sheet.rows[4].result, '')
	assert.equal(sheet.rows[4].commentFrom, 8)
})
