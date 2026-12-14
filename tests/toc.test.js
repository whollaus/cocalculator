import test from 'node:test'
import assert from 'node:assert/strict'
import { isTocExpression, readTocSource, writeTocSource, collectHeadings } from '../src/services/toc.js'

test('isTocExpression identifies [toc], [inhaltsverzeichnis], and toc: variants', () => {
	assert.equal(isTocExpression('[toc]'), true)
	assert.equal(isTocExpression('[TOC]'), true)
	assert.equal(isTocExpression('  [toc]  '), true)
	assert.equal(isTocExpression('[inhaltsverzeichnis]'), true)
	assert.equal(isTocExpression('[Inhaltsverzeichnis]'), true)
	assert.equal(isTocExpression('toc:'), true)
	assert.equal(isTocExpression('inhaltsverzeichnis:'), true)
	assert.equal(isTocExpression('inhaltsverzeichnis'), true)
	assert.equal(isTocExpression('[toc-]'), true)
	assert.equal(isTocExpression('[toc: Übersicht]'), true)
	assert.equal(isTocExpression('[toc-: Übersicht]'), true)

	// Rejections
	assert.equal(isTocExpression('# Inhaltsverzeichnis'), false)
	assert.equal(isTocExpression('## [toc]'), false)
	assert.equal(isTocExpression('inhaltsverzeichnis = 100'), false)
	assert.equal(isTocExpression('text [toc] text'), false)
	assert.equal(isTocExpression(''), false)
	assert.equal(isTocExpression('// [toc]'), false)
})

test('readTocSource parses title and collapsed states', () => {
	assert.deepEqual(readTocSource('[toc]'), { title: '', collapsed: false })
	assert.deepEqual(readTocSource('[toc-]'), { title: '', collapsed: true })
	assert.deepEqual(readTocSource('[toc: Gliederung]'), { title: 'Gliederung', collapsed: false })
	assert.deepEqual(readTocSource('[toc-: Gliederung]'), { title: 'Gliederung', collapsed: true })
	assert.deepEqual(readTocSource('[toc: "Meine Kapitel"]'), { title: 'Meine Kapitel', collapsed: false })
	assert.deepEqual(readTocSource('toc: Kapitel'), { title: 'Kapitel', collapsed: false })
	assert.deepEqual(readTocSource('toc-: Kapitel'), { title: 'Kapitel', collapsed: true })
	assert.deepEqual(readTocSource('toc: {"title":"Planung","collapsed":true}'), { title: 'Planung', collapsed: true })
	assert.deepEqual(readTocSource('toc("Planung", true)'), { title: 'Planung', collapsed: true })
	assert.equal(readTocSource('# [toc]'), null)
	assert.equal(readTocSource('inhaltsverzeichnis = 5'), null)
})

test('writeTocSource formats markdown brackets with title and fold state', () => {
	assert.equal(writeTocSource({ title: '', collapsed: false }), '[toc]')
	assert.equal(writeTocSource({ title: 'Inhaltsverzeichnis', collapsed: false }), '[toc]')
	assert.equal(writeTocSource({ title: '', collapsed: true }), '[toc-]')
	assert.equal(writeTocSource({ title: 'Inhaltsverzeichnis', collapsed: true }), '[toc-]')
	assert.equal(writeTocSource({ title: 'Kapitel', collapsed: false }), '[toc: Kapitel]')
	assert.equal(writeTocSource({ title: 'Kapitel', collapsed: true }), '[toc-: Kapitel]')
	assert.equal(writeTocSource({ title: 'A]B', collapsed: false }), '[toc: "A]B"]')
})

test('collectHeadings extracts headings with levels, line numbers and titles', () => {
	const lines = [
		'# Erstes Kapitel',
		'a = 10',
		'b = 20',
		'## Unterkapitel A',
		'c = a + b',
		'### Detail 1',
		'[toc]',
		'# Zweites Kapitel // Kommentar',
		'## Unterkapitel B',
		'd = 50',
		'#',
		'   ##   ',
	]
	const ids = lines.map((_, i) => `id-${i + 1}`)
	const headings = collectHeadings(lines, ids)

	assert.equal(headings.length, 5)
	assert.deepEqual(headings[0], { level: 1, title: 'Erstes Kapitel', lineNumber: 1, id: 'id-1' })
	assert.deepEqual(headings[1], { level: 2, title: 'Unterkapitel A', lineNumber: 4, id: 'id-4' })
	assert.deepEqual(headings[2], { level: 3, title: 'Detail 1', lineNumber: 6, id: 'id-6' })
	assert.deepEqual(headings[3], { level: 1, title: 'Zweites Kapitel', lineNumber: 8, id: 'id-8' })
	assert.deepEqual(headings[4], { level: 2, title: 'Unterkapitel B', lineNumber: 9, id: 'id-9' })
})
