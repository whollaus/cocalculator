import { onBeforeUnmount, onMounted } from 'vue'

export const DIALOG_ESCAPE_IGNORE_SELECTOR = '.chart-info-content, .chart-change-btn[aria-expanded="true"], .cocalculator-note-commands, .habit-day-inline-input'

export function isPlainEscape(event) {
	return Boolean(event) && event.key === 'Escape' && !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
}

export function shouldDeferDialogEscape(event, rootDocument = typeof document !== 'undefined' ? document : null) {
	if (!isPlainEscape(event) || event.defaultPrevented) return true
	if (typeof event.target?.closest === 'function' && event.target.closest(DIALOG_ESCAPE_IGNORE_SELECTOR)) return true
	if (rootDocument?.querySelector?.('.v-popper__popper--shown:not(.v-popper__popper--hidden)')) return true
	return false
}

export function createDialogEscapeHandler({ isOpen = () => true, canClose = () => true, onClose, rootDocument } = {}) {
	return event => {
		if (!isOpen() || !canClose()) return
		const doc = rootDocument ?? (typeof document !== 'undefined' ? document : null)
		if (shouldDeferDialogEscape(event, doc)) return
		event.preventDefault()
		event.stopPropagation()
		onClose()
	}
}

export function useDialogEscape(onClose, options = {}) {
	const handler = createDialogEscapeHandler({ ...options, onClose })
	onMounted(() => document.addEventListener('keydown', handler))
	onBeforeUnmount(() => document.removeEventListener('keydown', handler))
}
