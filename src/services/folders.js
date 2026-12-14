import { translate as t } from '@nextcloud/l10n'
export const APP_FOLDER = '/CoCalculator'
export const MAX_STORAGE_FOLDER_LENGTH = 180
export const NAVIGATION_SECTION_IDS = ['pinned', 'folders', 'sheets', 'tags']

function cleanStorageFolder(value) {
	if (typeof value !== 'string') return ''
	return value.trim().replace(/^\/+|\/+$/g, '')
}

export function isValidStorageFolder(value) {
	const cleaned = cleanStorageFolder(value)
	if (!cleaned || cleaned.includes('\\') || /[\x00-\x1F\x7F]/.test(cleaned)) return false
	if ([...cleaned].length > MAX_STORAGE_FOLDER_LENGTH) return false
	return cleaned.split('/').every(segment => Boolean(segment.trim()) && segment !== '.' && segment !== '..')
}

export function normalizeStorageFolder(value) {
	if (!isValidStorageFolder(value)) return APP_FOLDER
	return `/${cleanStorageFolder(value)}`
}

export function navigationSectionsKey(accountId) {
	return `cocalculator.navigation-sections.v1:${accountId || 'unknown'}`
}

export function normalizeCollapsedNavigationSections(value) {
	const normalized = {}
	if (!value || typeof value !== 'object') return normalized
	for (const id of NAVIGATION_SECTION_IDS) {
		if (value[id] === true) normalized[id] = true
	}
	return normalized
}

export function readCollapsedNavigationSections(storage, accountId) {
	try {
		const raw = storage?.getItem?.(navigationSectionsKey(accountId))
		if (!raw) return {}
		return normalizeCollapsedNavigationSections(JSON.parse(raw))
	} catch {
		return {}
	}
}

export function writeCollapsedNavigationSections(storage, accountId, value) {
	const normalized = normalizeCollapsedNavigationSections(value)
	try {
		const key = navigationSectionsKey(accountId)
		if (Object.keys(normalized).length) storage?.setItem?.(key, JSON.stringify(normalized))
		else storage?.removeItem?.(key)
	} catch {}
	return normalized
}

export function toggleCollapsedNavigationSection(current, sectionId) {
	const next = normalizeCollapsedNavigationSections(current)
	if (!NAVIGATION_SECTION_IDS.includes(sectionId)) return next
	if (next[sectionId]) delete next[sectionId]
	else next[sectionId] = true
	return next
}

export function splitNavigationRows(rows = []) {
	const folderRows = []
	const rootSheets = []
	for (const row of rows) {
		if (row.kind === 'sheet' && row.depth === 0) rootSheets.push(row)
		else folderRows.push(row)
	}
	return { folderRows, rootSheets }
}
export const parentPath = path => String(path || '').slice(0, String(path || '').lastIndexOf('/'))
export const inAppFolder = (path, appFolder = APP_FOLDER) => {
	const root = normalizeStorageFolder(appFolder)
	return path === root || String(path || '').startsWith(`${root}/`)
}
export const folderLabel = (path, appFolder = APP_FOLDER) => {
	const root = normalizeStorageFolder(appFolder)
	const text = String(path || '')
	if (text === root) return t('cocalculator', 'Sheets (root folder)')
	return text.startsWith(`${root}/`) ? text.slice(root.length + 1) : text.replace(/^\/+/, '')
}

export function folderForSheet(sheet, folders) {
	return folders.find(folder => folder.path === parentPath(sheet?.path))?.folderId || ''
}

// Flattening keeps arbitrary nesting compatible with Nextcloud's navigation items.
export function navigationRows(folders, sheets, opened = [], pinned = [], appFolder = APP_FOLDER) {
	const rows = []
	const root = normalizeStorageFolder(appFolder)
	const pinnedIds = new Set(pinned)
	const ordered = [...sheets.filter(sheet => pinnedIds.has(sheet.fileId)), ...sheets.filter(sheet => !pinnedIds.has(sheet.fileId))]
	const append = (path, depth) => {
		const children = folders.filter(folder => parentPath(folder.path) === path)
			.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
		for (const folder of children) {
			rows.push({ kind: 'folder', key: `folder:${folder.folderId}`, folder, depth })
			if (opened.includes(folder.folderId)) append(folder.path, depth + 1)
		}
		for (const sheet of ordered.filter(sheet => parentPath(sheet.path) === path)) rows.push({ kind: 'sheet', key: `sheet:${sheet.fileId}`, sheet, depth })
	}
	append(root, 0)
	return { rows }
}

export function navigationSectionMarkers(navigation, pinnedCount = 0, tagCount = 0) {
	const rows = navigation?.rows || []
	const hasFolders = rows.some(row => row.kind === 'folder')
	const firstRootSheet = rows.find(row => row.kind === 'sheet' && row.depth === 0)?.key ?? null
	const hasOtherSections = pinnedCount > 0 || hasFolders || tagCount > 0
	return {
		hasFolders,
		firstRootSheetSeparatorKey: hasFolders ? firstRootSheet : null,
		firstRootSheetHeadingKey: hasOtherSections ? firstRootSheet : null,
	}
}

export function buildNavigationTagGroups(sheets = [], sortBy = 'date') {
	const groups = new Map()
	const addEntry = (sheet, rawName, color = null, preferDetails = false) => {
		const name = String(rawName || '').trim()
		if (!name) return
		const key = name.normalize('NFC').toLocaleLowerCase('de')
		let entry = groups.get(key)
		if (!entry) {
			entry = { key, name, color: color || null, hasFileTag: preferDetails, byId: new Map() }
			groups.set(key, entry)
		} else if (preferDetails && !entry.hasFileTag) {
			entry.name = name
			entry.color = color || null
			entry.hasFileTag = true
		} else if (preferDetails && !entry.color && color) {
			entry.color = color
		}
		if (!entry.byId.has(sheet.fileId)) entry.byId.set(sheet.fileId, sheet)
	}

	for (const sheet of sheets) {
		if (!sheet?.fileId) continue
		for (const fileTag of sheet.fileTags || []) addEntry(sheet, fileTag?.name, fileTag?.color || null, true)
		for (const inlineTag of sheet.tags || []) addEntry(sheet, inlineTag, null, false)
	}

	return [...groups.values()]
		.map(entry => ({
			key: entry.key,
			name: entry.name,
			color: entry.color,
			sheets: [...entry.byId.values()].sort((left, right) => {
				if (sortBy === 'name') {
					return String(left.title || '').localeCompare(String(right.title || ''), 'de', { numeric: true })
						|| String(left.path || '').localeCompare(String(right.path || ''), 'de', { numeric: true })
						|| String(left.fileId || '').localeCompare(String(right.fileId || ''), 'de', { numeric: true })
				}
				return (Number(right.mtime) || 0) - (Number(left.mtime) || 0)
					|| String(left.fileId || '').localeCompare(String(right.fileId || ''), 'de', { numeric: true })
			}),
		}))
		.sort((left, right) => left.name.localeCompare(right.name, 'de', { numeric: true }))
}

export function folderAncestors(path, folders) {
	return folders.filter(folder => path === folder.path || String(path).startsWith(`${folder.path}/`)).map(folder => folder.folderId)
}

export function canTargetFolder(source, target, appFolder = APP_FOLDER) {
	return Boolean(target?.creatable && inAppFolder(target.path, appFolder) && source?.storageKey === target.storageKey
		&& target.path !== source.path && !target.path.startsWith(`${source.path}/`))
}
