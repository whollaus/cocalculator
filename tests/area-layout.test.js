import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { DOCUMENT_VERSION, ENGINE_VERSION, MAX_CONTAINERS, cloneDocument, createDocument, parseDocument, serializeDocument, setContainerText, validateDocument } from '../src/document.js'
import { appendLayoutArea, captureStructure, collapsedGridRows, fluidLayout, layoutFitsWidth, layoutGrid, placeLayoutArea, presetLayout, remapLayoutAreas, removeLayoutArea, structureFingerprint, validateLayout } from '../src/services/area-layout.js'
import { createMoveHistory, planRowMove } from '../src/services/row-moves.js'

function sheet(count = 4) {
	const doc = createDocument()
	doc.containers = Array.from({ length: count }, (_, i) => ({ id: `area-${i}`, alias: `c${i + 1}`, title: '', text: '', lineIds: [`line-${i}`] }))
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	return doc
}
const idsOf = doc => doc.containers.map(area => area.id)
const cells = grid => grid.areas.map(area => {
	const [left, right] = area.style.gridColumn.split(' / ').map(Number)
	const [top, bottom] = area.style.gridRow.split(' / ').map(Number)
	return { ...area, left, right, top, bottom }
})
function assertCompleteGrid(layout, ids) {
	validateLayout(layout, ids)
	const grid = layoutGrid(layout), regions = cells(grid)
	assert.deepEqual(regions.map(region => region.id).sort(), [...ids].sort())
	const columns = grid.style.gridTemplateColumns.split('minmax(').length - 1
	const rows = grid.style.gridTemplateRows.split('minmax(').length - 1
	for (let x = 1; x <= columns; x++) for (let y = 1; y <= rows; y++) {
		assert.equal(regions.filter(r => x >= r.left && x < r.right && y >= r.top && y < r.bottom).length, 1, `Cell ${x},${y} must belong to exactly one area`)
	}
}

test('all presets cover the full sheet without gaps or overlapping areas', () => {
	for (let count = 1; count <= 4; count++) for (const preset of ['row', 'column', 'grid']) {
		const doc = sheet(count), layout = presetLayout(idsOf(doc), preset)
		assertCompleteGrid(layout, idsOf(doc))
		assert.equal(layoutGrid(layout).sideBySide, count === 2 && preset !== 'column')
	}
})

test('presetLayout and validateDocument support up to MAX_CONTAINERS (16) areas', () => {
	assert.equal(MAX_CONTAINERS, 16)
	for (const count of [5, 6, 8, 12, 16]) {
		const doc = sheet(count)
		assert.doesNotThrow(() => validateDocument(doc))
		for (const preset of ['grid', 'column', 'row', 'tabs']) {
			const layout = presetLayout(idsOf(doc), preset)
			assertCompleteGrid(layout, idsOf(doc))
		}
	}
	assert.throws(() => sheet(17))
	const doc17 = sheet(16)
	doc17.containers.push({ id: 'area-16', alias: 'c17', title: '', text: '', lineIds: ['line-16'] })
	assert.throws(() => validateDocument(doc17))
	assert.throws(() => presetLayout(idsOf(doc17), 'grid'))
})

test('relative positioning nests areas, keeps proportions and provides visual reading order', () => {
	const ids = ['a', 'b', 'c']
	const layout = placeLayoutArea(presetLayout(ids), ids, 'c', 'b', 'below', 'equal')
	const grid = layoutGrid(layout), [a, b, c] = cells(grid)
	assert.deepEqual(grid.areas.map(area => area.id), ids)
	assert.equal(a.top, b.top)
	assert.equal(a.bottom, c.bottom)
	assert.equal(b.bottom, c.top)
	assert.equal(a.right, b.left)
	assertCompleteGrid(layout, ids)
	const wider = placeLayoutArea(presetLayout(['a', 'b']), ['a', 'b'], 'b', 'a', 'left', 'larger')
	assert.deepEqual(layoutGrid(wider).areas.map(area => area.id), ['b', 'a'])
	assert.match(layoutGrid(wider).style.gridTemplateColumns, /0\.666666666667fr/)
})

