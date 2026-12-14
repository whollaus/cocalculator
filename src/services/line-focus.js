// The first field of a row is its title or first table cell. The last field is
// the control that continues into the following row: a tracker delete button, a
// timer start button, a bar delete button, or the last table control.

import { focusCodeInputView } from './code-editor.js'

function edgeControl(line, edge) {
	if (!(line instanceof Element)) return null
	const chart = line.querySelector('.chart-row')
	if (chart && edge === 'end') {
		const shareControl = [...chart.querySelectorAll('.chart-legend-toggle, [data-chart-segment][tabindex="0"], .chart-legend-entry[tabindex="0"], .chart-source-link')].filter(control => control.getClientRects().length && control.tabIndex >= 0).at(-1)
		if (shareControl) return shareControl
	}
	if (chart) return edge === 'end' ? chart.querySelector('.chart-change-btn') || chart.querySelector('.chart-period-select') || chart.querySelector('.chart-delete') || chart : chart.querySelector('.chart-title') || chart
	const habit = line.querySelector('.cocalculator-habit-row')
	if (habit) {
		if (edge === 'end') {
			const end = habit.querySelector('.habit-delete-btn') || habit.querySelector('.habit-paragraph-btn') || habit.querySelector('.habit-add-btn') || habit.querySelector('.habit-settings-btn') || habit.querySelector('.habit-title')
			if (end instanceof HTMLElement && !end.disabled) return end
		}
		const title = habit.querySelector('.habit-title')
		if (title instanceof HTMLElement) return title
	}
	const code = line.querySelector('.code-row')
	if (code) {
		if (edge === 'end') {
			const end = code.querySelector('.code-copy') || code.querySelector('.code-delete-btn') || code.querySelector('.code-paragraph-btn') || code.querySelector('.code-add-btn') || code.querySelector('.code-input') || code.querySelector('.code-preview')
			if (end instanceof HTMLElement && !end.disabled) return end
		}
		const start = code.querySelector('.code-input') || code.querySelector('.code-preview') || code.querySelector('.code-language')
		if (start instanceof HTMLElement && !start.disabled) return start
	}
	const counter = line.querySelector('.counter-row')
	if (counter) return edge === 'end' ? counter.querySelector('.counter-increment:not(:disabled)') || counter.querySelector('.counter-title') : counter.querySelector('.counter-title')
	const timer = line.querySelector('.timer-row')
	if (timer) {
		if (edge === 'end') {
			const end = timer.querySelector('.timer-toggle') || timer.querySelector('.timer-delete-btn') || timer.querySelector('.timer-paragraph-btn') || timer.querySelector('.timer-add-btn') || timer.querySelector('.timer-title')
			if (end instanceof HTMLElement && !end.disabled) return end
		} else {
			const title = timer.querySelector('.timer-title')
			if (title instanceof HTMLElement) return title
		}
		const title = timer.querySelector('.timer-title')
		return title instanceof HTMLElement ? title : null
	}
	const bar = line.querySelector('.bar-row')
	if (bar) {
		if (edge === 'end') return bar.querySelector('.bar-delete-btn') || bar.querySelector('.bar-paragraph-btn') || bar.querySelector('.bar-add-btn') || bar.querySelector('.bar-title')
		return bar.querySelector('.bar-title')
	}
	const variables = line.querySelector('.variable-block')
	if (variables) {
		const controls = variables.querySelectorAll('input:not([tabindex="-1"]), textarea, button:not([tabindex="-1"])')
		return controls[edge === 'end' ? controls.length - 1 : 0]
	}
	const callout = line.querySelector('.callout-row')
	if (callout) {
		if (edge === 'end') return callout.querySelector('.callout-text') || callout.querySelector('.callout-fold-btn') || callout.querySelector('.callout-delete-btn') || callout.querySelector('.callout-paragraph-btn') || callout.querySelector('.callout-add-btn') || callout.querySelector('.callout-color-btn') || callout.querySelector('.callout-title')
		return callout.querySelector('.callout-title') || callout.querySelector('.callout-text')
	}
	const toc = line.querySelector('.cocalculator-toc-card')
	if (toc) {
		const title = toc.querySelector('.toc-title')
		if (edge === 'end') {
			const items = [...toc.querySelectorAll('.toc-item')].filter(el => el instanceof HTMLElement && !el.disabled)
			const lastItem = items.at(-1)
			if (lastItem) return lastItem
			const end = toc.querySelector('.toc-fold-btn') || toc.querySelector('.toc-delete-btn') || toc.querySelector('.toc-paragraph-btn') || title
			return end instanceof HTMLElement && !end.disabled ? end : title
		}
		return title instanceof HTMLElement ? title : null
	}
	if (!line.classList.contains('line-table')) return null
	if (edge === 'start') return line.querySelector('.table-cell-input, .table-sum.result-action, .table-row-menu')
	const controls = [...line.querySelectorAll('.table-cell-input, .table-sum.result-action, .table-sum-action, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu')]
	return controls.at(-1) || null
}

export function focusLineEdge(line, edge) {
	const habit = line?.querySelector?.('.cocalculator-habit-row')
	if (habit && edge === 'end') {
		const customEvent = new CustomEvent('habit-focus-field', {
			detail: { position: 'last' },
			cancelable: true,
		})
		habit.dispatchEvent(customEvent)
		if (customEvent.defaultPrevented) return true
	}
	const control = edgeControl(line, edge)
	if (!(control instanceof HTMLElement) && !(control instanceof SVGElement)) return false
	const place = () => {
		if (control.disabled) return false
		if (control.classList.contains('code-input')) return focusCodeInputView(control, edge === 'end' ? 'end' : 'start')
		control.focus()
		if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
			const pos = edge === 'end' ? control.value.length : 0
			control.setSelectionRange(pos, pos)
		}
		return document.activeElement === control
	}
	place()
	queueMicrotask(() => { if (!place()) requestAnimationFrame(place) })
	return true
}
