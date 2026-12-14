import test from 'node:test'
import assert from 'node:assert/strict'
import { choiceInDirection, groupVisualRows, menuNavigationTarget } from '../src/services/choice-navigation.js'

const rect = (left, top, width = 100, height = 80) => ({ left, top, right: left + width, bottom: top + height })
test('choice arrows follow columns rather than radio DOM order', () => {
	const grid = [rect(0, 0, 220), rect(0, 100), rect(120, 100), rect(0, 200), rect(120, 200), rect(0, 300)]
	assert.equal(choiceInDirection(grid, 0, 'ArrowDown'), 1)
	assert.equal(choiceInDirection(grid, 1, 'ArrowDown'), 3)
	assert.equal(choiceInDirection(grid, 2, 'ArrowDown'), 4)
	assert.equal(choiceInDirection(grid, 4, 'ArrowDown'), 4) // No diagonal jump to the last card.
	assert.equal(choiceInDirection(grid, 3, 'ArrowUp'), 1)
	assert.equal(choiceInDirection(grid, 2, 'ArrowUp'), 0)
	assert.equal(choiceInDirection(grid, 1, 'ArrowRight'), 2)
	assert.equal(choiceInDirection(grid, 2, 'ArrowLeft'), 1)
	assert.equal(choiceInDirection(grid, 2, 'ArrowRight'), 2)
	assert.equal(choiceInDirection(grid, 0, 'ArrowRight'), 0)
})
test('choice arrows respect mobile stacking, three columns and group boundaries', () => {
	const mobile = [rect(0, 0), rect(0, 100), rect(0, 200)]
	assert.equal(choiceInDirection(mobile, 0, 'ArrowDown'), 1)
	assert.equal(choiceInDirection(mobile, 1, 'ArrowUp'), 0)
	assert.equal(choiceInDirection(mobile, 1, 'ArrowRight'), 1)
	assert.equal(choiceInDirection(mobile, 2, 'ArrowDown'), 2)
	const display = [rect(0, 0), rect(120, 0), rect(240, 0)]
	assert.equal(choiceInDirection(display, 1, 'ArrowRight'), 2)
	assert.equal(choiceInDirection(display, 1, 'ArrowDown'), 1)
	assert.equal(choiceInDirection(display, 2, 'Home'), 0)
	assert.equal(choiceInDirection(display, 0, 'End'), 2)
})

test('groupVisualRows separates quick-action toolbar from vertical menu items', () => {
	const toolbar = Array.from({ length: 6 }, (_, i) => rect(i * 44, 0, 36, 36))
	const list = Array.from({ length: 4 }, (_, i) => rect(0, 48 + i * 38, 260, 34))
	const rows = groupVisualRows([...toolbar, ...list])
	assert.equal(rows.length, 5)
	assert.deepEqual(rows[0].map(entry => entry.index), [0, 1, 2, 3, 4, 5])
	assert.deepEqual(rows.slice(1).map(row => row.map(entry => entry.index)), [[6], [7], [8], [9]])
})

test('menuNavigationTarget moves horizontally in quick-actions toolbar and vertically across rows', () => {
	const toolbar = Array.from({ length: 6 }, (_, i) => rect(i * 44, 0, 36, 36))
	const list = Array.from({ length: 3 }, (_, i) => rect(0, 48 + i * 38, 260, 34))
	const items = [...toolbar, ...list]

	// Initial ArrowDown -> Copy (0); second ArrowDown -> Element einfügen (6), not Cut (1).
	const first = menuNavigationTarget(items, -1, 'down', { wrapHorizontal: true })
	assert.equal(first.index, 0)
	const secondDown = menuNavigationTarget(items, first.index, 'down', { preferredX: first.preferredX })
	assert.equal(secondDown.index, 6)

	// Right/Left inside toolbar, including horizontal wrap on main menu.
	let pos = menuNavigationTarget(items, 0, 'right', { wrapHorizontal: true })
	assert.equal(pos.index, 1) // Cut
	pos = menuNavigationTarget(items, 5, 'right', { wrapHorizontal: true })
	assert.equal(pos.index, 0) // Wraps back to Copy
	pos = menuNavigationTarget(items, 1, 'left', { wrapHorizontal: true })
	assert.equal(pos.index, 0)
	pos = menuNavigationTarget(items, 0, 'left', { wrapHorizontal: true })
	assert.equal(pos.index, 5) // Wraps to Delete

	// Down from Cut (1) -> list (6), then Up returns to Cut (1) via preferredX.
	const downFromCut = menuNavigationTarget(items, 1, 'down', { preferredX: 62 })
	assert.equal(downFromCut.index, 6)
	const upBackToCut = menuNavigationTarget(items, downFromCut.index, 'up', { preferredX: downFromCut.preferredX })
	assert.equal(upBackToCut.index, 1)

	// Initial ArrowUp -> last item (8); stepping up past Element einfügen (6) lands on leftmost icon (0), then wraps to 8.
	const initialUp = menuNavigationTarget(items, -1, 'up')
	assert.equal(initialUp.index, 8)
	const upFromFirstList = menuNavigationTarget(items, 6, 'up', { preferredX: null })
	assert.equal(upFromFirstList.index, 0)
	const wrapUpFromToolbar = menuNavigationTarget(items, 2, 'up', { preferredX: 106 })
	assert.equal(wrapUpFromToolbar.index, 8)

	// Down from last item (8) wraps back to Copy (0).
	const wrapDownToToolbar = menuNavigationTarget(items, 8, 'down', { preferredX: downFromCut.preferredX })
	assert.equal(wrapDownToToolbar.index, 0)

	// Horizontal keys on single-column list items return null so submenu open/back applies.
	assert.equal(menuNavigationTarget(items, 6, 'right'), null)
	assert.equal(menuNavigationTarget(items, 6, 'left'), null)
})

test('menuNavigationTarget handles 2D swatch grids in submenus without horizontal wrap', () => {
	const back = rect(0, 0, 260, 34)
	const row1 = Array.from({ length: 4 }, (_, i) => rect(i * 44, 48, 36, 36))
	const row2 = Array.from({ length: 4 }, (_, i) => rect(i * 44, 92, 36, 36))
	const below = rect(0, 140, 260, 34)
	const items = [back, ...row1, ...row2, below]

	// At col 0 of swatch row, ArrowLeft returns null so caller steps back to parent submenu.
	assert.equal(menuNavigationTarget(items, 1, 'left', { wrapHorizontal: false }), null)
	// ArrowRight moves within row and stops at right edge when wrapHorizontal is false.
	assert.equal(menuNavigationTarget(items, 1, 'right', { wrapHorizontal: false }).index, 2)
	assert.equal(menuNavigationTarget(items, 4, 'right', { wrapHorizontal: false }), null)
	// ArrowDown/ArrowUp preserves column alignment across grid rows and through list items below.
	const downToRow2 = menuNavigationTarget(items, 3, 'down')
	assert.equal(downToRow2.index, 7)
	const downToBelow = menuNavigationTarget(items, 7, 'down', { preferredX: downToRow2.preferredX })
	assert.equal(downToBelow.index, 9)
	const upToRow2 = menuNavigationTarget(items, 9, 'up', { preferredX: downToBelow.preferredX })
	assert.equal(upToRow2.index, 7)
})
