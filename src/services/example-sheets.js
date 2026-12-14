import { safeFilename } from '../document.js'
import { normalizeStorageFolder } from './folders.js'
import { buildGermanExampleSheets, WELCOME_EXAMPLE_TITLE_DE } from './example-sheets-de.js'
import { buildEnglishExampleSheets, WELCOME_EXAMPLE_TITLE_EN } from './example-sheets-en.js'

export const WELCOME_EXAMPLE_TITLE = WELCOME_EXAMPLE_TITLE_DE
export const WELCOME_EXAMPLE_FILENAME = safeFilename(WELCOME_EXAMPLE_TITLE_DE)
export { WELCOME_EXAMPLE_TITLE_EN }
export const WELCOME_EXAMPLE_FILENAME_EN = safeFilename(WELCOME_EXAMPLE_TITLE_EN)

export function resolveExampleLocale(locale) {
	return /^de(?:[-_]|$)/i.test(String(locale || '').trim()) ? 'de' : 'en'
}

export function welcomeExampleTitle(locale) {
	return resolveExampleLocale(locale) === 'de' ? WELCOME_EXAMPLE_TITLE_DE : WELCOME_EXAMPLE_TITLE_EN
}

export function welcomeExampleFilename(locale) {
	return safeFilename(welcomeExampleTitle(locale))
}

export function buildExampleSheets({ now = new Date(), timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', locale = 'en' } = {}) {
	const referenceDate = now instanceof Date ? now : new Date(now)
	const resolvedLocale = resolveExampleLocale(locale)
	return resolvedLocale === 'de'
		? buildGermanExampleSheets({ now: referenceDate, timezone })
		: buildEnglishExampleSheets({ now: referenceDate, timezone })
}

export async function createExampleSheets(appFolder, { now = new Date(), timezone, locale = 'en', writer = null } = {}) {
	const write = writer ?? (await import('./files.js')).writeIfMissing
	const root = normalizeStorageFolder(appFolder)
	const referenceDate = now instanceof Date ? now : new Date(now)
	const resolvedLocale = resolveExampleLocale(locale)
	const expectedWelcomeFilename = welcomeExampleFilename(resolvedLocale)
	const docs = buildExampleSheets({ now: referenceDate, timezone, locale: resolvedLocale })
	const baseMtime = Math.floor(referenceDate.getTime() / 1000)
	const created = []
	const skipped = []
	let welcomeFileId = ''

	// Write 04 -> 01 with ascending mtime so sheet 01 appears first in both date and A-Z sort.
	for (let index = docs.length - 1; index >= 0; index--) {
		const doc = docs[index]
		const filename = safeFilename(doc.title)
		const path = `${root}/${filename}`
		const mtime = baseMtime - index * 2
		const result = await write(path, doc, { mtime, appFolder: root })
		if (result?.status === 'created') {
			created.push(result.meta)
			if (filename === expectedWelcomeFilename) {
				welcomeFileId = String(result.meta?.fileId || '')
			}
		} else {
			skipped.push(path)
		}
	}

	return {
		created,
		skipped,
		welcomeFileId,
		welcomeFilename: expectedWelcomeFilename,
		locale: resolvedLocale,
		total: docs.length,
	}
}
