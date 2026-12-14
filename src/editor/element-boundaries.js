import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { translate as t } from '@nextcloud/l10n'

const changeBoundary = StateEffect.define()
const caretObservers = new WeakMap()

// These are the visible boxes. For example, .table-widget spans the editor,
// while its .table-scroll ends at the last visible column.
export function renderedSheetElement(row) {
	return row.querySelector('.table-scroll, .chart-row, .cocalculator-habit-row, .code-row, .counter-row, .timer-row, .bar-row, .callout-row, .cocalculator-toc-card, .file-reference')
}

function trackCaretEdge(caret, after) {
	const row = caret.closest('.cm-line')
	const element = renderedSheetElement(row)
	if (!element) return
	const left = (getComputedStyle(row).direction === 'rtl') === after
	const align = () => {
		const outer = row.getBoundingClientRect(), inner = element.getBoundingClientRect()
		const margin = left ? inner.left - outer.left : outer.right - inner.right
		caret.style.setProperty('--sheet-caret-inset', Math.max(0, margin - 4) + 'px')
	}
	align()
	const observer = new ResizeObserver(align)
	observer.observe(row)
	observer.observe(element)
	caretObservers.set(caret, observer)
}
function stopTrackingCaret(caret) {
	caretObservers.get(caret)?.disconnect()
	caretObservers.delete(caret)
}

class InsertionPoint extends WidgetType {
	constructor(gap, after) {
		super()
		this.gap = gap // Number of sheet rows above the insertion point.
		this.after = after
	}
	eq(other) { return this.gap === other.gap && this.after === other.after }
	toDOM() {
		const caret = document.createElement('span')
		caret.setAttribute('role', 'button')
		caret.tabIndex = -1
		caret.addEventListener('focus', () => trackCaretEdge(caret, this.after))
		caret.addEventListener('blur', () => { stopTrackingCaret(caret); caret.hidden = true })
		caret.className = 'sheet-insertion-point'
		caret.dataset.gap = String(this.gap)
		caret.dataset.edge = this.after ? 'end' : 'start'
		caret.setAttribute('aria-label', t('cocalculator', 'Insert a calculation row at row {number}', { number: this.gap + 1 }))
		return caret
	}
	destroy(caret) { stopTrackingCaret(caret) }
}

export const elementBoundary = StateField.define({
	create: () => Decoration.none,
	update(value, tr) {
		const change = tr.effects.find(effect => effect.is(changeBoundary))
		if (!change) return tr.docChanged ? Decoration.none : value
		if (!change.value) return Decoration.none
		const { pos, gap, after } = change.value
		return Decoration.set([
			Decoration.line({ class: 'sheet-boundary-line' }).range(pos),
			Decoration.widget({ widget: new InsertionPoint(gap, after), side: -1 }).range(pos),
		], true)
	},
	provide: field => EditorView.decorations.from(field),
})

export function clearBoundary(view) {
	if (view.state.field(elementBoundary).size) view.dispatch({ effects: changeBoundary.of(null) })
}

export function focusBoundary(view, block, after) {
	const number = after ? block.last : block.first
	// A multiline replacement has only one visible CodeMirror line.
	const pos = view.state.doc.line(after && !block.singleWidget ? number : block.first).from
	const gap = after ? number : number - 1
	view.dispatch({ effects: [changeBoundary.of({ pos, gap, after }), EditorView.scrollIntoView(pos, { y: 'nearest' })] })
	const current = view.state.field(elementBoundary)
	const focus = () => {
		if (view.state.field(elementBoundary) !== current) return
		const marker = view.contentDOM.querySelector('.sheet-insertion-point')
		if (marker) {
			marker.hidden = false
			marker.focus({ preventScroll: true })
			marker.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		}
	}
	focus()
	// A document-start/end jump can put the marker outside the old viewport.
	if (!view.contentDOM.querySelector('.sheet-insertion-point')) view.requestMeasure({ read: () => null, write: () => queueMicrotask(focus) })
}
