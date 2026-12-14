import { choiceInDirection } from './choice-navigation.js'

// A palette is one stop in the surrounding menu. Arrows within it follow its
// rendered geometry, without activating a color or changing the sheet.
export function tableMenuTarget(panel, current, key, shift = false) {
	if (!panel || !current) return
	const items = [...panel.querySelectorAll('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled), .line-color-picker')]
	const group = current.closest('.line-color-picker')
	const index = items.indexOf(group || current)
	const choices = group ? [...group.querySelectorAll('button:not(:disabled)')] : []
	if (group && key !== 'Tab') {
		const position = choices.indexOf(current)
		const next = choiceInDirection(choices.map(button => button.getBoundingClientRect()), position, key)
		if (next !== position) return choices[next]
		if (key !== 'ArrowUp' && key !== 'ArrowDown') return current
	}
	let next
	if (key === 'Home') next = items[0]
	else if (key === 'End') next = items.at(-1)
	else if (key === 'Tab' || key === 'ArrowUp' || key === 'ArrowDown') {
		const direction = key === 'ArrowUp' || key === 'Tab' && shift ? -1 : 1
		next = items[index + direction]
		// Tab leaves at the menu's ends; arrows wrap through the menu.
		if (!next && key !== 'Tab') next = direction > 0 ? items[0] : items.at(-1)
	}
	if (next?.matches('.line-color-picker')) return next.querySelector('button[aria-pressed="true"]:not(:disabled), button[tabindex="0"]:not(:disabled)') || next.querySelector('button:not(:disabled)')
	return next
}
