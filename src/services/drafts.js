import { translate as t } from '@nextcloud/l10n'
import { parseDocument, serializeDocument, sheetTitle, validateDocument } from '../document.js'
import { decryptDocument, decryptDraftPath, encryptDocument, encryptDraftPath, isEncryptedDocument, MAX_STORED_BYTES, validateEnvelope } from './encryption.js'

import { contentFingerprint } from './revisions.js'

const DRAFT_SCHEMA = 2

export function createDraftSessionId() {
	// A duplicated browser tab can inherit sessionStorage, so each page load needs its own writer id.
	return globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function draftKey(accountId, identity, sessionId = 'legacy') {
	return `cocalculator.draft.v2:${accountId || 'unknown'}:${identity}:${sessionId}`
}

export function legacyDraftKey(accountId, identity) {
	return `cocalculator.draft.v1:${accountId || 'unknown'}:${identity}`
}

export function draftIndexKey(accountId) {
	return `cocalculator.draft-index.v2:${accountId || 'unknown'}`
}

export function newDraftIndexKey(accountId) {
	return `cocalculator.draft.latest-new.v1:${accountId || 'unknown'}`
}

export async function prepareEncryptedDraft(document, metadata, context) {
	const envelope = await encryptDocument(document, context)
	const destination = !metadata.fileId && (metadata.pendingPath || metadata.path)
	const sealedPath = destination ? await encryptDraftPath(destination, envelope, context) : undefined
	return { document: envelope, metadata: { ...metadata, path: null, pendingPath: null, sealedPath } }
}

export function encodeDraft(document, {
	sessionId = 'legacy',
	identity = `new:${document.id}`,
	baseEtag = null,
	baseContentHash = null,
	baseDocument = null,
	fileId = null,
	path = null,
	pendingPath = null,
	sealedPath,
	unverifiedDestination = false,
	creationFolderId = '',
	revision = 0,
	updatedAt = new Date().toISOString(),
} = {}, trustedSnapshot = false) {
	const encrypted = isEncryptedDocument(document)
	const record = {
		schema: DRAFT_SCHEMA,
		document: encrypted ? validateEnvelope(document) : trustedSnapshot ? document : validateDocument(document),
		sessionId,
		identity,
		baseEtag,
		baseContentHash: /^[a-f0-9]{64}$/.test(baseContentHash || '') ? baseContentHash : null,
		fileId,
		path: encrypted ? undefined : path,
		pendingPath: encrypted ? undefined : pendingPath,
		sealedPath: encrypted && !fileId && sealedPath ? { iv: sealedPath.iv, data: sealedPath.data } : undefined,
		unverifiedDestination: encrypted && !fileId && !sealedPath && (unverifiedDestination || path || pendingPath) ? true : undefined,
		creationFolderId,
		revision,
		updatedAt,
	}
	if (baseDocument && fileId && baseEtag && record.baseContentHash && !isEncryptedDocument(document) && baseDocument.id === document.id) {
		const withBase = JSON.stringify({ ...record, baseDocument })
		if (withBase.length <= MAX_STORED_BYTES && new TextEncoder().encode(withBase).length <= MAX_STORED_BYTES) return withBase
	}
	return JSON.stringify(record)
}

export function decodeDraft(source, serverEtag = '') {
	return decodeDraftRecord(JSON.parse(source), source, serverEtag)
}

function decodeDraftRecord(stored, source, serverEtag) {
	const legacy = stored?.schema !== DRAFT_SCHEMA
	const envelope = isEncryptedDocument(stored?.document) ? validateEnvelope(stored.document) : null
	const document = envelope ? null : stored?.document ? validateDocument(stored.document) : parseDocument(source)
	const baseEtag = stored?.baseEtag || null
	let baseDocument = null
	if (!envelope && document && stored?.baseDocument?.id === document.id) {
		// A damaged optional merge base must never hide the edited draft.
		try { baseDocument = validateDocument(stored.baseDocument) } catch { /* use manual recovery */ }
	}
	const stale = Boolean(serverEtag && (legacy || !baseEtag || serverEtag !== baseEtag))
	return {
		document,
		envelope,
		encrypted: Boolean(envelope),
		title: envelope ? t('cocalculator', 'Encrypted sheet') : sheetTitle(document),
		stale,
		legacy,
		baseEtag,
		baseDocument,
		baseContentHash: /^[a-f0-9]{64}$/.test(stored?.baseContentHash || '') ? stored.baseContentHash : null,
		sessionId: stored?.sessionId || 'legacy',
		identity: stored?.identity || (stored?.fileId ? `file:${stored.fileId}` : `new:${document?.id || 'encrypted'}`),
		fileId: stored?.fileId ? String(stored.fileId) : null,
		path: stored?.path || null,
		pendingPath: stored?.pendingPath || null,
		sealedPath: envelope ? stored.sealedPath : undefined,
		unverifiedDestination: Boolean(envelope && stored.unverifiedDestination),
		creationFolderId: /^[1-9]\d{0,19}$/.test(String(stored?.creationFolderId || '')) ? String(stored.creationFolderId) : '',
		revision: Number(stored?.revision || 0),
		updatedAt: stored?.updatedAt || document?.updatedAt || '',
	}
}

export function recoveryRequiresManualCopy(draft, serverMeta = null, lookupStatus = 0) {
	if (lookupStatus === 412 || draft.unverifiedDestination) return true
	if (!draft.fileId) return false
	if (!serverMeta?.writable || !draft.baseEtag || draft.legacy) return true
	if (draft.baseContentHash) return draft.fileId !== serverMeta.fileId || draft.baseContentHash !== serverMeta.contentHash
	return serverMeta.etag !== draft.baseEtag
}

function readIndex(storage, accountId) {
	try {
		const value = JSON.parse(storage.getItem(draftIndexKey(accountId)) || '[]')
		const prefix = `cocalculator.draft.v2:${accountId || 'unknown'}:`
		return Array.isArray(value) ? value.filter(item => item && typeof item.key === 'string' && item.key.startsWith(prefix)) : []
	} catch {
		return []
	}
}

function writeIndex(storage, accountId, entries) {
	storage.setItem(draftIndexKey(accountId), JSON.stringify(entries.map(({ key }) => ({ key }))))
}

function legacyKeys(storage, accountId) {
	const prefix = `cocalculator.draft.v1:${accountId || 'unknown'}:`
	const keys = []
	for (let index = 0; index < storage.length; index++) {
		const key = storage.key(index)
		if (key?.startsWith(prefix)) keys.push(key)
	}
	const latestNew = storage.getItem(newDraftIndexKey(accountId))
	if (latestNew?.startsWith(prefix) && !keys.includes(latestNew)) keys.push(latestNew)
	return keys
}

function currentKeys(storage, accountId) {
	const prefix = `cocalculator.draft.v2:${accountId || 'unknown'}:`
	const keys = []
	for (let index = 0; index < storage.length; index++) {
		const key = storage.key(index)
		if (key?.startsWith(prefix)) keys.push(key)
	}
	return keys
}

export function listDrafts(storage, accountId, excludedKeys = new Set()) {
	const indexed = readIndex(storage, accountId)
	// Older indexes duplicated display titles, even for subsequently protected drafts.
	if (indexed.some(entry => Object.hasOwn(entry, 'title'))) {
		try { writeIndex(storage, accountId, indexed) } catch { /* Retry cleanup on the next scan. */ }
	}
	// The index is advisory: simultaneous tabs can replace each other's index entry.
	const keys = [...new Set([...currentKeys(storage, accountId), ...indexed.map(item => item.key), ...legacyKeys(storage, accountId)])]
	const drafts = []
	for (const key of keys) {
		let source
		try {
			source = storage.getItem(key)
			if (!source) continue
			const stored = JSON.parse(source)
			if (isEncryptedDocument(stored?.document) && ['title', 'path', 'pendingPath', 'baseDocument'].some(field => Object.hasOwn(stored, field))) {
				// Old pending destinations cannot be sealed without the password. Preserve
				// their payload for manual recovery instead of guessing where to write.
				if (!stored.fileId && !stored.sealedPath && (stored.pendingPath || stored.path)) stored.unverifiedDestination = true
				delete stored.title
				delete stored.path
				delete stored.pendingPath
				delete stored.baseDocument
				if (storage.getItem(key) !== source) continue
				const scrubbed = JSON.stringify(stored)
				try {
					storage.setItem(key, scrubbed)
					source = scrubbed
				} catch { /* Read-only storage can still recover the original ciphertext. */ }
			}
			if (excludedKeys.has(key)) continue
			const decoded = decodeDraftRecord(stored, source, '')
			drafts.push({ key, source, ...decoded })
		} catch {
			if (!excludedKeys.has(key)) drafts.push({ key, source, title: t('cocalculator', 'Damaged draft'), invalid: true, updatedAt: '' })
		}
	}
	return drafts.sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)))
}

