import { translate as t } from '@nextcloud/l10n'
import { MAX_DOCUMENT_BYTES, parseDocument, parseDocumentJson, serializeDocument, validateDocument } from '../document.js'

export const ENCRYPTED_FORMAT = 'cocalculator-encrypted'
export const MAX_STORED_BYTES = 1_400_000
export const PASSWORD_ITERATIONS = 1_000_000
export const MIN_PASSWORD_LENGTH = 6
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

function webCrypto() {
	if (!globalThis.crypto?.subtle) throw new Error(t('cocalculator', 'Encryption requires a modern browser and a secure HTTPS connection.'))
	return globalThis.crypto
}

function base64(bytes) {
	let binary = ''
	for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
	return btoa(binary)
}

function bytes(value, length, maximum = length) {
	if (typeof value !== 'string' || value.length > Math.ceil(maximum / 3) * 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error(t('cocalculator', 'Invalid encrypted file.'))
	const result = Uint8Array.from(atob(value), char => char.charCodeAt(0))
	if (result.length < length || result.length > maximum || base64(result) !== value) throw new Error(t('cocalculator', 'Invalid encrypted file.'))
	return result
}

export const isEncryptedDocument = value => value?.format === ENCRYPTED_FORMAT

export function validateEnvelope(value) {
	if (!isEncryptedDocument(value) || value.version !== 1 || value.cipher !== 'AES-256-GCM'
		|| value.kdf !== 'PBKDF2-SHA256' || value.iterations !== PASSWORD_ITERATIONS) {
		throw new Error(t('cocalculator', 'This encryption format is not supported.'))
	}
	bytes(value.salt, 16)
	bytes(value.iv, 12)
	bytes(value.data, 16, MAX_DOCUMENT_BYTES + 16)
	// Accept only this version's authenticated header and ciphertext fields.
	return { format: ENCRYPTED_FORMAT, version: 1, cipher: value.cipher, kdf: value.kdf, iterations: value.iterations, salt: value.salt, iv: value.iv, data: value.data }
}

const header = salt => ({ format: ENCRYPTED_FORMAT, version: 1, cipher: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iterations: PASSWORD_ITERATIONS, salt })
const additionalData = salt => encoder.encode(JSON.stringify(header(salt)))

async function deriveContext(password, salt) {
	if (typeof password !== 'string' || !password.length || encoder.encode(password).length > 4096) throw new Error(t('cocalculator', 'Enter a password of up to 4096 UTF-8 bytes.'))
	const crypto = webCrypto()
	const secret = encoder.encode(password)
	try {
		const material = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey'])
		const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt, 16), iterations: PASSWORD_ITERATIONS }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
		return Object.freeze({ key, salt })
	} finally { secret.fill(0) }
}

export async function createEncryptionContext(password) {
	if (typeof password !== 'string' || [...password].length < MIN_PASSWORD_LENGTH) throw new Error(t('cocalculator', 'The password must contain at least {min} characters.', { min: MIN_PASSWORD_LENGTH }))
	return deriveContext(password, base64(webCrypto().getRandomValues(new Uint8Array(16))))
}

export async function encryptDocument(document, context) {
	if (!context?.key || !context.salt) throw new Error(t('cocalculator', 'The encryption key required to save is missing.'))
	const plaintext = encoder.encode(serializeDocument(document))
	const iv = webCrypto().getRandomValues(new Uint8Array(12))
	try {
		const encrypted = await webCrypto().subtle.encrypt({ name: 'AES-GCM', iv, additionalData: additionalData(context.salt), tagLength: 128 }, context.key, plaintext)
		return { ...header(context.salt), iv: base64(iv), data: base64(new Uint8Array(encrypted)) }
	} finally { plaintext.fill(0) }
}

export async function decryptDocument(envelope, context) {
	const value = validateEnvelope(envelope)
	if (!context?.key || value.salt !== context.salt) throw new Error(t('cocalculator', 'The password is incorrect or the file has changed.'))
	let plaintext
	try {
		plaintext = new Uint8Array(await webCrypto().subtle.decrypt({ name: 'AES-GCM', iv: bytes(value.iv, 12), additionalData: additionalData(value.salt), tagLength: 128 }, context.key, bytes(value.data, 16, MAX_DOCUMENT_BYTES + 16)))
		return parseDocument(decoder.decode(plaintext))
	} catch {
		throw new Error(t('cocalculator', 'The password is incorrect or the file is damaged.'))
	} finally { plaintext?.fill(0) }
}

// A pending first upload has no file ID. Bind its encrypted recovery path to
// this particular sheet ciphertext, keeping the downloadable .cocalc intact.
const draftPathAAD = envelope => encoder.encode(JSON.stringify(['cocalculator-draft-path-v1', envelope.salt, envelope.iv]))

export async function encryptDraftPath(path, envelope, context) {
	const iv = webCrypto().getRandomValues(new Uint8Array(12))
	const data = await webCrypto().subtle.encrypt({ name: 'AES-GCM', iv, additionalData: draftPathAAD(envelope) }, context.key, encoder.encode(path))
	return { iv: base64(iv), data: base64(new Uint8Array(data)) }
}

export async function decryptDraftPath(sealed, envelope, context) {
	try {
		const data = await webCrypto().subtle.decrypt({ name: 'AES-GCM', iv: bytes(sealed.iv, 12), additionalData: draftPathAAD(envelope) }, context.key, bytes(sealed.data, 16, MAX_STORED_BYTES))
		return decoder.decode(data)
	} catch {
		throw new Error(t('cocalculator', 'The password is incorrect or the file is damaged.'))
	}
}

export async function unlockDocument(envelope, password) {
	const value = validateEnvelope(envelope)
	const context = await deriveContext(password, value.salt)
	return { document: await decryptDocument(value, context), context }
}

export function parseStoredDocument(source, name) {
	const bytes = typeof source === 'string' ? encoder.encode(source).length : Infinity
	if (bytes > MAX_STORED_BYTES) throw new Error(t('cocalculator', 'The file is too large.'))
	const value = parseDocumentJson(source, name)
	if (isEncryptedDocument(value)) return { document: null, envelope: validateEnvelope(value), encrypted: true }
	if (bytes > MAX_DOCUMENT_BYTES) throw new Error(t('cocalculator', 'The sheet is larger than 1 MB.'))
	return { document: validateDocument(value), envelope: null, encrypted: false }
}

export async function serializeStoredDocument(document, context = null) {
	return context ? JSON.stringify(await encryptDocument(document, context)) + '\n' : serializeDocument(document)
}

// Only a protection marker is persisted: never a password or a CryptoKey.
export const protectionKey = (accountId, fileId) => `cocalculator.protection.v1:${accountId}:${fileId}`
export const isLocallyProtected = (storage, accountId, fileId) => Boolean(fileId && storage.getItem(protectionKey(accountId, fileId)))
