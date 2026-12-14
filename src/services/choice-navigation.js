// Follow the rendered grid, including full-width choices and mobile stacking.
export function choiceInDirection(rects, index, key) {
	if (key === 'Home') return 0
	if (key === 'End') return rects.length - 1
	const current = rects[index]
	if (!current) return index
	const vertical = key === 'ArrowUp' || key === 'ArrowDown'
	const candidates = rects.map((rect, i) => ({ rect, i })).filter(({ rect, i }) => {
		if (i === index) return false
		const overlap = vertical ? Math.min(rect.right, current.right) - Math.max(rect.left, current.left) : Math.min(rect.bottom, current.bottom) - Math.max(rect.top, current.top)
		if (overlap <= 1) return false
		return key === 'ArrowDown' ? rect.top >= current.bottom - 1
			: key === 'ArrowUp' ? rect.bottom <= current.top + 1
				: key === 'ArrowRight' ? rect.left >= current.right - 1
					: key === 'ArrowLeft' && rect.right <= current.left + 1
	})
	candidates.sort((a, b) => vertical
		? Math.abs(a.rect.top - current.top) - Math.abs(b.rect.top - current.top) || Math.abs(a.rect.left - current.left) - Math.abs(b.rect.left - current.left)
		: Math.abs(a.rect.left - current.left) - Math.abs(b.rect.left - current.left))
	return candidates[0]?.i ?? index
}

export function syncRadioGroup(groupRef, groupName) {
	const root = groupRef.value?.$el || groupRef.value
	if (!root?.querySelectorAll) return
	const radios = [...root.querySelectorAll('input[type="radio"]')]
	if (!radios.length) return
	for (const radio of radios) radio.name = groupName
	const activeIndex = Math.max(0, radios.findIndex(radio => radio.checked))
	radios.forEach((radio, index) => {
		radio.tabIndex = index === activeIndex ? 0 : -1
	})
}

export function onRadioGroupKeydown(event) {
	if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
	const current = event.target?.closest?.('input[type="radio"]')
	const group = current?.closest?.('fieldset')
	if (!current || !group) return
	const radios = [...group.querySelectorAll('input[type="radio"]')].filter(radio => !radio.disabled)
	const currentIndex = radios.indexOf(current)
	if (currentIndex < 0) return
	const rects = radios.map(radio => (radio.parentElement || radio).getBoundingClientRect())
	const target = radios[choiceInDirection(rects, currentIndex, event.key)]
	event.preventDefault()
	event.stopPropagation()
	if (target && target !== current) {
		current.tabIndex = -1
		target.tabIndex = 0
		target.focus()
		target.click()
	}
}

export function navigateChoiceCards(event, selector, groupSelector) {
	if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	const current = event.target.closest(selector), group = current?.closest(groupSelector)
	if (!group) return
	const controls = [...group.querySelectorAll(selector)].filter(control => !control.disabled && control.getClientRects().length)
	const rects = controls.map(control => control.closest('.chart-choice, .habit-option-card').getBoundingClientRect())
	event.preventDefault()
	event.stopPropagation()
	const target = controls[choiceInDirection(rects, controls.indexOf(current), event.key)]
	if (target && target !== current) {
		target.focus()
		target.click()
	}
}

export function navigateChoiceTitle(event, form, titleSelector, choiceSelector, groupSelector) {
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
	const title = form?.querySelector(titleSelector)
	const group = form?.querySelector(choiceSelector)?.closest(groupSelector)
	if (!title || !group) return
	let target
	if (event.target === title) {
		const caretOnly = title.selectionStart === title.selectionEnd
		const leave = event.key === 'Tab' || event.key === 'ArrowDown'
			|| (caretOnly && event.key === 'ArrowLeft' && title.selectionStart === 0)
			|| (caretOnly && event.key === 'ArrowRight' && title.selectionEnd === title.value.length)
		if (leave) target = group.querySelector(`${choiceSelector}[tabindex="0"]`)
	} else if (event.key === 'ArrowUp' && group.contains(event.target)) {
		const choices = [...group.querySelectorAll(choiceSelector)]
		const index = choices.indexOf(event.target)
		const rects = choices.map(choice => choice.closest('.chart-choice, .habit-option-card').getBoundingClientRect())
		if (index >= 0 && choiceInDirection(rects, index, event.key) === index) target = title
	}
	if (target) {
		event.preventDefault()
		event.stopPropagation()
		target.focus()
	}
}

// Within a choice grid, arrows retain their spatial selection behavior. At its
// top/bottom edge, move focus to the adjacent form control without selecting it.
export function navigateDialogArrows(event) {
	if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
	if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
	const current = event.target.closest('input, select, textarea, button, [role="radio"]')
	const dialog = current?.closest('[role="dialog"]')
	if (!dialog || !current) return
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight'
	const visible = control => !control.disabled && control.getClientRects().length && getComputedStyle(control).visibility !== 'hidden'
	const group = current.matches('input[type="radio"], [role="radio"]') ? current.closest('fieldset, [role="radiogroup"]') : null
	if (group) {
		const choices = [...group.querySelectorAll('input[type="radio"], [role="radio"]')].filter(visible)
		const index = choices.indexOf(current)
		const rects = choices.map(choice => (choice.closest('.chart-choice, .habit-option-card') || choice).getBoundingClientRect())
		if (!vertical || choiceInDirection(rects, index, event.key) !== index) return
	} else if (current.matches('select')) {
		// Up/Down selects options; Left/Right leaves the dropdown for another field.
		if (vertical) return
	} else if (current.matches('textarea, input[type="date"], input[type="number"]')) return
	else if (current.matches('input:not([type="checkbox"])') && !vertical) {
		if (current.selectionStart !== current.selectionEnd || current.selectionStart !== (forward ? current.value.length : 0)) return
	}
	const controls = [...dialog.querySelectorAll('input, select, textarea, button, [tabindex]')]
		.filter(control => control.tabIndex >= 0 && visible(control))
	const index = group ? controls.findIndex(control => group.contains(control)) : controls.indexOf(current)
	let target = index >= 0 ? controls[index + (forward ? 1 : -1)] : null
	const table = current.closest('.chart-source-table')
	if (table && vertical) {
		const firstHeader = table.querySelector('thead button, thead input:enabled')
		const firstSource = table.querySelector('tbody input:enabled')
		if (current.closest('thead')) {
			target = forward ? firstSource : controls[controls.indexOf(firstHeader) - 1]
		} else if (!forward && current === firstSource) target = firstHeader
	}
	if (!target) return
	event.preventDefault()
	event.stopPropagation()
	target.focus()
}

