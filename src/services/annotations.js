import { translate as t } from '@nextcloud/l10n'
import { filterRowMetadata } from './row-metadata.js'

export const MAX_LINE_NOTE_CHARS = 10_000

export function notesForIds(notes = {}, ids) {
	return filterRowMetadata(notes, ids, Boolean)
}

export function sameNotes(left = {}, right = {}) {
	const keys = Object.keys(left)
	return keys.length === Object.keys(right).length && keys.every(id => Object.hasOwn(right, id) && left[id] === right[id])
}

export function updatedNote(notes, id, text) {
	if (typeof text !== 'string' || text.length > MAX_LINE_NOTE_CHARS) throw new Error(t('cocalculator', 'An annotation can contain up to 10,000 characters.'))
	const entries = Object.entries(notes).filter(([key]) => key !== id)
	if (text.trim()) entries.push([id, text.trim()])
	return Object.fromEntries(entries)
}
