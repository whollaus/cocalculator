import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import {
	CALLOUT_TYPE_MAP,
	COLOR_TO_CALLOUT_TYPE,
	calloutColorForType,
	isCalloutHeader,
	readCalloutHeader,
	isCalloutContinuation,
	isQuoteStart,
	stripCalloutPrefix,
	formatCalloutSource,
	parseCalloutBlock,
	isCalloutExpression,
	calloutSource,
	readCalloutSource,
} from '../src/services/callout-rows.js'

const area = text => ({ id: 'a', alias: 'c1', text, lineIds: text.split('\n').map((_, index) => `l${index}`) })
const resultOf = text => calculate([area(text)], {})[0]

test('callout header parsing detects valid headers and extracts type, color, fold and title', () => {
	assert.equal(isCalloutHeader('> [!info]'), true)
	assert.equal(isCalloutHeader('> [!info] Mein Titel'), true)
	assert.equal(isCalloutHeader(' >  [!tip]+ Ein ausgeklappter Tipp'), true)
	assert.equal(isCalloutHeader('> [!warning]- Eingeklappte Warnung'), true)
	assert.equal(isCalloutHeader('> [!faq]- Häufige Fragen'), true)
	assert.equal(isCalloutHeader('> [!error] Kritischer Fehler'), true)
	assert.equal(isCalloutHeader('> [!quote] Ein Zitat'), true)

	// Non-headers
	assert.equal(isCalloutHeader('> Normale Zitatzeile'), false)
	assert.equal(isCalloutHeader('100 + 200'), false)
	assert.equal(isCalloutHeader(''), false)
	assert.equal(isCalloutHeader('> [!]'), false)

	const h1 = readCalloutHeader('> [!info] Here is a title')
	assert.deepEqual(h1, {
		type: 'info',
		color: 'blue',
		fold: '',
		collapsed: false,
		title: 'Here is a title',
	})

	const h2 = readCalloutHeader('> [!tip]+ Titel')
	assert.deepEqual(h2, {
		type: 'tip',
		color: 'green',
		fold: '+',
		collapsed: false,
		title: 'Titel',
	})

	const h3 = readCalloutHeader('> [!error]- Achtung')
	assert.deepEqual(h3, {
		type: 'error',
		color: 'red',
		fold: '-',
		collapsed: true,
		title: 'Achtung',
	})

	const h4 = readCalloutHeader('> [!custom] Ohne bekannten Typ')
	assert.deepEqual(h4, {
		type: 'custom',
		color: 'blue',
		fold: '',
		collapsed: false,
		title: 'Ohne bekannten Typ',
	})

	const hEmpty = readCalloutHeader('> [!faq]')
	assert.deepEqual(hEmpty, {
		type: 'faq',
		color: 'purple',
		fold: '',
		collapsed: false,
		title: '',
	})
})

test('color mapping supports all 6 palette colors and Obsidian aliases', () => {
	assert.equal(calloutColorForType('info'), 'blue')
	assert.equal(calloutColorForType('note'), 'blue')
	assert.equal(calloutColorForType('blue'), 'blue')

	assert.equal(calloutColorForType('tip'), 'green')
	assert.equal(calloutColorForType('hint'), 'green')
	assert.equal(calloutColorForType('success'), 'green')
	assert.equal(calloutColorForType('done'), 'green')

	assert.equal(calloutColorForType('warning'), 'orange')
	assert.equal(calloutColorForType('caution'), 'orange')
	assert.equal(calloutColorForType('attention'), 'orange')

	assert.equal(calloutColorForType('error'), 'red')
	assert.equal(calloutColorForType('danger'), 'red')
	assert.equal(calloutColorForType('bug'), 'red')

	assert.equal(calloutColorForType('faq'), 'purple')
	assert.equal(calloutColorForType('question'), 'purple')
	assert.equal(calloutColorForType('help'), 'purple')

	assert.equal(calloutColorForType('quote'), 'gray')
	assert.equal(calloutColorForType('summary'), 'gray')
	assert.equal(calloutColorForType('tldr'), 'gray')
	assert.equal(calloutColorForType('constructor'), 'blue')
	assert.equal(calloutColorForType('__proto__'), 'blue')
	assert.equal(calloutColorForType('toString'), 'blue')

	assert.equal(COLOR_TO_CALLOUT_TYPE.blue, 'info')
	assert.equal(COLOR_TO_CALLOUT_TYPE.green, 'tip')
	assert.equal(COLOR_TO_CALLOUT_TYPE.orange, 'warning')
	assert.equal(COLOR_TO_CALLOUT_TYPE.red, 'error')
	assert.equal(COLOR_TO_CALLOUT_TYPE.purple, 'faq')
	assert.equal(COLOR_TO_CALLOUT_TYPE.gray, 'gray')
})

