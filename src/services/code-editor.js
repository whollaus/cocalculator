import { EditorView } from '@codemirror/view'

// The nested editor root carries .code-input. findFromDOM on a descendant
// can miss the view or land on the sheet editor, so start at that root and
// accept the view only when it owns the root.
export function codeInputView(node) {
	const host = node instanceof Element ? node.closest('.code-input') : null
	if (!(host instanceof HTMLElement)) return null
	const found = EditorView.findFromDOM(host)
	return found && found.dom === host ? found : null
}

export function focusCodeInputView(node, selection) {
	const editor = codeInputView(node)
	if (!editor) return false
	const length = editor.state.doc.length
	const atEnd = selection == null || selection === 'end'
	const start = atEnd ? length : selection === 'start' ? 0 : Math.min(selection.start ?? length, length)
	const end = atEnd || selection === 'start' ? start : Math.min(selection.end ?? start, length)
	const current = editor.state.selection.main
	if (current.anchor !== start || current.head !== end) {
		editor.dispatch({ selection: { anchor: start, head: end }, scrollIntoView: false })
	}
	if (!editor.hasFocus) editor.contentDOM.focus({ preventScroll: true })
	return editor.hasFocus
}
