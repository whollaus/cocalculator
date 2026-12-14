import { translate as t } from '@nextcloud/l10n'
import { getRequestToken } from '@nextcloud/auth'
import { defaultRemoteURL, defaultRootPath, getClient, getDefaultPropfind, resultToNode } from '@nextcloud/files/dav'
import { safeFilename, serializeDocument, sheetTitle } from '../document.js'
import { decryptDocument, MAX_STORED_BYTES, parseStoredDocument, serializeStoredDocument } from './encryption.js'
import { APP_FOLDER, canTargetFolder, inAppFolder, normalizeStorageFolder } from './folders.js'
import { contentFingerprint } from './revisions.js'
import { readBoundedText } from './bounded-response.js'

const client = getClient()
const defaultFolder = APP_FOLDER
const davPath = path => `${defaultRootPath}${path.startsWith('/') ? path : `/${path}`}`
const cleanEtag = value => String(value || '').replace(/^W\//, '').replace(/^"|"$/g, '')
const quotedEtag = value => `"${cleanEtag(value)}"`
const sourceSize = source => new TextEncoder().encode(source).byteLength
const stableFileId = value => /^\d{1,20}$/.test(String(value || '')) ? String(value) : ''

function conflict(message) {
	const error = new Error(message)
	error.status = 412
	return error
}

async function fileIdFor(path, fallback = '') {
	try { return (await statDocument(path)).fileId || stableFileId(fallback) } catch { return stableFileId(fallback) }
}

async function readStoredSource(path, { signal } = {}) {
	// The WebDAV client drops the Fetch cache option. For revision reads
	// even a recently cached 200 can precede a write from another tab.
	const resource = davPath(path).split('/').map(encodeURIComponent).join('/')
	try {
		const response = await fetch(defaultRemoteURL.replace(/\/$/, '') + resource, {
			method: 'GET', cache: 'no-store', credentials: 'same-origin', signal,
			headers: { requesttoken: getRequestToken() || '', 'X-Requested-With': 'XMLHttpRequest' },
		})
		if (!response.ok) throw Object.assign(new Error(t('cocalculator', 'Could not read the file from Nextcloud (HTTP {status}).', { status: response.status })), { status: response.status })
		return { source: await readBoundedText(response, MAX_STORED_BYTES), etag: cleanEtag(response.headers.get('ETag')) }
	} catch (error) {
		if (signal?.aborted || !(error instanceof TypeError)) throw error
		throw new Error(t('cocalculator', 'Could not read the file from Nextcloud. Check your connection and try again.'), { cause: error })
	}
}

async function confirmedMetadata(path, source, response, fallbackFileId = '') {
	let etag = cleanEtag(response.headers.get('ETag'))
	// OC-FileId is a DAV identifier suffixed with the instance id, not the numeric Files id.
	let fileId = stableFileId(fallbackFileId)
	if (!etag) {
		const read = await readStoredSource(path)
		if (read.source !== source) throw conflict(t('cocalculator', 'The server file changed immediately after saving.'))
		etag = read.etag
		if (!etag) throw new Error(t('cocalculator', 'Nextcloud did not confirm the saved file revision with an ETag.'))
	}
	if (!fileId) fileId = await fileIdFor(path)
	return { fileId, path, name: path.split('/').at(-1), etag, size: sourceSize(source) }
}

async function putDocument(path, source, headers, fallbackFileId = '') {
	const contentHash = await contentFingerprint(source)
	const response = await client.customRequest(davPath(path), {
		method: 'PUT',
		data: source,
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'X-CoCalculator-Bytes': String(sourceSize(source)),
			...(contentHash ? { 'X-CoCalculator-SHA256': contentHash } : {}),
			...headers,
		},
	})
	try {
		return { ...await confirmedMetadata(path, source, response, fallbackFileId), contentHash }
	} catch (error) {
		error.pendingMeta = {
			fileId: stableFileId(fallbackFileId),
			path,
			name: path.split('/').at(-1),
			etag: '',
			size: sourceSize(source),
		}
		throw error
	}
}

export async function loadSidebarNode(path) {
	const { data: stat } = await client.stat(davPath(path), { data: getDefaultPropfind(), details: true })
	return resultToNode(stat)
}

export async function listFolderReminders(folder, signal) {
	const { data } = await client.getDirectoryContents(davPath(folder), {
		details: true, signal,
		data: `<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns">
			<d:prop><oc:fileid/><nc:reminder-due-date/></d:prop>
		</d:propfind>`,
	})
	return data
}