test('repeated nested repositioning preserves exact area membership and a complete grid', () => {
	const ids = idsOf(sheet())
	let layout = presetLayout(ids)
	for (let round = 0; round < 3; round++) for (const source of ids) for (const target of ids.filter(id => id !== source)) {
		for (const position of ['left', 'right', 'above', 'below']) for (const size of ['equal', 'larger', 'smaller']) {
			layout = placeLayoutArea(layout, ids, source, target, position, size)
			assertCompleteGrid(layout, ids)
		}
	}
})

test('deleting a leaf collapses its group, and adding preserves customized relationships', () => {
	const ids = ['a', 'b', 'c', 'd']
	const custom = placeLayoutArea(presetLayout(ids), ids, 'd', 'a', 'above', 'larger')
	for (const id of ids) assertCompleteGrid(removeLayoutArea(custom, id), ids.filter(other => id !== other))
	const two = presetLayout(['a', 'b'], 'column')
	const appended = appendLayoutArea(two, ['a', 'b'], 'c')
	assert.deepEqual(appended.root.children[0], two.root)
	assertCompleteGrid(appended, ['a', 'b', 'c'])
	assert.deepEqual(appendLayoutArea(presetLayout(['a', 'b', 'c']), ['a', 'b', 'c'], 'd'), presetLayout(ids))
	assert.deepEqual(removeLayoutArea(presetLayout(['a', 'b']), 'b'), presetLayout(['a']))
})

test('old grid files migrate without changing text, row IDs, aliases or calculated results', () => {
	for (const version of [1, 2]) for (const columns of [1, 2]) {
		const legacy = sheet(3)
		legacy.version = version
		legacy.layout = { type: 'grid', columns }
		setContainerText(legacy.containers[0], 'preis = 90 EUR\nHotel: 3 * preis')
		setContainerText(legacy.containers[1], 'c1.preis * 2')
		if (version === 1) for (const area of legacy.containers) delete area.lineIds
		const migrated = parseDocument(JSON.stringify(legacy))
		assert.equal(migrated.version, DOCUMENT_VERSION)
		assert.equal(migrated.engineVersion, ENGINE_VERSION)
		assert.deepEqual(migrated.containers.map(area => [area.id, area.alias, area.text]), legacy.containers.map(area => [area.id, area.alias, area.text]))
		if (version === 2) assert.deepEqual(migrated.containers, legacy.containers.map(area => ({ ...area, color: null, lineNotes: {}, inlineNotes: {}, lineColors: {}, tableColors: {}, tableBorders: {}, tableWidths: {}, timers: {}, collapsedSections: {} })))
		assert.equal(calculate(migrated.containers)[1].rows[0].result, '180,00 €')
		assertCompleteGrid(migrated.layout, idsOf(migrated))
		assert.equal(legacy.layout.type, 'grid')
	}
})

test('layout changes and duplication preserve references, canonical order and serialized source', () => {
	const doc = sheet(3)
	setContainerText(doc.containers[0], 'preis = 90 EUR\nHotel: 3 * preis', ['price', 'hotel'])
	setContainerText(doc.containers[1], '@{hotel} * 30%\nc1.preis', ['deposit', 'named'])
	const contents = structuredClone(doc.containers), before = calculate(doc.containers)
	doc.layout = placeLayoutArea(doc.layout, idsOf(doc), 'area-0', 'area-1', 'right', 'smaller')
	assert.deepEqual(doc.containers, contents)
	assert.deepEqual(calculate(doc.containers), before)
	assert.deepEqual(parseDocument(serializeDocument(doc)), doc)
	const clone = cloneDocument(doc)
	assertCompleteGrid(clone.layout, idsOf(clone))
	assert.deepEqual(layoutGrid(clone.layout).areas.map(a => clone.containers.find(area => area.id === a.id).alias), layoutGrid(doc.layout).areas.map(a => doc.containers.find(area => area.id === a.id).alias))
	assert.equal(calculate(clone.containers)[1].rows[0].result, '81,00 €')
	const remapped = remapLayoutAreas(doc.layout, new Map([['area-0', 'copy-0']]))
	assertCompleteGrid(remapped, ['copy-0', 'area-1', 'area-2'])
})

