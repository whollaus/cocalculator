import test from 'node:test'
import assert from 'node:assert/strict'
import { matchSlashCommand, filterPaletteCommands, getCategoryCounts, COMMAND_CATEGORIES } from '../src/services/command-palette.js'
import { lineMenuSections, searchLineMenuCatalog, CODE_LANGUAGE_SEARCH_ITEMS } from '../src/services/editor-catalog.js'
import { defaultTemplates } from '../src/services/calculation-templates.js'

test('matchSlashCommand recognizes line-start slash commands', () => {
	assert.deepEqual(matchSlashCommand('/', 1), {
		inline: false,
		from: 0,
		to: 1,
		query: '',
	})

	assert.deepEqual(matchSlashCommand('   /sum', 7), {
		inline: false,
		from: 0,
		to: 7,
		query: 'sum',
	})

	assert.deepEqual(matchSlashCommand('/tabelle', 8), {
		inline: false,
		from: 0,
		to: 8,
		query: 'tabelle',
	})
})

test('matchSlashCommand recognizes inline slash commands only after at least one letter', () => {
	// Bare '/' mid-line must not open the menu (avoids triggering on division)
	assert.equal(matchSlashCommand('Treffen am /', 12), null)
	assert.equal(matchSlashCommand('100 + /', 7), null)
	assert.equal(matchSlashCommand('preis /2', 8), null)

	// Once at least one letter follows '/', inline search starts
	assert.deepEqual(matchSlashCommand('Treffen am /p', 13), {
		inline: true,
		from: 11,
		to: 13,
		query: 'p',
	})

	const res = matchSlashCommand('Treffen am /datum', 17)
	assert.deepEqual(res, {
		inline: true,
		from: 11,
		to: 17,
		query: 'datum',
	})

	const res2 = matchSlashCommand('x = /sum', 8)
	assert.deepEqual(res2, {
		inline: true,
		from: 4,
		to: 8,
		query: 'sum',
	})

	const resBracket = matchSlashCommand('( /tabelle', 10)
	assert.deepEqual(resBracket, {
		inline: true,
		from: 2,
		to: 10,
		query: 'tabelle',
	})
})

test('the insert menu uses sheet symbols, prefers the local match and includes the values menu', () => {
	const search = query => searchLineMenuCatalog(query, {
		insertMenu: true, areaAlias: 'c2', symbols: [
			{ alias: 'c1', name: 'preis', value: '12', line: 1 },
			{ alias: 'c2', name: 'preis', value: '25', line: 1 },
		],
	})
	assert.deepEqual(search('preis').filter(item => item.kind === 'variable').map(item => [item.snippet, item.badge]), [['preis', '25'], ['c1.preis', '12']])
	assert.equal(search('c1.preis')[0].snippet, 'c1.preis')
	for (const [query, kind] of [['uhrzeit', 'data'], ['{{datum}}', 'placeholder'], ['zwischensumme', 'total'], ['neue-variable', 'new-variable']]) {
		assert.ok(search(query).some(item => item.kind === kind))
	}
})

test('row content limits insertion in browsing and search while preserving row actions', () => {
	const symbols = [{ alias: 'A', name: 'price', line: 1, value: '12' }]
	for (const [insertionTarget, allowed, hidden] of [
		['empty', ['tracker', 'file', 'new_variable', 'tot_subtotal'], []],
		['text', ['field', 'footnote', 'fmt_link', 'fn_round', 'tot_line_ref', 'sym_A_price_1'], ['tracker', 'heading1', 'file', 'new_variable', 'tot_subtotal']],
		['cell', ['sym_A_price_1'], ['fmt_link', 'fn_round', 'field', 'table']],
		['element', [], ['sym_A_price_1', 'fmt_link', 'fn_round', 'tracker']],
	]) {
		const context = { insertionTarget, symbols, templates: defaultTemplates() }
		const ids = sections => sections.flatMap(s => [...(s.items || []), ...(s.actions || []), ...(s.groups || []).flatMap(g => g.items)])
		const catalog = ids(lineMenuSections(context))
		assert.ok(!catalog.some(item => item.kind === 'inspect-variables'))
		assert.ok(!searchLineMenuCatalog('Inspect variables', context).some(item => item.kind === 'inspect-variables'))
		const full = ids(lineMenuSections({ ...context, insertionTarget: 'empty' }))
		for (const id of [...allowed, ...hidden]) {
			const query = full.find(item => item.id === id).label
			assert.equal(catalog.some(item => item.id === id), allowed.includes(id), id)
			assert.equal(searchLineMenuCatalog(query, context).some(item => item.id === id), allowed.includes(id), id)
		}
		assert.equal(searchLineMenuCatalog('Dreisatz', context).some(item => item.kind === 'template'), insertionTarget === 'empty')
		assert.ok(searchLineMenuCatalog('Insert row above', context).some(item => item.id === 'act_above'))
	}
})

test('insert menu ranks exact visible names first and keeps menu order for matching prefixes', () => {
	const search = query => searchLineMenuCatalog(query, { insertMenu: true, templates: [
		{ id: 'later', title: 'Heading template' },
		{ id: 'exact', title: 'Heading' },
	] })
	const expected = ['heading1', 'heading2', 'heading3', 'tpl_later', 'tpl_exact']
	assert.deepEqual(search('HEA').slice(0, 5).map(item => item.id), expected)
	assert.deepEqual(search('Heading').slice(0, 5).map(item => item.id), ['tpl_exact', ...expected.slice(0, 4)])
})

