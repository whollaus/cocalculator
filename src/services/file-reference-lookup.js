import { translate as t } from '@nextcloud/l10n'
import { defaultRootPath, getClient } from '@nextcloud/files/dav'
import { generateUrl } from '@nextcloud/router'
import { fileReferencePath } from './file-references.js'

const client = getClient()
const cache = new Map()
const pending = new Map()

function xmlEscape(value) {
	return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]))
}

function searchBody(fileId) {
	const href = xmlEscape(`${defaultRootPath || '/files'}/`)
	return `<?xml version="1.0" encoding="UTF-8"?>
<d:searchrequest xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">
	<d:basicsearch>
		<d:select><d:prop><d:displayname/><d:getcontenttype/></d:prop></d:select>
		<d:from><d:scope><d:href>${href}</d:href><d:depth>infinity</d:depth></d:scope></d:from>
		<d:where><d:eq><d:prop><oc:fileid/></d:prop><d:literal>${fileId}</d:literal></d:eq></d:where>
		<d:limit><d:nresults>1</d:nresults></d:limit>
	</d:basicsearch>
</d:searchrequest>`
}

function parseSearch(xml) {
	const doc = new DOMParser().parseFromString(String(xml || ''), 'application/xml')
	if (doc.getElementsByTagName('parsererror').length) return null
	const response = doc.getElementsByTagNameNS('DAV:', 'response')[0]
	if (!response) return { missing: true }
	const stats = [...response.getElementsByTagNameNS('DAV:', 'propstat')]
	const ok = stats.find(stat => /\s200(?:\s|$)/.test(stat.getElementsByTagNameNS('DAV:', 'status')[0]?.textContent || ''))
	if (!ok) return { missing: true }
	const name = ok.getElementsByTagNameNS('DAV:', 'displayname')[0]?.textContent?.trim() || ''
	const mime = (ok.getElementsByTagNameNS('DAV:', 'getcontenttype')[0]?.textContent || '').split(';')[0].trim()
	return { name, mime, missing: false }
}

async function requestFileInfo(fileId) {
	if (!fileReferencePath(fileId)) return { missing: true }
	try {
		const response = await client.customRequest('/', { method: 'SEARCH', data: searchBody(fileId), headers: { 'Content-Type': 'application/xml' } })
		const info = parseSearch(await response.text())
		if (!info) throw new Error(t('cocalculator', 'The file search returned an unreadable result.'))
		return info
	} catch (error) {
		if (error?.status === 404) return { missing: true }
		throw error
	}
}

export function cachedFileInfo(fileId) {
	return cache.get(String(fileId)) || null
}

export function loadFileInfo(fileId) {
	const id = String(fileId || '')
	if (cache.has(id)) return Promise.resolve(cache.get(id))
	if (!pending.has(id)) {
		pending.set(id, requestFileInfo(id).then(info => {
			cache.set(id, info)
			return info
		}).finally(() => pending.delete(id)))
	}
	return pending.get(id)
}

export function fileOpenUrl(fileId) {
	return fileReferencePath(fileId) ? generateUrl(`/f/${fileId}`) : ''
}

export function filePreviewUrl(fileId) {
	return fileReferencePath(fileId) ? `${generateUrl('/core/preview')}?fileId=${encodeURIComponent(fileId)}&x=1024&y=1024&a=1` : ''
}

export function openFileReference(fileId) {
	const url = fileOpenUrl(fileId)
	if (url) window.open(url, '_blank', 'noopener,noreferrer')
}
