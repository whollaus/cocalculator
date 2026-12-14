// Scroll events caused by assigning scrollLeft arrive asynchronously. Remember
// the actual (possibly clamped) position so a short row cannot pull a wider row
// back to its own right edge on the following animation frame.
const assigned = new WeakMap()
const requestedOffsets = new WeakMap()

function scrollElement(line) {
	return line?.querySelector('.table-scroll') || line?.querySelector('.table-widget')
}

function applyOffset(element, left) {
	requestedOffsets.set(element, left)
	const before = element.scrollLeft
	if (before === left) return
	element.scrollLeft = left
	const actual = element.scrollLeft
	if (actual !== before) assigned.set(element, actual)
}

// Most tables never scroll horizontally. Looking up an observed position
// avoids forcing layout when CodeMirror mounts an ordinary, unscrolled row.
export function inheritTableScroll(root) {
	const line = root?.closest('.cm-line.line-table')
	if (!line) return
	const left = requestedOffsets.get(scrollElement(line.previousElementSibling))
		?? requestedOffsets.get(scrollElement(line.nextElementSibling))
	if (!left) return
	const element = scrollElement(line)
	if (element) applyOffset(element, left)
}

export function createTableScrollSync() {
	return function onTableWidgetScroll(event) {
		const widget = event.target
		if (!widget?.classList?.contains('table-scroll') && !widget?.classList?.contains('table-widget')) return
		if (assigned.has(widget)) {
			const expected = assigned.get(widget)
			assigned.delete(widget)
			if (widget.scrollLeft === expected) return
		}
		const line = widget.closest('.cm-line.line-table')
		if (!line) return
		const left = widget.scrollLeft
		requestedOffsets.set(widget, left)
		for (const direction of ['previousElementSibling', 'nextElementSibling']) {
			let sibling = line[direction]
			while (sibling?.classList.contains('line-table')) {
				const target = scrollElement(sibling)
				if (target) applyOffset(target, left)
				sibling = sibling[direction]
			}
		}
	}
}
