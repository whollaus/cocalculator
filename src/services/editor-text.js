// The editor keeps one final input row outside canonical source. Remove only
// that row's separator; any additional trailing blank rows belong to the user.
export const toSourceText = text => text.endsWith('\n') ? text.slice(0, -1) : text
export const toEditorText = source => source ? `${source}\n` : ''
export const missingInputLine = text => text && !text.endsWith('\n') ? '\n' : ''

export function inputLineChange(doc) {
	const insert = missingInputLine(doc.sliceString(Math.max(0, doc.length - 1)))
	return insert ? { from: doc.length, insert } : null
}

// Size for the numbers actually shown, including the final input row.
export const lineNumberDigits = source => String(toEditorText(source || '').split('\n').length).length
// A digit in the 10px monospace gutter takes about 6px. Keep the same 8px
// padding on either side of the longest number at the default spacing scale.
export const lineNumberColumnWidth = digits => `max(var(--cocalculator-min-number-width, 0px), calc(${digits} * 6px + var(--default-grid-baseline, 4px) * 4))`

// Enter at the end of the last filled row can reuse the available input row.
// Enter on that empty row must fall through to normal newline insertion.
export function useFinalInputLine(editor) {
	const selection = editor.state.selection.main, doc = editor.state.doc
	const last = doc.line(doc.lines), line = doc.lineAt(selection.head)
	if (editor.state.readOnly || !selection.empty || last.length || line.number !== last.number - 1 || selection.head !== line.to) return false
	editor.dispatch({ selection: { anchor: last.from }, scrollIntoView: true, userEvent: 'select' })
	return true
}
