import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, undo, redo } from '@codemirror/commands'
import { calculate } from '../src/engine.js'
import { continueMarkdownList, indentMarkdownList, isMarkdownListNote, markdownList, markdownListDepth, outdentMarkdownList, toggleMarkdownTask } from '../src/services/markdown-lists.js'
import { noteMarkdown, smartPasteUrl, toggleEmphasis, toggleLink } from '../src/services/markdown.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'

test('Markdown lists expose source offsets, task state and inline formatting', () => {
	for (const [source, kind] of [['* Punkt', 'bullet'], ['- Punkt', 'bullet'], ['+ Punkt', 'bullet'], ['12. Schritt', 'ordered'], ['  - [X] **Fertig**', 'task'], ['- [ ] ', 'task']]) {
		const list = markdownList(source)
		assert.equal(list.kind, kind)
		assert.equal(source.slice(list.to), list.content)
	}
	assert.equal(markdownList('  - [X] Fertig').checked, true)
	assert.equal(markdownList('- [ ] Offen').checked, false)
	assert.equal(markdownList('1.234,56'), null)
	assert.equal(markdownList('---'), null)
	const source = '* **Wichtig** und *kursiv*'
	assert.deepEqual(noteMarkdown(source).formats.map(format => source.slice(format.from, format.to)), ['**Wichtig**', '*kursiv*'])
	assert.equal(noteMarkdown('- Text **fett**').formats.length, 1)
})

test('Enter continues lists, increments numbering and starts tasks unchecked', () => {
	for (const [source, insert] of [['* Punkt', '\n* '], ['- Punkt', '\n- '], ['  9. Schritt', '\n  10. '], ['- [x] Fertig', '\n- [ ] '], ['\t* [ ] Offen', '\n\t* [ ] ']]) {
		const edit = continueMarkdownList(source, source.length)
		assert.equal(edit.insert, insert)
		assert.equal(edit.anchor, source.length + insert.length)
	}
	const source = '* Erster zweiter'
	const edit = continueMarkdownList(source, 9)
	assert.equal(source.slice(0, edit.from) + edit.insert + source.slice(edit.to), '* Erster \n* zweiter')
	assert.equal(continueMarkdownList('* Text', 0), null)
	assert.equal(continueMarkdownList('Notiz', 5), null)
})

test('a second Enter exits an empty item without inserting another blank row', () => {
	for (const source of ['* ', '- ', '10. ', '- [ ] ', '  * [x] \t']) {
		assert.deepEqual(continueMarkdownList(source, source.length), { from: 0, to: source.length, insert: '', anchor: 0, userEvent: 'delete.backward' })
	}
})

test('list notes never enter sums or define variables, while unary calculations remain calculations', () => {
	const text = 'preis = 8\n* 200 EUR\n- Aufgabe: 300 EUR\n1. 400 EUR\n- [ ] 500 EUR\n* gesamt = 1000\n- Text **fett**\n- 5\n+ 2\n-preis\n-preis // Abzug\n- preis * 2\n10\nsubtotal()\ntotal()'
	const result = calculate([{ id: 'one', alias: 'c1', text }])[0]
	for (const row of result.rows.slice(1, 7)) { assert.equal(row.kind, 'note', row.source); assert.equal(row.result, ''); assert.equal(row.error, undefined) }
	assert.deepEqual(result.symbols.map(symbol => symbol.name), ['preis'])
	assert.equal(result.totalText, '-25')
	assert.equal(result.rows.at(-2).result, '-25')
	assert.equal(result.rows.at(-1).result, '-25')
	assert.equal(isMarkdownListNote('- 5'), false)
	assert.equal(isMarkdownListNote('- E-Mail schreiben'), true)
	assert.equal(isMarkdownListNote('- Online-Shop', name => name === 'Online'), true)
	assert.equal(isMarkdownListNote('- x * 2'), false)
	assert.equal(continueMarkdownList('- preis', 7, name => name === 'preis').insert, '\n- ')
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: '-preis\npreis = 8' }])[0].rows[0].result, '-8')
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: '- 3 / 0' }])[0].issueCount, 1)
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: '- 5 // Abzug' }])[0].rows[0].commentFrom, 4)
})

test('a standalone list value stays live without contributing to the total', () => {
	const lines = ['  - test', '- c1.wert // Kommentar', '- @{value}', '* Nur Text', '* Unbekannt', 'tracker("test")', 'wert = 8', '-wert', 'total()']
	const area = { alias: 'c1', text: lines.join('\n'), lineIds: ['a', 'b', 'c', 'd', 'e', 'tracker', 'value', 'negative', 'sum'] }
	const { rows, totalText } = calculate([area])[0]
	assert.ok(rows.slice(0, 5).every(row => row.kind === 'note' && row.result === '' && !row.error))
	for (const [index, id, label] of [[0, 'tracker', '0 Tage'], [1, 'value', '8']]) {
		const [reference] = rows[index].variableReferences
		assert.equal(reference.id, id)
		assert.equal(reference.value, label)
		assert.equal(lines[index].slice(reference.sourceFrom, reference.sourceTo), reference.name)
	}
	assert.equal(rows[2].references[0].id, 'value')
	assert.equal(rows[2].references[0].sourceFrom, 2)
	assert.deepEqual(rows[3].variableReferences, [])
	assert.deepEqual(rows[4].variableReferences, [])
	assert.equal(continueMarkdownList('* test', 6, () => true).insert, '\n* ')
	assert.equal(totalText, '-8')
})