test('callout objects honor explicit palette colors and fall back to their type for unknown colors', () => {
	assert.equal(readCalloutSource('callout({"type":"info","color":" RED "})').color, 'red')
	assert.equal(readCalloutSource('callout({"type":"warning","color":"unsupported"})').color, 'orange')
})

test('quote styling follows the stored type independently of the chosen color', () => {
	for (const type of ['quote', 'cite']) {
		for (const color of ['gray', 'orange']) {
			const source = calloutSource({ type, color, title: 'Autor', text: 'Zitat', collapsed: true })
			assert.deepEqual(readCalloutSource(source), { type, color, title: 'Autor', text: 'Zitat', collapsed: true, hasText: true })
		}
	}
	assert.equal(readCalloutSource(calloutSource({ color: 'gray', title: 'Info' })).type, 'gray')
})

test('continuation line detection and stripping prefix', () => {
	assert.equal(isCalloutContinuation('> Das ist Text'), true)
	assert.equal(isCalloutContinuation('>'), true)
	assert.equal(isCalloutContinuation('> [!info] Nicht continuation sondern header'), false)
	assert.equal(isCalloutContinuation('Normaler Text'), false)

	assert.equal(stripCalloutPrefix('> Zeile 1'), 'Zeile 1')
	assert.equal(stripCalloutPrefix('>  Zeile mit Leerzeichen'), ' Zeile mit Leerzeichen')
	assert.equal(stripCalloutPrefix('>'), '')
})

test('formatCalloutSource builds Obsidian-compatible Markdown syntax', () => {
	const source1 = formatCalloutSource({
		type: 'info',
		color: 'blue',
		title: 'Mein Titel',
		text: 'Zeile 1\nZeile 2',
	})
	assert.equal(source1, '> [!info] Mein Titel\n> Zeile 1\n> Zeile 2')

	const sourceCollapsed = formatCalloutSource({
		color: 'red',
		collapsed: true,
		title: 'Fehlerbox',
		text: 'Etwas ist schiefgelaufen',
	})
	assert.equal(sourceCollapsed, '> [!error]- Fehlerbox\n> Etwas ist schiefgelaufen')

	const sourceExpanded = formatCalloutSource({
		color: 'green',
		fold: '+',
		collapsed: false,
		title: 'Tipp',
		text: 'Hier ist der Tipp',
	})
	assert.equal(sourceExpanded, '> [!tip]+ Tipp\n> Hier ist der Tipp')

	const sourceNoText = formatCalloutSource({
		color: 'orange',
		title: 'Nur Titel',
		text: '',
	})
	assert.equal(sourceNoText, '> [!warning] Nur Titel')

	const sourceNoTitle = formatCalloutSource({
		color: 'purple',
		title: '',
		text: 'Nur Textzeile',
	})
	assert.equal(sourceNoTitle, '> [!faq]\n> Nur Textzeile')
})

