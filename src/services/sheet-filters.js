export function emptySheetFilters() {
	return { modified: '', from: '', to: '', elements: [], colors: [], tags: [], folders: [], status: [] }
}

export function sheetOverviewTags(sheet) {
	const tags = new Map()
	// Prefer the spelling and color of a Files tag over a matching inline tag.
	function add(name, color = null) {
		if (!name) return
		const key = name.normalize('NFC').toLowerCase()
		if (!tags.has(key)) tags.set(key, { name, color })
	}
	for (const tag of sheet.fileTags || []) add(tag.name, tag.color)
	if (!sheet.encrypted) {
		for (const name of sheet.tags || []) add(name)
	}
	return [...tags.values()]
}

export function sheetFilterTags(sheet) {
	return sheetOverviewTags(sheet).map(tag => tag.name)
}

// Work in local calendar days. Adding 86400 seconds skips or repeats an hour
// on the days when daylight saving time changes.
export function modifiedRange({ modified, from, to }, now = new Date()) {
	const year = now.getFullYear()
	const midnight = offset => new Date(year, now.getMonth(), now.getDate() + offset).getTime() / 1000
	const boundary = (iso, offset) => {
		const [y, m, d] = iso.split('-').map(Number)
		return new Date(y, m - 1, d + offset).getTime() / 1000
	}
	switch (modified) {
	case 'today': return [midnight(0), midnight(1)]
	case 'week': return [midnight(-6), midnight(1)]
	case 'month': return [midnight(-29), midnight(1)]
	case 'year': return [new Date(year, 0).getTime() / 1000, new Date(year + 1, 0).getTime() / 1000]
	case 'previous': return [new Date(year - 1, 0).getTime() / 1000, new Date(year, 0).getTime() / 1000]
	case 'custom': return [from ? boundary(from, 0) : -Infinity, to ? boundary(to, 1) : Infinity]
	default: return null
	}
}

export function hasSheetStatus(sheet, id) {
	switch (id) {
	case 'shared': return Boolean(sheet.shared || sheet.sharedByMe)
	case 'encrypted': return Boolean(sheet.encrypted)
	case 'locked': return Boolean(!sheet.encrypted && sheet.formLocked)
	default: return false
	}
}

export function filterOverviewSheets(sheets, filters, folder, now) {
	const { elements, colors, tags, folders, status } = filters
	const range = modifiedRange(filters, now)
	return sheets.filter(sheet => {
		if (range && !(sheet.mtime && sheet.mtime >= range[0] && sheet.mtime < range[1])) return false
		if (status.some(id => !hasSheetStatus(sheet, id))) return false
		if (folders.length && !folders.includes(folder(sheet))) return false
		if (colors.length && !colors.includes(sheet.color)) return false
		if (elements.length && (sheet.encrypted || !sheet.elements?.some(type => elements.includes(type)))) return false
		if (tags.length && !sheetFilterTags(sheet).some(name => tags.includes(name.toLowerCase()))) return false
		return true
	})
}