export async function readRawDocument(path, { signal } = {}) {
	return readStoredSource(path, { signal })
}

export async function statDocument(path) {
	// Custom DAV properties (including Nextcloud's file id) require details.
	const { data: stat } = await client.stat(davPath(path), { data: getDefaultPropfind(), details: true })
	const etag = cleanEtag(stat.etag)
	if (!etag) throw new Error(t('cocalculator', 'Nextcloud has not returned an ETag for the file yet.'))
	return {
		fileId: stableFileId(stat.props?.fileid),
		path,
		name: path.split('/').at(-1),
		etag,
		size: Number(stat.props?.size || stat.size || 0),
	}
}

export async function readDocument(meta, { signal } = {}) {
	if (Number(meta.size || 0) > MAX_STORED_BYTES) {
		throw new Error(t('cocalculator', 'The file is too large to open.'))
	}
	const response = await readStoredSource(meta.path, { signal })
	const etag = response.etag
	if (!etag) throw new Error(t('cocalculator', 'Nextcloud returned no ETag for the downloaded file. Try again.'))
	return {
		...parseStoredDocument(response.source, meta.path.split('/').at(-1)),
		etag,
		contentHash: await contentFingerprint(response.source),
	}
}

export async function writeExisting(meta, document, context = null, { removeEncryption = false } = {}) {
	if (meta.encrypted && !context && !removeEncryption) throw new Error(t('cocalculator', 'An encrypted sheet cannot be saved without its key.'))
	const source = await serializeStoredDocument(document, context)
	return { ...await putDocument(meta.path, source, { 'If-Match': quotedEtag(meta.etag) }, meta.fileId), encrypted: Boolean(context) }
}

export async function verifyDocument(meta, document, context = null) {
	const source = serializeDocument(document)
	const read = await readStoredSource(meta.path)
	const stored = parseStoredDocument(read.source, meta.path.split('/').at(-1))
	if (stored.encrypted !== Boolean(context)) throw conflict(t('cocalculator', 'The encryption of the server file changed.'))
	const actual = stored.encrypted ? await decryptDocument(stored.envelope, context) : stored.document
	if (serializeDocument(actual) !== source) throw conflict(t('cocalculator', 'The file contains a different revision than the local draft.'))
	const etag = read.etag
	if (!etag) throw new Error(t('cocalculator', 'Nextcloud has not returned an ETag for the file yet.'))
	return {
		...meta,
		fileId: stableFileId(meta.fileId) || await fileIdFor(meta.path),
		name: meta.name || meta.path.split('/').at(-1),
		etag,
		size: sourceSize(read.source),
		encrypted: stored.encrypted,
		contentHash: await contentFingerprint(read.source),
	}
}

export async function ensureDirectoryChain(targetFolder) {
	const segments = normalizeStorageFolder(targetFolder).split('/').filter(Boolean)
	let current = ''
	for (let index = 0; index < segments.length; index++) {
		current += `/${segments[index]}`
		const folderPath = davPath(current)
		if (index < segments.length - 1 && await client.exists(folderPath)) continue
		try {
			await client.createDirectory(folderPath)
		} catch (error) {
			// A second tab can create the directory between exists() and MKCOL.
			if (![405, 409].includes(Number(error?.status || error?.response?.status))) throw error
		}
	}
}

export async function writeNew(document, existingPaths = [], context = null, destination = defaultFolder, appFolder = defaultFolder) {
	const root = normalizeStorageFolder(appFolder)
	if (!inAppFolder(destination, root) || destination.split('/').some(part => part === '.' || part === '..') || destination.includes('\\') || destination.endsWith('/')) throw new Error(t('cocalculator', 'Invalid destination folder.'))
	const source = await serializeStoredDocument(document, context)
	const folderPath = davPath(destination)
	if (!await client.exists(folderPath)) {
		if (destination !== root) throw new Error(t('cocalculator', 'The destination folder is no longer available. Your edits are kept as a draft.'))
		await ensureDirectoryChain(root)
	}
	const used = new Set(existingPaths.map(path => path.toLocaleLowerCase('de')))
	const initial = safeFilename(sheetTitle(document))
	const stem = initial.slice(0, -7)
	for (let index = 1; index <= 100; index++) {
		const filename = index === 1 ? initial : `${stem} ${index}.cocalc`
		const path = `${destination}/${filename}`
		if (used.has(path.toLocaleLowerCase('de'))) continue
		try {
			return { ...await putDocument(path, source, { 'If-None-Match': '*' }), encrypted: Boolean(context) }
		} catch (error) {
			if (error.pendingMeta || ![409, 412].includes(Number(error?.status))) throw error
		}
	}
	throw new Error(t('cocalculator', 'No unused filename could be found for the new sheet.'))
}

