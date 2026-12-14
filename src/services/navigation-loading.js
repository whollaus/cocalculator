// A delayed list must not resurrect a locally deleted file or undo a save/move.
// Appearance is reusable only for the same canonical file revision.
export function reconcileSheetListing(baseline, current, incoming) {
	const before = new Map(baseline.map(sheet => [sheet.fileId, sheet]))
	const now = new Map(current.map(sheet => [sheet.fileId, sheet]))
	const changed = sheet => !before.has(sheet.fileId) || JSON.stringify(sheet) !== JSON.stringify(before.get(sheet.fileId))
	const local = current.filter(changed)
	const preserved = new Set(local.map(sheet => sheet.fileId))
	return [...local, ...incoming.filter(sheet => !preserved.has(sheet.fileId) && (!before.has(sheet.fileId) || now.has(sheet.fileId))).map(sheet => {
		const previous = now.get(sheet.fileId)
		return previous?.etag === sheet.etag ? { ...previous, ...sheet } : sheet
	})]
}

// One bounded request at a time keeps PHP workers available for opening/saving.
export async function hydrateSheetAppearances(sheets, { load, apply, signal, whenIdle }) {
	const pending = sheets.filter(sheet => sheet.appearancePending)
	for (let offset = 0; offset < pending.length && !signal.aborted; offset += 16) {
		const batch = pending.slice(offset, offset + 16)
		try {
			if (whenIdle) await whenIdle()
			if (signal.aborted) return
			const result = await load(batch.map(sheet => sheet.fileId), signal)
			if (signal.aborted) return
			if (whenIdle) await whenIdle()
			if (signal.aborted) return
			for (const sheet of result) apply(sheet)
		} catch (error) {
			// A failed service/storage must not cause hundreds of immediate retries.
			return
		}
	}
}