export function storeDraft(storage, accountId, document, metadata = {}, trustedSnapshot = false) {
	const identity = metadata.identity || (metadata.fileId ? `file:${metadata.fileId}` : `new:${document.id}`)
	const sessionId = metadata.sessionId || 'legacy'
	const key = draftKey(accountId, identity, sessionId)
	const updatedAt = new Date().toISOString()
	const record = { ...metadata, identity, sessionId, updatedAt }
	const encoded = encodeDraft(document, record, trustedSnapshot)
	try { storage.setItem(key, encoded) } catch (error) {
		if (!record.baseDocument || error.name !== 'QuotaExceededError') throw error
		storage.setItem(key, encodeDraft(document, { ...record, baseDocument: null }, trustedSnapshot))
	}
	const entries = [{ key }, ...readIndex(storage, accountId).filter(item => item.key !== key)]
	writeIndex(storage, accountId, entries)
	return key
}

// Convert all matching plaintext drafts in this browser without discarding a
// different tab's unsaved work. The caller first sets the protection marker.
export async function protectMatchingDrafts(storage, accountId, documentId, fileId, context, previousContext = null) {
	for (const draft of listDrafts(storage, accountId)) {
		if (draft.invalid && (draft.key.includes(`:new:${documentId}:`) || draft.key.endsWith(`:new:${documentId}`) || fileId && (draft.key.includes(`:file:${fileId}:`) || draft.key.endsWith(`:file:${fileId}`)))) throw new Error(t('cocalculator', 'A damaged local draft prevents encryption. Check the draft first.'))
		if (draft.invalid || !(draft.document?.id === documentId || draft.identity === `new:${documentId}` || fileId && draft.fileId === fileId)) continue
		if (draft.encrypted && (!previousContext || draft.envelope.salt !== previousContext.salt)) continue
		const document = draft.encrypted ? await decryptDocument(draft.envelope, previousContext) : draft.document
		const pendingPath = draft.sealedPath ? await decryptDraftPath(draft.sealedPath, draft.envelope, previousContext) : draft.pendingPath
		const encrypted = await prepareEncryptedDraft(document, { ...draft, pendingPath }, context)
		if (storage.getItem(draft.key) !== draft.source) throw new Error(t('cocalculator', 'Another tab changed a draft. Try encrypting again.'))
		storage.setItem(draft.key, encodeDraft(encrypted.document, encrypted.metadata))
	}
}

