import test from 'node:test'
import assert from 'node:assert/strict'
import { APP_FOLDER, buildNavigationTagGroups, canTargetFolder, folderAncestors, folderForSheet, folderLabel, inAppFolder, isValidStorageFolder, navigationRows, navigationSectionMarkers, navigationSectionsKey, normalizeCollapsedNavigationSections, normalizeStorageFolder, readCollapsedNavigationSections, splitNavigationRows, toggleCollapsedNavigationSection, writeCollapsedNavigationSections } from '../src/services/folders.js'
const folders = [
	{ folderId: '2', name: 'Projekt', path: `${APP_FOLDER}/Projekt` },
	{ folderId: '3', name: 'Leer', path: `${APP_FOLDER}/Projekt/Leer` },
	{ folderId: '4', name: 'Archiv', path: `${APP_FOLDER}/Archiv` },
]
const sheets = [
	{ fileId: '10', path: `${APP_FOLDER}/Root.cocalc` },
	{ fileId: '11', path: `${APP_FOLDER}/Projekt/A.cocalc` },
	{ fileId: '12', path: '/Shared/A.cocalc' },
]
test('folders include empty descendants and only expand opened branches; favorites stay in their folder', () => {
	const closed = navigationRows(folders, sheets, [], ['10'])
	assert.deepEqual(closed.rows.map(row => row.key), ['folder:4', 'folder:2', 'sheet:10'])
	assert.equal(closed.other, undefined)
	const opened = navigationRows(folders, sheets, ['2'], [])
	assert.deepEqual(opened.rows.map(row => [row.key, row.depth]), [['folder:4', 0], ['folder:2', 0], ['folder:3', 1], ['sheet:11', 1], ['sheet:10', 0]])
	const favorite = { fileId: '13', path: `${APP_FOLDER}/Projekt/Z.cocalc` }
	const withFavorite = navigationRows(folders, [...sheets, favorite], ['2'], [favorite.fileId])
	assert.deepEqual(withFavorite.rows.filter(row => row.kind === 'sheet' && row.depth === 1).map(row => row.sheet.fileId), ['13', '11'])
})
test('ID based selection follows renamed folders and their ancestors', () => {
	assert.equal(folderForSheet(sheets[1], folders), '2')
	const renamed = folders.map(folder => ({ ...folder, path: folder.path.replace('Projekt', 'Neuer Name') }))
	assert.equal(folderForSheet({ path: `${APP_FOLDER}/Neuer Name/A.cocalc` }, renamed), '2')
	assert.deepEqual(folderAncestors(`${APP_FOLDER}/Projekt/Leer`, folders), ['2', '3'])
})
test('move targets reject descendants, self, permissions and different storage', () => {
	const source = { path: `${APP_FOLDER}/Projekt`, storageKey: 'disk' }
	const target = path => ({ path, storageKey: 'disk', creatable: true })
	assert.equal(canTargetFolder(source, target(`${APP_FOLDER}/Archiv`)), true)
	assert.equal(canTargetFolder(source, target(source.path)), false)
	assert.equal(canTargetFolder(source, target(`${source.path}/Leer`)), false)
	assert.equal(canTargetFolder(source, { ...target(APP_FOLDER), storageKey: 'other' }), false)
	assert.equal(canTargetFolder(source, { ...target(APP_FOLDER), creatable: false }), false)
})
test('sheets outside the configured storage folder are excluded from navigation rows', () => {
	const result = navigationRows([], sheets)
	assert.deepEqual(result.rows.map(row => row.sheet.fileId), ['10'])
	assert.equal(result.other, undefined)
})

test('folder navigation preserves alphabetical ordering inside folders and root', async () => {
	const { filterAndOrderSheets } = await import('../src/services/sheet-list.js')
	const unsorted = [
		{ fileId: '1', title: 'Zebra', path: `${APP_FOLDER}/Zebra.cocalc`, mtime: 300 },
		{ fileId: '2', title: 'Apfel', path: `${APP_FOLDER}/Apfel.cocalc`, mtime: 200 },
		{ fileId: '3', title: 'Winter', path: `${APP_FOLDER}/Projekt/Winter.cocalc`, mtime: 250 },
		{ fileId: '4', title: 'Frühling', path: `${APP_FOLDER}/Projekt/Fruehling.cocalc`, mtime: 150 },
		{ fileId: '5', title: 'Zeta', path: '/Shared/Zeta.cocalc', mtime: 180 },
		{ fileId: '6', title: 'Alpha', path: '/Shared/Alpha.cocalc', mtime: 90 },
	]
	const ordered = filterAndOrderSheets(unsorted, [], '', 'name')
	const tree = navigationRows(folders, ordered, ['2'], [])
	assert.deepEqual(
		tree.rows.map(row => row.key),
		['folder:4', 'folder:2', 'folder:3', 'sheet:4', 'sheet:3', 'sheet:2', 'sheet:1'],
	)
	assert.equal(tree.other, undefined)
})

