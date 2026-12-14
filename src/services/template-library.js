import { translate as t } from '@nextcloud/l10n'
import { defaultRootPath, getClient } from '@nextcloud/files/dav'
import { readBoundedText } from './bounded-response.js'
import { defaultTemplates, MAX_TEMPLATE_BYTES, parseTemplates, serializeTemplates, updatedDefaultTemplates } from './calculation-templates.js'
import { APP_FOLDER, normalizeStorageFolder } from './folders.js'
import { ensureDirectoryChain } from './files.js'

export const TEMPLATE_FILENAME = 'Vorlagen.cocalc-templates.json'
export const TEMPLATE_PATH = `${APP_FOLDER}/${TEMPLATE_FILENAME}`
export const templatePathForFolder = (appFolder = APP_FOLDER) => `${normalizeStorageFolder(appFolder)}/${TEMPLATE_FILENAME}`
const client = getClient()
const davTemplatePath = appFolder => `${defaultRootPath}${templatePathForFolder(appFolder)}`
const cleanEtag = value => String(value || '').replace(/^W\//, '').replace(/^"|"$/g, '')

export async function readTemplateLibrary(appFolder = APP_FOLDER) {
	const path = davTemplatePath(appFolder)
	try {
		const stat = await client.stat(path)
		if (Number(stat.size || 0) > MAX_TEMPLATE_BYTES) throw new Error(t('cocalculator', 'The template library is too large (maximum 1 MB).'))
		const read = await client.customRequest(path, { method: 'GET' })
		const content = await readBoundedText(read, MAX_TEMPLATE_BYTES)
		const etag = cleanEtag(read.headers.get('ETag'))
		if (!etag) throw new Error(t('cocalculator', 'Nextcloud did not confirm the template revision.'))
		return { templates: updatedDefaultTemplates(parseTemplates(content)), etag }
	} catch (error) {
		// Only absence seeds defaults. Permission, network and format failures must
		// never silently turn a user's library into the supplied examples.
		if (Number(error.status) === 404) return { templates: defaultTemplates(), etag: null }
		throw error
	}
}

export async function writeTemplateLibrary(templates, etag, settings = null, appFolder = APP_FOLDER) {
	const root = normalizeStorageFolder(appFolder)
	const path = davTemplatePath(root)
	const source = serializeTemplates(templates, settings)
	if (etag !== null && !cleanEtag(etag)) throw new Error(t('cocalculator', 'Reload the templates before saving.'))
	if (etag === null && !await client.exists(`${defaultRootPath}${root}`)) {
		await ensureDirectoryChain(root)
	}
	const response = await client.customRequest(path, { method: 'PUT', data: source,
		headers: { 'Content-Type': 'application/json; charset=utf-8', ...(etag === null ? { 'If-None-Match': '*' } : { 'If-Match': `"${cleanEtag(etag)}"` }) } })
	let nextEtag = cleanEtag(response.headers.get('ETag'))
	if (!nextEtag) {
		const read = await client.customRequest(path, { method: 'GET' })
		const content = await readBoundedText(read, MAX_TEMPLATE_BYTES)
		nextEtag = cleanEtag(read.headers.get('ETag'))
		if (content !== source || !nextEtag) throw new Error(t('cocalculator', 'The saved template revision could not be confirmed. Reload the templates.'))
	}
	return { templates: parseTemplates(source), etag: nextEtag }
}
