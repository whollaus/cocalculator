import { translate as t } from '@nextcloud/l10n'
// A sheet stores a file reference, never the file bytes. The stable identity is
// the Nextcloud file id. Paths, previews and permissions are resolved at view time.

const FILE_ID = /^[1-9]\d{0,14}$/
const RESERVED_PREFIX = new Set(['apps', 'core', 'remote.php', 'public.php', 'index.php', 'ocs', 'cron.php', 'status.php', 'f', 'login', 's'])
const IMAGE_EXTENSION = /\.(?:jpe?g|png|gif|webp|avif|heic|heif|bmp|tiff?)$/i
const PREVIEWABLE_MIME = /^image\/(?:jpeg|pjpeg|png|gif|webp|avif|heic|heif|bmp|tiff)$/i

export function fileReferencePath(fileId) {
	const id = String(fileId || '')
	return FILE_ID.test(id) ? `/index.php/f/${id}` : ''
}

function webrootPrefix(prefix) {
	return prefix.split('/').filter(Boolean).every(part => !RESERVED_PREFIX.has(part))
}

function idFromPathname(pathname) {
	const path = pathname.replace(/\/+$/, '')
	const indexed = /^(.*)\/index\.php\/f\/([1-9]\d{0,14})$/.exec(path)
	if (indexed && webrootPrefix(indexed[1])) return indexed[2]
	const plain = /^(.*)\/f\/([1-9]\d{0,14})$/.exec(path)
	if (plain && webrootPrefix(plain[1])) return plain[2]
	const direct = /^(.*)\/apps\/files\/files\/([1-9]\d{0,14})$/.exec(path)
	if (direct && webrootPrefix(direct[1].replace(/\/index\.php$/, ''))) return direct[2]
	return ''
}

function idFromFilesQuery(url) {
	const path = url.pathname.replace(/\/+$/, '')
	const filesApp = /^(.*)\/apps\/files$/.exec(path)
	if (!filesApp || !webrootPrefix(filesApp[1].replace(/\/index\.php$/, ''))) return ''
	const id = url.searchParams.get('fileid') || url.searchParams.get('openfile') || ''
	if (!FILE_ID.test(id)) return ''
	for (const key of url.searchParams.keys()) if (!['fileid', 'openfile', 'dir'].includes(key)) return ''
	return id
}

// Accept this instance's internal file link and the canonical stored path.
// Reject every other scheme, host, query and path. Backslashes and a second
// leading slash change the host during URL parsing, so they never qualify.
export function fileIdFromText(value, origin = '') {
	const raw = String(value ?? '').trim()
	if (!raw || /[\u0000-\u001f\s<>"'\\]/.test(raw) || raw.includes('#')) return ''
	if (raw.startsWith('//') || (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw))) return ''
	const base = origin || 'https://files.invalid'
	let url
	let baseUrl
	try {
		baseUrl = new URL(base)
		url = new URL(raw, base)
	} catch { return '' }
	if (/^https?:/i.test(raw)) {
		if (!origin || url.origin !== baseUrl.origin) return ''
	} else if (!raw.startsWith('/') || url.origin !== baseUrl.origin) return ''
	if (url.username || url.password) return ''
	const fromPath = idFromPathname(url.pathname)
	if (fromPath) return url.search || raw.includes('?') ? '' : fromPath
	return idFromFilesQuery(url)
}

export function isImageFileName(name) {
	return IMAGE_EXTENSION.test(String(name || '').trim())
}

export function isPreviewableImageMime(mime) {
	return PREVIEWABLE_MIME.test(String(mime || '').split(';')[0].trim())
}

export function fileReferenceLabel(label) {
	return String(label || '').replace(/[\[\]\r\n\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180) || 'Datei'
}

export function fileReferenceLine(label, fileId) {
	const path = fileReferencePath(fileId)
	if (!path) throw new Error(t('cocalculator', 'Invalid file'))
	return `[${fileReferenceLabel(label)}](${path})`
}

export function fileReferenceLines(files) {
	return files.map(file => fileReferenceLine(file.label, file.id)).join('\n')
}

// A file row is one chip or preview. Typing continues on the following row.
export function fileReferenceCaret(lines, { from, to, docLength, lineFrom, lineTo }) {
	const wholeLine = from === lineFrom && to === lineTo
	const atEnd = to === docLength
	const insert = wholeLine && atEnd ? `${lines}\n` : lines
	const anchor = wholeLine ? from + insert.length + (atEnd ? 0 : 1) : from + lines.length
	return { insert, anchor }
}

// A whole row can render as a chip or preview. Text around a link stays text.
export function soleFileReference(text, origin = '') {
	const source = String(text ?? '').trim()
	if (!source) return null
	const markdown = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(source)
	if (markdown) {
		const id = fileIdFromText(markdown[2], origin)
		if (!id) return null
		return { id, label: markdown[1], image: isImageFileName(markdown[1]), unnamed: false }
	}
	const id = fileIdFromText(source, origin)
	if (!id) return null
	return { id, label: 'Datei', image: false, unnamed: true }
}

// Selected text becomes the visible label. An empty selection is named later.
export function fileReferencePaste(selectedText, pastedText, origin = '') {
	const id = fileIdFromText(String(pastedText || '').trim(), origin)
	if (!id) return null
	const selected = String(selectedText || '')
	if (selected.includes('\n') || /^\[[^\]]+\]\([^)\s]+\)$/.test(selected.trim())) return null
	return { id, label: selected.trim() }
}
