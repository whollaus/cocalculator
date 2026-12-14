import test from 'node:test'
import assert from 'node:assert/strict'
import { filterAndOrderSheets, normalizePinnedFileIds, orderOverviewSheets, recentOverviewSheets, syncSheetMetadataInList } from '../src/services/sheet-list.js'

test('recent shortcuts follow modification time then file ID, independently of favorite and table order', () => {
	const sheets = [
		{ fileId: '4', mtime: 10 },
		{ fileId: '2', mtime: 30 },
		{ fileId: '3', mtime: 40, encrypted: true },
		{ fileId: '8', mtime: 20 },
		{ fileId: '10', mtime: 30, writable: false },
	]
	const ids = list => recentOverviewSheets(list).map(sheet => sheet.fileId)
	assert.deepEqual(ids(sheets), ['3', '10', '2', '8'])
	assert.deepEqual(ids([...sheets].reverse()), ['3', '10', '2', '8'])
	assert.deepEqual(sheets.map(sheet => sheet.fileId), ['4', '2', '3', '8', '10'])
	assert.deepEqual(ids(syncSheetMetadataInList(sheets, { fileId: '4', mtime: 50 })), ['4', '3', '10', '2'])
})

test('recent shortcuts only include saved sheets with known dates', () => {
	const unknown = [{ fileId: '1' }, { fileId: '2', mtime: null }, { fileId: '3', mtime: 0 }, { mtime: 50 }]
	assert.deepEqual(recentOverviewSheets([]), [])
	assert.deepEqual(recentOverviewSheets(unknown), [])
	const saved = { fileId: '4', mtime: 20 }
	assert.deepEqual(recentOverviewSheets([...unknown, saved]), [saved])
})

test('overview orders all three columns both ways without modifying the sidebar list', () => {
	const sheets = [
		{ fileId: '1', title: 'Blatt 10', folder: 'Archiv', mtime: 200 },
		{ fileId: '2', title: 'Blatt 2', folder: 'Ziele', mtime: 100 },
		{ fileId: '3', title: 'Äpfel', folder: 'Plan', mtime: 300 },
		{ fileId: '4', title: 'Zinsen', folder: 'Plan', mtime: null },
	]
	const ids = (column, direction, options = {}) => orderOverviewSheets(sheets, {
		column, direction, locale: 'de-AT', folder: sheet => sheet.folder, favorites: new Set(), search: '', ...options,
	}).map(sheet => sheet.fileId)
	assert.deepEqual(ids('name', 1), ['3', '2', '1', '4'])
	assert.deepEqual(ids('name', -1), ['4', '1', '2', '3'])
	assert.deepEqual(ids('folder', 1), ['1', '3', '4', '2'])
	assert.deepEqual(ids('folder', -1), ['2', '3', '4', '1'])
	assert.deepEqual(ids('date', 1), ['2', '1', '3', '4'])
	assert.deepEqual(ids('date', -1), ['3', '1', '2', '4'])
	const favorites = new Set(['1', '2'])
	assert.deepEqual(ids('name', 1, { favorites }), ['2', '1', '3', '4'])
	assert.deepEqual(ids('name', -1, { favorites, favoritesOnly: true }), ['1', '2'])
	assert.deepEqual(ids('date', 1, { favorites, search: 'blatt' }), ['2', '1'])
	assert.deepEqual(sheets.map(sheet => sheet.fileId), ['1', '2', '3', '4'])
})

test('pinned sheets keep their personal order across rename, move and sharing', () => {
	const sheets = [
		{ fileId: '2', title: 'Neu', path: '/CoCalculator/Neu.cocalc', mtime: 300 },
		{ fileId: '3', title: 'Mitte', path: '/CoCalculator/Mitte.cocalc', mtime: 200 },
		{ fileId: '1', title: 'Alt', path: '/CoCalculator/Alt.cocalc', mtime: 100 },
	]
	const pins = ['1', '3', '999']
	assert.deepEqual(filterAndOrderSheets(sheets, pins).map(sheet => sheet.fileId), ['1', '3', '2'])
	sheets[2] = { ...sheets[2], title: 'Umbenannt', path: '/Geteilt/Umbenannt.cocalc', shared: true }
	assert.deepEqual(filterAndOrderSheets(sheets, pins).map(sheet => sheet.fileId), ['1', '3', '2'])
	assert.deepEqual(filterAndOrderSheets(sheets, pins, 'geteilt').map(sheet => sheet.fileId), ['1'])
	assert.deepEqual(sheets.map(sheet => sheet.fileId), ['2', '3', '1'])
})