test('invalid, duplicate, missing, unknown and excessively nested layout data is rejected', () => {
	const doc = sheet(2)
	for (const root of [null, { type: 'area', containerId: 'missing' }, { type: 'area', containerId: 'area-0' },
		{ ...doc.layout.root, children: [doc.layout.root.children[0], doc.layout.root.children[0]] },
		{ ...doc.layout.root, direction: 'unknown' }, { ...doc.layout.root, weights: [0, 1] }, { ...doc.layout.root, children: [] }]) {
		assert.throws(() => validateDocument({ ...doc, layout: { type: 'tree', root } }), /Anordnung/)
	}
	const cycle = structuredClone(doc.layout)
	cycle.root.children[1] = cycle.root
	assert.throws(() => validateDocument({ ...doc, layout: cycle }), /Anordnung/)
	assert.throws(() => placeLayoutArea(doc.layout, idsOf(doc), 'area-0', 'area-0', 'left'), /Anordnung/)
})

test('row moves and layout changes share ordered undo/redo boundaries, including later edits', () => {
	const doc = sheet(2)
	setContainerText(doc.containers[0], 'Hotel: 30 EUR', ['hotel'])
	setContainerText(doc.containers[1], '10 EUR', ['taxi'])
	const history = createMoveHistory(10, structureFingerprint)
	const original = captureStructure(doc)
	doc.layout = presetLayout(idsOf(doc), 'column')
	const arranged = captureStructure(doc)
	history.record({ kind: 'layout', before: original, after: arranged })
	const move = planRowMove(doc, { sourceId: 'area-0', targetId: 'area-1', rowIds: ['hotel'], beforeLine: 2 })
	doc.containers = move.containers
	const moved = captureStructure(doc)
	history.record({ kind: 'rows', before: arranged, after: moved })
	setContainerText(doc.containers[1], '11 EUR\nHotel: 30 EUR', ['taxi', 'hotel'])
	assert.equal(history.peek('undo', doc), null)
	doc.containers = structuredClone(moved.containers)
	assert.equal(history.step('undo', doc).kind, 'rows')
	Object.assign(doc, structuredClone(arranged))
	assert.equal(history.step('undo', doc).kind, 'layout')
	Object.assign(doc, structuredClone(original))
	assert.equal(history.step('redo', doc).kind, 'layout')
	Object.assign(doc, structuredClone(arranged))
	assert.equal(history.step('redo', doc).kind, 'rows')
})


