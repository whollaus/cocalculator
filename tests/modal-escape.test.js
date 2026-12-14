import test from 'node:test'
import assert from 'node:assert/strict'
import { createDialogEscapeHandler, DIALOG_ESCAPE_IGNORE_SELECTOR, isPlainEscape, shouldDeferDialogEscape } from '../src/services/modal-escape.js'

function keyEvent(overrides = {}) {
	let prevented = false, stopped = false
	return {
		key: 'Escape',
		isComposing: false,
		altKey: false,
		ctrlKey: false,
		metaKey: false,
		shiftKey: false,
		defaultPrevented: false,
		target: null,
		preventDefault() { prevented = true; this.defaultPrevented = true },
		stopPropagation() { stopped = true },
		get prevented() { return prevented },
		get stopped() { return stopped },
		...overrides,
	}
}

test('isPlainEscape accepts only unmodified non-composing Escape keys', () => {
	assert.equal(isPlainEscape(keyEvent()), true)
	for (const overrides of [
		{ key: 'Enter' },
		{ key: 'Esc' },
		{ isComposing: true },
		{ altKey: true },
		{ ctrlKey: true },
		{ metaKey: true },
		{ shiftKey: true },
	]) {
		assert.equal(isPlainEscape(keyEvent(overrides)), false)
	}
	assert.equal(isPlainEscape(null), false)
})

test('shouldDeferDialogEscape respects inner escape consumers and floating popovers without ignoring inputs', () => {
	const emptyDoc = { querySelector: () => null }
	assert.equal(shouldDeferDialogEscape(keyEvent({ defaultPrevented: true }), emptyDoc), true)

	for (const selector of ['.chart-info-content', '.chart-change-btn[aria-expanded="true"]', '.cocalculator-note-commands', '.habit-day-inline-input']) {
		assert.ok(DIALOG_ESCAPE_IGNORE_SELECTOR.includes(selector))
		const event = keyEvent({ target: { closest: query => query.includes(selector) ? {} : null } })
		assert.equal(shouldDeferDialogEscape(event, emptyDoc), true)
	}

	const openPopoverDoc = {
		querySelector: selector => selector === '.v-popper__popper--shown:not(.v-popper__popper--hidden)' ? {} : null,
	}
	assert.equal(shouldDeferDialogEscape(keyEvent(), openPopoverDoc), true)

	for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT', 'DIV']) {
		const event = keyEvent({ target: { tagName, isContentEditable: tagName === 'DIV', closest: () => null } })
		assert.equal(shouldDeferDialogEscape(event, emptyDoc), false)
	}
})

test('createDialogEscapeHandler closes only when open, allowed, and not deferred', () => {
	const emptyDoc = { querySelector: () => null }
	let closed = 0, open = true, canClose = true
	const handler = createDialogEscapeHandler({
		isOpen: () => open,
		canClose: () => canClose,
		onClose: () => { closed++ },
		rootDocument: emptyDoc,
	})

	const first = keyEvent({ target: { tagName: 'INPUT', closest: () => null } })
	handler(first)
	assert.equal(closed, 1)
	assert.equal(first.prevented, true)
	assert.equal(first.stopped, true)

	open = false
	const whileClosed = keyEvent()
	handler(whileClosed)
	assert.equal(closed, 1)
	assert.equal(whileClosed.prevented, false)

	open = true
	canClose = false
	const whileBusy = keyEvent()
	handler(whileBusy)
	assert.equal(closed, 1)
	assert.equal(whileBusy.prevented, false)

	canClose = true
	const deferred = keyEvent({ target: { closest: () => ({}) } })
	handler(deferred)
	assert.equal(closed, 1)
	assert.equal(deferred.prevented, false)
})
