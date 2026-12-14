import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { noteMarkdown, safeNoteUrl, smartPasteUrl, toggleEmphasis, toggleLink } from '../src/services/markdown.js'

test('headings keep their source and expose three display levels', () => {
	for (const [source, level] of [['# Titel', 1], ['## Untertitel', 2], ['### Detail', 3]]) {
		assert.equal(noteMarkdown(source).heading.level, level)
		assert.equal(calculate([{ id: 'one', alias: 'c1', text: source }])[0].rows[0].kind, 'heading')
	}
	assert.equal(noteMarkdown('#### Kein Titel').heading, null)
})

test('note formatting marks content without changing the source', () => {
	const source = 'Text **fett** und *kursiv* mit `**Code**`'
	const parsed = noteMarkdown(source)
	assert.deepEqual(parsed.formats.map(({ type, from, to }) => [type, source.slice(from, to)]), [
		['code', '`**Code**`'],
		['bold', '**fett**'],
		['italic', '*kursiv*'],
	])
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: source }])[0].rows[0].kind, 'note')
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: 'Text *kursiv*' }])[0].rows[0].kind, 'note')
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: 'wert = 3\nwert * 2' }])[0].rows[1].result, '6')
})

test('links accept safe URLs and do not format their destinations', () => {
	const source = '[**Projekt**](https://example.com/a*b) und https://example.org/path.'
	const parsed = noteMarkdown(source)
	assert.equal(parsed.links.length, 2)
	assert.equal(source.slice(parsed.links[0].labelFrom, parsed.links[0].labelTo), '**Projekt**')
	assert.equal(parsed.links[1].url, 'https://example.org/path')
	assert.equal(parsed.formats.length, 1)
	assert.equal(parsed.formats[0].type, 'bold')
	assert.equal(safeNoteUrl('javascript:alert(1)'), '')
	assert.equal(noteMarkdown('[Klick](javascript:alert(1))').links.length, 0)
})

test('format shortcuts wrap and unwrap selected note text', () => {
	assert.deepEqual(toggleEmphasis('Titel', '**'), { action: 'replace', insert: '**Titel**', selectionStart: 2, selectionLength: 5 })
	assert.deepEqual(toggleEmphasis('**Titel**', '**'), { action: 'replace', insert: 'Titel', selectionStart: 0, selectionLength: 5 })
	assert.equal(toggleEmphasis('# Titel', '**').insert, '# **Titel**')
	assert.deepEqual(toggleEmphasis('', '*', '*', '*'), { action: 'unwrap-boundary', beforeChars: 1, afterChars: 1 })
	assert.deepEqual(toggleEmphasis('', '*'), { action: 'insert', insert: '**', cursorOffset: 1 })
})

test('link shortcut and URL paste preserve the label', () => {
	assert.deepEqual(toggleLink('Projekt'), { insert: '[Projekt](https://)', selectionStart: 10, selectionEnd: 18 })
	assert.equal(toggleLink('[Projekt](https://example.com)').insert, 'Projekt')
	assert.equal(smartPasteUrl('Projekt', 'https://example.com'), '[Projekt](https://example.com)')
	assert.equal(smartPasteUrl('# Projekt', 'https://example.com'), '# [Projekt](https://example.com)')
	assert.equal(smartPasteUrl('Projekt', 'javascript:alert(1)'), null)
	assert.equal(smartPasteUrl('[Projekt](https://old.test)', 'https://new.test'), null)
})

test('extended inline formats parse strike, mark, sub, sup, and underline', () => {
	const source = 'Hinweis ==wichtig== oder ::auch wichtig:: sowie ~~alt~~ und <u>unterstrichen</u> mit H<sub>2</sub>O und 10<sup>5</sup>'
	const parsed = noteMarkdown(source)
	assert.deepEqual(parsed.formats.map(({ type, from, to }) => [type, source.slice(from, to)]), [
		['mark', '==wichtig=='],
		['mark', '::auch wichtig::'],
		['strike', '~~alt~~'],
		['underline', '<u>unterstrichen</u>'],
		['sub', '<sub>2</sub>'],
		['sup', '<sup>5</sup>'],
	])
	assert.equal(calculate([{ id: 'one', alias: 'c1', text: source }])[0].rows[0].kind, 'note')
})

test('extended format shortcuts support symmetric and asymmetric markers', () => {
	assert.deepEqual(toggleEmphasis('Markiert', '=='), { action: 'replace', insert: '==Markiert==', selectionStart: 2, selectionLength: 8 })
	assert.deepEqual(toggleEmphasis('==Markiert==', '=='), { action: 'replace', insert: 'Markiert', selectionStart: 0, selectionLength: 8 })
	assert.deepEqual(toggleEmphasis('Durchgestrichen', '~~'), { action: 'replace', insert: '~~Durchgestrichen~~', selectionStart: 2, selectionLength: 15 })
	assert.deepEqual(toggleEmphasis('~~Durchgestrichen~~', '~~'), { action: 'replace', insert: 'Durchgestrichen', selectionStart: 0, selectionLength: 15 })
	assert.deepEqual(toggleEmphasis('Unterstrichen', '<u>', '', '', '</u>'), { action: 'replace', insert: '<u>Unterstrichen</u>', selectionStart: 3, selectionLength: 13 })
	assert.deepEqual(toggleEmphasis('<u>Unterstrichen</u>', '<u>', '', '', '</u>'), { action: 'replace', insert: 'Unterstrichen', selectionStart: 0, selectionLength: 13 })
	assert.deepEqual(toggleEmphasis('Tief', '<sub>', '', '', '</sub>'), { action: 'replace', insert: '<sub>Tief</sub>', selectionStart: 5, selectionLength: 4 })
	assert.deepEqual(toggleEmphasis('<sub>Tief</sub>', '<sub>', '', '', '</sub>'), { action: 'replace', insert: 'Tief', selectionStart: 0, selectionLength: 4 })
	assert.deepEqual(toggleEmphasis('Hoch', '<sup>', '', '', '</sup>'), { action: 'replace', insert: '<sup>Hoch</sup>', selectionStart: 5, selectionLength: 4 })
	assert.deepEqual(toggleEmphasis('<sup>Hoch</sup>', '<sup>', '', '', '</sup>'), { action: 'replace', insert: 'Hoch', selectionStart: 0, selectionLength: 4 })
})
