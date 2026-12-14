// Measure rendered content (including reference/Markdown widgets), not source
// characters. A title never changes the width of the annotated calculation.
export function fitInlineNoteTitle(view, anchor, noteId) {
	let active = true, observedRange
	const observer = new ResizeObserver(() => measure())
	function measure() {
		if (!active) return
		view.requestMeasure({
			key: anchor,
			read: () => {
				if (!active || !anchor.isConnected) return null
				const range = view.dom.querySelector(`[data-inline-note-range="${noteId}"]`)
				return range ? { range, width: range.getBoundingClientRect().width } : null
			},
			write: result => {
				if (!active || !anchor.isConnected || !result) return
				if (observedRange !== result.range) {
					if (observedRange) observer.unobserve(observedRange)
					observedRange = result.range
					observer.observe(observedRange)
				}
				anchor.style.setProperty('--inline-note-content-width', `${result.width}px`)
			},
		})
	}
	measure()
	return () => { active = false; observer.disconnect() }
}