test('both menus search the current template library, including personal templates', () => {
	const personal = { id: 'my-costs', title: 'Projektkosten', description: 'Materialbedarf schätzen', source: '4 * 3' }
	const templates = [...defaultTemplates(), personal]
	for (const insertMenu of [true, false]) {
		const search = query => searchLineMenuCatalog(query, { insertMenu, templates }).filter(item => item.kind === 'template')
		assert.deepEqual(search('Dreisatz').map(item => item.template.id), ['dreisatz-direkt', 'dreisatz-umgekehrt'])
		assert.equal(search('Materialbedarf')[0].template, personal)
		assert.deepEqual(search('Vorlagen').map(item => item.template), templates)
		assert.deepEqual(searchLineMenuCatalog('Dreisatz', { insertMenu, templates: [] }).filter(item => item.kind === 'template'), [])
	}
})

test('the plus and slash menus find the same calculation examples by activity', () => {
	for (const [query, snippet] of [
		['Rabatt abziehen', '150 EUR - 20%'],
		['Mehrwertsteuer berechnen', '100 EUR * 20%'],
		['calculate VAT', '100 EUR * 20%'],
		['mittelwert', 'average(10; 20; 30)'],
	]) {
		const [first] = searchLineMenuCatalog(query, { insertMenu: true })
		assert.equal(first.kind, 'function')
		assert.equal(first.snippet, snippet)
		assert.equal(first.id, searchLineMenuCatalog(query)[0].id)
	}
	assert.equal(searchLineMenuCatalog('Zeile ausschneiden', { canDelete: true })[0].action, 'cut')
	assert.deepEqual(searchLineMenuCatalog('Zeile ausschneiden', { canDelete: false }), [])
})

test('searchLineMenuCatalog supports direct code language blocks and full-text search', () => {
	assert.equal(searchLineMenuCatalog('').length, 0)
	assert.equal(searchLineMenuCatalog('/').length, 0)
	assert.ok(CODE_LANGUAGE_SEARCH_ITEMS.length >= 15)

	const phpResults = searchLineMenuCatalog('/php')
	assert.ok(phpResults.length > 0)
	assert.equal(phpResults[0].kind, 'code-lang')
	assert.equal(phpResults[0].codeLanguage, 'php')
	assert.equal(phpResults[0].label, 'Code block: PHP')

	const jsResults = searchLineMenuCatalog('js')
	assert.equal(jsResults[0].kind, 'code-lang')
	assert.equal(jsResults[0].codeLanguage, 'js')

	const pyResults = searchLineMenuCatalog('/python')
	assert.equal(pyResults[0].kind, 'code-lang')
	assert.equal(pyResults[0].codeLanguage, 'py')

	const bashResults = searchLineMenuCatalog('/bash')
	assert.equal(bashResults[0].kind, 'code-lang')
	assert.equal(bashResults[0].codeLanguage, 'shell')

	const tableResults = searchLineMenuCatalog('tabelle')
	assert.equal(tableResults[0].id, 'table')

	const discountResults = searchLineMenuCatalog('rabatt')
	assert.ok(discountResults.some(item => item.id === 'fn_discount_natural'))

	const h1Results = searchLineMenuCatalog('/h1')
	assert.equal(h1Results[0].id, 'tr_heading1')
	assert.equal(h1Results[0].label, 'Heading 1 (H1)')
	assert.equal(h1Results[0].badge, 'Convert')
	assert.ok(h1Results.some(item => item.kind === 'block' && item.id === 'heading1'))

	const boldResults = searchLineMenuCatalog('/fett')
	assert.equal(boldResults[0].id, 'fmt_bold')
	assert.equal(boldResults[0].kind, 'inline-format')
	assert.equal(boldResults[0].wrapOpen, '**')

	const linkResults = searchLineMenuCatalog('/link')
	assert.equal(linkResults[0].id, 'fmt_link')
	assert.equal(linkResults[0].kind, 'inline-format')
	assert.equal(linkResults[0].isLink, true)

	const highlightResults = searchLineMenuCatalog('/marker')
	assert.equal(highlightResults[0].id, 'fmt_highlight')
	assert.equal(highlightResults[0].wrapOpen, '==')

	const tagResults = searchLineMenuCatalog('/tag')
	assert.equal(tagResults[0].id, 'fmt_tag')
	assert.equal(tagResults[0].wrapOpen, '#')

	const commentResults = searchLineMenuCatalog('/kommentar')
	assert.equal(commentResults[0].id, 'fmt_comment')
})

test('matchSlashCommand excludes divisions and URLs', () => {
	// Math division: 100 / 2
	assert.equal(matchSlashCommand('100 / 2', 5), null)
	assert.equal(matchSlashCommand('100 /', 5), null)
	assert.equal(matchSlashCommand('3,50 /', 6), null)

	// URLs
	assert.equal(matchSlashCommand('https://example.com/foo', 24), null)

	// Comments //
	assert.equal(matchSlashCommand('// Notiz', 2), null)
})

test('filterPaletteCommands and getCategoryCounts work accurately', () => {
	const sample = [
		{ id: 'tabelle', title: 'Tabelle', category: 'structure', keywords: 'spalten' },
		{ id: 'summe', title: 'Summe', category: 'math', keywords: 'sum' },
		{ id: 'waehrung', title: 'Währung', category: 'units', keywords: 'eur usd' },
		{ id: 'datum', title: 'Datum', category: 'calendar', keywords: 'heute' },
	]

	assert.equal(filterPaletteCommands(sample, '', 'all').length, 4)
	assert.equal(filterPaletteCommands(sample, '', 'math').length, 1)
	assert.equal(filterPaletteCommands(sample, 'sum', 'all').length, 1)

	const counts = getCategoryCounts(sample, '')
	assert.equal(counts.all, 4)
	assert.equal(counts.structure, 1)
	assert.equal(counts.math, 1)
	assert.equal(counts.units, 1)
	assert.equal(counts.calendar, 1)
	assert.equal(counts.placeholders, 0)
})