export function removeStoredDraft(storage, accountId, key) {
	storage.removeItem(key)
	writeIndex(storage, accountId, readIndex(storage, accountId).filter(item => item.key !== key))
	const legacyNewKey = newDraftIndexKey(accountId)
	if (storage.getItem(legacyNewKey) === key) storage.removeItem(legacyNewKey)
}

export function removeStoredDraftIfUnchanged(storage, accountId, key, source) {
	if (!key.startsWith(`cocalculator.draft.v2:${accountId || 'unknown'}:`)
		&& !key.startsWith(`cocalculator.draft.v1:${accountId || 'unknown'}:`)) return false
	if (!source || storage.getItem(key) !== source) return false
	removeStoredDraft(storage, accountId, key)
	return true
}

// A matching base hash says nothing about the edited payload. Only discard
// recovery data when the payload itself matches an acknowledged server write.
export async function pruneConfirmedDrafts(storage, accountId, drafts, metadata, documentId) {
	if (!metadata?.fileId || !metadata.contentHash) return
	for (const draft of drafts) {
		if (draft.invalid || (draft.fileId ? draft.fileId !== metadata.fileId : !documentId || draft.document?.id !== documentId)) continue
		const source = draft.encrypted ? JSON.stringify(draft.envelope) + '\n' : serializeDocument(draft.document)
		if (await contentFingerprint(source) === metadata.contentHash) {
			removeStoredDraftIfUnchanged(storage, accountId, draft.key, draft.source)
		}
	}
}
