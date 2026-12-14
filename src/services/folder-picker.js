let folderPickerId = 0

/** Mount app-owned Files pickers in an isolated theme scope via the public builder API. */
export async function pickFolder(picker, doc = typeof document !== 'undefined' ? document : null) {
	let container
	try {
		if (typeof picker.setContainer === 'function') {
			if (doc?.body) {
				container = doc.createElement('div')
				container.id = `cocalculator-folder-picker-${++folderPickerId}`
				container.className = 'cocalculator-folder-picker'
				doc.body.appendChild(container)
				picker.setContainer(`#${container.id}`)
			}
			picker = picker.build()
		}
		return await pickFolderWithDismiss(picker, doc)
	} finally {
		container?.remove()
	}
}

/**
 * Forward outside clicks on the newly mounted FilePicker modal backdrop to its
 * close button or Escape hotkey while preserving its native focus trap and
 * cancellation promise.
 */
async function pickFolderWithDismiss(picker, doc) {
	if (!doc) return await picker.pick()
	const existing = new Set(doc.querySelectorAll('.modal-mask'))
	let closing = false
	const dismiss = event => {
		if (closing || (event.button !== undefined && event.button !== 0)) return
		const mask = [...doc.querySelectorAll('.modal-mask')]
			.reverse()
			.find(node => !existing.has(node) && (node.querySelector?.('.file-picker') || node.classList?.contains?.('file-picker') || !existing.has(node)))
		if (!mask) return

		if ([...existing].some(old => old === event.target || old.contains?.(event.target))) return
		if (event.target?.closest?.('.v-popper, .v-popper__popper, .popover, [data-popper]')) return

		const container = mask.querySelector?.('.modal-container')
		if (container) {
			if (container === event.target || container.contains?.(event.target)) return
		} else if (event.target !== mask && event.target !== mask.querySelector?.('.modal-wrapper')) {
			return
		}

		const close = mask.querySelector?.('.modal-container__close')
			|| mask.querySelector?.('.header-close')
			|| mask.querySelector?.('button[aria-label="Close"]')
			|| mask.querySelector?.('button[aria-label="Schließen"]')
		if (close) {
			if (!close.disabled) {
				closing = true
				close.click()
			}
			return
		}

		if (mask.dispatchEvent) {
			closing = true
			const EventCtor = doc.defaultView?.KeyboardEvent || globalThis.KeyboardEvent
			const escEvent = EventCtor
				? new EventCtor('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
				: { type: 'keydown', key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }
			mask.dispatchEvent(escEvent)
		}
	}
	doc.addEventListener('pointerdown', dismiss)
	doc.addEventListener('mousedown', dismiss)
	try {
		return await picker.pick()
	} finally {
		doc.removeEventListener('pointerdown', dismiss)
		doc.removeEventListener('mousedown', dismiss)
	}
}

export default pickFolder
