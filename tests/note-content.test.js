import test from 'node:test'
import assert from 'node:assert/strict'
import { inlineNoteParts, noteBlocks } from '../src/services/note-content.js'
import { continueNoteList, continueMarkdownList } from '../src/services/markdown-lists.js'

test('annotation Markdown keeps all source lines and treats fenced content literally', () => {
	const source = '# Titel\n- [x] Aufgabe\n> Zitat\n---\n```\n**literal**\n- 5\n```\n## Danach'
	const blocks = noteBlocks(source)
	assert.deepEqual(blocks.map(block => block.kind), ['heading-1', 'list', 'quote', 'rule', 'fence', 'code', 'code', 'fence', 'heading-2'])
	assert.equal(blocks.map(block => block.text).join('\n'), source)
	assert.equal(blocks[1].markdown.list.checked, true)
	assert.equal(blocks[2].prefix, 2)
})

test('annotation previews parse nested formatting and safe links without executing HTML', () => {
	const parts = inlineNoteParts('<img src=x onerror=alert(1)> [**Text**](https://example.org) `**Code**`')
	assert.equal(parts[0], '<img src=x onerror=alert(1)> ')
	assert.equal(parts[1].tag, 'a')
	assert.equal(parts[1].href, 'https://example.org/')
	assert.deepEqual(parts[1].children, [{ tag: 'strong', href: undefined, children: ['Text'] }])
	assert.deepEqual(parts.at(-1), { tag: 'code', href: undefined, children: ['**Code**'] })
	assert.deepEqual(inlineNoteParts('[x](javascript:alert) [x](data:text/html,bad)'), ['[x](javascript:alert) [x](data:text/html,bad)'])
})

test('bare annotation URLs render once rather than recursively parsing themselves', () => {
	assert.deepEqual(inlineNoteParts('https://example.org'), [{ tag: 'a', href: 'https://example.org/', children: ['https://example.org'] }])
})

test('annotation previews support extended inline formatting', () => {
	const parts = inlineNoteParts('==mark== ~~strike~~ <u>line</u> <sub>sub</sub> <sup>sup</sup>')
	assert.deepEqual(parts, [
		{ tag: 'mark', href: undefined, children: ['mark'] },
		' ',
		{ tag: 'del', href: undefined, children: ['strike'] },
		' ',
		{ tag: 'u', href: undefined, children: ['line'] },
		' ',
		{ tag: 'sub', href: undefined, children: ['sub'] },
		' ',
		{ tag: 'sup', href: undefined, children: ['sup'] },
	])
})

test('numeric bullets continue in annotation editors while calculation unary signs stay arithmetic', () => {
	assert.equal(continueMarkdownList('- 5', 3), null)
	assert.equal(continueNoteList('- 5', 3).insert, '\n- ')
	assert.equal(continueNoteList('- [x] Fertig', 12).insert, '\n- [ ] ')
	assert.equal(continueNoteList('9. Schritt', 10).insert, '\n10. ')
	assert.equal(continueNoteList('- [ ] ', 6).insert, '')
	assert.equal(continueNoteList('Text', 4), null)
})
