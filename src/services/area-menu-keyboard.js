// The area menu keeps its popover while Vue swaps the list of actions inside it.
const attached = new WeakSet()
const handledEscape = new WeakSet()
const item = '[role^="menuitem"]:not(:disabled)'

function focusAction(menu, action) {
	if (!action?.checkVisibility({ visibilityProperty: true })) return
	// Keep NcActions' visible active row in sync when a submenu replaces its items.
	menu.querySelector('li.action.active')?.classList.remove('active')
	action.closest('li.action')?.classList.add('active')
	action.focus()
}

function actionFor(menu, attribute, level) {
	const row = [...menu.querySelectorAll('[' + attribute + ']')].find(element => element.getAttribute(attribute) === level)
	return row?.matches(item) ? row : row?.querySelector(item)
}

function enterOrLeave(event) {
	const menu = event.currentTarget
	const row = event.target.closest('[data-area-menu-open], [data-area-menu-back]')
	if (!row) return
	const entering = row.hasAttribute('data-area-menu-open')
	const level = entering ? row.dataset.areaMenuOpen : row.dataset.areaMenuBack
	requestAnimationFrame(() => {
		const next = actionFor(menu, entering ? 'data-area-menu-back' : 'data-area-menu-open', level)
		focusAction(menu, next)
	})
}

function submenuKey(event) {
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	const menu = event.currentTarget
	if (event.key === 'Escape' && !event.repeat) handledEscape.delete(menu)
	if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
		const actions = [...menu.querySelectorAll(item)].filter(el => el.checkVisibility({ visibilityProperty: true }))
		const current = actions.indexOf(event.target.closest(item))
		if (current < 0) return
		const direction = event.key === 'ArrowDown' ? 1 : -1
		const next = event.key === 'Home' ? 0 : event.key === 'End' ? actions.length - 1 : (current + direction + actions.length) % actions.length
		event.preventDefault()
		event.stopPropagation()
		focusAction(menu, actions[next])
		return
	}
	let action
	if (event.key === 'Escape' || event.key === 'ArrowLeft') {
		const back = menu.querySelector('[data-area-menu-back]')
		action = back?.matches(item) ? back : back?.querySelector(item)
	} else if (event.key === 'ArrowRight' && event.target.closest('[data-area-menu-open]')) {
		action = event.target.closest(item)
	}
	if (!action) return
	if (event.key === 'Escape') handledEscape.add(menu)
	event.preventDefault()
	event.stopPropagation()
	action.click()
}

export function prepareAreaMenu(id) {
	requestAnimationFrame(function whenVisible() {
		const trigger = document.querySelector('[data-area-actions="' + CSS.escape(id) + '"] button[aria-controls][aria-expanded="true"]')
		if (!trigger) return
		const menu = document.getElementById(trigger.getAttribute('aria-controls'))
		const first = menu?.querySelector(item)
		if (!first?.checkVisibility({ visibilityProperty: true }) || !first.getClientRects().length) {
			requestAnimationFrame(whenVisible)
			return
		}
		if (!attached.has(menu)) {
			menu.addEventListener('keydown', submenuKey, true)
			// Floating Vue closes the entire popover on Escape keyup. One Escape
			// that returned to the parent level must not also close that parent.
			menu.addEventListener('keyup', event => {
				if (event.key === 'Escape' && handledEscape.delete(menu)) event.stopPropagation()
			}, true)
			menu.addEventListener('click', enterOrLeave, true)
			attached.add(menu)
		}
		// NcActions normally focuses the first item after a CSS transition. The
		// menu must also work if that transition never fires (e.g. reduced motion).
		if (document.activeElement === trigger) focusAction(menu, first)
	})
}