test('responsive stacking uses actual leaf widths, including nested ratios and spanning gaps', () => {
	const pair = layoutGrid(presetLayout(['a', 'b']))
	assert.equal(layoutFitsWidth(pair, 591), false)
	assert.equal(layoutFitsWidth(pair, 592), true)
	assert.equal(layoutFitsWidth(layoutGrid(presetLayout(['a', 'b', 'c', 'd'], 'row')), 1216), true)
	assert.equal(layoutFitsWidth(layoutGrid(presetLayout(['a', 'b', 'c', 'd'], 'row')), 1215), false)
	const custom = placeLayoutArea(presetLayout(['a', 'b', 'c']), ['a', 'b', 'c'], 'c', 'b', 'below', 'equal')
	assert.equal(layoutFitsWidth(layoutGrid(custom), 888), true)
	const four = placeLayoutArea(presetLayout(['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 'c', 'b', 'below', 'equal')
	const narrow = placeLayoutArea(four, ['a', 'b', 'c', 'd'], 'd', 'a', 'left', 'smaller')
	assert.equal(layoutFitsWidth(layoutGrid(narrow), 888), false)
	assert.equal(layoutFitsWidth(layoutGrid(presetLayout(['a'])), 200), true)
})


test('nested groups keep equal outer widths despite different internal subdivisions', () => {
	const ids = ['a', 'b', 'c', 'd']
	const layout = placeLayoutArea(placeLayoutArea(presetLayout(ids), ids, 'c', 'b', 'below'), ids, 'd', 'a', 'left')
	const grid = layoutGrid(layout)
	const width = id => { const area = grid.areas.find(a => a.id === id); return area.widthFraction * 1400 + area.widthGap * 32 }
	assert.equal(width('d') + 32 + width('a'), width('b'))
	assert.equal(width('b'), width('c'))
})

test('collapsedGridRows adjusts rows containing only collapsed areas to auto', () => {
	const columnGrid = layoutGrid(presetLayout(['c1', 'c2'], 'column'))
	assert.equal(columnGrid.style.gridTemplateRows, 'minmax(0, 0.5fr) minmax(0, 0.5fr)')

	// When neither is collapsed: unchanged
	const noneCollapsed = collapsedGridRows(columnGrid, new Set())
	assert.equal(noneCollapsed.gridTemplateRows, 'minmax(0, 0.5fr) minmax(0, 0.5fr)')

	// When top area c1 is collapsed: row 1 becomes auto, row 2 stays and scales to fill remaining height
	const topCollapsed = collapsedGridRows(columnGrid, new Set(['c1']))
	assert.equal(topCollapsed.gridTemplateRows, 'auto minmax(0, 1fr)')

	// When bottom area c2 is collapsed: row 1 stays and scales to fill remaining height, row 2 becomes auto
	const bottomCollapsed = collapsedGridRows(columnGrid, new Set(['c2']))
	assert.equal(bottomCollapsed.gridTemplateRows, 'minmax(0, 1fr) auto')

	// When both are collapsed: both become auto
	const bothCollapsed = collapsedGridRows(columnGrid, new Set(['c1', 'c2']))
	assert.equal(bothCollapsed.gridTemplateRows, 'auto auto')

	// In side-by-side mode (both areas in row 1):
	const sideGrid = layoutGrid(presetLayout(['c1', 'c2'], 'grid'))
	assert.equal(sideGrid.style.gridTemplateRows, 'minmax(0, 1fr)')

	// When only one is collapsed, row still contains non-collapsed area
	const oneSideCollapsed = collapsedGridRows(sideGrid, new Set(['c1']))
	assert.equal(oneSideCollapsed.gridTemplateRows, 'minmax(0, 1fr)')

	// When both side-by-side areas are collapsed, row becomes auto
	const bothSideCollapsed = collapsedGridRows(sideGrid, new Set(['c1', 'c2']))
	assert.equal(bothSideCollapsed.gridTemplateRows, 'auto')

	const customSpannedGrid = layoutGrid({
		type: 'tree',
		root: {
			type: 'split',
			direction: 'row',
			weights: [1, 1],
			children: [
				{ type: 'area', containerId: 'c1' },
				{
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						{ type: 'area', containerId: 'c2' },
						{ type: 'area', containerId: 'c3' },
					],
				},
			],
		},
	})
	assert.equal(collapsedGridRows(customSpannedGrid, new Set(['c2'])).gridTemplateRows, 'auto minmax(0, 1fr)')
	assert.equal(collapsedGridRows(customSpannedGrid, new Set(['c3'])).gridTemplateRows, 'minmax(0, 1fr) auto')
	assert.equal(collapsedGridRows(customSpannedGrid, new Set(['c2', 'c3'])).gridTemplateRows, 'auto minmax(0, 1fr)')
})

test('fluidLayout provides fluid responsive presentation for 2 areas side-by-side', () => {
	const layout = presetLayout(['c1', 'c2'], 'row')

	// None collapsed: base structure preserved
	const none = fluidLayout(layout, new Set())
	assert.deepEqual(none, layout)

	// Left area collapsed: becomes top header (row 1, auto), right area takes row 2 (full height and full width)
	const leftCollapsed = fluidLayout(layout, new Set(['c1']))
	assert.equal(leftCollapsed.columns, 2) // base columns preserved so isStacked is false
	const gridLeft = layoutGrid(leftCollapsed)
	const rowsLeft = collapsedGridRows(gridLeft, new Set(['c1']))
	assert.equal(rowsLeft.gridTemplateRows, 'auto minmax(0, 1fr)')
	const c1Area = gridLeft.areas.find(a => a.id === 'c1')
	const c2Area = gridLeft.areas.find(a => a.id === 'c2')
	assert.equal(c1Area.style.gridColumn, '1 / 2')
	assert.equal(c1Area.style.gridRow, '1 / 2')
	assert.equal(c2Area.style.gridColumn, '1 / 2')
	assert.equal(c2Area.style.gridRow, '2 / 3')

	// Right area collapsed: left area takes row 1 (full height and full width), right area becomes bottom header (row 2, auto)
	const rightCollapsed = fluidLayout(layout, new Set(['c2']))
	const gridRight = layoutGrid(rightCollapsed)
	const rowsRight = collapsedGridRows(gridRight, new Set(['c2']))
	assert.equal(rowsRight.gridTemplateRows, 'minmax(0, 1fr) auto')
	assert.equal(gridRight.areas.find(a => a.id === 'c1').style.gridRow, '1 / 2')
	assert.equal(gridRight.areas.find(a => a.id === 'c2').style.gridRow, '2 / 3')

	// Both collapsed: stack as two auto rows
	const both = fluidLayout(layout, new Set(['c1', 'c2']))
	const gridBoth = layoutGrid(both)
	const rowsBoth = collapsedGridRows(gridBoth, new Set(['c1', 'c2']))
	assert.equal(rowsBoth.gridTemplateRows, 'auto auto')
})

test('fluidLayout optimizes 3-area 2-column grid when areas are collapsed', () => {
	// Standard 3-area grid: row 1 has [c1, c2] side-by-side, row 2 has c3
	const layout3 = presetLayout(['c1', 'c2', 'c3'], 'grid')

	// Collapse area 1 (c1): c2 and c3 are side-by-side in row 2, c1 is collapsed in row 1
	const fl_c1 = fluidLayout(layout3, new Set(['c1']))
	const g_c1 = layoutGrid(fl_c1)
	const r_c1 = collapsedGridRows(g_c1, new Set(['c1']))
	assert.equal(r_c1.gridTemplateRows, 'auto minmax(0, 1fr)')
	const a1_c1 = g_c1.areas.find(a => a.id === 'c1')
	const a2_c1 = g_c1.areas.find(a => a.id === 'c2')
	const a3_c1 = g_c1.areas.find(a => a.id === 'c3')
	assert.equal(a1_c1.style.gridRow, '1 / 2')
	assert.equal(a1_c1.style.gridColumn, '1 / 3')
	assert.equal(a2_c1.style.gridRow, '2 / 3')
	assert.equal(a2_c1.style.gridColumn, '1 / 2')
	assert.equal(a3_c1.style.gridRow, '2 / 3')
	assert.equal(a3_c1.style.gridColumn, '2 / 3')

	// Collapse area 2 (c2): c1 and c3 are side-by-side in row 1, c2 is collapsed below in row 2
	const fl_c2 = fluidLayout(layout3, new Set(['c2']))
	const g_c2 = layoutGrid(fl_c2)
	const r_c2 = collapsedGridRows(g_c2, new Set(['c2']))
	assert.equal(r_c2.gridTemplateRows, 'minmax(0, 1fr) auto')
	const a1_c2 = g_c2.areas.find(a => a.id === 'c1')
	const a2_c2 = g_c2.areas.find(a => a.id === 'c2')
	const a3_c2 = g_c2.areas.find(a => a.id === 'c3')
	assert.equal(a1_c2.style.gridRow, '1 / 2')
	assert.equal(a1_c2.style.gridColumn, '1 / 2')
	assert.equal(a3_c2.style.gridRow, '1 / 2')
	assert.equal(a3_c2.style.gridColumn, '2 / 3')
	assert.equal(a2_c2.style.gridRow, '2 / 3')
	assert.equal(a2_c2.style.gridColumn, '1 / 3')

	// Uncollapsing c2 restores original layout (c1 and c2 in row 1, c3 in row 2)
	const fl_uncollapsed = fluidLayout(layout3, new Set())
	const g_uncollapsed = layoutGrid(fl_uncollapsed)
	assert.equal(g_uncollapsed.areas.find(a => a.id === 'c1').style.gridRow, '1 / 2')
	assert.equal(g_uncollapsed.areas.find(a => a.id === 'c2').style.gridRow, '1 / 2')
	assert.equal(g_uncollapsed.areas.find(a => a.id === 'c3').style.gridRow, '2 / 3')

	// Collapse area 3 (c3): c1 and c2 remain side-by-side in row 1, c3 is collapsed in row 2
	const fl_c3 = fluidLayout(layout3, new Set(['c3']))
	const g_c3 = layoutGrid(fl_c3)
	const r_c3 = collapsedGridRows(g_c3, new Set(['c3']))
	assert.equal(r_c3.gridTemplateRows, 'minmax(0, 1fr) auto')
	assert.equal(g_c3.areas.find(a => a.id === 'c1').style.gridRow, '1 / 2')
	assert.equal(g_c3.areas.find(a => a.id === 'c2').style.gridRow, '1 / 2')
	assert.equal(g_c3.areas.find(a => a.id === 'c3').style.gridRow, '2 / 3')

	// Collapse areas 1 and 3 (c1 and c3): area 2 fills full remaining height between collapsed headers
	const fl_c1c3 = fluidLayout(layout3, new Set(['c1', 'c3']))
	const g_c1c3 = layoutGrid(fl_c1c3)
	const r_c1c3 = collapsedGridRows(g_c1c3, new Set(['c1', 'c3']))
	assert.equal(r_c1c3.gridTemplateRows, 'auto minmax(0, 1fr) auto')
	assert.equal(g_c1c3.areas.find(a => a.id === 'c1').style.gridRow, '1 / 2')
	assert.equal(g_c1c3.areas.find(a => a.id === 'c2').style.gridRow, '2 / 3')
	assert.equal(g_c1c3.areas.find(a => a.id === 'c3').style.gridRow, '3 / 4')
})

test('fluidLayout supports 3, 4, 5, 6 and arbitrary area counts fluidly', () => {
	// 3 areas in a row [c1, c2, c3]
	const layout3 = presetLayout(['c1', 'c2', 'c3'], 'row')

	// Collapse middle area c2: c1 and c3 stay side-by-side in row 1 sharing 100% width, c2 is full-width header below
	const fl3_c2 = fluidLayout(layout3, new Set(['c2']))
	const g3_c2 = layoutGrid(fl3_c2)
	const r3_c2 = collapsedGridRows(g3_c2, new Set(['c2']))
	assert.equal(r3_c2.gridTemplateRows, 'minmax(0, 1fr) auto')
	const a1 = g3_c2.areas.find(a => a.id === 'c1')
	const a2 = g3_c2.areas.find(a => a.id === 'c2')
	const a3 = g3_c2.areas.find(a => a.id === 'c3')
	assert.equal(a1.style.gridRow, '1 / 2')
	assert.equal(a3.style.gridRow, '1 / 2')
	assert.equal(a2.style.gridRow, '2 / 3')
	assert.equal(a2.style.gridColumn, '1 / 3') // spans full width

	// Collapse c1 and c3: c1 is top bar, c2 is middle expanded, c3 is bottom bar
	const fl3_c1c3 = fluidLayout(layout3, new Set(['c1', 'c3']))
	const g3_c1c3 = layoutGrid(fl3_c1c3)
	const r3_c1c3 = collapsedGridRows(g3_c1c3, new Set(['c1', 'c3']))
	assert.equal(r3_c1c3.gridTemplateRows, 'auto minmax(0, 1fr) auto')
	assert.equal(g3_c1c3.areas.find(a => a.id === 'c2').style.gridColumn, '1 / 2')

	// 4 areas in 2x2 grid
	const layout4 = presetLayout(['c1', 'c2', 'c3', 'c4'], 'grid')
	const fl4_c1 = fluidLayout(layout4, new Set(['c1']))
	const g4_c1 = layoutGrid(fl4_c1)
	const r4_c1 = collapsedGridRows(g4_c1, new Set(['c1']))
	assert.match(r4_c1.gridTemplateRows, /auto\s+minmax\(0,\s*0\.[45][^)]*fr\)\s+minmax\(0,\s*0\.[45][^)]*fr\)/)
	// c2 expands to 100% width of row 2
	assert.equal(g4_c1.areas.find(a => a.id === 'c2').style.gridColumn, '1 / 3')

	// Collapse c1 and c3: c2 and c4 become side-by-side in row 2
	const fl4_c1c3 = fluidLayout(layout4, new Set(['c1', 'c3']))
	const g4_c1c3 = layoutGrid(fl4_c1c3)
	const r4_c1c3 = collapsedGridRows(g4_c1c3, new Set(['c1', 'c3']))
	assert.equal(r4_c1c3.gridTemplateRows, 'auto minmax(0, 1fr) auto')
	assert.equal(g4_c1c3.areas.find(a => a.id === 'c2').style.gridRow, '2 / 3')
	assert.equal(g4_c1c3.areas.find(a => a.id === 'c4').style.gridRow, '2 / 3')
	assert.equal(g4_c1c3.areas.find(a => a.id === 'c2').style.gridColumn, '1 / 2')
	assert.equal(g4_c1c3.areas.find(a => a.id === 'c4').style.gridColumn, '2 / 3')

	// Collapse c2 and c4: c1 and c3 become side-by-side in row 1
	const fl4_c2c4 = fluidLayout(layout4, new Set(['c2', 'c4']))
	const g4_c2c4 = layoutGrid(fl4_c2c4)
	const r4_c2c4 = collapsedGridRows(g4_c2c4, new Set(['c2', 'c4']))
	assert.equal(r4_c2c4.gridTemplateRows, 'minmax(0, 1fr) auto auto')
	assert.equal(g4_c2c4.areas.find(a => a.id === 'c1').style.gridRow, '1 / 2')
	assert.equal(g4_c2c4.areas.find(a => a.id === 'c3').style.gridRow, '1 / 2')

	// Collapse 3 areas (c1, c2, c3): c4 gets 100% of height
	const fl4_c1c2c3 = fluidLayout(layout4, new Set(['c1', 'c2', 'c3']))
	const g4_c1c2c3 = layoutGrid(fl4_c1c2c3)
	const r4_c1c2c3 = collapsedGridRows(g4_c1c2c3, new Set(['c1', 'c2', 'c3']))
	assert.equal(r4_c1c2c3.gridTemplateRows, 'auto auto auto minmax(0, 1fr)')

	// 5 areas in a single row
	const area = containerId => ({ type: 'area', containerId })
	const layout5 = {
		type: 'tree',
		root: {
			type: 'split', direction: 'row', weights: [1, 1, 1, 1, 1],
			children: ['c1', 'c2', 'c3', 'c4', 'c5'].map(area),
		},
	}
	// Collapse c2 and c4: c1, c3, c5 remain side-by-side in row 1, c2 and c4 become full-width bars below
	const fl5 = fluidLayout(layout5, new Set(['c2', 'c4']))
	const g5 = layoutGrid(fl5)
	const r5 = collapsedGridRows(g5, new Set(['c2', 'c4']))
	assert.equal(r5.gridTemplateRows, 'minmax(0, 1fr) auto auto')
	assert.equal(g5.areas.find(a => a.id === 'c1').style.gridRow, '1 / 2')
	assert.equal(g5.areas.find(a => a.id === 'c3').style.gridRow, '1 / 2')
	assert.equal(g5.areas.find(a => a.id === 'c5').style.gridRow, '1 / 2')
	assert.equal(g5.areas.find(a => a.id === 'c2').style.gridRow, '2 / 3')
	assert.equal(g5.areas.find(a => a.id === 'c4').style.gridRow, '3 / 4')

	// 6 areas in a 2x3 grid
	const layout6 = {
		type: 'tree',
		root: {
			type: 'split', direction: 'column', weights: [1, 1],
			children: [
				{ type: 'split', direction: 'row', weights: [1, 1, 1], children: [area('c1'), area('c2'), area('c3')] },
				{ type: 'split', direction: 'row', weights: [1, 1, 1], children: [area('c4'), area('c5'), area('c6')] },
			],
		},
	}
	const fl6 = fluidLayout(layout6, new Set(['c1', 'c5']))
	const g6 = layoutGrid(fl6)
	const r6 = collapsedGridRows(g6, new Set(['c1', 'c5']))
	assert.equal(r6.gridTemplateRows, 'auto minmax(0, 0.5fr) minmax(0, 0.5fr) auto')
	assert.equal(g6.areas.find(a => a.id === 'c1').style.gridColumn, '1 / 3')
	assert.equal(g6.areas.find(a => a.id === 'c5').style.gridColumn, '1 / 3')
})

test('tabs preset covers all areas and preserves tabs mode across addition, removal and remapping', () => {
	for (let count = 1; count <= 4; count++) {
		const doc = sheet(count), layout = presetLayout(idsOf(doc), 'tabs')
		assert.equal(layout.mode, 'tabs')
		assertCompleteGrid(layout, idsOf(doc))
		assert.equal(layoutGrid(layout).mode, 'tabs')
	}
	const initial = presetLayout(['a', 'b'], 'tabs')
	const added = appendLayoutArea(initial, ['a', 'b'], 'c')
	assert.equal(added.mode, 'tabs')
	assertCompleteGrid(added, ['a', 'b', 'c'])

	const removed = removeLayoutArea(added, 'b')
	assert.equal(removed.mode, 'tabs')
	assertCompleteGrid(removed, ['a', 'c'])

	const remapped = remapLayoutAreas(removed, new Map([['a', 'x'], ['c', 'y']]))
	assert.equal(remapped.mode, 'tabs')
	assertCompleteGrid(remapped, ['x', 'y'])

	const fluid = fluidLayout(added, new Set(['a']))
	assert.equal(fluid.mode, 'tabs')
})

