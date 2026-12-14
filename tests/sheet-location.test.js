import test from 'node:test'
import assert from 'node:assert/strict'
import { overviewState, sheetRoute, sheetUrl } from '../src/services/sheet-location.js'

test('overview links replace the file reference and preserve the Nextcloud installation path', () => {
	const sheet = 'https://cloud.example/nc/index.php/apps/cocalculator/?lang=de&fileId=12398#top'
	const overview = sheetUrl(sheet, null)
	assert.equal(overview, 'https://cloud.example/nc/index.php/apps/cocalculator/?lang=de&view=all#top')
	assert.equal(sheetRoute(overview), null)
	assert.equal(sheetUrl(overview, '12398'), sheet)
	assert.equal(sheetRoute(sheet), '12398')
	assert.equal(sheetRoute(sheetUrl(overview, '')), '')
})

test('a direct overview URL wins over a stale file ID and carries no sheet identifier forward', () => {
	const mixed = 'https://cloud.example/apps/cocalculator/?fileId=87&view=all'
	assert.equal(sheetRoute(mixed), null)
	assert.equal(sheetUrl(mixed, null), 'https://cloud.example/apps/cocalculator/?view=all')
	assert.equal(sheetUrl(mixed, ''), 'https://cloud.example/apps/cocalculator/')
})

test('overview history restores a separate filter snapshot for the same account and storage folder', () => {
	const saved = {
		position: { fileId: '12398', top: 1123, offset: 122.5, count: 601 },
		search: 'Sommer', favoritesOnly: true, sortBy: 'folder', direction: -1,
		filters: { modified: 'custom', from: '2026-03-01', to: '2026-04-01', elements: ['timer'], tags: ['reise'], colors: ['blue'], folders: ['A'], status: ['shared'] },
	}
	const state = { cocalculatorOverview: { ...saved, accountId: 'alice', folder: '/Sheets' } }
	const result = overviewState(state, 'alice', '/Sheets')
	assert.deepEqual(result, saved)
	result.filters.tags.push('other')
	assert.deepEqual(saved.filters.tags, ['reise'])
	assert.deepEqual(overviewState(state, 'bob', '/Sheets'), overviewState())
	assert.deepEqual(overviewState(state, 'alice', '/Other'), overviewState())
	assert.deepEqual(overviewState(null, 'alice', '/Sheets'), overviewState())
})

test('recent link focus is separate from row positions and scoped to the current account and folder', () => {
	const saved = { accountId: 'alice', folder: '/Sheets', position: { recentFileId: '12398' } }
	const state = { cocalculatorOverview: saved }
	assert.deepEqual(overviewState(state, 'alice', '/Sheets').position, saved.position)
	assert.equal(overviewState(state, 'bob', '/Sheets').position, null)
	assert.equal(overviewState(state, 'alice', '/Other').position, null)
	saved.position.recentFileId = 'invalid'
	assert.equal(overviewState(state, 'alice', '/Sheets').position, null)
})

test('incomplete history entries cannot replace default filters with invalid values', () => {
	const state = { cocalculatorOverview: { accountId: 'alice', folder: '/Sheets', position: { fileId: 'abc', top: -1, offset: NaN, count: 0 }, search: {}, sortBy: 'unknown', direction: 0,
		favoritesOnly: 'false', filters: { colors: null, tags: [null, 2], modified: 'custom', from: {}, to: '' } } }
	assert.deepEqual(overviewState(state, 'alice', '/Sheets'), overviewState())
})