test('stored pin ids accept only distinct numeric file ids as strings', () => {
	assert.deepEqual(normalizePinnedFileIds(['42', '42', '7', '0', 'abc', 9]), ['42', '7'])
	assert.deepEqual(normalizePinnedFileIds(null), [])
})

test('refreshing the folder tree updates paths and permissions without adopting an unseen file revision', async () => {
	const { mergeSheetMetadata } = await import('../src/services/sheet-list.js')
	const before = { fileId: '42', path: '/CoCalculator/Old/A.cocalc', etag: 'editor-base', contentHash: 'a'.repeat(64), writable: true }
	const incoming = { fileId: '42', path: '/CoCalculator/New/A.cocalc', etag: 'another-user-edit', contentHash: 'b'.repeat(64), writable: false }
	const result = mergeSheetMetadata(before, incoming)
	assert.equal(result.etag, 'editor-base')
	assert.equal(result.contentHash, before.contentHash)
	assert.equal(result.path, incoming.path)
	assert.equal(result.writable, false)
	assert.equal(mergeSheetMetadata({ ...before, etag: '' }, incoming).etag, '')
})

test('A-Z sorting orders unpinned sheets alphabetically in German while keeping pinned order intact', () => {
	const sheets = [
		{ fileId: '1', title: 'Urlaub', path: '/CoCalculator/Urlaub.cocalc', mtime: 400 },
		{ fileId: '2', title: 'Blatt 10', path: '/CoCalculator/Blatt 10.cocalc', mtime: 300 },
		{ fileId: '3', title: 'Äpfel', path: '/CoCalculator/Aepfel.cocalc', mtime: 200 },
		{ fileId: '4', title: 'Blatt 2', path: '/CoCalculator/Blatt 2.cocalc', mtime: 100 },
		{ fileId: '5', title: 'Urlaub', path: '/CoCalculator/Archiv/Urlaub.cocalc', mtime: 50 },
		{ fileId: '6', title: 'Zebra', path: '/CoCalculator/Zebra.cocalc', mtime: 25 },
	]
	assert.deepEqual(
		filterAndOrderSheets(sheets, ['6'], '', 'name').map(sheet => sheet.fileId),
		['6', '3', '4', '2', '5', '1'],
	)
	assert.deepEqual(
		filterAndOrderSheets(sheets, ['6'], '', 'date').map(sheet => sheet.fileId),
		['6', '1', '2', '3', '4', '5'],
	)
	assert.deepEqual(sheets.map(sheet => sheet.fileId), ['1', '2', '3', '4', '5', '6'])
})

test('syncSheetMetadataInList updates existing sheets in place without altering order and date sort follows mtime', () => {
	const initial = [
		{ fileId: '2', title: 'Neu', path: '/CoCalculator/Neu.cocalc', etag: 'e2', mtime: 300 },
		{ fileId: '1', title: 'Alt', path: '/CoCalculator/Alt.cocalc', etag: 'e1', mtime: 100 },
	]
	const synced = syncSheetMetadataInList(initial, { fileId: '1', etag: 'e1-fresh', firstAreaNote: 'Notiz' })
	assert.deepEqual(synced.map(sheet => sheet.fileId), ['2', '1'])
	assert.equal(synced[1].mtime, 100)
	assert.equal(synced[1].firstAreaNote, 'Notiz')

	// Opening an unseen sheet appends without jumping ahead; explicit date sorting orders by mtime descending.
	const withUnseen = syncSheetMetadataInList(synced, { fileId: '3', title: 'Mitte', path: '/CoCalculator/Mitte.cocalc', mtime: 200 })
	assert.deepEqual(withUnseen.map(sheet => sheet.fileId), ['2', '1', '3'])
	assert.deepEqual(filterAndOrderSheets(withUnseen, [], '', 'date').map(sheet => sheet.fileId), ['2', '3', '1'])

	// Only after saving a real edit (bumping mtime and prepending) does the older sheet move to the top.
	const afterSave = [{ ...withUnseen[1], mtime: 400 }, withUnseen[0], withUnseen[2]]
	assert.deepEqual(filterAndOrderSheets(afterSave, [], '', 'date').map(sheet => sheet.fileId), ['1', '2', '3'])
})
