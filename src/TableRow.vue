<script setup>
import { inheritTableScroll } from './services/table-scroll.js'
import { isMobileMenuViewport, menuPlacementStyle, mobileSheetPlacement, visibleViewport } from './services/menu-placement.js'
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextArea from '@nextcloud/vue/components/NcTextArea'
import OpenInNewIcon from 'vue-material-design-icons/OpenInNew.vue'
import { noteLinks } from './services/markdown.js'
import { fileOpenUrl } from './services/file-reference-lookup.js'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DotsHorizontalIcon from 'vue-material-design-icons/DotsHorizontal.vue'
import TableRowPlusAfterIcon from 'vue-material-design-icons/TableRowPlusAfter.vue'
import TableRowPlusBeforeIcon from 'vue-material-design-icons/TableRowPlusBefore.vue'
import PageLayoutHeaderIcon from 'vue-material-design-icons/PageLayoutHeader.vue'
import SigmaIcon from 'vue-material-design-icons/Sigma.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import TableColumnPlusAfterIcon from 'vue-material-design-icons/TableColumnPlusAfter.vue'
import TableColumnRemoveIcon from 'vue-material-design-icons/TableColumnRemove.vue'
import PaletteOutlineIcon from 'vue-material-design-icons/PaletteOutline.vue'
import BorderAllIcon from 'vue-material-design-icons/BorderAll.vue'
import ArrowExpandHorizontalIcon from 'vue-material-design-icons/ArrowExpandHorizontal.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import ArrowTopRightIcon from 'vue-material-design-icons/ArrowTopRight.vue'
import ArrowLeftIcon from 'vue-material-design-icons/ArrowLeft.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import { MENU_COLORS } from './services/palette-labels.js'
import { lineColorClass } from './services/line-colors.js'
import { FOOTER_OPTIONS, TABLE_CELL_MAX, TABLE_COLUMN_MAX, tableCellAtVerticalEdge } from './services/table-rows.js'
import { TABLE_CELL_MIN_WIDTH, TABLE_WIDTH_OPTIONS, tableWidthRatio } from './services/table-layout.js'
import { TABLE_BORDER_NONE, isTableBorder } from './services/table-borders.js'
import { TABLE_FILL_CLEAR, TABLE_FILL_HEADER, TABLE_FILL_WHITE, isTableColor } from './services/table-colors.js'
import { flashResult, startResultDrag } from './services/clipboard.js'
import { referenceToken } from './services/line-references.js'
import { parseTableCellClipboard, TablePasteError } from './services/table-paste.js'
import { showError } from './services/notifications.js'
import { tableCell } from './services/table-rows.js'
import { tableMenuTarget } from './services/table-menu-navigation.js'

const props = defineProps({
	lineId: { type: String, required: true },
	role: { type: String, required: true },
	kind: { type: String, default: 'sum' },
	columns: { type: Number, default: 1 },
	cells: { type: Array, default: () => [] },
	warning: { type: String, default: '' },
	hint: { type: String, default: '' },
	error: { type: String, default: '' },
	readonly: { type: Boolean, default: false },
	color: { type: String, default: null },
	border: { type: String, default: null },
	width: { type: String, default: null },
	activeFooters: { type: Array, default: () => ['sum'] },
	hasCol0Calc: { type: Boolean, default: false },
})
const emit = defineEmits(['cell', 'paste-cells', 'leave', 'add', 'below', 'above', 'header', 'sum', 'toggle-footer', 'remove', 'column', 'plain', 'paragraph', 'history', 'step', 'color', 'border', 'width', 'resize', 'use-result', 'insert-reference', 'row-actions'])
const widthLabels = computed(() => ({
	narrow: t('cocalculator', 'Narrow'),
	normal: t('cocalculator', 'Normal (default)'),
	wide: t('cocalculator', 'Wide'),
	full: t('cocalculator', 'Full width'),
}))
const footerLabels = computed(() => ({
	sum: t('cocalculator', 'Sum'),
	average: t('cocalculator', 'Average'),
	median: t('cocalculator', 'Median'),
	min: t('cocalculator', 'Minimum'),
	max: t('cocalculator', 'Maximum'),
	count: t('cocalculator', 'Count'),
}))
// Keep the native textarea as the editor. The preview places each link action
// after its label, including when a cell contains several links or lines.
const linkedParts = computed(() => props.cells.map(({ source }) => {
	if (props.role === 'footer' || !source || !/https?:\/\/|\]\(/i.test(source)) return []
	const links = noteLinks(source)
	if (!links.length) return []
	const parts = []
	let end = 0
	for (const link of links) {
		if (end < link.from) parts.push({ from: end, text: source.slice(end, link.from) })
		parts.push({ from: link.labelFrom, text: source.slice(link.labelFrom, link.labelTo), href: link.fileId ? fileOpenUrl(link.fileId) : link.url })
		end = link.to
	}
	if (end < source.length) parts.push({ from: end, text: source.slice(end) })
	return parts
}))

function editLinkPreview(event) {
	if (props.readonly || event.target.closest('a')) return
	const preview = event.currentTarget.closest('.table-cell-links')
	const input = preview.closest('.table-cell').querySelector('.table-cell-input')
	const position = document.caretPositionFromPoint?.(event.clientX, event.clientY)
	const range = position ? null : document.caretRangeFromPoint?.(event.clientX, event.clientY)
	const node = position?.offsetNode ?? range?.startContainer
	const part = node?.parentElement?.closest('[data-cell-offset]')
	const caret = part && preview.contains(part)
		? Number(part.dataset.cellOffset) + (position?.offset ?? range.startOffset)
		: input.value.length
	input.focus()
	input.setSelectionRange(caret, caret)
}
const footerLabel = computed(() => footerLabels.value[props.kind] || footerLabels.value.sum)
function toggleFooter(kind) {
	if (props.readonly) return
	emit('toggle-footer', kind)
	finishPicker()
}
const root = ref(null)
const addButton = ref(null)
const paragraphButton = ref(null)
const deleteButton = ref(null)
const menuButton = ref(null)
const closeButton = ref(null)
const menuPanel = ref(null)
const menuOpen = ref(false)
const mobileMenu = ref(false)
const colorsShown = ref(false)
const bordersShown = ref(false)
const widthsShown = ref(false)
const footersShown = ref(false)

