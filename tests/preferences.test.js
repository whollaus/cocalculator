import test from 'node:test'
import assert from 'node:assert/strict'
import { createPreferenceSaver, defaults, fromApi, preferencesEqual, toApi } from '../src/services/preferences.js'

test('startup choices round-trip independently of the retired search threshold', () => {
	assert.equal(defaults().start, 'last')
	for (const start of ['last', 'overview', 'new', 'fixed']) {
		const saved = toApi(fromApi({ start, sheet_search_threshold: 0 }))
		assert.equal(saved.start, start)
		assert.equal('sheetSearchThreshold' in saved, false)
	}
	assert.equal(fromApi({ start: 'invalid' }).start, 'last')
})

test('line numbers default to visible and the personal preference round-trips', () => {
	assert.equal(defaults().showLineNumbers, true)
	assert.equal(fromApi({ user_id: 'alice' }).showLineNumbers, true)
	const hidden = fromApi({ user_id: 'alice', show_line_numbers: false })
	assert.equal(hidden.showLineNumbers, false)
	assert.equal(toApi(hidden).showLineNumbers, false)
	assert.equal(fromApi({ show_line_numbers: true }).showLineNumbers, true)
})

test('folder navigation defaults to automatic and round-trips the personal view', () => {
	assert.equal(defaults().folderView, 'auto')
	for (const view of ['auto', 'list', 'folders']) assert.equal(toApi(fromApi({ folder_view: view })).folderView, view)
	assert.equal(fromApi({ folder_view: 'invalid' }).folderView, 'auto')
})

test('sheet sort defaults to date and round-trips date and A-Z choices', () => {
	assert.equal(defaults().sheetSort, 'date')
	for (const sort of ['date', 'name']) assert.equal(toApi(fromApi({ sheet_sort: sort })).sheetSort, sort)
	assert.equal(fromApi({ sheet_sort: 'invalid' }).sheetSort, 'date')
})

test('storageFolder defaults to /CoCalculator, normalizes valid paths, and rejects invalid inputs', () => {
	assert.equal(defaults().storageFolder, '/CoCalculator')
	assert.equal(fromApi({ user_id: 'alice' }).storageFolder, '/CoCalculator')
	assert.equal(fromApi({ storage_folder: 'Finanzen/2026/' }).storageFolder, '/Finanzen/2026')
	assert.equal(fromApi({ storage_folder: '../outside' }).storageFolder, '/CoCalculator')
	assert.equal(fromApi({ storage_folder: '/ /' }).storageFolder, '/CoCalculator')
	assert.equal(toApi(fromApi({ storage_folder: '/Dokumente/Rechnen' })).storageFolder, '/Dokumente/Rechnen')
	assert.equal(toApi({ ...defaults(), storageFolder: 'bad\\folder' }).storageFolder, '/CoCalculator')
})

test('preferencesEqual compares persisted preference fields uniformly', () => {
	const a = defaults()
	const b = { ...defaults(), accountId: 'ignored-in-api' }
	assert.equal(preferencesEqual(a, b), true)
	assert.equal(preferencesEqual(a, { ...b, themeMode: 'dark' }), false)
	assert.equal(preferencesEqual(a, { ...b, examplesInitialized: true }), false)
})

test('examplesInitialized defaults to false and round-trips through API mapping', () => {
	assert.equal(defaults().examplesInitialized, false)
	assert.equal(fromApi({ user_id: 'alice' }).examplesInitialized, false)
	assert.equal(fromApi({ examples_initialized: true }).examplesInitialized, true)
	assert.equal(fromApi({ examples_initialized: false }).examplesInitialized, false)
	assert.equal(toApi(fromApi({ examples_initialized: true })).examplesInitialized, true)
	assert.equal(toApi(fromApi({})).examplesInitialized, false)
})

test('createPreferenceSaver serializes auto-saves, skips duplicates, and avoids stale rollback', async () => {
	const apiCalls = []
	const savedEvents = []
	const errorEvents = []
	const pending = []
	const flush = () => new Promise(resolve => setTimeout(resolve, 0))
	const saver = createPreferenceSaver({
		save: payload => new Promise((resolve, reject) => {
			apiCalls.push(payload)
			pending.push({ payload, resolve, reject })
		}),
		onSaved: (saved, meta) => savedEvents.push({ saved, meta }),
		onError: (error, meta) => errorEvents.push({ error, meta }),
	})

	const initial = { ...defaults(), accountId: 'alice' }
	saver.sync(initial)

	// Duplicate payload is skipped without hitting the API.
	const duplicateResult = await saver.enqueue(initial, { userInitiated: true })
	assert.equal(duplicateResult.skipped, true)
	assert.equal(apiCalls.length, 0)

	// Enqueue two rapid changes; the first resolves slowly after the second is already queued.
	const firstState = { ...initial, themeMode: 'dark' }
	const secondState = { ...firstState, showLineNumbers: false }
	const p1 = saver.enqueue(firstState, { userInitiated: true })
	const p2 = saver.enqueue(secondState, { userInitiated: true })
	await flush()
	assert.equal(apiCalls.length, 1)

	pending[0].resolve({ ...apiCalls[0], theme_mode: 'dark', show_line_numbers: true })
	const r1 = await p1
	await flush()
	assert.equal(r1.isLatest, false)
	assert.equal(savedEvents[0].meta.isLatest, false)
	assert.equal(savedEvents[0].meta.pendingCount, 1)
	assert.equal(apiCalls.length, 2)

	pending[1].resolve({ ...apiCalls[1], theme_mode: 'dark', show_line_numbers: false })
	const r2 = await p2
	assert.equal(r2.isLatest, true)
	assert.equal(r2.saved.showLineNumbers, false)
	assert.equal(savedEvents[1].meta.isLatest, true)
	assert.equal(savedEvents[1].meta.pendingCount, 0)
	assert.equal(saver.getConfirmed().showLineNumbers, false)

	// Superseded failure does not roll back newer queued change; latest failure exposes last confirmed state and allows retry.
	const thirdState = { ...secondState, showNextcloudHeaderMobile: true }
	const fourthState = { ...thirdState, folderView: 'folders' }
	const p3 = saver.enqueue(thirdState, { userInitiated: true })
	const p4 = saver.enqueue(fourthState, { userInitiated: false })
	await flush()

	pending[2].reject(new Error('network blip'))
	const r3 = await p3
	await flush()
	assert.equal(r3.ok, false)
	assert.equal(r3.isLatest, false)
	assert.equal(errorEvents[0].meta.isLatest, false)

	pending[3].reject(new Error('still offline'))
	const r4 = await p4
	assert.equal(r4.ok, false)
	assert.equal(r4.isLatest, true)
	assert.equal(errorEvents[1].meta.isLatest, true)
	assert.equal(errorEvents[1].meta.userInitiated, false)
	assert.equal(errorEvents[1].meta.confirmed.showLineNumbers, false)
	assert.equal(errorEvents[1].meta.confirmed.folderView, 'auto')

	// Retrying the failed state after error must send a new request instead of skipping.
	const p5 = saver.enqueue(fourthState, { userInitiated: true })
	await flush()
	assert.equal(apiCalls.length, 5)
	pending[4].resolve({
		...apiCalls[4],
		theme_mode: 'dark',
		show_line_numbers: false,
		show_nextcloud_header_mobile: true,
		folder_view: 'folders',
	})
	const r5 = await p5
	assert.equal(r5.ok, true)
	assert.equal(r5.isLatest, true)
	assert.equal(saver.getConfirmed().folderView, 'folders')
})
