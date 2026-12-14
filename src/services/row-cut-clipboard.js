export const ROW_CUT_CLIPBOARD_TYPE = 'application/x-cocalculator-row-cut'

/** Only whole source rows qualify; editing part of a formula remains text editing. */
export function wholeCutRows(doc, selection, ids) {
	const first = doc.lineAt(selection.from)
	if (selection.empty) return first.text && ids[first.number - 1] ? [ids[first.number - 1]] : null
	if (selection.from !== first.from) return null
	const end = doc.lineAt(selection.to)
	const last = selection.to === end.from && end.number > first.number ? end.number - 1 : end.number
	if (last === end.number && selection.to !== end.to) return null
	const result = ids.slice(first.number - 1, last)
	// The trailing editor input row is not stored source.
	if (last === doc.lines && !doc.line(last).text) result.pop()
	return result.length ? result : null
}

export function cutPasteLine(doc, selection) {
	if (!selection.empty) return null
	const line = doc.lineAt(selection.from)
	return selection.from === line.from ? line.number : null
}

export function matchesRowCut(ticket, text, token) {
	return Boolean(ticket && ticket.text === text && (token ? token === ticket.token : ticket.allowPlain))
}