export async function writeIfMissing(path, document, { mtime = null, appFolder = defaultFolder } = {}) {
	const root = normalizeStorageFolder(appFolder)
	if (typeof path !== 'string' || !inAppFolder(path, root) || path === root
		|| path.split('/').some(part => part === '.' || part === '..') || path.includes('\\') || path.endsWith('/')) {
		throw new Error(t('cocalculator', 'Invalid destination path.'))
	}
	const destination = path.slice(0, path.lastIndexOf('/'))
	if (!await client.exists(davPath(destination))) {
		if (destination !== root) throw new Error(t('cocalculator', 'The destination folder is no longer available.'))
		await ensureDirectoryChain(root)
	}
	const source = await serializeStoredDocument(document, null)
	const headers = { 'If-None-Match': '*' }
	if (Number.isInteger(mtime) && mtime > 0) headers['X-OC-Mtime'] = String(mtime)
	try {
		return { status: 'created', meta: { ...await putDocument(path, source, headers), encrypted: false } }
	} catch (error) {
		if (!error?.pendingMeta && isConflict(error)) return { status: 'exists', path }
		throw error
	}
}

export async function moveEntry(source, target, name = source.name, appFolder = defaultFolder) {
	if (!canTargetFolder(source, target, appFolder) || !source.movable) throw new Error(t('cocalculator', 'This item cannot be moved to the selected folder. Both folders must be on the same Nextcloud storage.'))
	if (!name || name === '.' || name === '..' || /[\x00-\x1f\x7f/\\]/.test(name) || name.length > 200) throw new Error(t('cocalculator', 'Enter a valid name.'))
	const path = `${target.path}/${name}`
	if (path === source.path) return source
	if (source.folderId) {
		const checked = await statDocument(source.path)
		if (checked.fileId !== source.folderId || checked.etag !== source.etag) throw conflict(t('cocalculator', 'The folder changed. Select it again.'))
	}
	// Overwrite: F is authoritative even if another client creates the destination.
	// Sabre checks concrete If-Match tags only for IFile, never ICollection.
	// Folder identity/revision is verified above; the MOVE still requires existence.
	await client.moveFile(davPath(source.path), davPath(path), { overwrite: false, headers: { 'If-Match': source.folderId ? '*' : quotedEtag(source.etag) } })
	return { ...source, path, name }
}

export async function deleteDocument(meta) {
	await client.deleteFile(davPath(meta.path), { headers: { 'If-Match': quotedEtag(meta.etag) } })
}

export async function renameDocument(meta, title, existingPaths = [], target = null, appFolder = defaultFolder) {
	const slash = meta.path.lastIndexOf('/')
	const currentDirectory = slash > 0 ? meta.path.slice(0, slash) : ''
	if (target && target.path !== currentDirectory && (!meta.movable || !canTargetFolder(meta, target, appFolder))) {
		throw new Error(t('cocalculator', 'This sheet cannot be moved to the selected folder. Both folders must be on the same Nextcloud storage.'))
	}
	const directory = target?.path ?? currentDirectory
	const initial = safeFilename(title)
	if (`${directory}/${initial}` === meta.path) {
		return meta
	}
	const stem = initial.slice(0, -7)
	const currentPath = meta.path.toLocaleLowerCase('de')
	const used = new Set(existingPaths.map(path => path.toLocaleLowerCase('de')).filter(path => path !== currentPath))
	for (let index = 1; index <= 100; index++) {
		const filename = index === 1 ? initial : `${stem} ${index}.cocalc`
		const path = `${directory}/${filename}`
		if (used.has(path.toLocaleLowerCase('de'))) continue
		if (path === meta.path) return meta
		try {
			await client.moveFile(davPath(meta.path), davPath(path), {
				overwrite: false,
				headers: { 'If-Match': quotedEtag(meta.etag) },
			})
			return { ...meta, path, name: filename }
		} catch (error) {
			if (![409, 412].includes(Number(error?.status || error?.response?.status))) throw error
			if (Number(error?.status || error?.response?.status) === 412) throw error
		}
	}
	throw new Error(t('cocalculator', 'No unused filename could be found for the renamed sheet.'))
}

export function isConflict(error) {
	return [409, 412].includes(Number(error?.status || error?.response?.status))
}