function openFootersSubmenu() {
	footersShown.value = true
	colorsShown.value = false
	bordersShown.value = false
	widthsShown.value = false
	nextTick(() => {
		placeMenu()
		menuPanel.value?.querySelector('.table-menu-back-btn')?.focus()
	})
}
function backFromFootersSubmenu() {
	footersShown.value = false
	nextTick(() => {
		placeMenu()
		menuPanel.value?.querySelector('.table-menu-submenu-toggle')?.focus()
	})
}
const widthStyle = computed(() => ({
	'--table-preferred-width': `${tableWidthRatio(props.columns || 1, props.width) * 100}%`,
	'--table-min-width': `calc(${props.columns || 1} * var(--cocalculator-table-cell-min-width, ${TABLE_CELL_MIN_WIDTH}px))`,
}))
const borderClass = computed(() => isTableBorder(props.border) && props.border !== TABLE_BORDER_NONE ? `row-color-${props.border}` : null)
const borderColor = computed(() => props.border === TABLE_BORDER_NONE ? 'transparent' : borderClass.value ? 'color-mix(in srgb, var(--color-main-background) 50%, var(--palette-accent))' : undefined)
const menuStyle = ref({})
const roleFill = () => TABLE_FILL_WHITE
const selectedFill = computed(() => isTableColor(props.color) ? props.color : roleFill())
const colorClass = computed(() => {
	if (props.color === TABLE_FILL_WHITE) return 'table-row-white'
	if (props.color === TABLE_FILL_HEADER) return 'table-row-header-fill'
	if (props.color === TABLE_FILL_CLEAR) return 'table-row-clear'
	return lineColorClass(props.color)
})
let action = ''
let holdToken = 0
let tabbing = false
let returnFocusTarget = null

watch(() => props.cells.map(cell => cell.source).join('\u0001'), () => {
	const cells = root.value?.querySelectorAll('.table-cell') || []
	props.cells.forEach((cell, index) => {
		const input = cells[index]?.querySelector('.table-cell-input')
		if (input && document.activeElement !== input && input.value !== cell.source) input.value = cell.source
	})
	nextTick(() => emit('resize'))
})

