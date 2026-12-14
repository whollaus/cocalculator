import test from 'node:test'
import assert from 'node:assert/strict'
import { tableMenuTarget } from '../src/services/table-menu-navigation.js'

test('a picker closed before deferred focus has no navigation target', () => {
	assert.equal(tableMenuTarget(null, {}, 'Tab'), undefined)
	assert.equal(tableMenuTarget({}, null, 'ArrowDown'), undefined)
})

function palette(columns = 3, selected = 0) {
	const item = () => ({ closest: () => null, matches: () => false })
	const before = item(), after = item()
	const group = { matches: () => true }
	const choices = Array.from({ length: 7 }, (_, index) => ({
		closest: () => group,
		getBoundingClientRect: () => {
			const left = index === 6 ? 0 : index % columns * 80
			const top = index === 6 ? Math.ceil(6 / columns) * 40 : Math.floor(index / columns) * 40
			return { left, top, right: left + (index === 6 ? columns * 80 : 72), bottom: top + 32 }
		},
	}))
	group.querySelectorAll = () => choices
	group.querySelector = () => choices[selected]
	const panel = { querySelectorAll: () => [before, group, after] }
	return { panel, choices, before, after }
}

test('Tab enters the selected color once and leaves the palette in either direction', () => {
	const { panel, choices, before, after } = palette(3, 4)
	assert.equal(tableMenuTarget(panel, before, 'Tab'), choices[4])
	assert.equal(tableMenuTarget(panel, choices[1], 'Tab'), after)
	assert.equal(tableMenuTarget(panel, after, 'Tab', true), choices[4])
	assert.equal(tableMenuTarget(panel, choices[1], 'Tab', true), before)
	assert.equal(tableMenuTarget(panel, before, 'Tab', true), undefined)
	assert.equal(tableMenuTarget(panel, after, 'Tab'), undefined)
})

test('palette arrows follow rendered rows and return to adjacent menu items', () => {
	const { panel, choices, before, after } = palette()
	assert.equal(tableMenuTarget(panel, choices[0], 'ArrowDown'), choices[3])
	assert.equal(tableMenuTarget(panel, choices[3], 'ArrowUp'), choices[0])
	assert.equal(tableMenuTarget(panel, choices[0], 'ArrowRight'), choices[1])
	assert.equal(tableMenuTarget(panel, choices[1], 'ArrowLeft'), choices[0])
	assert.equal(tableMenuTarget(panel, choices[0], 'ArrowUp'), before)
	assert.equal(tableMenuTarget(panel, choices[4], 'ArrowDown'), choices[6])
	assert.equal(tableMenuTarget(panel, choices[6], 'ArrowDown'), after)
	assert.equal(tableMenuTarget(panel, choices[2], 'ArrowRight'), choices[2])
})

test('stacked choices and Home/End work without activating an option', () => {
	const { panel, choices, before, after } = palette(1)
	assert.equal(tableMenuTarget(panel, choices[0], 'ArrowDown'), choices[1])
	assert.equal(tableMenuTarget(panel, choices[1], 'ArrowRight'), choices[1])
	assert.equal(tableMenuTarget(panel, choices[2], 'Home'), choices[0])
	assert.equal(tableMenuTarget(panel, choices[2], 'End'), choices[6])
	assert.equal(tableMenuTarget(panel, before, 'End'), after)
	assert.equal(tableMenuTarget(panel, after, 'Home'), before)
})