test('parseCalloutBlock extracts full callout blocks from lines array', () => {
	const lines = [
		'preis = 100 EUR',
		'> [!tip] Spar-Tipp',
		'> Kaufe 2 zum Preis von einem.',
		'> Das spart 50%!',
		'rabatt = preis * 50%',
	]

	const block = parseCalloutBlock(lines, 1)
	assert.ok(block)
	assert.equal(block.startIndex, 1)
	assert.equal(block.endIndex, 3)
	assert.equal(block.header.type, 'tip')
	assert.equal(block.header.color, 'green')
	assert.equal(block.header.title, 'Spar-Tipp')
	assert.equal(block.text, 'Kaufe 2 zum Preis von einem.\nDas spart 50%!')
	assert.equal(block.hasText, true)

	assert.equal(parseCalloutBlock(lines, 0), null)
	assert.equal(parseCalloutBlock(lines, 4), null)
})

test('engine calculation classifies callouts without disturbing calculations', () => {
	const text = [
		'10',
		'> [!info] Info-Box',
		'> Erste Hinweiszeile',
		'> Zweite Hinweiszeile',
		'20',
		'total()',
	].join('\n')

	const evaluated = resultOf(text)
	assert.equal(evaluated.rows[0].kind, 'calculation')
	assert.equal(evaluated.rows[0].value.n.toNumber(), 10)

	assert.equal(evaluated.rows[1].kind, 'callout')
	assert.equal(evaluated.rows[2].kind, 'callout-body')
	assert.equal(evaluated.rows[3].kind, 'callout-body')

	assert.equal(evaluated.rows[4].kind, 'calculation')
	assert.equal(evaluated.rows[4].value.n.toNumber(), 20)

	assert.equal(evaluated.rows[5].kind, 'total')
	assert.equal(evaluated.rows[5].value.n.toNumber(), 30)
})

test('single-line callout expressions format and parse correctly', () => {
	assert.equal(isCalloutExpression('callout("info")'), true)
	assert.equal(isCalloutExpression('infobox("blue", "Titel")'), true)
	assert.equal(isCalloutExpression('info("tip", "Titel", "Text")'), true)
	assert.equal(isCalloutExpression('callout({"type":"warning"})'), true)
	assert.equal(isCalloutExpression('100 + 200'), false)

	const s1 = calloutSource({ type: 'info', color: 'blue' })
	assert.equal(s1, 'callout("info")')

	const s2 = calloutSource({ type: 'tip', color: 'green', title: 'Mein Tipp' })
	assert.equal(s2, 'callout("tip", "Mein Tipp")')

	const s3 = calloutSource({
		type: 'warning',
		color: 'orange',
		title: 'Warnung',
		text: 'Zeile 1\nZeile 2\nZeile 3',
	})
	assert.equal(s3, 'callout("warning", "Warnung", "Zeile 1\\nZeile 2\\nZeile 3")')

	const s4 = calloutSource({
		type: 'error',
		color: 'red',
		title: 'Fehler',
		text: 'Details',
		collapsed: true,
	})
	assert.equal(s4, 'callout("error", "Fehler", "Details", true)')

	// Parsing
	const p1 = readCalloutSource(s1)
	assert.deepEqual(p1, {
		type: 'info',
		color: 'blue',
		title: '',
		text: '',
		collapsed: false,
		hasText: false,
	})

	const p3 = readCalloutSource(s3)
	assert.deepEqual(p3, {
		type: 'warning',
		color: 'orange',
		title: 'Warnung',
		text: 'Zeile 1\nZeile 2\nZeile 3',
		collapsed: false,
		hasText: true,
	})

	const p4 = readCalloutSource(s4)
	assert.deepEqual(p4, {
		type: 'error',
		color: 'red',
		title: 'Fehler',
		text: 'Details',
		collapsed: true,
		hasText: true,
	})

	// Parsing infobox(...) and object
	const pInfo = readCalloutSource('infobox("purple", "FAQ", "Antwort")')
	assert.deepEqual(pInfo, {
		type: 'faq',
		color: 'purple',
		title: 'FAQ',
		text: 'Antwort',
		collapsed: false,
		hasText: true,
	})

	const pObj = readCalloutSource('callout({"type":"green","title":"Erfolg","text":"Alles gut","collapsed":true})')
	assert.deepEqual(pObj, {
		type: 'tip',
		color: 'green',
		title: 'Erfolg',
		text: 'Alles gut',
		collapsed: true,
		hasText: true,
	})

	// Without title, collapsed cannot be true (auto-unfolded)
	const sNoTitle = calloutSource({
		type: 'info',
		color: 'blue',
		title: '',
		text: 'Nur Textzeile',
		collapsed: true,
	})
	assert.equal(sNoTitle, 'callout("info", "", "Nur Textzeile")')

	const pNoTitle = readCalloutSource('callout("info", "", "Nur Textzeile", true)')
	assert.equal(pNoTitle.collapsed, false)

	const pObjNoTitle = readCalloutSource('callout({"type":"info","title":"","text":"Nur Textzeile","collapsed":true})')
	assert.equal(pObjNoTitle.collapsed, false)

	const pLegacyNoTitle = readCalloutHeader('> [!info]-')
	assert.equal(pLegacyNoTitle.collapsed, false)

	const fNoTitle = formatCalloutSource({
		type: 'info',
		title: '',
		text: 'Nur Textzeile',
		collapsed: true,
	})
	assert.equal(fNoTitle, '> [!info]\n> Nur Textzeile')
})