function hold(next) {
	action = next
	// The row widget stays mounted. Cover the focus move and its animation-frame fallback.
	const token = ++holdToken
	requestAnimationFrame(() => requestAnimationFrame(() => { if (holdToken === token) action = '' }))
}
function addRow(event) {
	event.preventDefault()
	if (props.readonly) return
	if (action) return
	hold('add')
	emit('add')
}
function insertParagraph(event) {
	event?.preventDefault?.()
	choose('paragraph')
}
function deleteRow(event) {
	event?.preventDefault?.()
	choose('delete')
}
function isActionButton(target) {
	return target === addButton.value || target === paragraphButton.value || target === deleteButton.value || target === menuButton.value
}
function requestPlain(event) {
	if (event?.key === 'Escape') event.preventDefault()
	if (action) return
	hold('plain')
	emit('plain')
}
function outsidePointer(event) {
	if (action || !isActionButton(document.activeElement) || root.value?.contains(event.target)) return
	if (event.target?.closest?.('.cocalculator-table-menu, .table-row-menu')) return
	// A click in the editor places the caret. focusout handles that afterwards.
	if (event.target?.closest?.('.cm-editor')) return
	requestPlain()
}
function watchOutside(listen) {
	document[listen ? 'addEventListener' : 'removeEventListener']('pointerdown', outsidePointer, true)
}
function focusout(event) {
	if (tabbing || action || !isActionButton(event.target)) return
	if (root.value?.contains(event.relatedTarget)) return
	if (event.relatedTarget?.closest?.('.table-cell-input, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu, .cocalculator-table-menu, .table-sum, .table-sum-action')) return
	requestPlain(event)
}
function rowControls(line) {
	if (!line?.classList.contains('line-table')) return []
	return [...line.querySelectorAll('.table-cell-input, .table-cell-link, .table-sum.result-action, .table-sum-action, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu')]
}
function neighboringControl(direction) {
	let line = root.value?.closest('.cm-line')
	line = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	while (line?.classList.contains('line-table')) {
		const controls = rowControls(line)
		const field = direction < 0 ? controls.at(-1) : controls[0]
		if (field) return field
		line = direction < 0 ? line.previousElementSibling : line.nextElementSibling
	}
	return null
}
function placeMenu() {
	mobileMenu.value = isMobileMenuViewport(window)
	const swatch = resolvedSwatch()
	const themeStyle = {
		// The menu is teleported. Copy the resolved area colors so Weiß and Hellgrau match the sheet.
		...(swatch.paper ? { '--color-main-background': swatch.paper } : {}),
		...(swatch.text ? { '--color-main-text': swatch.text, color: swatch.text } : {}),
		...swatch.theme,
		...(swatch.border ? { '--color-border-dark': swatch.border } : {}),
		...(swatch.gray ? { '--cocalculator-header-background': swatch.gray } : {}),
	}
	if (mobileMenu.value) {
		menuStyle.value = {
			...menuPlacementStyle(mobileSheetPlacement(visibleViewport(window))),
			...themeStyle,
		}
		return
	}
	const rect = menuButton.value?.getBoundingClientRect()
	if (!rect) return
	const width = 260
	const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
	const roomBelow = window.innerHeight - rect.bottom - 12
	const roomAbove = rect.top - 12
	const expected = footersShown.value ? 320 : (colorsShown.value || bordersShown.value || widthsShown.value ? 580 : 380)
	const below = roomBelow >= expected || roomBelow >= roomAbove
	menuStyle.value = {
		left: `${left}px`, width: `${width}px`, maxHeight: `${Math.max(80, below ? roomBelow : roomAbove)}px`, overflowY: 'auto',
		...(below ? { top: `${rect.bottom + 4}px`, bottom: 'auto' } : { top: 'auto', bottom: `${window.innerHeight - rect.top + 4}px` }),
		...themeStyle,
	}
}
function resolvedSwatch() {
	if (!root.value) return {}
	const probe = document.createElement('span')
	probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
	root.value.appendChild(probe)
	const read = (variable, property) => {
		probe.style[property] = `var(${variable})`
		return getComputedStyle(probe)[property]
	}
	const paper = read('--color-main-background', 'backgroundColor')
	const gray = read('--cocalculator-header-background', 'backgroundColor')
	const border = read('--color-border-dark', 'color')
	const text = read('--color-main-text', 'color')
	const theme = Object.fromEntries(['--color-text-maxcontrast', '--color-border', '--color-background-hover', '--color-background-dark'].map(variable => [variable, read(variable, 'color')]))
	probe.remove()
	return { paper, gray, border, text, theme }
}
function closeMenu() { menuOpen.value = false }
watch(() => props.readonly, readonly => { if (readonly) closeMenu() })
function menuScroll(event) { if (!mobileMenu.value && !menuPanel.value?.contains(event.target)) closeMenu() }
function menuPointer(event) {
	if (menuButton.value?.contains(event.target) || menuPanel.value?.contains(event.target)) return
	closeMenu()
}
function watchMenu(listen) {
	document[listen ? 'addEventListener' : 'removeEventListener']('pointerdown', menuPointer, true)
	window[listen ? 'addEventListener' : 'removeEventListener']('scroll', menuScroll, true)
	window[listen ? 'addEventListener' : 'removeEventListener']('resize', placeMenu)
	window.visualViewport?.[listen ? 'addEventListener' : 'removeEventListener']('resize', placeMenu)
	window.visualViewport?.[listen ? 'addEventListener' : 'removeEventListener']('scroll', placeMenu)
}
watch(menuOpen, open => {
	if (!open) { footersShown.value = false; colorsShown.value = false; bordersShown.value = false; widthsShown.value = false; watchMenu(false); return }
	placeMenu()
	watchMenu(true)
	requestAnimationFrame(() => {
		if (mobileMenu.value) closeButton.value?.$el?.focus({ preventScroll: true })
		else menuPanel.value?.querySelector('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)')?.focus()
	})
})
watch([colorsShown, bordersShown, widthsShown, footersShown], () => {
	if (!menuOpen.value) return
	nextTick(() => placeMenu())
})
onMounted(() => nextTick(() => inheritTableScroll(root.value)))
onBeforeUnmount(() => { watchOutside(false); watchMenu(false) })
function choose(name) {
	if (props.readonly) return
	if (name === 'above' && props.role === 'header') return
	if (name === 'header' && props.role === 'header') return
	if (name === 'sum' && props.role !== 'row') return
	if (name === 'add-column' && props.columns >= TABLE_COLUMN_MAX) return
	if (name === 'remove-column' && props.columns <= 2) return
	closeMenu()
	if (name === 'paragraph') emit('paragraph')
	else if (name === 'below') emit('below')
	else if (name === 'above') emit('above')
	else if (name === 'header') emit('header')
	else if (name === 'sum') emit('sum')
	else if (name === 'delete') emit('remove')
	else emit('column', name === 'add-column' ? 1 : -1)
}
function pickColor(next) {
	if (props.readonly) return
	const chosen = selectedFill.value === next ? roleFill() : next
	const stored = chosen === roleFill() ? null : chosen
	if ((props.color || null) !== stored) emit('color', stored)
	finishPicker()
}
function pickBorder(next) {
	if (props.readonly) return
	if (!isTableBorder(next)) return
	emit('border', props.border === next ? null : next)
	finishPicker()
}
function pickWidth(next) {
	if (props.readonly) return
	const width = next === 'normal' ? null : next
	if ((props.width || null) !== width) emit('width', width)
	finishPicker()
}
function closePicker() {
	const trigger = menuPanel.value?.querySelector('[data-table-picker][aria-expanded="true"]')
	if (!trigger) return false
	colorsShown.value = false
	bordersShown.value = false
	widthsShown.value = false
	trigger.focus()
	return true
}
function restoreMenuFocus() {
	const target = returnFocusTarget || menuButton.value
	if (target instanceof HTMLElement && target.isConnected && target.offsetParent !== null) {
		target.focus({ preventScroll: true })
	}
}
function finishPicker() {
	closeMenu()
	nextTick(() => restoreMenuFocus())
}
function focusTableInput(input, caret) {
	if (!(input instanceof HTMLTextAreaElement)) return false
	const place = () => {
		if (document.activeElement !== input) return
		const pos = caret === 'start' ? 0 : input.value.length
		input.setSelectionRange(pos, pos)
	}
	input.focus()
	place()
	queueMicrotask(place)
	return document.activeElement === input
}
function focusTableControl(control, caret) {
	if (!(control instanceof HTMLElement)) return false
	// Leaving the plus otherwise ends the table. Hold that off while focus moves on.
	tabbing = true
	queueMicrotask(() => { tabbing = false })
	if (control.classList.contains('table-cell-input')) return focusTableInput(control, caret)
	control.focus()
	return document.activeElement === control
}
function adjacentRowControl(direction) {
	const line = root.value?.closest('.cm-line')
	const next = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	if (!next?.classList.contains('line-table')) return false
	const controls = rowControls(next)
	return focusTableControl(direction < 0 ? controls.at(-1) : controls[0], direction < 0 ? 'end' : 'start')
}
// Fields, the plus, paragraph, delete and the row menu are one path. Right
// leaves the last field through those buttons into the next row. Left reverses it.
function moveHorizontally(event) {
	if (menuOpen.value || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return false
	const forward = event.key === 'ArrowRight'
	const input = event.target?.classList?.contains('table-cell-input') ? event.target : null
	const button = event.target?.classList?.contains('table-cell-link') || event.target === addButton.value || event.target === paragraphButton.value || event.target === deleteButton.value || event.target === menuButton.value || event.target?.classList?.contains('table-sum') || event.target?.classList?.contains('table-sum-action') ? event.target : null
	if (!input && !button) return false
	if (input) {
		const collapsed = input.selectionStart != null && input.selectionStart === input.selectionEnd
		const atStart = collapsed && input.selectionStart === 0
		const atEnd = collapsed && input.selectionStart === input.value.length
		if (forward ? !atEnd : !atStart) return false
	}
	const controls = rowControls(root.value?.closest('.cm-line'))
	const index = controls.indexOf(input || button)
	const neighbor = controls[index + (forward ? 1 : -1)]
	event.preventDefault()
	if (neighbor) focusTableControl(neighbor, forward ? 'start' : 'end')
	else if (!adjacentRowControl(forward ? 1 : -1) && (forward ? button === menuButton.value : index === 0)) emit('step', forward ? 1 : -1)
	return true
}
function neighborRowCell(direction, column) {
	const line = root.value?.closest('.cm-line')
	const next = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	if (!next?.classList.contains('line-table')) return false
	const cells = next.querySelectorAll('.table-cell')
	const index = Math.min(Math.max(column, 0), cells.length - 1)
	const control = cells[index]?.querySelector('.table-cell-input, .table-cell-link, .table-sum.result-action') || next.querySelector('.table-sum.result-action')
	if (control) return focusTableControl(control, 'end')
	const menu = next.querySelector('.table-row-menu')
	if (!(menu instanceof HTMLElement)) return false
	menu.dataset.tableColumn = String(Math.max(column, 0))
	menu.focus()
	return document.activeElement === menu
}
// Left and right stay inside the field until the caret is at an edge.
// Up and down keep the column. A sum has no fields, so it focuses its menu.
function moveTableCell(event) {
	if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	if (moveHorizontally(event)) return true
	const input = event.target?.classList?.contains('table-cell-input') ? event.target : null
	if (input) {
		if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			const index = [...root.value.querySelectorAll('.table-cell')].indexOf(input.closest('.table-cell'))
			const direction = event.key === 'ArrowUp' ? -1 : 1
			if (!tableCellAtVerticalEdge(input.value, input.selectionStart, input.selectionEnd, direction)) return false
			event.preventDefault()
			if (index >= 0 && neighborRowCell(direction, index)) return true
			// No further table row in this direction, so the caret leaves the table.
			emit('step', direction)
			return true
		}
		if (event.key === 'Escape') {
			event.preventDefault()
			if (action !== 'plain') {
				hold('plain')
				emit('plain')
			}
			return true
		}
		return false
	}
	const onSum = event.target?.classList?.contains('table-sum') || event.target?.classList?.contains('table-sum-action')
	const onLink = event.target?.classList?.contains('table-cell-link')
	const onMenu = event.target === menuButton.value
	const onPlus = event.target === addButton.value || event.target === paragraphButton.value || event.target === deleteButton.value
	if (menuOpen.value || (!onSum && !onLink && !onMenu && !onPlus) || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return false
	if (onPlus && event.key === 'ArrowDown') return false
	event.preventDefault()
	const direction = event.key === 'ArrowUp' ? -1 : 1
	const cells = [...root.value.querySelectorAll('.table-cell')]
	const cellIndex = cells.indexOf(event.target.closest('.table-cell'))
	const stored = Number(menuButton.value?.dataset.tableColumn)
	const column = cellIndex >= 0 ? cellIndex : onMenu && Number.isInteger(stored) && stored >= 0 ? stored : Math.max(props.columns - 1, 0)
	if (!neighborRowCell(direction, column)) emit('step', direction)
	return true
}
function keydown(event) {
	if (event.isComposing || event.defaultPrevented) return
	// Let the textarea insert Shift+Enter natively; its input event updates one cell.
	if (event.key === 'Enter' && event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey && event.target?.classList?.contains('table-cell-input')) return
	if ((event.metaKey || event.ctrlKey) && !event.altKey && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		if (!props.readonly) emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
		return
	}
	if (event.key === 'Escape' && menuOpen.value && (event.target === menuButton.value || menuPanel.value?.contains(event.target))) {
		if (closePicker()) { event.preventDefault(); return }
		if (footersShown.value) {
			event.preventDefault()
			backFromFootersSubmenu()
			return
		}
		event.preventDefault()
		closeMenu()
		restoreMenuFocus()
		return
	}
	const inMenu = menuOpen.value && menuPanel.value?.contains(event.target)
	const menuKey = !event.altKey && !event.ctrlKey && !event.metaKey && (!event.shiftKey || event.key === 'Tab')
	if (inMenu && menuKey) {
		if (event.key === 'ArrowRight' && event.target.closest('.table-menu-submenu-toggle')) {
			event.preventDefault()
			openFootersSubmenu()
			return
		}
		if (event.key === 'ArrowLeft' && footersShown.value) {
			event.preventDefault()
			backFromFootersSubmenu()
			return
		}
		if (event.key === 'ArrowRight' && event.target.matches('[data-table-picker]')) {
			event.preventDefault()
			if (event.target.getAttribute('aria-expanded') !== 'true') event.target.click()
			nextTick(() => tableMenuTarget(menuPanel.value, event.target, 'Tab')?.focus())
			return
		}
		if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
			const target = tableMenuTarget(menuPanel.value, event.target, event.key, event.shiftKey)
			if (target) {
				event.preventDefault()
				if (target === event.target && event.key === 'ArrowLeft') closePicker()
				else target.focus()
				return
			}
		}
	}
	if (event.key === 'Escape' && isActionButton(event.target)) {
		if (event.target === menuButton.value && menuOpen.value) return
		event.preventDefault()
		if (action !== 'plain') {
			hold('plain')
			emit('plain')
		}
		return
	}
	if (moveTableCell(event)) return
	if (event.key === 'Tab' && !event.altKey && !event.metaKey && !event.ctrlKey) {
		const fromMenu = menuPanel.value?.contains(event.target)
		if (menuOpen.value) closeMenu()
		if (fromMenu && event.shiftKey) {
			event.preventDefault()
			menuButton.value?.focus()
			return
		}
		const controls = rowControls(root.value?.closest('.cm-line'))
		const current = controls.includes(event.target) ? event.target : fromMenu ? menuButton.value : event.target
		const index = controls.indexOf(current)
		if (event.shiftKey) {
			if (index > 0) {
				event.preventDefault()
				focusTableControl(controls[index - 1], 'end')
				return
			}
			const previous = neighboringControl(-1)
			if (previous) {
				event.preventDefault()
				focusTableControl(previous, 'end')
				return
			}
		} else if (index >= 0 && index < controls.length - 1) {
			event.preventDefault()
			focusTableControl(controls[index + 1], 'start')
			return
		} else {
			const next = neighboringControl(1)
			if (next) {
				event.preventDefault()
				focusTableControl(next, 'start')
				return
			}
		}
		const direction = event.shiftKey ? -1 : 1
		const line = root.value?.closest('.cm-line')
		const neighbor = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
		tabbing = true
		queueMicrotask(() => { tabbing = false })
		if (neighbor?.classList.contains('cm-line')) { event.preventDefault(); emit('step', direction) }
		return
	}
	if (event.target?.classList?.contains('table-cell-link') || event.target === menuButton.value || event.target?.classList?.contains('table-sum') || event.target?.classList?.contains('table-sum-action') || menuPanel.value?.contains(event.target)) return
	if (event.key !== 'Enter' || event.altKey || event.shiftKey || event.metaKey || event.ctrlKey) return
	event.preventDefault()
	if (event.target === addButton.value) { addRow(event); return }
	if (event.target === paragraphButton.value) { insertParagraph(event); return }
	if (event.target === deleteButton.value) { deleteRow(event); return }
	const inputs = [...root.value.querySelectorAll('.table-cell-input')]
	const index = inputs.indexOf(event.target)
	if (index >= 0 && index < inputs.length - 1) inputs[index + 1].focus()
	else if (addButton.value) addButton.value.focus()
	else if (menuButton.value) menuButton.value.focus()
	else emit('leave')
}
function cellInput(index, event) {
	emit('cell', index, event.target.value, event.inputType === 'deleteByCut' ? 'delete.cut' : 'input.type')
}
function cellBeforeInput(event) {
	if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return
	event.preventDefault()
	if (!props.readonly) emit('history', event.inputType === 'historyRedo' ? 'redo' : 'undo')
}
function pasteCell(index, event) {
	if (props.readonly) { event.preventDefault(); return }
	const text = event.clipboardData?.getData('text/plain')
	if (text == null) return
	event.preventDefault()
	try {
		const rows = parseTableCellClipboard(text)
		if (rows) { emit('paste-cells', index, rows); return }
		const input = event.target
		const insert = text.replace(/\r\n?/g, '\n')
		const value = input.value.slice(0, input.selectionStart) + insert + input.value.slice(input.selectionEnd)
		if (value.length > TABLE_CELL_MAX) throw new TablePasteError(t('cocalculator', 'A table cell can contain up to {max} characters.', { max: TABLE_CELL_MAX }))
		if (tableCell(value) !== value) throw new TablePasteError(t('cocalculator', 'This table cell contains unsupported control characters.'))
		const next = tableCell(value), caret = input.selectionStart + tableCell(insert).length
		emit('cell', index, next, 'input.paste')
		nextTick(() => { if (document.activeElement === input) input.setSelectionRange(caret, caret) })
	} catch (error) { showError(error.message) }
}
function label(index) {
	return props.role === 'header'
		? t('cocalculator', 'Column heading, column {column}', { column: index + 1 })
		: t('cocalculator', 'Cell content, column {column}: text or calculation', { column: index + 1 })
}
// The formatted result stays off the row. A tooltip shows it when it differs from the typed text.
function resultTitle(cell) {
	if (props.role !== 'row' || !cell?.result || cell.result === cell.source) return ''
	return t('cocalculator', 'Result: {value}', { value: cell.result })
}
function toggleMenu(event) {
	event.preventDefault()
	if (props.readonly) return
	if (!menuOpen.value) returnFocusTarget = menuButton.value || null
	menuOpen.value = !menuOpen.value
}
function openMenu(event) {
	if (props.readonly) return
	returnFocusTarget = event?.detail?.returnFocus || menuButton.value || null
	menuOpen.value = true
}
function openRowActions() {
	closeMenu()
	emit('row-actions')
}
function useSumResult(cell, event, insert = false) {
	if (!cell?.result || cell.error || (insert && props.readonly)) return
	const sumElement = event.currentTarget?.closest?.('.table-sum-wrap')?.querySelector?.('.table-sum') || event.currentTarget
	const customEvent = event.currentTarget !== sumElement ? new Proxy(event, {
		get(target, prop) {
			if (prop === 'currentTarget' || prop === 'target') return sumElement
			const value = target[prop]
			return typeof value === 'function' ? value.bind(target) : value
		}
	}) : event
	emit('use-result', { value: cell.sourceValue || cell.result, insert, event: customEvent })
}
function startSumDrag(cell, event) {
	if (props.readonly) { event.preventDefault(); return }
	if (!cell?.result || cell.error) return
	startResultDrag(event, cell.sourceValue || cell.result)
}
function sumKeyDown(cell, event) {
	if (event.key !== 'Enter' && event.key !== ' ') return
	event.preventDefault()
	useSumResult(cell, event, false)
}
function sumTitle(cell) {
	if (!cell?.result || cell.error) return undefined
	return `${cell.result}\n${props.readonly ? t('cocalculator', 'Click to copy') : t('cocalculator', 'Click to copy, double-click to insert or drag into position')}`
}
function sumReferenceId(index) {
	return `${props.lineId}_c${index + 1}`
}
function insertSumReference(index, event) {
	if (props.readonly) return
	const sumElement = event?.currentTarget?.closest?.('.table-sum-wrap')?.querySelector?.('.table-sum')
	if (sumElement) flashResult(sumElement, true)
	emit('insert-reference', sumReferenceId(index))
}
function startSumReferenceDrag(index, event) {
	startResultDrag(event, referenceToken(sumReferenceId(index)))
}
// A footer has no cell to edit. A click on the sum enters the row, same as focusing a cell.
function enterFooter(event) {
	if (props.role !== 'footer' || props.readonly || event.button !== 0) return
	if (event.target?.closest?.('.table-sum-action')) return
	const sum = event.target?.closest?.('.table-sum.result-action')
	if (sum instanceof HTMLElement) {
		sum.focus()
		return
	}
	event.preventDefault()
	menuButton.value?.focus()
}
</script>

