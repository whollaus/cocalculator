import axios from '@nextcloud/axios'
import { generateOcsUrl, generateUrl } from '@nextcloud/router'

const url = path => generateUrl(`/apps/cocalculator${path}`)

export async function currencyCacheStatus() { return (await axios.get(url('/api/currencies'))).data }
let currencyRequest, currencyRequestForced = false
export async function loadCurrencyCache(force = false) {
	// Several conversions share one pending request, including with a cold cache.
	if (force && currencyRequest && !currencyRequestForced) { try { await currencyRequest } catch {} }
	if (!currencyRequest) {
		currencyRequestForced = force
		currencyRequest = axios.post(url('/api/currencies'), { force }).then(response => response.data).finally(() => { currencyRequest = null; currencyRequestForced = false })
	}
	return currencyRequest
}

export async function listSheets(params = {}, signal) {
	const response = await axios.get(url('/api/sheets'), { params, signal, timeout: 30000 })
	return response.data
}

export async function loadSheetAppearances(fileIds, signal) {
	return (await axios.get(url('/api/sheets'), { params: { fileIds: fileIds.join(',') }, signal, timeout: 30000 })).data.sheets
}

export async function getSheetMetadata(fileId, { details = true, signal } = {}) {
	const response = await axios.get(url(`/api/sheets/${encodeURIComponent(fileId)}`), { params: { details }, signal, timeout: 30000 })
	return response.data
}

export async function getSettings() {
	const response = await axios.get(url('/api/settings'))
	return response.data
}

export async function saveSettings(settings) {
	const response = await axios.post(url('/api/settings'), settings)
	return response.data
}

export async function setSheetPinned(fileId, pinned) {
	const response = await axios.post(url('/api/settings/pins'), { fileId, pinned })
	return response.data
}

export async function listFolders() {
	return (await axios.get(url('/api/folders'))).data
}
export async function getFolder(folderId = '') {
	if (!folderId) return (await listFolders()).root
	return (await axios.get(url(`/api/folders/${encodeURIComponent(folderId)}`))).data
}
export async function createFolder(name, parentId = '') {
	return (await axios.post(url('/api/folders'), { name, parentId })).data
}

export async function getSheetTags(fileId) {
	return (await axios.get(url(`/api/sheets/${encodeURIComponent(fileId)}/tags`))).data
}

export async function assignSheetTag(fileId, payload) {
	const endpoint = url(`/api/sheets/${encodeURIComponent(fileId)}/tags`)
	return changeTag(() => axios.post(endpoint, payload))
}

export async function unassignSheetTag(fileId, tagId) {
	const endpoint = url(`/api/sheets/${encodeURIComponent(fileId)}/tags/${encodeURIComponent(tagId)}`)
	return changeTag(() => axios.delete(endpoint))
}

async function changeTag(request) {
	try {
		return (await request()).data
	} catch (error) {
		if (error.response?.status !== 423) throw error
		// Native tag assignments are idempotent. Retry in a fresh request after
		// the failed database transaction has released its lock.
		await new Promise(resolve => setTimeout(resolve, 500))
		return (await request()).data
	}
}

export async function getFileReminder(fileId, signal) {
	const endpoint = generateOcsUrl('/apps/files_reminders/api/v1/{fileId}', { fileId: String(fileId) })
	const response = await axios.get(endpoint, { signal })
	return response.data?.ocs?.data?.dueDate || null
}

export async function setFileReminder(fileId, dueDateIso) {
	const endpoint = generateOcsUrl('/apps/files_reminders/api/v1/{fileId}', { fileId: String(fileId) })
	const response = await axios.put(endpoint, { dueDate: dueDateIso })
	return response.data?.ocs?.data || null
}

export async function clearFileReminder(fileId) {
	const endpoint = generateOcsUrl('/apps/files_reminders/api/v1/{fileId}', { fileId: String(fileId) })
	await axios.delete(endpoint, { validateStatus: status => status === 200 || status === 404 })
}
