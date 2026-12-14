import test from 'node:test'
import assert from 'node:assert/strict'
import { emptySheetFilters, filterOverviewSheets, modifiedRange, sheetOverviewTags } from '../src/services/sheet-filters.js'

const now = new Date(2026, 2, 30, 11)
const timestamp = (month, day, hour = 0) => new Date(2026, month - 1, day, hour).getTime() / 1000
const filter = (sheets, patch) => filterOverviewSheets(sheets, { ...emptySheetFilters(), ...patch }, row => row.folder, now)

test('modification periods use inclusive local dates, including across daylight saving', () => {
	for (const [modified, start, end] of [
		['today', timestamp(3, 30), timestamp(3, 31)],
		['week', timestamp(3, 24), timestamp(3, 31)],
		['month', timestamp(3, 1), timestamp(3, 31)],
		['year', timestamp(1, 1), timestamp(13, 1)],
		['previous', timestamp(-11, 1), timestamp(1, 1)],
	]) {
		assert.deepEqual(modifiedRange({ modified }, now), [start, end])
		const values = [start - 1, start, end - 1, end, null].map(mtime => ({ mtime }))
		assert.deepEqual(filter(values, { modified }), values.slice(1, 3))
	}
	const values = [timestamp(3, 28), timestamp(3, 29, 23), timestamp(3, 30)].map(mtime => ({ mtime }))
	const single = { modified: 'custom', from: '2026-03-29', to: '2026-03-29' }
	assert.deepEqual(filter(values, single), [values[1]])
	assert.deepEqual(filter(values, { ...single, from: '' }), values.slice(0, 2))
	assert.deepEqual(filter(values, { ...single, to: '' }), values.slice(1))
})

test('combine categories, accept alternatives within a category and retain original order', () => {
	const sheets = [
		{ shared: true, formLocked: true, elements: ['timer'], tags: ['Sport'], color: 'blue', folder: 'A' },
		{ sharedByMe: true, elements: ['tracker'], fileTags: [{ name: 'Sport' }], color: 'green', folder: 'B' },
		{ writable: false },
	]
	const criteria = { status: ['shared'], elements: ['timer', 'tracker'], tags: ['sport'], colors: ['blue', 'green'] }
	assert.deepEqual(filter(sheets, criteria), sheets.slice(0, 2))
	assert.deepEqual(filter(sheets, { ...criteria, folders: ['B'] }), [sheets[1]])
	assert.deepEqual(filter(sheets, { status: ['shared', 'locked'] }), [sheets[0]])
	assert.deepEqual(filter(sheets, { elements: ['tracker'], colors: ['blue'] }), [])
	assert.deepEqual(filter(sheets, {}), sheets)
})

test('overview keeps Files tag colors, merges duplicate names and hides encrypted inline tags', () => {
	const fileTags = [{ name: 'Test', color: '#558877' }]
	const sheet = { fileTags, tags: ['test', 'Demo', 'Demo'] }
	assert.deepEqual(sheetOverviewTags(sheet), [...fileTags, { name: 'Demo', color: null }])
	assert.deepEqual(sheetOverviewTags({ ...sheet, encrypted: true }), fileTags)
	assert.deepEqual(sheetOverviewTags({}), [])
})

test('encrypted sheets expose only external tags and sharing or encryption status', () => {
	const rows = [{ encrypted: true, shared: true, formLocked: true, fileTags: [{ name: 'Public' }], elements: ['timer'], tags: ['secret'] }]
	assert.deepEqual(filter(rows, { status: ['encrypted', 'shared'], tags: ['public'] }), rows)
	for (const patch of [{ elements: ['timer'] }, { tags: ['secret'] }, { status: ['locked'] }]) {
		assert.deepEqual(filter(rows, patch), [])
	}
})
