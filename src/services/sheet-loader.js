import { translate as t } from '@nextcloud/l10n'

// Resolve identity/permissions and fetch the known path concurrently. Never
// expose the speculative body until the file-id lookup confirms its revision.
export async function loadSheet(sheet, { getMetadata, read, timeoutMs = 30000 }) {
	const controller = new AbortController()
	let timer
	const deadline = new Promise((resolve, reject) => {
		timer = setTimeout(() => {
			const error = new Error(t('cocalculator', 'Loading took too long. Your previous sheet is still open. Try again.'))
			error.code = 'SHEET_LOAD_TIMEOUT'
			reject(error)
			controller.abort()
		}, timeoutMs)
	})
	try {
		return await Promise.race([loadResolvedSheet(sheet, getMetadata, read, controller.signal), deadline])
	} finally {
		clearTimeout(timer)
		controller.abort()
	}
}

async function loadResolvedSheet(sheet, getMetadata, read, signal) {
	if (!sheet.fileId) return { sheet, result: await read(sheet, { signal }) }
	const metadata = getMetadata(sheet.fileId, { details: false, signal })
	// Observe read failures immediately, but fail early if identity/access lookup
	// fails. The caller aborts the other request instead of waiting for its body.
	const content = (sheet.path ? read(sheet, { signal }) : Promise.resolve(null))
		.then(result => ({ result }), error => ({ error }))
	const fresh = await metadata
	const { result, error } = await content
	if (result?.etag && fresh.path === sheet.path && result.etag === fresh.etag) return { sheet: fresh, result }
	if (signal.aborted) throw new Error(t('cocalculator', 'Loading was cancelled.'))
	if (error && fresh.path === sheet.path && ![404, 412].includes(Number(error?.status || error?.response?.status))) throw error
	// A moved file, a stale sidebar revision, or a read racing with an edit
	// falls back to the freshly resolved path. No stale body enters the editor.
	return { sheet: fresh, result: await read(fresh, { signal }) }
}
