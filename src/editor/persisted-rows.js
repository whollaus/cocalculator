// CodeMirror adds a final editable line to a nonempty sheet. Only the source
// rows are persisted. Retain the parent's array for ordinary character edits.
export function persistedRowIds(field, count, previous) {
	return previous.length === count && previous.every((id, index) => id === field[index])
		? previous : field.slice(0, count)
}

// State fields have already checked their metadata against the updated editor
// document. If the source rows and their values still match the sheet, that
// committed object is already the correct projection (including inline ranges
// and timer state). Otherwise apply the normal persisted-row filter, which
// also drops metadata attached to the editor-only final line.
export function persistedRowMetadata(field, previous, stableRows, ids, lines, equal, normalize) {
	if (stableRows && (field === previous || equal(field, previous))) return previous
	return normalize(field, ids, lines)
}
