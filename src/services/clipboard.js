import { translate as t } from '@nextcloud/l10n'
const feedbackTimers = new WeakMap()
export const RESULT_DRAG_TYPE = 'application/x-cocalculator-result'

export async function copyText(text) {
	const value = String(text)
	if (navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(value)
			return
		} catch {}
	}

	const input = document.createElement('textarea')
	input.value = value
	input.setAttribute('readonly', '')
	input.style.position = 'fixed'
	input.style.opacity = '0'
	document.body.append(input)
	input.select()
	let copied = false
	try {
		copied = document.execCommand('copy')
	} finally {
		input.remove()
	}
	if (!copied) throw new Error(t('cocalculator', 'This browser does not support copying.'))
}

export function flashResult(element, inserted = false) {
	if (!element) return
	const className = inserted ? 'result-inserted' : 'result-copied'
	window.clearTimeout(feedbackTimers.get(element))
	element.classList.remove('result-copied', 'result-inserted')
	element.dataset.feedback = inserted ? t('cocalculator', '✓ Inserted') : t('cocalculator', '✓ Copied')
	void element.offsetWidth
	element.classList.add(className)
	feedbackTimers.set(element, window.setTimeout(() => {
		element.classList.remove(className)
		delete element.dataset.feedback
		feedbackTimers.delete(element)
	}, inserted ? 900 : 700))
}

export function startResultDrag(event, text) {
	if (!event.dataTransfer) return
	const element = event.currentTarget
	event.dataTransfer.effectAllowed = 'copy'
	event.dataTransfer.setData(RESULT_DRAG_TYPE, String(text))
	event.dataTransfer.setData('text/plain', String(text))
	element?.classList.add('result-dragging')
	element?.addEventListener('dragend', () => element.classList.remove('result-dragging'), { once: true })
}
