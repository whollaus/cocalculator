import test from 'node:test'
import assert from 'node:assert/strict'
import { createTableScrollSync, inheritTableScroll } from '../src/services/table-scroll.js'

function table(maxima) {
	const pending = new Set()
	const onScroll = createTableScrollSync()
	const rows = maxima.map(maximum => {
		let left = 0
		const row = { classList: { contains: name => name === 'line-table' && maximum !== null } }
		const scroll = {
			classList: { contains: name => name === 'table-scroll' },
			closest: () => row,
			get scrollLeft() { return left },
			set scrollLeft(value) {
				const next = Math.max(0, Math.min(maximum, value))
				if (next !== left) { left = next; pending.add(scroll) }
			},
		}
		row.querySelector = () => scroll
		row.scroll = scroll
		return row
	})
	rows.forEach((row, i) => {
		row.previousElementSibling = rows[i - 1]
		row.nextElementSibling = rows[i + 1]
	})
	return {
		rows,
		positions: () => rows.map(row => row.scroll.scrollLeft),
		frame() {
			const events = [...pending]
			pending.clear()
			for (const target of events) onScroll({ target })
		},
		flush() {
			for (let frame = 0; pending.size; frame++) {
				assert.ok(frame < 10, 'scroll synchronization must settle')
				this.frame()
			}
		},
	}
}

test('short headers cannot pull wide data and footer rows back after asynchronous scrolling', () => {
	const t = table([57, 457, 457])
	t.rows[1].scroll.scrollLeft = 457
	t.flush()
	assert.deepEqual(t.positions(), [57, 457, 457])
	t.rows[2].scroll.scrollLeft = 220
	t.flush()
	assert.deepEqual(t.positions(), [57, 220, 220])
})

test('user scrolling the shorter row still moves the complete table in reverse', () => {
	const t = table([57, 457, 457])
	t.rows[2].scroll.scrollLeft = 457
	t.flush()
	t.rows[0].scroll.scrollLeft = 0
	t.flush()
	assert.deepEqual(t.positions(), [0, 0, 0])
})

test('non-overflowing rows do not reset scrolling and separate tables stay independent', () => {
	const t = table([0, 400, 400, null, 200])
	t.rows[1].scroll.scrollLeft = 350
	t.flush()
	assert.deepEqual(t.positions(), [0, 350, 350, 0, 0])
})

test('rapid input supersedes a pending programmatic scroll event', () => {
	const t = table([57, 457, 457])
	t.rows[1].scroll.scrollLeft = 457
	t.frame()
	t.rows[2].scroll.scrollLeft = 100
	t.flush()
	assert.deepEqual(t.positions(), [57, 100, 100])
})

test('a newly mounted row inherits the requested offset even beside a clamped header', () => {
	const t = table([57, 457, 457])
	t.rows[1].scroll.scrollLeft = 350
	t.flush()
	const newRow = table([457]).rows[0]
	newRow.nextElementSibling = t.rows[0]
	inheritTableScroll(newRow.scroll)
	assert.equal(newRow.scroll.scrollLeft, 350)
})

test('mounting an unscrolled table does not read scroll geometry', () => {
	const t = table([457, 457])
	Object.defineProperty(t.rows[0].scroll, 'scrollLeft', { get() { throw new Error('forced layout read') } })
	inheritTableScroll(t.rows[1].scroll)
})