test('navigationSectionMarkers only adds a Blätter heading when another sidebar section exists', () => {
	const rootOnly = navigationRows([], [sheets[0]], [], [])
	assert.deepEqual(navigationSectionMarkers(rootOnly, 0), {
		hasFolders: false,
		firstRootSheetSeparatorKey: null,
		firstRootSheetHeadingKey: null,
	})

	assert.deepEqual(navigationSectionMarkers(rootOnly, 1), {
		hasFolders: false,
		firstRootSheetSeparatorKey: null,
		firstRootSheetHeadingKey: 'sheet:10',
	})

	const withFolders = navigationRows(folders, [sheets[0], sheets[1]], [], [])
	assert.deepEqual(navigationSectionMarkers(withFolders, 0), {
		hasFolders: true,
		firstRootSheetSeparatorKey: 'sheet:10',
		firstRootSheetHeadingKey: 'sheet:10',
	})

	const withExternalIgnored = navigationRows([], [sheets[0], sheets[2]], [], [])
	assert.deepEqual(navigationSectionMarkers(withExternalIgnored, 0), {
		hasFolders: false,
		firstRootSheetSeparatorKey: null,
		firstRootSheetHeadingKey: null,
	})

	const nestedOnly = navigationRows(folders, [sheets[1]], ['2'], [])
	assert.deepEqual(navigationSectionMarkers(nestedOnly, 0), {
		hasFolders: true,
		firstRootSheetSeparatorKey: null,
		firstRootSheetHeadingKey: null,
	})

	const allSections = navigationRows(folders, sheets, ['2'], ['99'])
	assert.deepEqual(navigationSectionMarkers(allSections, 1), {
		hasFolders: true,
		firstRootSheetSeparatorKey: 'sheet:10',
		firstRootSheetHeadingKey: 'sheet:10',
	})
})

test('splitNavigationRows separates folder rows from top-level root sheets', () => {
	const tree = navigationRows(folders, sheets, ['2'], [])
	const { folderRows, rootSheets } = splitNavigationRows(tree.rows)
	assert.deepEqual(folderRows.map(row => row.key), ['folder:4', 'folder:2', 'folder:3', 'sheet:11'])
	assert.deepEqual(rootSheets.map(row => row.key), ['sheet:10'])
})

test('collapsed sidebar sections toggle, normalize, and persist per account', () => {
	let state = toggleCollapsedNavigationSection({}, 'pinned')
	assert.deepEqual(state, { pinned: true })
	state = toggleCollapsedNavigationSection(state, 'folders')
	assert.deepEqual(state, { pinned: true, folders: true })
	state = toggleCollapsedNavigationSection(state, 'unknown')
	assert.deepEqual(state, { pinned: true, folders: true })
	state = toggleCollapsedNavigationSection(state, 'pinned')
	assert.deepEqual(state, { folders: true })

	assert.deepEqual(normalizeCollapsedNavigationSections({ pinned: 'yes', folders: true, extra: true }), { folders: true })

	const store = new Map()
	const storage = {
		getItem: key => (store.has(key) ? store.get(key) : null),
		setItem: (key, value) => store.set(key, String(value)),
		removeItem: key => store.delete(key),
	}

	writeCollapsedNavigationSections(storage, 'alice', { pinned: true, tags: true })
	writeCollapsedNavigationSections(storage, 'bob', { sheets: true })
	assert.deepEqual(readCollapsedNavigationSections(storage, 'alice'), { pinned: true, tags: true })
	assert.deepEqual(readCollapsedNavigationSections(storage, 'bob'), { sheets: true })

	writeCollapsedNavigationSections(storage, 'alice', {})
	assert.equal(store.has(navigationSectionsKey('alice')), false)
	assert.deepEqual(readCollapsedNavigationSections(storage, 'alice'), {})

	store.set(navigationSectionsKey('alice'), '{invalid-json')
	assert.deepEqual(readCollapsedNavigationSections(storage, 'alice'), {})

	const brokenStorage = {
		getItem() { throw new Error('blocked') },
		setItem() { throw new Error('quota') },
		removeItem() { throw new Error('blocked') },
	}
	assert.deepEqual(readCollapsedNavigationSections(brokenStorage, 'alice'), {})
	assert.deepEqual(writeCollapsedNavigationSections(brokenStorage, 'alice', { sheets: true }), { sheets: true })
	assert.deepEqual(normalizeCollapsedNavigationSections({ tags: true, unknown: true, other: true }), { tags: true })
})

