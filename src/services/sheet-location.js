import { emptySheetFilters } from './sheet-filters.js'

// null denotes the overview, an empty ID the unsaved editor.
export function sheetRoute(url) {
	const params = new URL(url).searchParams
	return params.get('view') === 'all' ? null : params.get('fileId') || ''
}

export function sheetUrl(url, fileId) {
	const next = new URL(url)
	if (fileId === null) next.searchParams.set('view', 'all')
	else next.searchParams.delete('view')
	if (fileId) next.searchParams.set('fileId', fileId)
	else next.searchParams.delete('fileId')
	return next.href
}

// Keep each visit independent, including when two entries have the same URL.
export function overviewState(historyState, accountId, folder) {
	const entry = historyState?.cocalculatorOverview
	const saved = accountId && entry?.accountId === accountId && entry.folder === folder ? entry : {}
	const filters = emptySheetFilters()
	for (const key of Object.keys(filters)) {
		const value = saved.filters?.[key]
		if (Array.isArray(filters[key]) && Array.isArray(value)) {
			filters[key] = value.filter(item => typeof item === 'string')
		}
	}
	const { modified, from, to } = saved.filters || {}
	if (['today', 'week', 'month', 'year', 'previous'].includes(modified)) filters.modified = modified
	if (modified === 'custom') {
		const valid = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
		filters.from = valid(from) ? from : ''
		filters.to = valid(to) ? to : ''
		if (filters.from || filters.to) filters.modified = 'custom'
	}
	const position = saved.position
	const recent = typeof position?.recentFileId === 'string' && /^[1-9]\d{0,19}$/.test(position.recentFileId)
	const validPosition = typeof position?.fileId === 'string' && /^[1-9]\d{0,19}$/.test(position.fileId)
		&& Number.isFinite(position.top) && position.top >= 0 && Number.isFinite(position.offset)
		&& Number.isSafeInteger(position.count) && position.count > 0
	return {
		position: recent ? { recentFileId: position.recentFileId }
			: validPosition ? { fileId: position.fileId, top: position.top, offset: position.offset, count: position.count } : null,
		search: typeof saved.search === 'string' ? saved.search.slice(0, 1024) : '',
		favoritesOnly: saved.favoritesOnly === true,
		sortBy: ['name', 'folder', 'date'].includes(saved.sortBy) ? saved.sortBy : '',
		direction: saved.direction === -1 ? -1 : 1,
		filters,
	}
}
