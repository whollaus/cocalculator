import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
	headingLevel,
	isHeadingLine,
	sectionRange,
	collapsedSectionsForIds,
	validateCollapsedSections,
} from '../src/services/section-collapse.js'
import {
	createDocument,
	validateDocument,
	serializeDocument,
	parseDocument,
	cloneDocument,
	setContainerText,
} from '../src/document.js'

test('headingLevel detects levels 1 through 3 correctly', () => {
	assert.equal(headingLevel('# Hauptüberschrift'), 1)
	assert.equal(headingLevel('## Unterabschnitt'), 2)
	assert.equal(headingLevel('### Ebene 3'), 3)
	assert.equal(headingLevel('#### Ebene 4'), null)
	assert.equal(headingLevel('   ## Eingerückt'), 2)
	assert.equal(headingLevel('#'), 1)
	assert.equal(headingLevel('##'), 2)
	assert.equal(headingLevel('###'), 3)
	assert.equal(headingLevel('Keine Überschrift'), null)
	assert.equal(headingLevel('x = 42'), null)
	assert.equal(headingLevel('// Kommentar'), null)
	assert.equal(headingLevel(''), null)
	assert.equal(isHeadingLine('# Test'), true)
	assert.equal(isHeadingLine('Test'), false)
})

test('sectionRange calculates correct boundaries based on heading hierarchy', () => {
	const lines = [
		'# H1 Erste Sektion', // 0
		'a = 10',             // 1
		'b = 20',             // 2
		'## H2 Unterabschnitt A', // 3
		'c = 30',             // 4
		'## H2 Unterabschnitt B', // 5
		'd = 40',             // 6
		'### H3 Detail',      // 7
		'e = 50',             // 8
		'# H1 Zweite Sektion', // 9
		'f = 60',             // 10
	]

	// H1 Erste Sektion (index 0) collapses everything until next H1 (index 9)
	const h1Range = sectionRange(lines, 0)
	assert.deepEqual(h1Range, { startIndex: 1, endIndex: 8, count: 8 })

	// H2 Unterabschnitt A (index 3) collapses until next H2 (index 5)
	const h2aRange = sectionRange(lines, 3)
	assert.deepEqual(h2aRange, { startIndex: 4, endIndex: 4, count: 1 })

	// H2 Unterabschnitt B (index 5) collapses until next H1 (index 9), containing H3
	const h2bRange = sectionRange(lines, 5)
	assert.deepEqual(h2bRange, { startIndex: 6, endIndex: 8, count: 3 })

	// H3 Detail (index 7) collapses until next H1 (index 9)
	const h3Range = sectionRange(lines, 7)
	assert.deepEqual(h3Range, { startIndex: 8, endIndex: 8, count: 1 })

	// H1 Zweite Sektion (index 9) collapses to end of lines
	const h1bRange = sectionRange(lines, 9)
	assert.deepEqual(h1bRange, { startIndex: 10, endIndex: 10, count: 1 })

	// Non-heading returns null
	assert.equal(sectionRange(lines, 1), null)
})

test('sectionRange returns null for empty sections', () => {
	const lines = [
		'# H1 Leer',
		'# H1 Direkt danach',
		'## H2 Leer am Ende',
	]
	assert.equal(sectionRange(lines, 0), null)
	assert.equal(sectionRange(lines, 2), null)
})

test('collapsedSectionsForIds filters to existing line IDs with true values', () => {
	const sections = { 'lid-1': true, 'lid-2': false, 'lid-99': true }
	const ids = ['lid-1', 'lid-2', 'lid-3']
	assert.deepEqual(collapsedSectionsForIds(sections, ids), { 'lid-1': true })
})

test('validateCollapsedSections checks structure and types', () => {
	const ids = ['lid-1', 'lid-2']
	assert.doesNotThrow(() => validateCollapsedSections({ 'lid-1': true }, ids))
	assert.doesNotThrow(() => validateCollapsedSections({}, ids))
	assert.throws(() => validateCollapsedSections(null, ids), /ungültig/)
	assert.throws(() => validateCollapsedSections(['lid-1'], ids), /ungültig/)
	assert.throws(() => validateCollapsedSections({ 'lid-unknown': true }, ids), /ungültig/)
	assert.throws(() => validateCollapsedSections({ 'lid-1': 'yes' }, ids), /ungültig/)
})

test('document persists and clones collapsedSections correctly', () => {
	const doc = createDocument()
	assert.deepEqual(doc.containers[0].collapsedSections, {})

	const text = '# Budget\nEssen: 100\n# Reise\nHotel: 200'
	setContainerText(doc.containers[0], text)
	const lineIds = doc.containers[0].lineIds
	const budgetHeadingId = lineIds[0]

	// Collapse the first section
	doc.containers[0].collapsedSections[budgetHeadingId] = true

	// Validate & serialize
	const serialized = serializeDocument(doc)
	const parsed = parseDocument(serialized)
	assert.equal(parsed.containers[0].collapsedSections[budgetHeadingId], true)

	// Clone document remaps IDs
	const cloned = cloneDocument(doc)
	const clonedBudgetHeadingId = cloned.containers[0].lineIds[0]
	assert.notEqual(clonedBudgetHeadingId, budgetHeadingId)
	assert.equal(cloned.containers[0].collapsedSections[clonedBudgetHeadingId], true)
})