test('navigationSectionMarkers accounts for tag groups when showing Blätter heading', () => {
	const rootOnly = navigationSectionMarkers({
		rows: [{ kind: 'sheet', key: 'sheet:1', depth: 0 }],
		other: [],
	}, 0, 0)
	assert.equal(rootOnly.firstRootSheetHeadingKey, null)

	const withTags = navigationSectionMarkers({
		rows: [{ kind: 'sheet', key: 'sheet:1', depth: 0 }],
		other: [],
	}, 0, 2)
	assert.equal(withTags.firstRootSheetHeadingKey, 'sheet:1')
})

test('buildNavigationTagGroups merges Nextcloud fileTags and inline tags without duplicating or coercing', () => {
	const merged = buildNavigationTagGroups([
		{
			fileId: '10',
			title: 'Zebra',
			path: '/CoCalculator/Zebra.cocalc',
			mtime: 100,
			tags: ['Urlaub', 'alpha'],
			fileTags: [
				{ id: '1', name: 'Steuern', color: '#1a73e8', assignable: true },
				{ id: '2', name: 'urlaub', color: '#34a853', assignable: true },
			],
		},
		{
			fileId: '20',
			title: 'Apfel',
			path: '/CoCalculator/Apfel.cocalc',
			mtime: 200,
			tags: ['Urlaub', 'Beta'],
			fileTags: [],
		},
	], 'name')

	assert.deepEqual(merged.map(tag => tag.name), ['alpha', 'Beta', 'Steuern', 'urlaub'])
	const urlaub = merged.find(tag => tag.key === 'urlaub')
	assert.equal(urlaub.color, '#34a853')
	assert.deepEqual(urlaub.sheets.map(sheet => sheet.fileId), ['20', '10'])

	const byDate = buildNavigationTagGroups([
		{ fileId: '10', title: 'Zebra', mtime: 100, tags: ['Solo'], fileTags: [] },
		{ fileId: '20', title: 'Apfel', mtime: 200, tags: ['Solo'], fileTags: [] },
	], 'date')
	assert.deepEqual(byDate[0].sheets.map(sheet => sheet.fileId), ['20', '10'])
})

test('custom storage folder helpers normalize, scope navigation, labels, and move targets', () => {
	assert.equal(isValidStorageFolder('Finanzen'), true)
	assert.equal(isValidStorageFolder('/Dokumente/Rechnen/'), true)
	assert.equal(isValidStorageFolder(''), false)
	assert.equal(isValidStorageFolder('/'), false)
	assert.equal(isValidStorageFolder('/  /'), false)
	assert.equal(isValidStorageFolder('A/ /B'), false)
	assert.equal(isValidStorageFolder('../outside'), false)
	assert.equal(isValidStorageFolder('A\\B'), false)
	assert.equal(isValidStorageFolder('a'.repeat(181)), false)
	assert.equal(normalizeStorageFolder(' /Dokumente/Rechnen/ '), '/Dokumente/Rechnen')
	assert.equal(normalizeStorageFolder('../outside'), '/CoCalculator')

	const singleRoot = '/Finanzen'
	const nestedRoot = '/Dokumente/Rechnen'
	assert.equal(inAppFolder('/Finanzen', singleRoot), true)
	assert.equal(inAppFolder('/Finanzen/Steuern', singleRoot), true)
	assert.equal(inAppFolder('/Finanzen2/Steuern', singleRoot), false)
	assert.equal(folderLabel(nestedRoot, nestedRoot), 'Sheets (root folder)')
	assert.equal(folderLabel('/Dokumente/Rechnen/Steuern/2026', nestedRoot), 'Steuern/2026')

	const customFolders = [
		{ folderId: '2', name: 'Steuern', path: `${nestedRoot}/Steuern`, storageKey: 'disk', creatable: true },
		{ folderId: '3', name: 'Archiv', path: `${nestedRoot}/Archiv`, storageKey: 'disk', creatable: true },
	]
	const customSheets = [
		{ fileId: '10', path: `${nestedRoot}/Start.cocalc` },
		{ fileId: '11', path: `${nestedRoot}/Steuern/Jahr.cocalc` },
		{ fileId: '12', path: '/CoCalculator/Alt.cocalc' },
	]
	const tree = navigationRows(customFolders, customSheets, ['2'], [], nestedRoot)
	assert.deepEqual(tree.rows.map(row => [row.key, row.depth]), [['folder:3', 0], ['folder:2', 0], ['sheet:11', 1], ['sheet:10', 0]])
	assert.equal(tree.other, undefined)
	assert.equal(tree.rows.some(row => row.sheet?.fileId === '12'), false)

	const source = { path: `${nestedRoot}/Steuern`, storageKey: 'disk' }
	assert.equal(canTargetFolder(source, { path: `${nestedRoot}/Archiv`, storageKey: 'disk', creatable: true }, nestedRoot), true)
	assert.equal(canTargetFolder(source, { path: '/CoCalculator/Archiv', storageKey: 'disk', creatable: true }, nestedRoot), false)
})
