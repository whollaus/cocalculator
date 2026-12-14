import { translate as t } from '@nextcloud/l10n'
import { MAX_CALC_LINES, MAX_CONTAINER_CHARS } from '../document.js'
import { toSourceText } from './editor-text.js'

/** Read one stored source row; an empty row is valid, the final input row is not. */
export function copiedLineText(doc, number) {
	if (!Number.isInteger(number) || number < 1 || number > doc.lines) return null
	const line = doc.line(number)
	return number === doc.lines && !line.length ? null : line.text
}

/** Insert a separate row without replacing a neighbouring row or its identity. */
export function lineInsertionChange(doc, number, text, position) {
	if (!Number.isInteger(number) || number < 1 || number > doc.lines || typeof text !== 'string' || /[\r\n]/.test(text) || !['above', 'below'].includes(position)) return null
	const line = doc.line(number)
	const finalInput = number === doc.lines && !line.length
	const from = position === 'above' || finalInput ? line.from : number < doc.lines ? doc.line(number + 1).from : line.to
	const append = position === 'below' && number === doc.lines && !finalInput
	const insert = append ? `\n${text}` : `${text}\n`
	const next = toSourceText(doc.sliceString(0, from) + insert + doc.sliceString(from))
	if (next.length > MAX_CONTAINER_CHARS || next.split('\n').length > MAX_CALC_LINES) throw new Error(t('cocalculator', 'This area is full. Paste the row into another area.'))
	return { changes: { from, insert }, anchor: from + (append ? 1 : 0) + text.length }
}
