import { shallowReactive } from 'vue'

// Keep personal dates out of sheet metadata and drafts. Each library refresh
// gets a new index, shared by the editor and all visible copies of a row.
export function createReminderIndex(loadFolder, loadFile) {
	const dates = shallowReactive(new Map())
	const folders = new Set()
	const fileRequests = new Map()
	const controller = new AbortController()
	const { signal } = controller
	let pending = Promise.resolve()

	function requestFolder(folder) {
		if (!folder || folders.has(folder) || signal.aborted) return
		folders.add(folder)
		// Avoid starting a request for every sheet or opening many folders at once.
		pending = pending.then(async () => {
			if (signal.aborted) return
			const files = await loadFolder(folder, signal)
			if (signal.aborted) return
			for (const { basename, props } of files) {
				const id = String(props?.fileid ?? '')
				const due = props?.['reminder-due-date']
				if (!/\.cocalc$/i.test(basename) || !/^[1-9]\d{0,19}$/.test(id)) continue
				if (typeof props.fileid === 'number' && !Number.isSafeInteger(props.fileid)) continue
				if (typeof due !== 'string' || !Number.isFinite(Date.parse(due))) continue
				// Explicit changes, including removals, take priority over a late listing.
				if (!dates.has(id)) dates.set(id, due)
			}
		}).catch(() => {}) // An unavailable folder must not block other folders.
		return pending
	}

	// A direct link can open a sheet outside the library, in a collapsed
	// folder or beyond the last loaded page. Resolve it by ID through OCS.
	async function requestFile(id) {
		if (!id || signal.aborted) return
		const request = Symbol()
		fileRequests.set(id, request)
		try {
			const due = await loadFile(id, signal)
			if (!signal.aborted && fileRequests.get(id) === request) set(id, due || '')
		} catch {} // Files Reminders is optional.
		finally {
			if (fileRequests.get(id) === request) fileRequests.delete(id)
		}
	}

	function set(id, due) {
		fileRequests.delete(id)
		dates.set(id, due)
	}

	return { dates, requestFolder, requestFile, set, dispose: () => controller.abort() }
}