test('note shortcuts preserve complete list and checkbox prefixes', () => {
	for (const prefix of ['* ', '12. ', '- [ ] ', '  * [x] ']) {
		assert.equal(toggleEmphasis(`${prefix}Titel`, '**').insert, `${prefix}**Titel**`)
		assert.equal(toggleLink(`${prefix}Titel`).insert, `${prefix}[Titel](https://)`)
		assert.equal(smartPasteUrl(`${prefix}Titel`, 'https://example.com'), `${prefix}[Titel](https://example.com)`)
	}
})

test('checking and list insertion preserve calculation IDs, references, source and undo/redo', () => {
	const text = '10\n- [ ] **Prüfen**\n@{source} + 5\n'
	const identities = lineIdentityExtension(['source', 'task', 'use', 'tail'])
	const target = { state: EditorState.create({ doc: text, extensions: [identities.extension, history()] }) }
	target.dispatch = transaction => { target.state = transaction.state }
	const task = target.state.doc.line(2)
	const change = toggleMarkdownTask(task.text)
	assert.deepEqual(change, { from: 3, to: 4, insert: 'x' })
	target.dispatch(target.state.update({ changes: { ...change, from: task.from + change.from, to: task.from + change.to }, userEvent: 'input.complete' }))
	assert.equal(target.state.doc.line(2).text, '- [x] **Prüfen**')
	assert.deepEqual(target.state.field(identities.field), ['source', 'task', 'use', 'tail'])
	assert.equal(undo(target), true)
	assert.equal(target.state.doc.toString(), text)
	assert.equal(redo(target), true)
	const edit = continueMarkdownList(target.state.doc.line(2).text, task.length)
	target.dispatch(target.state.update({ changes: { from: task.from + edit.from, to: task.from + edit.to, insert: edit.insert }, userEvent: edit.userEvent }))
	const ids = target.state.field(identities.field)
	assert.equal(ids[0], 'source'); assert.equal(ids[1], 'task'); assert.equal(ids[3], 'use')
	assert.ok(!['source', 'task', 'use', 'tail'].includes(ids[2]))
	const result = calculate([{ id: 'one', alias: 'c1', text: target.state.doc.toString(), lineIds: ids }])[0]
	assert.equal(result.rows[3].result, '15')
	assert.equal(result.totalText, '25')
	assert.equal(toggleMarkdownTask('10'), null)
})

test('Tab indents and Shift-Tab outdents list items to support multiple depths', () => {
	assert.equal(markdownListDepth(''), 0)
	assert.equal(markdownListDepth('  '), 1)
	assert.equal(markdownListDepth('\t'), 1)
	assert.equal(markdownListDepth('    '), 2)
	assert.equal(markdownListDepth('\t\t'), 2)
	assert.equal(markdownListDepth('      '), 3)

	// Indenting bullet points
	const bullet = indentMarkdownList('- Punkt', 4)
	assert.deepEqual(bullet, { from: 0, to: 0, insert: '  ', anchor: 6, userEvent: 'input.complete' })
	const indentedText = bullet.insert + '- Punkt'
	assert.equal(indentedText, '  - Punkt')
	assert.equal(markdownListDepth(markdownList(indentedText).indent), 1)

	// Indenting further
	const bullet2 = indentMarkdownList(indentedText, 6)
	assert.deepEqual(bullet2, { from: 0, to: 0, insert: '  ', anchor: 8, userEvent: 'input.complete' })
	const deeperText = bullet2.insert + indentedText
	assert.equal(deeperText, '    - Punkt')
	assert.equal(markdownListDepth(markdownList(deeperText).indent), 2)

	// Outdenting by 2 spaces
	const outdent1 = outdentMarkdownList(deeperText, 8)
	assert.deepEqual(outdent1, { from: 0, to: 2, insert: '', removed: 2, anchor: 6, userEvent: 'input.complete' })
	const restoredText1 = deeperText.slice(outdent1.to)
	assert.equal(restoredText1, '  - Punkt')

	const outdent2 = outdentMarkdownList(restoredText1, 6)
	assert.deepEqual(outdent2, { from: 0, to: 2, insert: '', removed: 2, anchor: 4, userEvent: 'input.complete' })
	const restoredText2 = restoredText1.slice(outdent2.to)
	assert.equal(restoredText2, '- Punkt')

	// Cannot outdent further at level 0
	assert.equal(outdentMarkdownList(restoredText2, 4), null)

	// Works with tasks and ordered lists
	assert.deepEqual(indentMarkdownList('- [ ] Aufgabe', 5), { from: 0, to: 0, insert: '  ', anchor: 7, userEvent: 'input.complete' })
	assert.deepEqual(outdentMarkdownList('  1. Schritt', 6), { from: 0, to: 2, insert: '', removed: 2, anchor: 4, userEvent: 'input.complete' })
	assert.deepEqual(outdentMarkdownList('\t* Punkt', 4), { from: 0, to: 1, insert: '', removed: 1, anchor: 3, userEvent: 'input.complete' })

	// Does not indent or outdent calculations
	assert.equal(indentMarkdownList('- 5', 2), null)
	assert.equal(outdentMarkdownList('  - 5', 4), null)
	assert.equal(indentMarkdownList('stunden - 5', 5), null)

	// Indenting hyphenated compound word list items works
	assert.deepEqual(indentMarkdownList('- Online-Shop', 13, name => name === 'Online'), { from: 0, to: 0, insert: '  ', anchor: 15, userEvent: 'input.complete' })
})