/**
 * Group item rects into top-to-bottom visual rows sorted left-to-right.
 */
export function groupVisualRows(rects) {
	if (!Array.isArray(rects) || !rects.length) return []
	const entries = rects.map((rect, index) => ({
		index,
		rect,
		centerX: (rect.left + rect.right) / 2,
		width: rect.right - rect.left,
		height: rect.bottom - rect.top,
	}))
	if (entries.every(entry => entry.width <= 0 && entry.height <= 0)) {
		return entries.map(entry => [entry])
	}
	const sorted = [...entries].sort((a, b) => (a.rect.top - b.rect.top) || (a.rect.left - b.rect.left))
	const rows = []
	let currentRow = []
	let rowTop = 0
	let rowBottom = 0
	for (const entry of sorted) {
		if (!currentRow.length) {
			currentRow = [entry]
			rowTop = entry.rect.top
			rowBottom = entry.rect.bottom
			continue
		}
		const overlap = Math.min(entry.rect.bottom, rowBottom) - Math.max(entry.rect.top, rowTop)
		const minHeight = Math.min(entry.height, rowBottom - rowTop)
		if (overlap > minHeight * 0.4) {
			currentRow.push(entry)
			rowTop = Math.min(rowTop, entry.rect.top)
			rowBottom = Math.max(rowBottom, entry.rect.bottom)
		} else {
			currentRow.sort((a, b) => a.rect.left - b.rect.left)
			rows.push(currentRow)
			currentRow = [entry]
			rowTop = entry.rect.top
			rowBottom = entry.rect.bottom
		}
	}
	if (currentRow.length) {
		currentRow.sort((a, b) => a.rect.left - b.rect.left)
		rows.push(currentRow)
	}
	return rows
}

/**
 * Resolve 2D visual-row keyboard navigation targets across toolbars and lists.
 */
export function menuNavigationTarget(rects, currentIndex, direction, options = {}) {
	if (!Array.isArray(rects) || !rects.length) return null
	const { preferredX = null, wrapHorizontal = false } = options
	const rows = groupVisualRows(rects)
	if (currentIndex < 0) {
		if (direction === 'down') {
			return { index: rows[0][0].index, preferredX: null, inMultiItemRow: rows[0].length > 1 }
		}
		if (direction === 'up') {
			const lastRow = rows[rows.length - 1]
			return { index: lastRow[0].index, preferredX: null, inMultiItemRow: lastRow.length > 1 }
		}
		return null
	}
	let rowIdx = -1
	let colIdx = -1
	for (let r = 0; r < rows.length; r++) {
		const c = rows[r].findIndex(item => item.index === currentIndex)
		if (c >= 0) {
			rowIdx = r
			colIdx = c
			break
		}
	}
	if (rowIdx < 0) return null
	const currentRow = rows[rowIdx]
	const currentItem = currentRow[colIdx]
	if (direction === 'right' || direction === 'left') {
		if (currentRow.length <= 1) return null
		const nextCol = direction === 'right' ? colIdx + 1 : colIdx - 1
		if (nextCol >= 0 && nextCol < currentRow.length) {
			const chosen = currentRow[nextCol]
			return { index: chosen.index, preferredX: chosen.centerX, inMultiItemRow: true }
		}
		if (wrapHorizontal) {
			const chosen = currentRow[(nextCol + currentRow.length) % currentRow.length]
			return { index: chosen.index, preferredX: chosen.centerX, inMultiItemRow: true }
		}
		return null
	}
	if (direction !== 'down' && direction !== 'up') return null
	const step = direction === 'down' ? 1 : -1
	const nextRowIdx = (rowIdx + step + rows.length) % rows.length
	const wrapped = (direction === 'down' && rowIdx === rows.length - 1 && nextRowIdx === 0)
		|| (direction === 'up' && rowIdx === 0 && nextRowIdx === rows.length - 1)
	const nextRow = rows[nextRowIdx]
	if (nextRow.length === 1) {
		const chosen = nextRow[0]
		const nextPreferredX = wrapped ? null : (currentRow.length > 1 ? currentItem.centerX : preferredX)
		return { index: chosen.index, preferredX: nextPreferredX, inMultiItemRow: false }
	}
	const targetX = wrapped ? null : (currentRow.length > 1 ? currentItem.centerX : preferredX)
	let chosen = nextRow[0]
	if (targetX != null) {
		chosen = [...nextRow].sort((a, b) =>
			Math.abs(a.centerX - targetX) - Math.abs(b.centerX - targetX) || a.rect.left - b.rect.left,
		)[0]
	}
	return { index: chosen.index, preferredX: chosen.centerX, inMultiItemRow: true }
}