test('single-line callout occupies exactly 1 row and does not shift subsequent line numbers', () => {
	const text = [
		'10',
		calloutSource({ type: 'info', color: 'blue', title: 'Titel', text: 'd\nsd\nsd\nsd\nsd\nsd' }),
		'20',
		'total()',
	].join('\n')

	const evaluated = resultOf(text)
	assert.equal(evaluated.rows.length, 4)
	assert.equal(evaluated.rows[0].kind, 'calculation')
	assert.equal(evaluated.rows[0].value.n.toNumber(), 10)

	// Line 1 is the callout (single row, despite containing 6 text lines inside)
	assert.equal(evaluated.rows[1].kind, 'callout')

	// Line 2 is immediately 20! Not shifted!
	assert.equal(evaluated.rows[2].kind, 'calculation')
	assert.equal(evaluated.rows[2].value.n.toNumber(), 20)

	// Line 3 is total!
	assert.equal(evaluated.rows[3].kind, 'total')
	assert.equal(evaluated.rows[3].value.n.toNumber(), 30)
})

test('isQuoteStart identifies markdown quote start lines', () => {
	const lines = [
		'> Text that is a quote',
		'> second line of quote',
		'normal text',
		'> another quote',
		'> [!info] obsidian callout',
		'>',
		'> with text',
	]

	assert.equal(isQuoteStart(lines, 0), true)
	assert.equal(isQuoteStart(lines, 1), false) // continuation
	assert.equal(isQuoteStart(lines, 2), false) // normal text
	assert.equal(isQuoteStart(lines, 3), true)  // new quote
	assert.equal(isQuoteStart(lines, 4), false) // obsidian callout
	assert.equal(isQuoteStart(lines, 5), false) // empty '>'
	assert.equal(isQuoteStart(lines, 6), false) // preceded by '>'
})

test('parseCalloutBlock parses markdown quote blocks into quote callouts', () => {
	const lines = [
		'> Text that is a quote',
		'> second line of quote',
		'100 + 200',
	]

	const block = parseCalloutBlock(lines, 0)
	assert.ok(block)
	assert.equal(block.startIndex, 0)
	assert.equal(block.endIndex, 1)
	assert.equal(block.header.type, 'quote')
	assert.equal(block.header.color, 'gray')
	assert.equal(block.header.title, '')
	assert.equal(block.text, 'Text that is a quote\nsecond line of quote')
	assert.equal(block.hasText, true)

	// Engine calculates lines around it without arithmetic errors on quote
	const evaluated = resultOf(lines.join('\n'))
	assert.equal(evaluated.rows[0].kind, 'callout')
	assert.equal(evaluated.rows[1].kind, 'callout-body')
	assert.equal(evaluated.rows[2].kind, 'calculation')
	assert.equal(evaluated.rows[2].value.n.toNumber(), 300)
})


