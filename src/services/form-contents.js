import { copyInlineNotes, isInputField } from './inline-annotations.js'

export function formFieldState(containers) {
	const fields = containers.flatMap(area => Object.values(area.inlineNotes || {}).flat().filter(isInputField))
	return { hasFields: fields.length > 0, hasValues: fields.some(field => field.value !== '') }
}

// Reuse the sheet's content/history pipeline. Clear only stored input values;
// atomic tokens, field definitions, annotations and formatting stay intact.
export function clearedFormContents(containers) {
	return containers.map(area => {
		const inlineNotes = copyInlineNotes(area.inlineNotes)
		for (const ranges of Object.values(inlineNotes)) for (const range of ranges) if (isInputField(range)) range.value = ''
		return { ...area, lineIds: [...area.lineIds], lineNotes: { ...area.lineNotes }, lineColors: { ...area.lineColors }, tableColors: { ...(area.tableColors || {}) }, tableBorders: { ...(area.tableBorders || {}) }, tableWidths: { ...(area.tableWidths || {}) }, collapsedSections: { ...(area.collapsedSections || {}) }, inlineNotes }
	})
}