<template>
	<span ref="root" class="table-line" :class="borderClass" :style="{ '--table-columns': String(columns || 1), '--table-border-color': borderColor, ...widthStyle }" @keydown.stop="keydown" @focusout="focusout" @copy.stop @cut.stop @paste.stop @beforeinput.stop="cellBeforeInput" @cocalculator-open-table-menu="openMenu">
		<span class="table-scroll">
			<span class="table-row" :class="[`table-row-${role}`, colorClass]" :data-table-line="lineId" @pointerdown="enterFooter">
				<span v-if="error" class="table-error">{{ error }}</span>
				<span v-else-if="hint" class="table-hint">{{ hint }}</span>
				<template v-else>
					<span v-for="(cell, index) in cells" :key="index" class="table-cell" :class="{ 'table-cell-linked': linkedParts[index]?.length }">
						<NcTextArea v-if="role !== 'footer' && !(readonly && linkedParts[index].length)"
							class="table-cell-field"
							input-class="table-cell-input"
							:label="role === 'header' ? t('cocalculator', 'Column heading') : t('cocalculator', 'Cell content')"
							:model-value="cell.source"
							:rows="Math.max(1, cell.source.split('\n').length)"
							resize="none"
							wrap="off"
							:readonly="readonly"
							:aria-label="label(index)"
							aria-keyshortcuts="Shift+Enter"
							:title="resultTitle(cell) || undefined"
							:maxlength="TABLE_CELL_MAX"
							autocomplete="off"
							spellcheck="false"
							@focus="$event.target.closest('.table-row').dataset.activeColumn = index"
							@input="cellInput(index, $event)"
							@paste="pasteCell(index, $event)" />
						<template v-else-if="role === 'footer'">
							<span v-if="cell.isLabel" class="table-sum table-sum-label">
								{{ footerLabel }}
							</span>
							<span v-else-if="cell.result && !cell.error" class="table-sum-wrap">
								<span
									class="table-sum result-action"
									role="button"
									tabindex="0"
									:draggable="!readonly"
									:aria-label="readonly ? t('cocalculator', 'Copy {footer} in column {column}: {value}', { footer: footerLabel, column: index + 1, value: cell.result }) : t('cocalculator', 'Copy, insert or drag {footer} in column {column}: {value}', { footer: footerLabel, column: index + 1, value: cell.result })"
									:title="sumTitle(cell)"
									@click="useSumResult(cell, $event, false)"
									@dblclick="useSumResult(cell, $event, true)"
									@keydown="sumKeyDown(cell, $event)"
									@dragstart="startSumDrag(cell, $event)">
									{{ cell.result }}
								</span>
								<span class="table-sum-actions">
									<button
										type="button"
										class="table-sum-action table-sum-copy-action"
										tabindex="0"
										:draggable="!readonly"
										:aria-label="t('cocalculator', 'Copy {footer} in column {column}: {value}', { footer: footerLabel, column: index + 1, value: cell.result })"
										:title="sumTitle(cell)"
										@pointerdown.stop
										@click.stop.prevent="useSumResult(cell, $event, false)"
										@dblclick.stop.prevent="useSumResult(cell, $event, true)"
										@keydown.enter.stop.prevent="useSumResult(cell, $event, false)"
										@keydown.space.stop.prevent="useSumResult(cell, $event, false)"
										@dragstart="startSumDrag(cell, $event)">
										<ContentCopyIcon :size="16" />
									</button>
									<button
										v-if="!readonly"
										type="button"
										class="table-sum-action table-sum-reference-action"
										tabindex="0"
										:draggable="!readonly"
										:aria-label="t('cocalculator', 'Insert {footer} in column {column} as a live reference', { footer: footerLabel, column: index + 1 })"
										:title="t('cocalculator', 'Insert a live reference at the cursor or drag it into position')"
										@pointerdown.stop
										@click.stop.prevent="insertSumReference(index, $event)"
										@keydown.enter.stop.prevent="insertSumReference(index, $event)"
										@keydown.space.stop.prevent="insertSumReference(index, $event)"
										@dragstart="startSumReferenceDrag(index, $event)">
										<ArrowTopRightIcon :size="16" />
									</button>
								</span>
							</span>
							<span
								v-else
								class="table-sum"
								:class="{ 'table-cell-error': cell.error }"
								:aria-label="t('cocalculator', '{footer} in column {column}: {value}', { footer: footerLabel, column: index + 1, value: cell.error || t('cocalculator', 'empty') })">
								{{ cell.error || '' }}
							</span>
						</template>
						<span v-if="linkedParts[index].length" class="table-cell-links" @click="editLinkPreview">
							<template v-for="part in linkedParts[index]" :key="part.from">
								<span v-if="!readonly || !part.href" :aria-hidden="readonly ? undefined : 'true'" :data-cell-offset="part.from" :class="{ 'table-link-text': part.href }" @click.stop="editLinkPreview">{{ part.text }}</span><a
									v-if="part.href" class="table-cell-link" :class="readonly ? 'table-link-text' : 'cm-note-link-open'"
									:href="part.href" :target="part.href.startsWith('mailto:') ? undefined : '_blank'" rel="noopener noreferrer"
									:title="readonly ? part.href : t('cocalculator', 'Open link')"
									:aria-label="readonly ? undefined : t('cocalculator', 'Open link: {url}', { url: part.href }, { escape: false, sanitize: false })"
									@mousedown="!readonly && $event.preventDefault()" @click.stop>
									<template v-if="readonly">{{ part.text }}</template>
									<OpenInNewIcon v-else :size="16" aria-hidden="true" />
								</a>
							</template>
						</span>
						<span v-if="role === 'row' && cell.error" class="table-cell-error">{{ cell.error }}</span>
					</span>
					<span v-if="warning" class="table-warning">{{ warning }}</span>
				</template>
			</span>
		</span>
		<button v-if="role !== 'footer' && !readonly" ref="addButton" class="table-add-row" type="button" tabindex="0" :aria-label="t('cocalculator', 'New row')" :title="t('cocalculator', 'New row')" @focus="watchOutside(true)" @blur="watchOutside(false)" @click="addRow">
			<PlusIcon :size="18" aria-hidden="true" />
		</button>
		<button v-if="role !== 'footer' && !readonly" ref="paragraphButton" class="table-paragraph-btn" type="button" tabindex="0" :aria-label="t('cocalculator', 'Add paragraph')" :title="t('cocalculator', 'Add paragraph')" @focus="watchOutside(true)" @blur="watchOutside(false)" @click="insertParagraph">
			<KeyboardReturnIcon :size="18" aria-hidden="true" />
		</button>
		<button v-if="role !== 'footer' && !readonly" ref="deleteButton" class="table-delete-btn" type="button" tabindex="0" :aria-label="t('cocalculator', 'Delete row')" :title="t('cocalculator', 'Delete row')" @focus="watchOutside(true)" @blur="watchOutside(false)" @click="deleteRow">
			<DeleteOutlineIcon :size="18" aria-hidden="true" />
		</button>
		<button v-if="!readonly" ref="menuButton" class="table-row-menu" type="button" tabindex="0" :aria-label="t('cocalculator', 'Row actions')" :title="t('cocalculator', 'Row actions')" aria-haspopup="menu" :aria-expanded="menuOpen" @focus="watchOutside(true)" @blur="watchOutside(false)" @click="toggleMenu">
			<DotsHorizontalIcon :size="18" aria-hidden="true" />
		</button>
		<span
			v-if="role === 'footer' && hasCol0Calc"
			class="table-footer-badge"
			aria-hidden="true">
			{{ footerLabel }}
		</span>
		<Teleport to="body">
			<div
				v-if="menuOpen && !readonly"
				ref="menuPanel"
				class="cocalculator-line-menu cocalculator-table-menu"
				:class="{ 'cocalculator-mobile-sheet': mobileMenu }"
				:role="mobileMenu ? 'dialog' : 'menu'"
				:aria-modal="mobileMenu ? 'true' : undefined"
				tabindex="-1"
				:aria-label="t('cocalculator', 'Row actions')"
				:style="menuStyle"
				@keydown.stop="keydown">
				<div v-if="mobileMenu" class="line-menu-mobile-header">
					<h2 class="line-menu-mobile-title">{{ t('cocalculator', 'Table row') }}</h2>
					<NcButton
						ref="closeButton"
						variant="tertiary-no-background"
						class="line-menu-mobile-close"
						:aria-label="t('cocalculator', 'Close')"
						:title="t('cocalculator', 'Close')"
						@click="closeMenu">
						<template #icon><CloseIcon :size="20" /></template>
					</NcButton>
				</div>
				<div class="line-menu-scroll-content">
				<template v-if="!footersShown">
					<template v-if="role === 'footer'">
						<NcButton
							class="table-menu-submenu-toggle"
							variant="tertiary"
							alignment="start"
							role="menuitem"
							:aria-expanded="footersShown"
							aria-haspopup="true"
							@click="openFootersSubmenu">
							<template #icon><SigmaIcon :size="20" /></template>
							<span class="table-menu-submenu-label">{{ t('cocalculator', 'Table footer') }}</span>
							<ChevronRightIcon :size="20" class="table-menu-submenu-arrow" aria-hidden="true" />
						</NcButton>
						<hr role="separator">
					</template>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="choose('paragraph')">
						<template #icon><KeyboardReturnIcon :size="20" /></template>{{ t('cocalculator', 'Insert paragraph below') }}</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="choose('below')">
						<template #icon><TableRowPlusAfterIcon :size="20" /></template>
						{{ t('cocalculator', 'Insert table row below') }}
					</NcButton>
					<NcButton v-if="role !== 'header'" variant="tertiary" alignment="start" role="menuitem" @click="choose('above')">
						<template #icon><TableRowPlusBeforeIcon :size="20" /></template>
						{{ t('cocalculator', 'Insert table row above') }}
					</NcButton>
					<NcButton v-if="role !== 'header'" variant="tertiary" alignment="start" role="menuitem" @click="choose('header')">
						<template #icon><PageLayoutHeaderIcon :size="20" /></template>
						{{ t('cocalculator', 'Insert table header') }}
					</NcButton>
					<NcButton v-if="role === 'row'" variant="tertiary" alignment="start" role="menuitem" @click="choose('sum')">
						<template #icon><SigmaIcon :size="20" /></template>
						{{ t('cocalculator', 'Insert table total') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" :disabled="columns >= TABLE_COLUMN_MAX" @click="choose('add-column')">
						<template #icon><TableColumnPlusAfterIcon :size="20" /></template>
						{{ t('cocalculator', 'Add column') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" :disabled="columns <= 2" @click="choose('remove-column')">
						<template #icon><TableColumnRemoveIcon :size="20" /></template>
						{{ t('cocalculator', 'Delete last column') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" data-table-picker :aria-expanded="colorsShown" @click="colorsShown = !colorsShown; bordersShown = false; widthsShown = false">
						<template #icon><PaletteOutlineIcon :size="20" /></template>
						{{ t('cocalculator', 'Change row color') }}
					</NcButton>
					<div v-if="colorsShown" class="line-color-picker" role="group" :aria-label="t('cocalculator', 'Row color')">
						<div class="line-color-options">
							<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Row color: white')" :title="t('cocalculator', 'White')" :aria-pressed="selectedFill === TABLE_FILL_WHITE" :tabindex="selectedFill === TABLE_FILL_WHITE ? 0 : -1" @click="pickColor(TABLE_FILL_WHITE)">
								<span class="line-color-swatch line-color-swatch-white"><CheckIcon v-if="selectedFill === TABLE_FILL_WHITE" :size="18" /></span>
							</NcButton>
							<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Row color: light gray')" :title="t('cocalculator', 'Light gray')" :aria-pressed="selectedFill === TABLE_FILL_HEADER" :tabindex="selectedFill === TABLE_FILL_HEADER ? 0 : -1" @click="pickColor(TABLE_FILL_HEADER)">
								<span class="line-color-swatch line-color-swatch-header"><CheckIcon v-if="selectedFill === TABLE_FILL_HEADER" :size="18" /></span>
							</NcButton>
							<NcButton v-for="option in MENU_COLORS" :key="option.id" variant="tertiary" :aria-label="t('cocalculator', 'Row color: {color}', { color: option.label })" :title="option.label" :aria-pressed="selectedFill === option.id" :tabindex="selectedFill === option.id ? 0 : -1" @click="pickColor(option.id)">
								<span class="line-color-swatch" :class="`row-color-${option.id}`"><CheckIcon v-if="selectedFill === option.id" :size="18" /></span>
							</NcButton>
						</div>
						<NcButton variant="tertiary" :aria-pressed="selectedFill === TABLE_FILL_CLEAR" :tabindex="selectedFill === TABLE_FILL_CLEAR ? 0 : -1" @click="pickColor(TABLE_FILL_CLEAR)">{{ t('cocalculator', 'No color') }}</NcButton>
					</div>
					<NcButton variant="tertiary" alignment="start" role="menuitem" data-table-picker :aria-expanded="bordersShown" @click="bordersShown = !bordersShown; colorsShown = false; widthsShown = false">
						<template #icon><BorderAllIcon :size="20" /></template>
						{{ t('cocalculator', 'Change border color') }}
					</NcButton>
					<div v-if="bordersShown" class="line-color-picker" role="group" :aria-label="t('cocalculator', 'Border')">
						<div class="line-color-options">
							<NcButton v-for="option in MENU_COLORS" :key="option.id" variant="tertiary" :aria-label="t('cocalculator', 'Border: {color}', { color: option.label })" :title="option.label" :aria-pressed="border === option.id" :tabindex="(border || MENU_COLORS[0].id) === option.id ? 0 : -1" @click="pickBorder(option.id)">
								<span class="line-color-swatch table-border-swatch" :class="`row-color-${option.id}`"><CheckIcon v-if="border === option.id" :size="18" /></span>
							</NcButton>
						</div>
						<NcButton variant="tertiary" :aria-pressed="border === TABLE_BORDER_NONE" :tabindex="border === TABLE_BORDER_NONE ? 0 : -1" @click="pickBorder(TABLE_BORDER_NONE)">{{ t('cocalculator', 'No border') }}</NcButton>
					</div>
					<template v-if="!mobileMenu">
						<NcButton variant="tertiary" alignment="start" role="menuitem" data-table-picker :aria-expanded="widthsShown" @click="widthsShown = !widthsShown; colorsShown = false; bordersShown = false">
							<template #icon><ArrowExpandHorizontalIcon :size="20" /></template>
							{{ t('cocalculator', 'Change row width') }}
						</NcButton>
						<div v-if="widthsShown" class="line-color-picker table-width-picker" role="group" :aria-label="t('cocalculator', 'Row width')">
							<NcButton v-for="option in TABLE_WIDTH_OPTIONS" :key="option.id" variant="tertiary" alignment="start" :aria-pressed="(width || 'normal') === option.id" :tabindex="(width || 'normal') === option.id ? 0 : -1" @click="pickWidth(option.id)">
								<template #icon><CheckIcon v-if="(width || 'normal') === option.id" :size="20" /></template>
								{{ widthLabels[option.id] }}
							</NcButton>
						</div>
					</template>
					<NcButton v-if="mobileMenu" variant="tertiary" alignment="start" role="menuitem" @click="openRowActions">
						<template #icon><DotsHorizontalIcon :size="20" /></template>
						{{ t('cocalculator', 'More row actions') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="choose('delete')">
						<template #icon><DeleteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Delete row') }}</NcButton>
				</template>
				<template v-else>
					<NcButton
						class="table-menu-back-btn"
						variant="tertiary"
						alignment="start"
						role="menuitem"
						:aria-label="t('cocalculator', 'Back to main menu')"
						@click="backFromFootersSubmenu">
						<template #icon><ArrowLeftIcon :size="20" /></template>
						{{ t('cocalculator', 'Table footer') }}
					</NcButton>
					<hr />
					<NcButton
						v-for="item in FOOTER_OPTIONS"
						:key="item.id"
						class="table-menu-footer-item"
						variant="tertiary"
						alignment="start"
						role="menuitemcheckbox"
						:aria-checked="activeFooters.includes(item.id)"
						@click="toggleFooter(item.id)">
						<template #icon>
							<CheckIcon v-if="activeFooters.includes(item.id)" :size="20" />
							<span v-else class="menu-icon-placeholder" />
						</template>
						{{ footerLabels[item.id] }}
					</NcButton>
				</template>
				</div>
			</div>
		</Teleport>
	</span>
</template>
