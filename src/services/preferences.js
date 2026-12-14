import { APP_FOLDER, normalizeStorageFolder } from './folders.js'

// Only persist the split button state, never the search string.
const searchKey = accountId => 'cocalculator.sidebar-search.v1:' + accountId
export function readSidebarSearch(accountId) {
	if (!accountId) return false
	try {
		const value = localStorage.getItem(searchKey(accountId))
		// Earlier versions prefixed manual choices with a numeric threshold.
		return value === 'open' || /^-?\d+:open$/.test(value)
	} catch { return false }
}

export function rememberSidebarSearch(accountId, open) {
	if (!accountId) return
	try {
		if (open) localStorage.setItem(searchKey(accountId), 'open')
		else localStorage.removeItem(searchKey(accountId))
	} catch {}
}

export const defaults = () => ({
	accountId: '',
	start: 'last',
	fixedFileId: '',
	lastFileId: '',
	themeMode: 'auto',
	showNextcloudHeaderDesktop: true,
	showNextcloudHeaderMobile: false,
	showLineNumbers: true,
	folderView: 'auto',
	sheetSort: 'date',
	storageFolder: APP_FOLDER,
	examplesInitialized: false,
})

export function fromApi(value = {}) {
	return {
		accountId: String(value.user_id || ''),
		start: ['last', 'overview', 'new', 'fixed'].includes(value.start) ? value.start : 'last',
		fixedFileId: String(value.fixed_file_id || ''),
		lastFileId: String(value.last_file_id || ''),
		themeMode: ['auto', 'light', 'dark'].includes(value.theme_mode) ? value.theme_mode : 'auto',
		showNextcloudHeaderDesktop: value.show_nextcloud_header_desktop ?? true,
		showNextcloudHeaderMobile: value.show_nextcloud_header_mobile ?? false,
		showLineNumbers: value.show_line_numbers ?? true,
		folderView: ['auto', 'list', 'folders'].includes(value.folder_view) ? value.folder_view : 'auto',
		sheetSort: ['date', 'name'].includes(value.sheet_sort) ? value.sheet_sort : 'date',
		storageFolder: normalizeStorageFolder(value.storage_folder),
		examplesInitialized: value.examples_initialized === true,
	}
}

export function toApi(value) {
	return {
		start: value.start,
		fixedFileId: value.fixedFileId,
		lastFileId: value.lastFileId,
		themeMode: value.themeMode,
		showNextcloudHeaderDesktop: value.showNextcloudHeaderDesktop,
		showNextcloudHeaderMobile: value.showNextcloudHeaderMobile,
		showLineNumbers: value.showLineNumbers,
		folderView: value.folderView,
		sheetSort: value.sheetSort,
		storageFolder: normalizeStorageFolder(value.storageFolder),
		examplesInitialized: Boolean(value.examplesInitialized),
	}
}

export function preferencesEqual(a, b) {
	const left = toApi(a || defaults())
	const right = toApi(b || defaults())
	return Object.keys(left).every(key => left[key] === right[key])
}

export function createPreferenceSaver({ save, onSaved, onError } = {}) {
	let confirmed = defaults()
	let queue = Promise.resolve()
	let generation = 0
	let pendingCount = 0
	let lastQueuedKey = JSON.stringify(toApi(confirmed))

	function sync(value) {
		confirmed = { ...defaults(), ...value }
		lastQueuedKey = JSON.stringify(toApi(confirmed))
	}

	function getConfirmed() {
		return { ...confirmed }
	}

	function enqueue(nextPreferences, { userInitiated = false } = {}) {
		const values = toApi(nextPreferences)
		const key = JSON.stringify(values)
		if (key === lastQueuedKey) {
			return Promise.resolve({ ok: true, skipped: true, saved: { ...confirmed }, isLatest: true })
		}
		lastQueuedKey = key
		const myGeneration = ++generation
		pendingCount += 1
		const task = queue.catch(() => {}).then(async () => {
			try {
				const response = await save(values)
				const saved = fromApi(response)
				confirmed = saved
				pendingCount = Math.max(0, pendingCount - 1)
				const isLatest = myGeneration === generation
				onSaved?.({ ...saved }, { isLatest, userInitiated, pendingCount })
				return { ok: true, skipped: false, saved: { ...saved }, isLatest }
			} catch (error) {
				pendingCount = Math.max(0, pendingCount - 1)
				const isLatest = myGeneration === generation
				if (isLatest) {
					// Reset so retrying the same change is not treated as a no-op.
					lastQueuedKey = JSON.stringify(toApi(confirmed))
				}
				onError?.(error, { isLatest, confirmed: { ...confirmed }, userInitiated, pendingCount })
				return { ok: false, skipped: false, error, confirmed: { ...confirmed }, isLatest }
			}
		})
		queue = task
		return task
	}

	return { sync, getConfirmed, enqueue }
}
