import { getSidebar } from '@nextcloud/files'
import { subscribe, unsubscribe } from '@nextcloud/event-bus'
import { generateUrl } from '@nextcloud/router'

const validFileId = value => /^[1-9]\d{0,19}$/.test(String(value || ''))

function parentDirectory(path = '') {
	const normalized = String(path || '')
	const slash = normalized.lastIndexOf('/')
	return slash > 0 ? normalized.slice(0, slash) : '/'
}

export function mountFilesSidebarIn(container) {
	if (!(container instanceof HTMLElement) || typeof window === 'undefined') return false
	if (typeof window.OCA?.Files?._mountSidebar !== 'function') return false
	try {
		window.OCA.Files._mountSidebar(container)
		return true
	} catch {
		return false
	}
}

export function isFilesSidebarAvailable() {
	if (typeof window === 'undefined' || typeof window.OCA?.Files?._sidebar !== 'function') return false
	try {
		return Boolean(getSidebar()?.available)
	} catch {
		return false
	}
}

export function openFilesSidebarNode(node, tab = undefined, container = null) {
	if (!node) return false
	if (container) mountFilesSidebarIn(container)
	try {
		const sidebar = getSidebar()
		if (!sidebar?.available) return false
		sidebar.open(node, tab)
		return true
	} catch {
		return false
	}
}

export function filesFolderUrl(fileId, path = '') {
	if (!validFileId(fileId)) return ''
	const directory = parentDirectory(path)
	return `${generateUrl(`/apps/files/files/${encodeURIComponent(String(fileId))}`)}?dir=${encodeURIComponent(directory)}&openfile=false&opendetails=false`
}

export function filesDetailsUrl(fileId, path = '') {
	if (!validFileId(fileId)) return ''
	const directory = parentDirectory(path)
	return `${generateUrl(`/apps/files/files/${encodeURIComponent(String(fileId))}`)}?dir=${encodeURIComponent(directory)}&openfile=false&opendetails=true`
}

export function subscribeFilesSidebarEvents({ onClosed, onNodeUpdated } = {}) {
	const closedHandler = () => {
		if (typeof onClosed === 'function') onClosed()
	}
	const updatedHandler = node => {
		if (typeof onNodeUpdated === 'function') onNodeUpdated(node)
	}
	subscribe('files:sidebar:closed', closedHandler)
	subscribe('files:node:updated', updatedHandler)
	return () => {
		unsubscribe('files:sidebar:closed', closedHandler)
		unsubscribe('files:node:updated', updatedHandler)
	}
}
