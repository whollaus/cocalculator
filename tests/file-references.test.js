import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { noteMarkdown } from '../src/services/markdown.js'
import { fileIdFromText, fileReferenceCaret, fileReferenceLine, fileReferenceLines, fileReferencePaste, soleFileReference } from '../src/services/file-references.js'

const origin = 'https://cloud.test'

test('file references accept internal links of this instance', () => {
	assert.equal(fileIdFromText('/index.php/f/42'), '42')
	assert.equal(fileIdFromText('/f/42'), '42')
	assert.equal(fileIdFromText('/nextcloud/index.php/f/42'), '42')
	assert.equal(fileIdFromText('https://cloud.test/index.php/f/42', origin), '42')
	assert.equal(fileIdFromText('https://cloud.test/nextcloud/apps/files/files/42', origin), '42')
	assert.equal(fileIdFromText('https://cloud.test/index.php/apps/files/?dir=%2FRechnungen&openfile=42', origin), '42')
	assert.equal(fileIdFromText('https://other.test/index.php/f/42', origin), '')
	assert.equal(fileIdFromText('javascript:alert(1)'), '')
	assert.equal(fileIdFromText('/index.php/f/42?download=1'), '')
	assert.equal(fileIdFromText('/index.php/f/042'), '')
	assert.equal(fileIdFromText('/apps/f/42'), '')
	assert.equal(fileIdFromText('/index.php/f/42/extra'), '')
	assert.equal(fileIdFromText('file:42'), '')
	assert.equal(fileIdFromText('//evil.test/index.php/f/42', origin), '')
	assert.equal(fileIdFromText('/\\evil.test/index.php/f/42', origin), '')
	assert.equal(fileIdFromText('https://cloud.test/index.php\\f\\42', origin), '')
	assert.equal(fileIdFromText('/index.php/f/42?', origin), '')
	assert.equal(fileIdFromText('https://cloud.test/index.php/f/42#seite', origin), '')
})

test('stored file rows keep a label and the file id', () => {
	assert.equal(fileReferenceLine('Angebot.pdf', 42), '[Angebot.pdf](/index.php/f/42)')
	assert.equal(fileReferenceLine('A]B\nC', 7), '[A B C](/index.php/f/7)')
	assert.equal(fileReferenceLine('   ', 7), '[Datei](/index.php/f/7)')
	assert.equal(fileReferenceLines([{ label: 'A.pdf', id: '1' }, { label: 'B.png', id: '2' }]), '[A.pdf](/index.php/f/1)\n[B.png](/index.php/f/2)')
	assert.throws(() => fileReferenceLine('A', '01'), /Ungültige Datei/)
})

test('inserting a file row leaves the caret on the following row', () => {
	const lines = fileReferenceLines([{ label: 'A.pdf', id: '1' }, { label: 'B.png', id: '2' }])
	assert.deepEqual(fileReferenceCaret(lines, { from: 0, to: 0, docLength: 0, lineFrom: 0, lineTo: 0 }), { insert: `${lines}\n`, anchor: lines.length + 1 })
	assert.deepEqual(fileReferenceCaret(lines, { from: 6, to: 6, docLength: 12, lineFrom: 6, lineTo: 6 }), { insert: lines, anchor: 6 + lines.length + 1 })
	assert.deepEqual(fileReferenceCaret('[A.pdf](/index.php/f/1)', { from: 4, to: 4, docLength: 10, lineFrom: 0, lineTo: 10 }), { insert: '[A.pdf](/index.php/f/1)', anchor: 4 + '[A.pdf](/index.php/f/1)'.length })
})

test('only a whole file row becomes a preview candidate', () => {
	assert.deepEqual(soleFileReference('  [Foto.png](/index.php/f/9)  '), { id: '9', label: 'Foto.png', image: true, unnamed: false })
	assert.deepEqual(soleFileReference('[Plan.pdf](/f/3)'), { id: '3', label: 'Plan.pdf', image: false, unnamed: false })
	assert.equal(soleFileReference('[Logo.svg](/index.php/f/4)').image, false)
	assert.deepEqual(soleFileReference('https://cloud.test/index.php/f/8', origin), { id: '8', label: 'Datei', image: false, unnamed: true })
	assert.equal(soleFileReference('siehe [Plan.pdf](/index.php/f/3)'), null)
	assert.equal(soleFileReference('![Foto.png](/index.php/f/9)'), null)
})

test('pasting a file link can keep selected text as its label', () => {
	assert.deepEqual(fileReferencePaste('', 'https://cloud.test/index.php/f/5', origin), { id: '5', label: '' })
	assert.deepEqual(fileReferencePaste('Angebot', ' /index.php/f/5 ', origin), { id: '5', label: 'Angebot' })
	assert.equal(fileReferencePaste('Zeile eins\nZeile zwei', '/index.php/f/5'), null)
	assert.equal(fileReferencePaste('[Alt](https://example.test)', '/index.php/f/5'), null)
	assert.equal(fileReferencePaste('Text', 'https://example.test/index.php/f/5', origin), null)
})

test('file rows stay notes and markdown links stay clickable', () => {
	const source = '10\n[Angebot.pdf](/index.php/f/42)\n5'
	const result = calculate([{ id: 'one', alias: 'c1', text: source }])[0]
	assert.equal(result.rows[1].kind, 'note')
	assert.equal(result.rows[1].error, undefined)
	assert.equal(result.totalText, '15')
	const parsed = noteMarkdown('siehe [Angebot.pdf](/index.php/f/42) und [Seite](https://example.test)')
	assert.equal(parsed.links[0].fileId, '42')
	assert.equal(parsed.links[0].url, '/index.php/f/42')
	assert.equal(parsed.links[1].fileId, '')
	assert.equal(noteMarkdown('[Klick](javascript:alert(1))').links.length, 0)
	assert.notEqual(calculate([{ id: 'one', alias: 'c1', text: '![Foto.png](/index.php/f/9)' }])[0].rows[0].kind, 'note')
})
