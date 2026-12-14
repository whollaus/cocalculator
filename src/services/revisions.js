import { translate as t } from '@nextcloud/l10n'
import { loadSheet } from './sheet-loader.js'

const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const statusOf = error => Number(error?.status || error?.response?.status)

// Compare the exact stored source, including unknown fields and ciphertext.
// Without WebCrypto we keep strict ETag conflict behavior, never a weak hash.
export async function contentFingerprint(source, crypto = globalThis.crypto) {
	if (!crypto?.subtle) return null
	try {
		const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
		return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
	} catch { return null }
}

export function sameStoredContent(base, fresh) {
	return Boolean(base?.fileId && base.fileId === fresh?.fileId && validHash(base.contentHash) && base.contentHash === fresh.contentHash)
}

export async function readSheetRevision(sheet, dependencies) {
	const loaded = await loadSheet(sheet, dependencies)
	return { ...loaded.sheet, etag: loaded.result.etag, contentHash: loaded.result.contentHash, encrypted: loaded.result.encrypted }
}

export async function compareSheetRevision(base, fresh, readRevision) {
	if (!base?.fileId || base.fileId !== fresh?.fileId) return { changed: true, metadata: fresh }
	if (base.etag && base.etag === fresh.etag) {
		if (validHash(fresh.contentHash) && base.contentHash !== fresh.contentHash) return { changed: true, metadata: fresh }
		return { changed: false, metadata: { ...base, ...fresh, contentHash: base.contentHash } }
	}
	if (!validHash(base.contentHash)) return { changed: true, metadata: fresh }
	const verified = await readRevision(fresh)
	return { changed: !sameStoredContent(base, verified), metadata: verified }
}

// A sync client can rewrite identical bytes between opening and saving. Rebase
// only on proven unchanged content, then keep If-Match for exactly one retry.
export async function writeCheckedRevision(base, write, readRevision) {
	try { return { metadata: base, written: await write(base) } } catch (error) {
		if (![404, 412].includes(statusOf(error)) || !base.fileId) throw error
		const verified = await readRevision(base)
		const unchangedMovedRevision = (!validHash(base.contentHash) || sameStoredContent(base, verified)) && statusOf(error) === 404 && base.etag && base.fileId === verified.fileId && base.etag === verified.etag
		if (!unchangedMovedRevision && !sameStoredContent(base, verified)) {
			const conflict = new Error(t('cocalculator', 'The sheet was changed elsewhere.'))
			conflict.status = 412
			conflict.changedContent = true
			throw conflict
		}
		return { metadata: verified, written: await write(verified) }
	}
}
