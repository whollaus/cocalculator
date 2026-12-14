export function normalizePinnedFileIds(value) {
	if (!Array.isArray(value)) return []
	return [...new Set(value.filter(id => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id)))]
}

function matchingSheets(sheets, search) {
	const query = search.trim().toLocaleLowerCase('de')
	return sheets.filter(sheet => {
		if (!query) return true
		const tagNames = [...(sheet.tags || []), ...(sheet.fileTags || []).map(tag => tag?.name || '')].filter(Boolean).join(' ')
		return `${sheet.title} ${sheet.path} ${tagNames}`.toLocaleLowerCase('de').includes(query)
	})
}

// Match the Files query's tie-breaker even when favorites come first in the library.
export function recentOverviewSheets(sheets) {
	const { compare } = new Intl.Collator('en', { numeric: true })
	return sheets.filter(sheet => sheet.fileId && Number.isFinite(sheet.mtime) && sheet.mtime > 0)
		.sort((a, b) => b.mtime - a.mtime || compare(b.fileId, a.fileId))
		.slice(0, 4)
}

export function orderOverviewSheets(sheets, { favorites, favoritesOnly, search, column, direction, folder, locale }) {
	const { compare } = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
	const rows = matchingSheets(favoritesOnly ? sheets.filter(sheet => favorites.has(sheet.fileId)) : sheets, search)
	const folders = column === 'folder' ? new Map(rows.map(sheet => [sheet.fileId, folder(sheet)])) : null
	return rows.sort((a, b) => {
		const pinned = Number(favorites.has(b.fileId)) - Number(favorites.has(a.fileId))
		if (pinned) return pinned
		if (column === 'date' && Boolean(a.mtime) !== Boolean(b.mtime)) return a.mtime ? -1 : 1
		const primary = column === 'date' ? (a.mtime || 0) - (b.mtime || 0)
			: column === 'folder' ? compare(folders.get(a.fileId), folders.get(b.fileId))
				: compare(a.title, b.title)
		return primary * direction || compare(a.title, b.title) || compare(a.path, b.path) || compare(a.fileId, b.fileId)
	})
}

export function filterAndOrderSheets(sheets, pinnedFileIds, search = '', sortBy = 'date') {
	const rank = new Map(pinnedFileIds.map((id, index) => [id, index]))
	return matchingSheets(sheets, search)
		.sort((left, right) => {
			const leftRank = rank.get(left.fileId)
			const rightRank = rank.get(right.fileId)
			if (leftRank === undefined && rightRank === undefined) {
				if (sortBy === 'name') {
					return String(left.title || '').localeCompare(String(right.title || ''), 'de', { numeric: true })
						|| String(left.path || '').localeCompare(String(right.path || ''), 'de', { numeric: true })
						|| String(left.fileId || '').localeCompare(String(right.fileId || ''), 'de', { numeric: true })
				}
				return (Number(right.mtime) || 0) - (Number(left.mtime) || 0)
			}
			if (leftRank === undefined) return 1
			if (rightRank === undefined) return -1
			return leftRank - rightRank
		})
}

export function syncSheetMetadataInList(sheets, sheet) {
	const index = sheets.findIndex(item => (sheet.fileId && item.fileId === sheet.fileId) || (sheet.path && item.path === sheet.path))
	if (index === -1) return [...sheets, { ...sheet }]
	const next = [...sheets]
	next[index] = { ...next[index], ...sheet, mtime: sheet.mtime ?? next[index].mtime }
	return next
}
// A listing updates location/permissions, not the revision of an open editor.
export function mergeSheetMetadata(current, incoming) {
	return { ...current, ...incoming, etag: current.etag, contentHash: current.contentHash }
}
