<script setup>
import { isMobileMenuViewport, keyboardReducesViewport, menuPlacementStyle, mobileSheetPlacement, shouldAvoidMobileAutoFocus, visibleViewport } from './services/menu-placement.js'
import { MobileSheetPortal } from './services/mobile-sheet-portal.js'
import { translate as t } from '@nextcloud/l10n'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcPopover from '@nextcloud/vue/components/NcPopover'
const NcEmojiPicker = defineAsyncComponent(() => import('@nextcloud/vue/components/NcEmojiPicker'))

import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import CopyWithResultsIcon from './CopyWithResultsIcon.vue'
import ArrowRightBoldOutlineIcon from 'vue-material-design-icons/ArrowRightBoldOutline.vue'
import ContentCutIcon from 'vue-material-design-icons/ContentCut.vue'
import ClipboardArrowDownOutlineIcon from 'vue-material-design-icons/ClipboardArrowDownOutline.vue'
import EmoticonOutlineIcon from 'vue-material-design-icons/EmoticonOutline.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import NoteTextOutlineIcon from 'vue-material-design-icons/NoteTextOutline.vue'
import PaletteOutlineIcon from 'vue-material-design-icons/PaletteOutline.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import ChartBarIcon from 'vue-material-design-icons/ChartBar.vue'
import CogOutlineIcon from 'vue-material-design-icons/CogOutline.vue'
import TableLargeIcon from 'vue-material-design-icons/TableLarge.vue'
import TableIcon from 'vue-material-design-icons/Table.vue'
import TableRowPlusBeforeIcon from 'vue-material-design-icons/TableRowPlusBefore.vue'
import TableRowPlusAfterIcon from 'vue-material-design-icons/TableRowPlusAfter.vue'
import TargetIcon from 'vue-material-design-icons/Target.vue'
import CounterIcon from 'vue-material-design-icons/Counter.vue'
import TimerOutlineIcon from 'vue-material-design-icons/TimerOutline.vue'
import PencilOutlineIcon from 'vue-material-design-icons/PencilOutline.vue'
import CodeTagsIcon from 'vue-material-design-icons/CodeTags.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import InformationOutlineIcon from 'vue-material-design-icons/InformationOutline.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import ArrowLeftIcon from 'vue-material-design-icons/ArrowLeft.vue'
import AlertCircleOutlineIcon from 'vue-material-design-icons/AlertCircleOutline.vue'
import FormatQuoteCloseIcon from 'vue-material-design-icons/FormatQuoteClose.vue'
import CheckboxMarkedOutlineIcon from 'vue-material-design-icons/CheckboxMarkedOutline.vue'
import FormatListBulletedIcon from 'vue-material-design-icons/FormatListBulleted.vue'
import FormatListNumberedIcon from 'vue-material-design-icons/FormatListNumbered.vue'
import MinusIcon from 'vue-material-design-icons/Minus.vue'
import ProgressCheckIcon from 'vue-material-design-icons/ProgressCheck.vue'
import TextBoxOutlineIcon from 'vue-material-design-icons/TextBoxOutline.vue'
import TableOfContentsIcon from 'vue-material-design-icons/TableOfContents.vue'
import CalculatorIcon from 'vue-material-design-icons/Calculator.vue'
import PercentIcon from 'vue-material-design-icons/Percent.vue'
import CalendarMonthOutlineIcon from 'vue-material-design-icons/CalendarMonthOutline.vue'
import ClockOutlineIcon from 'vue-material-design-icons/ClockOutline.vue'
import ScaleBalanceIcon from 'vue-material-design-icons/ScaleBalance.vue'
import FunctionVariantIcon from 'vue-material-design-icons/FunctionVariant.vue'
import CalendarTodayOutlineIcon from 'vue-material-design-icons/CalendarTodayOutline.vue'
import CalendarClockOutlineIcon from 'vue-material-design-icons/CalendarClockOutline.vue'
import AccountOutlineIcon from 'vue-material-design-icons/AccountOutline.vue'
import VariableIcon from 'vue-material-design-icons/Variable.vue'
import FlashOutlineIcon from 'vue-material-design-icons/FlashOutline.vue'
import SigmaIcon from 'vue-material-design-icons/Sigma.vue'
import FormatHeader1Icon from 'vue-material-design-icons/FormatHeader1.vue'
import FormatHeader2Icon from 'vue-material-design-icons/FormatHeader2.vue'
import FormatHeader3Icon from 'vue-material-design-icons/FormatHeader3.vue'
import PaperclipIcon from 'vue-material-design-icons/Paperclip.vue'
import ImageOutlineIcon from 'vue-material-design-icons/ImageOutline.vue'
import TableHeadersEyeIcon from 'vue-material-design-icons/TableHeadersEye.vue'
import SwapHorizontalIcon from 'vue-material-design-icons/SwapHorizontal.vue'
import FileDocumentOutlineIcon from 'vue-material-design-icons/FileDocumentOutline.vue'
import MagnifyIcon from 'vue-material-design-icons/Magnify.vue'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import LineMenuSection from './LineMenuSection.vue'
import LineMenuCatalogItems from './LineMenuCatalogItems.vue'
import RowColorPicker from './RowColorPicker.vue'
import FormatBoldIcon from 'vue-material-design-icons/FormatBold.vue'
import FormatItalicIcon from 'vue-material-design-icons/FormatItalic.vue'
import FormatUnderlineIcon from 'vue-material-design-icons/FormatUnderline.vue'
import FormatStrikethroughIcon from 'vue-material-design-icons/FormatStrikethrough.vue'
import FormatColorHighlightIcon from 'vue-material-design-icons/FormatColorHighlight.vue'
import FormatSuperscriptIcon from 'vue-material-design-icons/FormatSuperscript.vue'
import FormatSubscriptIcon from 'vue-material-design-icons/FormatSubscript.vue'
import LinkVariantIcon from 'vue-material-design-icons/LinkVariant.vue'
import TagOutlineIcon from 'vue-material-design-icons/TagOutline.vue'
import CommentOutlineIcon from 'vue-material-design-icons/CommentOutline.vue'
import EraserIcon from 'vue-material-design-icons/Eraser.vue'
import TabIcon from 'vue-material-design-icons/Tab.vue'
import ViewAgendaOutlineIcon from 'vue-material-design-icons/ViewAgendaOutline.vue'
import ViewColumnOutlineIcon from 'vue-material-design-icons/ViewColumnOutline.vue'
import ViewDashboardEditOutlineIcon from 'vue-material-design-icons/ViewDashboardEditOutline.vue'
import ViewDashboardOutlineIcon from 'vue-material-design-icons/ViewDashboardOutline.vue'
import ViewGridOutlineIcon from 'vue-material-design-icons/ViewGridOutline.vue'
import WindowMinimizeIcon from 'vue-material-design-icons/WindowMinimize.vue'
import WindowRestoreIcon from 'vue-material-design-icons/WindowRestore.vue'

import { MENU_COLORS } from './services/palette-labels.js'
import { rowActionItems, lineMenuSections, searchLineMenuCatalog } from './services/editor-catalog.js'
import { groupVisualRows, menuNavigationTarget } from './services/choice-navigation.js'

const StandaloneWrapper = (_, { slots }) => slots.default?.()

const iconMap = {
	Plus: PlusIcon,
	TableLarge: TableLargeIcon,
	Table: TableIcon,
	AlertCircleOutline: AlertCircleOutlineIcon,
	FormatQuoteClose: FormatQuoteCloseIcon,
	CheckboxMarkedOutline: CheckboxMarkedOutlineIcon,
	FormatListBulleted: FormatListBulletedIcon,
	FormatListNumbered: FormatListNumberedIcon,
	Minus: MinusIcon,
	ChartBar: ChartBarIcon,
	Target: TargetIcon,
	ProgressCheck: ProgressCheckIcon,
	Counter: CounterIcon,
	TimerOutline: TimerOutlineIcon,
	CodeTags: CodeTagsIcon,
	TextBoxOutline: TextBoxOutlineIcon,
	TableOfContents: TableOfContentsIcon,
	Calculator: CalculatorIcon,
	Percent: PercentIcon,
	CalendarMonthOutline: CalendarMonthOutlineIcon,
	ClockOutline: ClockOutlineIcon,
	ScaleBalance: ScaleBalanceIcon,
	FunctionVariant: FunctionVariantIcon,
	CalendarTodayOutline: CalendarTodayOutlineIcon,
	CalendarClockOutline: CalendarClockOutlineIcon,
	AccountOutline: AccountOutlineIcon,
	FormatHeader1: FormatHeader1Icon,
	FormatHeader2: FormatHeader2Icon,
	FormatHeader3: FormatHeader3Icon,
	Paperclip: PaperclipIcon,
	ImageOutline: ImageOutlineIcon,
	TableHeadersEye: TableHeadersEyeIcon,
	TableRowPlusAfter: TableRowPlusAfterIcon,
	TableRowPlusBefore: TableRowPlusBeforeIcon,
	SwapHorizontal: SwapHorizontalIcon,
	Sigma: SigmaIcon,
	Variable: VariableIcon,
	Magnify: MagnifyIcon,
	FileDocumentOutline: FileDocumentOutlineIcon,
	FlashOutline: FlashOutlineIcon,
	PaletteOutline: PaletteOutlineIcon,
	ContentCopy: ContentCopyIcon,
	CopyWithResults: CopyWithResultsIcon,
	ContentCut: ContentCutIcon,
	DeleteOutline: DeleteOutlineIcon,
	KeyboardReturn: KeyboardReturnIcon,
	ClipboardArrowDownOutline: ClipboardArrowDownOutlineIcon,
	NoteTextOutline: NoteTextOutlineIcon,
	PencilOutline: PencilOutlineIcon,
	ArrowRightBoldOutline: ArrowRightBoldOutlineIcon,
	ChevronRight: ChevronRightIcon,
	ChevronDown: ChevronDownIcon,
	CogOutline: CogOutlineIcon,
	InformationOutline: InformationOutlineIcon,
	FormatBold: FormatBoldIcon,
	FormatItalic: FormatItalicIcon,
	FormatUnderline: FormatUnderlineIcon,
	FormatStrikethrough: FormatStrikethroughIcon,
	FormatColorHighlight: FormatColorHighlightIcon,
	FormatSuperscript: FormatSuperscriptIcon,
	FormatSubscript: FormatSubscriptIcon,
	LinkVariant: LinkVariantIcon,
	TagOutline: TagOutlineIcon,
	CommentOutline: CommentOutlineIcon,
	Eraser: EraserIcon,
	ViewDashboardOutline: ViewDashboardOutlineIcon,
	ViewDashboardEditOutline: ViewDashboardEditOutlineIcon,
	WindowMinimize: WindowMinimizeIcon,
	WindowRestore: WindowRestoreIcon,
}

const AREA_LAYOUT_PRESETS = [
	{ id: 'grid', label: '2-Spalten', icon: ViewGridOutlineIcon },
	{ id: 'tabs', label: 'Tabs (Reiter)', icon: TabIcon },
	{ id: 'row', label: 'Nebeneinander', icon: ViewColumnOutlineIcon },
	{ id: 'column', label: 'Untereinander', icon: ViewAgendaOutlineIcon },
]

const props = defineProps({
	number: { type: Number, required: true },
	canDelete: { type: Boolean, required: true },
	canMove: { type: Boolean, default: false },
	canPaste: { type: Boolean, default: false },
	canNote: { type: Boolean, default: false },
	canFold: { type: Boolean, default: false },
	isFolded: { type: Boolean, default: false },
	hasChart: { type: Boolean, default: false },
	hasBar: { type: Boolean, default: false },
	tableRole: { type: String, default: null },
	hasTracker: { type: Boolean, default: false },
	hasCallout: { type: Boolean, default: false },
	canRename: { type: Boolean, default: false },
	hasNote: { type: Boolean, default: false },
	color: { type: String, default: null },
	actionFocus: { type: Function, default: () => false },
	placeholderContext: { type: Object, default: () => ({}) },
	symbols: { type: Array, default: () => [] },
	templates: { type: Array, default: () => [] },
	areaAlias: { type: String, default: 'A' },
	insertMenu: Boolean,
	insertionTarget: { type: String, default: 'empty' },
	standalone: { type: Boolean, default: false },
	externalQuery: { type: String, default: '' },
	menuStyle: { type: Object, default: () => ({}) },
	contextMenu: { type: Boolean, default: false },
	hasSelection: { type: Boolean, default: false },
	selectedText: { type: String, default: '' },
	// Getter for the area state so gutter-rendered menus stay reactive.
	areaActions: { type: Function, default: null },
})

const emit = defineEmits([
	'copy',
	'copy-with-results',
	'cut',
	'move',
	'paste',
	'delete',
	'note',
	'fold',
	'color',
	'rename',
	'bar',
	'edit-bar',
	'chart',
	'edit-chart',
	'table',
	'edit-table',
	'table-block',
	'table-header',
	'table-row-insert',
	'table-footer',
	'table-row',
	'tracker',
	'edit-tracker',
	'timer', 'counter',
	'code',
	'field',
	'variable-block',
	'callout',
	'edit-callout',
	'paragraph',
	'insert-snippet',
	'insert-template',
	'insert-file',
	'insert-image',
	'transform-line',
	'inline-format',
	'footnote',
	'area-action',
	'close',
	'clear-query',
])

const shown = ref(false)
const currentMenu = ref('main')
const colorsShown = ref(false)
const colorTrigger = ref(null)
const acting = ref(false)
const currentAction = ref(null)
const trigger = ref(null)
const closeButton = ref(null)
const menuElement = ref(null)
const searchInput = ref(null)
const isMobileSheet = ref(typeof window !== 'undefined' && isMobileMenuViewport(window))
const mobileSheetStyle = ref({})
const mobileHeaderTitle = computed(() => props.insertMenu
	? t('cocalculator', 'Insert element')
	: props.number
		? t('cocalculator', 'Row {line}', { line: props.number })
		: t('cocalculator', 'Row actions'))
const searchQuery = ref(props.externalQuery || '')
// Arrow navigation highlights an entry while DOM focus stays in the search field.
const navigatingFromSearch = ref(false)
const selectedIndex = ref(0)
const browsingIndex = ref(-1)
const browsingPreferredX = ref(null)
let outsideDismissal = false
let outsideTarget = null

const effectiveQuery = computed(() => {
	return String(searchQuery.value || '').trim().replace(/^\/+/, '').trim()
})

const isSearching = computed(() => effectiveQuery.value.length > 0)

const areaState = computed(() => props.areaActions?.() || null)

// Keep area options in the same order in the section, submenu and search.
const areaItems = computed(() => {
	const area = areaState.value
	if (!area) return []
	const items = [
		{ id: 'area-rename', action: 'rename', label: t('cocalculator', 'Rename area'), icon: 'PencilOutline' },
		{ id: 'area-add', action: 'add', label: t('cocalculator', 'Add calculation area'), icon: 'Plus', disabled: !area.canAdd },
	]
	if (area.canArrange) items.push({ id: 'area-arrange', action: 'open-submenu', value: 'area_arrange', label: t('cocalculator', 'Arrange area'), icon: 'ViewDashboardEditOutline' })
	items.push({ id: 'area-color', action: 'open-submenu', value: 'area_color', label: t('cocalculator', 'Area color'), aliases: [t('cocalculator', 'Change area color')], icon: 'PaletteOutline' })
	if (area.canCollapse) items.push({ id: 'area-collapse', action: 'collapse', label: area.collapsed ? t('cocalculator', 'Expand area') : t('cocalculator', 'Collapse area'), icon: area.collapsed ? 'WindowRestore' : 'WindowMinimize' })
	items.push(
		{ id: 'area-note', action: 'note', label: area.hasNote ? t('cocalculator', 'Edit area note') : t('cocalculator', 'Add area note'), icon: 'NoteTextOutline' },
		{ id: 'area-total', action: 'total', label: area.showTotal ? t('cocalculator', 'Hide grand total') : t('cocalculator', 'Show grand total'), icon: 'Sigma' },
	)
	if (area.canCopyResults) items.push({ id: 'area-copy-results', action: 'copy-results', label: t('cocalculator', 'Copy area with results'), icon: 'CopyWithResults' })
	if (area.canClear) items.push({ id: 'area-clear', action: 'clear', label: t('cocalculator', 'Clear area'), icon: 'Eraser' })
	if (area.canDelete) items.push({ id: 'area-delete', action: 'delete', label: t('cocalculator', 'Delete area'), icon: 'DeleteOutline', danger: true })
	return items.map(item => ({ ...item, kind: 'area', badge: t('cocalculator', 'Area'), keywords: t('cocalculator', 'Area options') }))
})

const searchResults = computed(() => {
	if (!isSearching.value) return []
	const matches = searchLineMenuCatalog(effectiveQuery.value, {
		insertionTarget: props.insertionTarget,
		areaItems: areaItems.value,
		symbols: props.symbols,
		areaAlias: props.areaAlias,
		templates: props.templates,
		placeholderContext: props.placeholderContext,
		canDelete: props.canDelete,
		canPaste: props.canPaste,
		canMove: props.canMove,
		canNote: props.canNote,
		canFold: props.canFold,
		isFolded: props.isFolded,
		canRename: props.canRename,
		tableRole: props.tableRole,
		hasChart: props.hasChart,
		hasBar: props.hasBar,
		hasTracker: props.hasTracker,
		hasCallout: props.hasCallout,
	})
	return matches
})

const catalogSections = computed(() => lineMenuSections(props))
const canInsertText = computed(() => ['empty', 'text'].includes(props.insertionTarget))
const activeCatalogGroup = computed(() => catalogSections.value.flatMap(section => section.groups ?? []).find(group => group.id === currentMenu.value))

const rowActions = computed(() => rowActionItems(props))

watch(() => props.externalQuery, val => {
	searchQuery.value = val || ''
	selectedIndex.value = 0
})

watch(searchQuery, () => { navigatingFromSearch.value = false })

watch(effectiveQuery, () => {
	colorsShown.value = false
	selectedIndex.value = 0
	browsingIndex.value = -1
	browsingPreferredX.value = null
	updateBrowsingHighlight()
})

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '')

function rememberOutsidePointer(event) {
	if (!trigger.value?.$el?.contains(event.target) && !menuElement.value?.contains(event.target) && !event.target.closest?.('.emoji-mart, .nc-emoji-picker, [data-floating-vue-portal]')) {
		outsideDismissal = true
		outsideTarget = event.target.closest?.('button, a[href], input, select, textarea, [contenteditable="true"], [tabindex]')
		if (props.standalone) {
			emit('close')
		}
	}
}

function followingMobileCaret() {
	return !props.contextMenu && keyboardReducesViewport(window)
}

function syncMobileViewport() {
	if (typeof window === 'undefined') return
	isMobileSheet.value = isMobileMenuViewport(window)
	mobileSheetStyle.value = isMobileSheet.value
		? menuPlacementStyle(mobileSheetPlacement(visibleViewport(window)))
		: {}
}

function handleTriggerClick(event) {
	if (props.tableRole && isMobileMenuViewport(window) && !shown.value) {
		emit('edit-table', event?.currentTarget || trigger.value?.$el || null)
		return
	}
	shown.value = !shown.value
}

function closeMenu() {
	if (props.standalone) emit('close')
	else shown.value = false
}

function handleScrollOutside(event) {
	if (isMobileSheet.value || followingMobileCaret()) return
	if (props.standalone && menuElement.value && !menuElement.value.contains(event.target)) {
		emit('close')
	}
}

function handleWindowResize() {
	syncMobileViewport()
	if (props.standalone && !isMobileSheet.value && !followingMobileCaret()) {
		emit('close')
	}
}

const returnFocus = () => {
	const button = trigger.value?.$el
	// The native focus trap finishes closing after the action's editor transaction.
	if (currentAction.value === 'pick-row-reference' && acting.value) return props.actionFocus()
	if (acting.value) return ['note', 'rename', 'bar', 'edit-bar', 'chart', 'edit-chart', 'table', 'edit-table', 'table-row', 'tracker', 'edit-tracker', 'timer', 'counter', 'code', 'variable-block', 'callout', 'edit-callout', 'paragraph', 'delete', 'cut', 'move', 'table-block', 'table-header', 'table-row-insert', 'table-footer', 'field', 'insert-file', 'insert-image', 'transform-line', 'inline-format', 'insert-template', 'area-action'].includes(currentAction.value) ? false : (currentAction.value === 'insert-snippet' || currentAction.value === 'footnote' ? false : props.actionFocus())
	if (!button?.isConnected) return false
	const focused = document.activeElement
	if (focused && focused !== document.body && focused !== button && !menuElement.value?.contains(focused)) return false
	if (outsideDismissal) return outsideTarget?.isConnected ? outsideTarget : false
	return button
}

watch(shown, open => {
	if (open) {
		syncMobileViewport()
		currentMenu.value = 'main'
		colorsShown.value = false
		acting.value = false
		searchQuery.value = ''
		selectedIndex.value = 0
		browsingIndex.value = -1
		browsingPreferredX.value = null
		outsideDismissal = false
		outsideTarget = null
		document.addEventListener('pointerdown', rememberOutsidePointer, true)
		if (isMobileSheet.value) {
			nextTick(() => closeButton.value?.$el?.focus({ preventScroll: true }))
		}
	} else {
		document.removeEventListener('pointerdown', rememberOutsidePointer, true)
		if (isMobileSheet.value && !acting.value && !outsideDismissal) {
			nextTick(() => {
				const target = returnFocus()
				if (target instanceof HTMLElement) target.focus({ preventScroll: true })
			})
		}
	}
})

watch(currentMenu, (next, previous) => {
	browsingIndex.value = -1
	browsingPreferredX.value = null
	updateBrowsingHighlight()
	nextTick(() => {
		const selector = next === 'main' ? `[data-submenu="${previous}"]` : '.line-menu-back-btn'
		const target = menuElement.value?.querySelector(selector)
		if (target) target.focus()
		else if (menuElement.value && !shouldAvoidMobileAutoFocus(window)) searchInput.value?.focus()
		else if (isMobileSheet.value) closeButton.value?.$el?.focus({ preventScroll: true })
	})
})

onMounted(() => {
	syncMobileViewport()
	window.addEventListener('resize', syncMobileViewport)
	window.visualViewport?.addEventListener('resize', syncMobileViewport)
	window.visualViewport?.addEventListener('scroll', syncMobileViewport)
	if (props.insertMenu) {
		if (!shouldAvoidMobileAutoFocus(window)) searchInput.value?.focus({ preventScroll: true })
		else if (isMobileSheet.value) nextTick(() => closeButton.value?.$el?.focus({ preventScroll: true }))
	} else if (props.contextMenu && isMobileSheet.value) {
		nextTick(() => closeButton.value?.$el?.focus({ preventScroll: true }))
	}
	if (props.standalone) {
		document.addEventListener('pointerdown', rememberOutsidePointer, true)
		document.addEventListener('scroll', handleScrollOutside, true)
		window.addEventListener('resize', handleWindowResize)
	}
})

onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', rememberOutsidePointer, true)
	document.removeEventListener('scroll', handleScrollOutside, true)
	window.removeEventListener('resize', handleWindowResize)
	window.removeEventListener('resize', syncMobileViewport)
	window.visualViewport?.removeEventListener('resize', syncMobileViewport)
	window.visualViewport?.removeEventListener('scroll', syncMobileViewport)
})

function clearSearch() {
	searchQuery.value = ''
	selectedIndex.value = 0
	if (props.standalone && !props.insertMenu) {
		emit('clear-query')
	} else {
		nextTick(() => searchInput.value?.focus())
	}
}

function handleMenuMouseDown(event) {
	if (props.standalone && !event.target.closest?.('.line-menu-search-input')) {
		event.preventDefault()
	}
}

function perform(action, position) {
	const insertsRow = [
		'chart', 'bar', 'table', 'table-block', 'table-header', 'table-row-insert', 'table-footer',
		'tracker', 'timer', 'counter', 'code', 'variable-block', 'callout', 'field', 'paragraph'
	].includes(action)
	if (!insertsRow) {
		if (action === 'copy' || action === 'cut') {
			if (!props.hasSelection && !props.canDelete) return
		} else if (action === 'paste') {
			if (!props.canPaste) return
		} else if (action === 'note' || action === 'color') {
			if (!props.canNote) return
		} else if (action === 'fold') {
			if (!props.canFold) return
		} else if (action === 'rename') {
			if (!props.canRename) return
		} else if (!props.canDelete) {
			return
		}
	}
	acting.value = true
	currentAction.value = action
	shown.value = false
	emit(action, position)
}

function performArea(action, value) {
	if (!areaState.value) return
	acting.value = true
	currentAction.value = 'area-action'
	shown.value = false
	emit('area-action', { action, value })
}

function performCode(language = 'plain') {
	acting.value = true
	currentAction.value = 'code'
	shown.value = false
	emit('code', language)
}

function performSnippet(text, block = false, selectName = false, variable = false) {
	acting.value = true
	currentAction.value = text === '@' ? 'pick-row-reference' : 'insert-snippet'
	shown.value = false
	emit('insert-snippet', { text, block, selectName, variable })
}


function performFootnote() {
	acting.value = true
	currentAction.value = 'footnote'
	shown.value = false
	emit('footnote')
}

function getNewVariableName() {
	const localNames = new Set((props.symbols || []).filter(s => s.alias === props.areaAlias).map(s => s.name))
	if (!localNames.has('variable')) return 'variable'
	let i = 1
	while (localNames.has(`variable_${i}`)) i++
	return `variable_${i}`
}

function createNewVariable() {
	const varName = getNewVariableName()
	acting.value = true
	currentAction.value = 'insert-snippet'
	shown.value = false
	emit('insert-snippet', { text: `${varName} = `, block: true, selectName: true })
}

function performTransform(type, language) {
	acting.value = true
	currentAction.value = 'transform-line'
	shown.value = false
	emit('transform-line', { type, lineNumber: props.number, language })
}

function performInlineFormat(item) {
	acting.value = true
	currentAction.value = 'inline-format'
	shown.value = false
	emit('inline-format', item)
}

function handleBlockItem(item) {
	if (item.customAction === 'file') {
		acting.value = true
		currentAction.value = 'insert-file'
		shown.value = false
		emit('insert-file')
	} else if (item.customAction === 'image') {
		acting.value = true
		currentAction.value = 'insert-image'
		shown.value = false
		emit('insert-image')
	} else if (item.customAction === 'code') {
		performCode(item.codeLanguage || 'plain')
	} else if (item.customAction) {
		perform(item.customAction)
	} else if (item.footnote) {
		performFootnote()
	} else if (item.snippet) {
		performSnippet(item.snippet, item.block ?? false)
	}
}

function handleEmojiSelect(emoji) {
	acting.value = true
	currentAction.value = 'insert-snippet'
	shown.value = false
	emit('insert-snippet', { text: emoji, block: false })
}

function handleTemplateSelect(template) {
	acting.value = true
	currentAction.value = 'insert-template'
	shown.value = false
	emit('insert-template', template)
}

function executeSearchItem(item) {
	if (!item) return false
	switch (item.kind) {
		case 'code-lang':
			performTransform('code', item.codeLanguage)
			return true
		case 'block':
			handleBlockItem(item.raw)
			return true
		case 'function':
			performSnippet(item.snippet, false)
			return true
		case 'total':
			performSnippet(item.snippet, item.block ?? false, item.selectName ?? false)
			return true
		case 'new-variable':
			createNewVariable()
			return true
		case 'variable':
			performSnippet(item.snippet, false, false, true)
			return true
		case 'data':
			performSnippet(item.value, false)
			return true
		case 'placeholder':
			performSnippet(item.snippet, false)
			return true
		case 'template':
			handleTemplateSelect(item.template)
			return true
		case 'transform':
			performTransform(item.transformType)
			return true
		case 'inline-format':
			performInlineFormat(item)
			return true
		case 'color':
			perform('color', item.colorId)
			return true
		case 'action':
			perform(item.action, item.position)
			return true
		case 'area':
			if (item.action === 'open-submenu') {
				if (isSearching.value && props.standalone && !props.insertMenu) emit('clear-query')
				searchQuery.value = ''
				currentMenu.value = item.value
			} else {
				performArea(item.action, item.value)
			}
			return true
		default:
			return false
	}
}

function getBrowsingButtons() {
	if (!menuElement.value) return []
	return [...menuElement.value.querySelectorAll('button[role="menuitem"]:not(:disabled)')].filter(
		btn => (typeof btn.checkVisibility === 'function' ? btn.checkVisibility() : btn.getClientRects().length > 0),
	)
}

function updateBrowsingHighlight() {
	if (!menuElement.value) return
	const buttons = getBrowsingButtons()
	buttons.forEach((btn, idx) => {
		btn.classList.toggle('is-keyboard-selected', idx === browsingIndex.value)
	})
	if (browsingIndex.value >= 0 && buttons[browsingIndex.value]) {
		buttons[browsingIndex.value].scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}
}

function moveSelection(direction) {
	if (isSearching.value) {
		const len = searchResults.value.length
		if (!len) return false
		selectedIndex.value = (selectedIndex.value + direction + len) % len
		nextTick(() => {
			menuElement.value?.querySelector(`[data-search-index="${selectedIndex.value}"]`)?.scrollIntoView({ block: 'nearest' })
		})
		return true
	}
	const buttons = getBrowsingButtons()
	if (!buttons.length) return false
	const rects = buttons.map(btn => btn.getBoundingClientRect())
	const next = menuNavigationTarget(rects, browsingIndex.value, direction > 0 ? 'down' : 'up', {
		preferredX: browsingPreferredX.value,
	})
	if (!next) return false
	browsingIndex.value = next.index
	browsingPreferredX.value = next.preferredX
	updateBrowsingHighlight()
	return true
}

function executeSelected() {
	if (isSearching.value) {
		const item = searchResults.value[selectedIndex.value]
		if (!item) return false
		return executeSearchItem(item)
	}
	const buttons = getBrowsingButtons()
	if (browsingIndex.value >= 0 && buttons[browsingIndex.value]) {
		buttons[browsingIndex.value].click()
		return true
	}
	return false
}

function stepSubmenu(direction) {
	if (isSearching.value) return false
	const buttons = getBrowsingButtons()
	const hasTarget = browsingIndex.value >= 0 && browsingIndex.value < buttons.length
	const target = buttons[browsingIndex.value]
	if (target?.classList.contains('line-menu-section-header')) {
		if ((target.getAttribute('aria-expanded') === 'true') !== (direction > 0)) target.click()
		return true
	}
	const rects = hasTarget ? buttons.map(btn => btn.getBoundingClientRect()) : []
	if (hasTarget) {
		const next = menuNavigationTarget(rects, browsingIndex.value, direction > 0 ? 'right' : 'left', {
			preferredX: browsingPreferredX.value,
			wrapHorizontal: currentMenu.value === 'main',
		})
		if (next) {
			browsingIndex.value = next.index
			browsingPreferredX.value = next.preferredX
			updateBrowsingHighlight()
			return true
		}
	}
	if (direction > 0) {
		if (target && target.classList.contains('line-menu-submenu-toggle')) {
			target.click()
			return true
		}
		if (hasTarget) {
			const inMultiItemRow = groupVisualRows(rects).some(row => row.length > 1 && row.some(item => item.index === browsingIndex.value))
			if (inMultiItemRow) return true
		}
		return false
	}
	if (direction < 0 && currentMenu.value !== 'main') {
		goBackMenu()
		return true
	}
	return false
}

function goBackMenu() {
	currentMenu.value = 'main'
}

function toggleRowColors(event) {
	colorTrigger.value = event.currentTarget
	colorsShown.value = !colorsShown.value
	if (colorsShown.value) nextTick(() => menuElement.value?.querySelector('.line-color-picker [aria-pressed="true"]')?.focus())
}
function focusSearch() {
	searchInput.value?.focus()
}

defineExpose({
	moveSelection,
	executeSelected,
	stepSubmenu,
	focusSearch,
	isSearching,
})

function handleSearchInputKeydown(event) {
	const unmodifiedArrow = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.isComposing
	if (unmodifiedArrow && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
		event.preventDefault()
		event.stopPropagation()
		navigatingFromSearch.value = moveSelection(event.key === 'ArrowDown' ? 1 : -1)
		return
	}
	if (event.key === 'Enter' && !event.isComposing) {
		event.preventDefault()
		event.stopPropagation()
		executeSelected()
		return
	}
	if (event.key === 'ArrowRight' && unmodifiedArrow && !isSearching.value) {
		if (stepSubmenu(1)) {
			event.preventDefault()
			event.stopPropagation()
			return
		}
	}
	if (event.key === 'ArrowLeft' && unmodifiedArrow && !isSearching.value) {
		if (stepSubmenu(-1)) {
			event.preventDefault()
			event.stopPropagation()
			return
		}
	}
	if (event.key === 'Escape') {
		event.preventDefault()
		event.stopPropagation()
		if (props.insertMenu && currentMenu.value === 'main') {
			emit('close', 'escape')
			return
		}
		if (searchQuery.value) {
			clearSearch()
			return
		}
		if (currentMenu.value !== 'main') {
			goBackMenu()
			return
		}
		if (props.standalone) {
			emit('close')
		} else {
			shown.value = false
		}
	}
}

function handleKeydown(event) {
	if (event.target.matches?.('.line-menu-search-input')) return
	if (event.key === 'Escape' && colorsShown.value && event.target.closest?.('.line-color-picker')) {
		event.preventDefault()
		colorsShown.value = false
		colorTrigger.value?.focus({ preventScroll: true })
		return
	}
	if (event.target instanceof Element && event.target.closest('.emoji-mart, .nc-emoji-picker')) return
	if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
		searchInput.value?.focus()
		return
	}
	const unmodifiedArrow = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.isComposing
	if (!isSearching.value && unmodifiedArrow && ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(event.key)) {
		const buttons = getBrowsingButtons()
		const focusedButton = event.target instanceof Element ? event.target.closest('button[role="menuitem"]') : null
		if (focusedButton) {
			const focusedIdx = buttons.indexOf(focusedButton)
			if (focusedIdx >= 0) browsingIndex.value = focusedIdx
		}
		const previousMenu = currentMenu.value
		const handled = event.key === 'ArrowDown'
			? moveSelection(1)
			: event.key === 'ArrowUp'
				? moveSelection(-1)
				: event.key === 'ArrowRight'
					? stepSubmenu(1)
					: stepSubmenu(-1)
		if (handled) {
			event.preventDefault()
			event.stopPropagation()
			if (focusedButton && currentMenu.value === previousMenu) {
				getBrowsingButtons()[browsingIndex.value]?.focus({ preventScroll: true })
			}
			return
		}
	}
	if (event.key === 'ArrowDown') {
		if (isSearching.value) {
			event.preventDefault()
			event.stopPropagation()
			moveSelection(1)
			return
		}
	}
	if (event.key === 'ArrowUp') {
		if (isSearching.value) {
			event.preventDefault()
			event.stopPropagation()
			moveSelection(-1)
			return
		}
	}
	if (event.key === 'Enter' && isSearching.value) {
		event.preventDefault()
		event.stopPropagation()
		executeSelected()
		return
	}
	if (event.key === 'Escape') {
		if (props.insertMenu && currentMenu.value === 'main') {
			event.preventDefault()
			emit('close', 'escape')
			return
		}
		if (searchQuery.value) {
			event.preventDefault()
			event.stopPropagation()
			clearSearch()
			return
		}
		if (currentMenu.value !== 'main') {
			event.preventDefault()
			event.stopPropagation()
			currentMenu.value = 'main'
			return
		}
		if (props.standalone) {
			emit('close')
		} else {
			shown.value = false
		}
		return
	}
	if (event.key === 'ArrowLeft' && !isSearching.value) {
		if (currentMenu.value !== 'main') {
			event.preventDefault()
			currentMenu.value = 'main'
			return
		}
	}
}
</script>

<template>
	<component
		:is="standalone ? StandaloneWrapper : (isMobileSheet ? MobileSheetPortal : NcPopover)"
		v-model:shown="shown"
		class="line-number-popover"
		popup-role="menu"
		placement="bottom-start"
		:shift-cross-axis="true"
		:triggers="[]"
		:set-return-focus="returnFocus"
		:no-focus-trap="false">
		<template v-if="!standalone" #trigger>
			<NcButton ref="trigger" class="line-number-action" aria-haspopup="menu" :aria-expanded="shown" variant="tertiary-no-background" :aria-label="t('cocalculator', 'Actions for row {number}', { number })" :title="t('cocalculator', 'Actions for row {number}', { number })" @click="handleTriggerClick" @cocalculator-open-row-menu="shown = true" @keydown.esc.prevent.stop="shown = false" @dblclick="!canNote && (shown = false)">
				<span class="line-number-label">{{ number }}</span>
			</NcButton>
		</template>
		<div
			ref="menuElement"
			class="cocalculator-line-menu"
			:class="{ 'cocalculator-command-menu cocalculator-slash-line-menu': standalone, 'cocalculator-context-line-menu': contextMenu, 'cocalculator-mobile-sheet': isMobileSheet }"
			:style="isMobileSheet ? mobileSheetStyle : (standalone ? menuStyle : undefined)"
			:role="isMobileSheet ? 'dialog' : 'menu'"
			:aria-modal="isMobileSheet ? 'true' : undefined"
			tabindex="-1"
			:aria-label="insertMenu ? t('cocalculator', 'Insert element') : t('cocalculator', 'Actions for row {number}', { number })"
			@mousedown="handleMenuMouseDown"
			@keydown.stop="handleKeydown"
			@keyup.esc.stop>

			<div v-if="isMobileSheet" class="line-menu-mobile-header">
				<h2 class="line-menu-mobile-title">{{ mobileHeaderTitle }}</h2>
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

			<div class="line-menu-search" @focusout="navigatingFromSearch = false">
				<NcTextField ref="searchInput" v-model="searchQuery" input-class="line-menu-search-input"
					:placeholder="t('cocalculator', 'Search the insert menu…')"
					:aria-label="t('cocalculator', 'Search the insert menu…')"
					:show-trailing-button="Boolean(searchQuery)" :trailing-button-label="t('cocalculator', 'Clear search')"
					autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
					@trailing-button-click="clearSearch" @keydown="handleSearchInputKeydown">
					<template #icon><MagnifyIcon :size="20" /></template>
				</NcTextField>
			</div>

			<div class="line-menu-scroll-content" :class="{
				'cocalculator-insert-list': standalone && !contextMenu,
				'show-on-menu-focus': !insertMenu || navigatingFromSearch,
			}">
				<template v-if="!isSearching && currentMenu === 'main' && !contextMenu">
					<div class="line-menu-quick-actions" role="toolbar" :aria-label="t('cocalculator', 'Quick actions')">
						<NcButton
							:disabled="!canDelete"
							variant="tertiary"
							role="menuitem"
							:title="t('cocalculator', 'Copy row')"
							:aria-label="t('cocalculator', 'Copy row')"
							@click="perform('copy')">
							<template #icon><ContentCopyIcon :size="20" /></template>
						</NcButton>
						<NcButton
							:disabled="insertMenu"
							variant="tertiary"
							role="menuitem"
							:title="t('cocalculator', 'Copy row with result')"
							:aria-label="t('cocalculator', 'Copy row with result')"
							@click="perform('copy-with-results')">
							<template #icon><CopyWithResultsIcon :size="20" /></template>
						</NcButton>
						<NcButton
							:disabled="!canPaste"
							variant="tertiary"
							role="menuitem"
							:title="t('cocalculator', 'Paste row')"
							:aria-label="t('cocalculator', 'Paste row')"
							@click="perform('paste', 'below')">
							<template #icon><ClipboardArrowDownOutlineIcon :size="20" /></template>
						</NcButton>
						<NcEmojiPicker v-if="canInsertText" class="line-menu-quick-emoji" @select="handleEmojiSelect">
							<NcButton
								variant="tertiary"
								role="menuitem"
								:title="t('cocalculator', 'Insert emoji')"
								:aria-label="t('cocalculator', 'Insert emoji')">
								<template #icon><EmoticonOutlineIcon :size="20" /></template>
							</NcButton>
						</NcEmojiPicker>
						<NcButton variant="tertiary" role="menuitem" :disabled="!canNote" :aria-expanded="colorsShown"
							:title="t('cocalculator', 'Row color')" :aria-label="t('cocalculator', 'Row color')" @click="toggleRowColors">
							<template #icon><PaletteOutlineIcon :size="20" /></template>
						</NcButton>
						<NcButton variant="tertiary" role="menuitem" :disabled="!canNote" :title="t('cocalculator', 'Row note')"
							:aria-label="t('cocalculator', 'Row note')" @click="perform('note')">
							<template #icon><NoteTextOutlineIcon :size="20" /></template>
						</NcButton>
						<NcButton
							:disabled="!canDelete"
							class="line-menu-delete-btn"
							variant="tertiary"
							role="menuitem"
							:title="t('cocalculator', 'Delete row')"
							:aria-label="t('cocalculator', 'Delete row')"
							@click="perform('delete')">
							<template #icon><DeleteOutlineIcon :size="20" /></template>
						</NcButton>
					</div>
					<RowColorPicker v-if="colorsShown" :color="color" @select="perform('color', $event)" />
					<hr role="separator">
				</template>

				<!-- 0. SEARCH RESULTS MODE -->
				<template v-if="isSearching">
					<div v-if="searchResults.length > 0" class="line-menu-search-results" role="listbox" :aria-label="t('cocalculator', 'Search results')">
						<button
							v-for="(item, index) in searchResults"
							:key="item.id"
							type="button"
							:data-search-index="index"
							class="line-menu-search-item"
							:class="{ 'is-selected': selectedIndex === index }"
							role="option"
							:aria-selected="selectedIndex === index"
							@mouseenter="selectedIndex = index"
							@focus="selectedIndex = index"
							@click="executeSearchItem(item)">
							<span class="line-menu-search-item-icon" aria-hidden="true">
								<component :is="iconMap[item.icon] || PlusIcon" :size="18" />
							</span>
							<span class="line-menu-search-item-body">
								<span class="line-menu-search-item-header">
									<strong class="line-menu-search-item-title">{{ item.label }}</strong>
									<span v-if="item.badge" class="line-menu-search-item-badge">{{ item.badge }}</span>
								</span>
								<span v-if="item.example || item.detail" class="line-menu-item-description">{{ item.example || item.detail }}</span>
							</span>
						</button>
					</div>
					<div v-else class="line-menu-empty-state">
						<p class="line-menu-empty-title">{{ t('cocalculator', 'No results for “{query}”', { query: effectiveQuery }, { escape: false, sanitize: false }) }}</p>
						<p class="line-menu-empty-desc">{{ t('cocalculator', 'Change or clear the search to see the menu.') }}</p>
					</div>
				</template>

				<template v-else-if="currentMenu === 'main'">
					<!-- KONTEXTMENÜ-ZEILENAKTIONEN (ALS ZEILENBUTTONS) -->
					<div v-if="contextMenu" class="line-menu-context-actions" role="group" :aria-label="t('cocalculator', 'Actions')">
						<NcButton
							class="line-menu-context-btn"
							:disabled="hasSelection ? false : !canDelete"
							variant="tertiary"
							alignment="start"
							role="menuitem"
							:title="hasSelection ? t('cocalculator', 'Cut selection') : t('cocalculator', 'Cut row')"
							@click="perform('cut')">
							<template #icon><ContentCutIcon :size="20" /></template>
							<span class="line-menu-context-label">{{ hasSelection ? t('cocalculator', 'Cut selection') : t('cocalculator', 'Cut row') }}</span>
							<span class="line-menu-shortcut-badge">{{ isMac ? '⌘X' : 'Strg+X' }}</span>
						</NcButton>
						<NcButton
							class="line-menu-context-btn"
							:disabled="hasSelection ? false : !canDelete"
							variant="tertiary"
							alignment="start"
							role="menuitem"
							:title="hasSelection ? t('cocalculator', 'Copy selection') : t('cocalculator', 'Copy row')"
							@click="perform('copy')">
							<template #icon><ContentCopyIcon :size="20" /></template>
							<span class="line-menu-context-label">{{ hasSelection ? t('cocalculator', 'Copy selection') : t('cocalculator', 'Copy row') }}</span>
							<span class="line-menu-shortcut-badge">{{ isMac ? '⌘C' : 'Strg+C' }}</span>
						</NcButton>
						<NcButton
							class="line-menu-context-btn"
							variant="tertiary"
							alignment="start"
							role="menuitem"
							:title="hasSelection ? t('cocalculator', 'Copy selection with results') : t('cocalculator', 'Copy row with result')"
							@click="perform('copy-with-results')">
							<template #icon><CopyWithResultsIcon :size="20" /></template>
							<span class="line-menu-context-label">{{ hasSelection ? t('cocalculator', 'Copy selection with results') : t('cocalculator', 'Copy row with result') }}</span>
							<span class="line-menu-shortcut-badge">{{ isMac ? '⇧⌘C' : 'Strg+⇧+C' }}</span>
						</NcButton>
						<NcButton
							class="line-menu-context-btn"
							:disabled="!canPaste"
							variant="tertiary"
							alignment="start"
							role="menuitem"
							:title="t('cocalculator', 'Insert')"
							@click="perform('paste', 'below')">
							<template #icon><ClipboardArrowDownOutlineIcon :size="20" /></template>
							<span class="line-menu-context-label">{{ t('cocalculator', 'Insert') }}</span>
							<span class="line-menu-shortcut-badge">{{ isMac ? '⌘V' : 'Strg+V' }}</span>
						</NcButton>
						<NcEmojiPicker v-if="canInsertText" class="line-menu-context-emoji" @select="handleEmojiSelect">
							<NcButton
								class="line-menu-context-btn"
								variant="tertiary"
								alignment="start"
								role="menuitem"
								:title="t('cocalculator', 'Insert emoji')">
								<template #icon><EmoticonOutlineIcon :size="20" /></template>
								<span class="line-menu-context-label">{{ t('cocalculator', 'Insert emoji') }}</span>
							</NcButton>
						</NcEmojiPicker>
						<NcButton
							:disabled="!canDelete"
							class="line-menu-context-btn line-menu-delete-btn"
							variant="tertiary"
							alignment="start"
							role="menuitem"
							:title="t('cocalculator', 'Delete row')"
							@click="perform('delete')">
							<template #icon><DeleteOutlineIcon :size="20" /></template>
							<span class="line-menu-context-label">{{ t('cocalculator', 'Delete row') }}</span>
						</NcButton>
					</div>

					<hr v-if="contextMenu" role="separator">

					<LineMenuSection section-id="row-actions" :title="t('cocalculator', 'Row actions')">
						<NcButton v-for="item in rowActions" :key="item.id" variant="tertiary" alignment="start" role="menuitem" @click="executeSearchItem(item)">
							<template #icon><component :is="iconMap[item.icon]" :size="20" /></template>{{ item.label }}
						</NcButton>
						<NcButton class="line-menu-submenu-toggle" data-submenu="transform" variant="tertiary" alignment="start" role="menuitem" aria-haspopup="true" @click="currentMenu = 'transform'">
							<template #icon><SwapHorizontalIcon :size="20" /></template>
							<span class="line-menu-submenu-label">{{ t('cocalculator', 'Convert row') }}</span>
							<ChevronRightIcon :size="20" class="line-menu-submenu-arrow" aria-hidden="true" />
						</NcButton>
						<template v-if="contextMenu && canNote">
							<NcButton variant="tertiary" alignment="start" role="menuitem" :aria-expanded="colorsShown" @click="toggleRowColors">
								<template #icon><PaletteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Row color') }}
							</NcButton>
							<RowColorPicker v-if="colorsShown" :color="color" @select="perform('color', $event)" />
							<NcButton variant="tertiary" alignment="start" role="menuitem" @click="perform('note')">
								<template #icon><NoteTextOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Row note') }}
							</NcButton>
						</template>
					</LineMenuSection>
					<LineMenuSection v-for="section in catalogSections" :key="section.id" :section-id="section.id" :title="section.title">
						<LineMenuCatalogItems v-if="section.actions" :items="section.actions" :icon-map="iconMap" @select="executeSearchItem" />
						<NcButton v-for="group in section.groups" :key="group.id" :data-submenu="group.id"
							class="line-menu-submenu-toggle" variant="tertiary" alignment="start"
							role="menuitem" aria-haspopup="menu" :aria-label="group.title" @click="currentMenu = group.id">
							<template #icon><component :is="iconMap[group.icon]" :size="20" /></template>
							<span class="line-menu-submenu-label">{{ group.title }}</span>
							<ChevronRightIcon :size="20" class="line-menu-submenu-arrow" aria-hidden="true" />
						</NcButton>
						<LineMenuCatalogItems v-if="section.items" :items="section.items" :icon-map="iconMap" @select="executeSearchItem" />
					</LineMenuSection>
				</template>

				<template v-else-if="activeCatalogGroup">
					<NcButton class="line-menu-back-btn" variant="tertiary" alignment="start" role="menuitem"
						:aria-label="t('cocalculator', 'Back to main menu')" @click="goBackMenu">
						<template #icon><ArrowLeftIcon :size="20" /></template>{{ activeCatalogGroup.title }}
					</NcButton>
					<hr role="separator">
					<LineMenuCatalogItems :items="activeCatalogGroup.items" :icon-map="iconMap" @select="executeSearchItem" />
				</template>

				<!-- BEREICH ANORDNEN SUBMENU -->
				<template v-else-if="currentMenu === 'area_arrange' && areaState">
					<NcButton class="line-menu-back-btn" variant="tertiary" alignment="start" role="menuitem" :aria-label="t('cocalculator', 'Back to area options')" @click="goBackMenu">
						<template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Arrange area') }}</NcButton>
					<hr role="separator">
					<NcButton
						v-for="preset in AREA_LAYOUT_PRESETS"
						:key="preset.id"
						variant="tertiary"
						alignment="start"
						role="menuitem"
						:aria-pressed="areaState.layoutPreset === preset.id"
						@click="performArea('arrange', preset.id)">
						<template #icon>
							<CheckIcon v-if="areaState.layoutPreset === preset.id" :size="18" />
							<component :is="preset.icon" v-else :size="20" />
						</template>
						{{ preset.label }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performArea('arrange', 'place')">
						<template #icon><ViewDashboardOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Arrange freely') }}</NcButton>
				</template>

				<!-- BEREICHSFARBE SUBMENU -->
				<template v-else-if="currentMenu === 'area_color' && areaState">
					<NcButton class="line-menu-back-btn" variant="tertiary" alignment="start" role="menuitem" :aria-label="t('cocalculator', 'Back to area options')" @click="goBackMenu">
						<template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Area color') }}</NcButton>
					<hr role="separator">
					<div class="line-color-picker" role="group" :aria-label="t('cocalculator', 'Area color')">
						<div class="line-color-options">
							<NcButton v-for="option in MENU_COLORS" :key="option.id" variant="tertiary" role="menuitem" :aria-label="t('cocalculator', 'Area color: {color}', { color: option.label }, { escape: false, sanitize: false })" :title="option.label" :aria-pressed="areaState.color === option.id" @click="performArea('color', option.id)">
								<span class="line-color-swatch" :class="`row-color-${option.id}`"><CheckIcon v-if="areaState.color === option.id" :size="18" /></span>
							</NcButton>
						</div>
					</div>
					<NcButton variant="tertiary" alignment="start" role="menuitem" :aria-pressed="areaState.color == null" @click="performArea('color', null)">
						<template #icon><CheckIcon v-if="areaState.color == null" :size="18" /><span v-else class="line-menu-icon-placeholder" aria-hidden="true" /></template>{{ t('cocalculator', 'Use sheet color') }}</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" :aria-pressed="areaState.color === 'none'" @click="performArea('color', 'none')">
						<template #icon><CheckIcon v-if="areaState.color === 'none'" :size="18" /><span v-else class="line-menu-icon-placeholder" aria-hidden="true" /></template>{{ t('cocalculator', 'No color') }}</NcButton>
				</template>

				<!-- 6. TRANSFORM LINE SUBMENU -->
				<template v-else-if="currentMenu === 'transform'">
					<NcButton class="line-menu-back-btn" variant="tertiary" alignment="start" role="menuitem" :aria-label="t('cocalculator', 'Back to main menu')" @click="currentMenu = 'main'">
						<template #icon><ArrowLeftIcon :size="20" /></template>
						{{ t('cocalculator', 'Convert row') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('heading1')">
						<template #icon><FormatHeader1Icon :size="20" /></template>
						{{ t('cocalculator', 'Heading 1 (H1)') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('heading2')">
						<template #icon><FormatHeader2Icon :size="20" /></template>
						{{ t('cocalculator', 'Heading 2 (H2)') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('heading3')">
						<template #icon><FormatHeader3Icon :size="20" /></template>
						{{ t('cocalculator', 'Heading 3 (H3)') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('checklist')">
						<template #icon><CheckboxMarkedOutlineIcon :size="20" /></template>
						{{ t('cocalculator', 'Checklist') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('bullet_list')">
						<template #icon><FormatListBulletedIcon :size="20" /></template>
						{{ t('cocalculator', 'Bullet points') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('numbered_list')">
						<template #icon><FormatListNumberedIcon :size="20" /></template>
						{{ t('cocalculator', 'Numbered list') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('callout')">
						<template #icon><AlertCircleOutlineIcon :size="20" /></template>
						{{ t('cocalculator', 'Callout / note') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('quote')">
						<template #icon><FormatQuoteCloseIcon :size="20" /></template>
						{{ t('cocalculator', 'Quote') }}
					</NcButton>
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('code')">
						<template #icon><CodeTagsIcon :size="20" /></template>
						{{ t('cocalculator', 'Code block') }}
					</NcButton>
					<hr role="separator">
					<NcButton variant="tertiary" alignment="start" role="menuitem" @click="performTransform('plain')">
						<template #icon><TextBoxOutlineIcon :size="20" /></template>
						{{ t('cocalculator', 'Plain text (remove formatting)') }}
					</NcButton>
				</template>

				<template v-if="!isSearching && currentMenu === 'main'">
					<LineMenuSection v-if="insertionTarget === 'empty'" section-id="templates" :title="t('cocalculator', 'Templates')">
						<hr role="separator">
						<template v-if="templates.length > 0">
							<NcButton
								v-for="tpl in templates"
								:key="tpl.id"
								class="line-menu-template-item"
								:class="{ 'line-menu-described-item': tpl.description }"
								variant="tertiary"
								alignment="start"
								role="menuitem"
								:title="tpl.description ? `${tpl.title} · ${tpl.description}` : tpl.title"
								@click="handleTemplateSelect(tpl)">
								<template #icon><FileDocumentOutlineIcon :size="20" /></template>
								<span class="line-menu-item-text">
									<span class="line-menu-item-name">{{ tpl.title }}</span>
									<span v-if="tpl.description" class="line-menu-item-description">{{ tpl.description }}</span>
								</span>
							</NcButton>
						</template>
						<div v-else class="line-menu-empty-state">
							<p class="line-menu-empty-title">{{ t('cocalculator', 'No templates available') }}</p>
							<p class="line-menu-empty-desc">{{ t('cocalculator', 'Manage templates in Settings.') }}</p>
						</div>
					</LineMenuSection>
				</template>
				<template v-if="!isSearching && areaState && currentMenu === 'main'">
					<LineMenuSection section-id="area-options" :title="t('cocalculator', 'Area options')">
						<hr role="separator">
						<template v-for="item in areaItems" :key="item.id">
							<hr v-if="item.danger" role="separator">
							<NcButton
								:class="{ 'line-menu-submenu-toggle': item.action === 'open-submenu', 'line-menu-delete-btn': item.danger }"
								variant="tertiary"
								alignment="start"
								role="menuitem"
								:data-submenu="item.value"
								:aria-haspopup="item.action === 'open-submenu' || undefined"
								:disabled="item.disabled"
								@click="executeSearchItem(item)">
								<template #icon><component :is="iconMap[item.icon]" :size="20" /></template>
								<span :class="{ 'line-menu-submenu-label': item.action === 'open-submenu' }">{{ item.label }}</span>
								<ChevronRightIcon v-if="item.action === 'open-submenu'" :size="20" class="line-menu-submenu-arrow" aria-hidden="true" />
							</NcButton>
						</template>
					</LineMenuSection>
				</template>
			</div>

		</div>
	</component>
</template>

<style scoped>
.cocalculator-line-menu {
	box-sizing: border-box;
	max-height: min(65dvh, 600px);
	display: flex;
	flex-direction: column;
	overflow: clip;
	width: min(320px, calc(100vw - 16px));
	max-width: calc(100vw - 16px);
}

.cocalculator-slash-line-menu {
	box-sizing: border-box;
	position: fixed;
	z-index: 10000;
	width: min(320px, calc(100vw - 16px));
	padding: 8px;
	border-radius: var(--border-radius-large, 12px);
	background: var(--color-main-background);
	border: 1px solid var(--color-border);
	box-shadow: 0 8px 28px rgba(0, 0, 0, 0.16);
}

.line-menu-search {
	flex: none;
	padding-block: var(--default-grid-baseline, 4px);
	background-color: var(--color-main-background);
	border-block-end: 1px solid var(--color-border);
}

.line-menu-scroll-content {
	min-height: 0;
	overflow: hidden auto;
	overscroll-behavior: contain;
}

.line-menu-search-results {
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.line-menu-search-item {
	box-sizing: border-box;
	display: flex;
	flex: 0 0 auto !important;
	align-items: flex-start;
	gap: 8px;
	width: 100%;
	max-width: 100%;
	height: auto !important;
	min-height: 40px !important;
	margin: 0 !important;
	padding: 8px 8px !important;
	border: 0 !important;
	border-radius: var(--border-radius-element, 8px);
	background: transparent;
	color: var(--color-main-text);
	text-align: start;
	cursor: pointer;
	font: inherit;
	line-height: 1.35 !important;
}

.line-menu-search-item:hover,
.line-menu-search-item.is-selected {
	background-color: color-mix(in srgb, var(--color-primary-element) 12%, transparent);
}

.line-menu-search-item-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	margin-top: 1px;
	color: var(--color-text-maxcontrast);
	flex-shrink: 0;
}

.line-menu-search-item.is-selected .line-menu-search-item-icon {
	color: var(--color-primary-element);
}

.line-menu-search-item-body {
	display: flex;
	flex-direction: column;
	min-width: 0;
	flex: 1 1 auto;
	gap: 1px;
}

.line-menu-search-item-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	min-width: 0;
}

.line-menu-search-item-title {
	font-size: inherit;
	font-weight: var(--font-weight-element, bold);
	color: var(--color-main-text);
	white-space: normal;
	overflow-wrap: anywhere;
}

.line-menu-search-item-badge {
	font-size: 10px;
	font-weight: 600;
	padding: 1px 8px;
	border-radius: 999px;
	background: var(--color-background-hover);
	color: var(--color-text-maxcontrast);
	white-space: nowrap;
	flex-shrink: 0;
	max-width: 96px;
	overflow: hidden;
	text-overflow: ellipsis;
}

:deep(button.is-keyboard-selected) {
	background-color: color-mix(in srgb, var(--color-primary-element) 12%, transparent) !important;
}

.line-menu-icon-placeholder {
	display: inline-block;
	width: 20px;
	height: 20px;
}

:deep(.line-menu-delete-btn:hover:not(:disabled)),
:deep(.line-menu-delete-btn:focus-visible:not(:disabled)) {
	color: var(--color-element-error, var(--color-text-error, #c90000)) !important;
	background-color: color-mix(in srgb, var(--color-element-error, #c90000) 12%, transparent) !important;
}

:deep(.line-menu-delete-btn:hover:not(:disabled) svg),
:deep(.line-menu-delete-btn:hover:not(:disabled) .button-vue__icon),
:deep(.line-menu-delete-btn:focus-visible:not(:disabled) svg),
:deep(.line-menu-delete-btn:focus-visible:not(:disabled) .button-vue__icon) {
	color: var(--color-element-error, var(--color-text-error, #c90000)) !important;
	fill: currentColor !important;
	opacity: 1 !important;
}

:deep(.line-menu-delete-btn:active:not(:disabled)) {
	color: var(--color-element-error, var(--color-text-error, #c90000)) !important;
	background-color: color-mix(in srgb, var(--color-element-error, #c90000) 24%, transparent) !important;
}

:deep(.line-menu-delete-btn:active:not(:disabled) svg),
:deep(.line-menu-delete-btn:active:not(:disabled) .button-vue__icon) {
	color: var(--color-element-error, var(--color-text-error, #c90000)) !important;
	fill: currentColor !important;
	opacity: 1 !important;
}

.cocalculator-context-line-menu {
	z-index: 10001;
	width: min(300px, calc(100vw - 16px));
	user-select: none;
	animation: cocalculator-context-fade-in 0.12s ease-out;
}

@keyframes cocalculator-context-fade-in {
	from { opacity: 0; transform: scale(0.97); }
	to { opacity: 1; transform: scale(1); }
}

.line-menu-context-actions {
	display: contents;
}

:deep(.line-menu-context-btn .button-vue__wrapper) {
	display: flex !important;
	align-items: center !important;
	width: 100% !important;
}

:deep(.line-menu-context-btn .button-vue__text) {
	display: flex !important;
	align-items: center !important;
	justify-content: space-between !important;
	flex: 1 1 auto !important;
	width: 100% !important;
	min-width: 0 !important;
	text-align: start !important;
}

.line-menu-context-label {
	flex: 1 1 auto !important;
	margin-inline-end: 8px !important;
	text-align: start !important;
	overflow: hidden !important;
	text-overflow: ellipsis !important;
	white-space: nowrap !important;
}

.line-menu-shortcut-badge {
	flex: 0 0 auto !important;
	margin-inline-start: auto !important;
	font-size: 11px;
	font-weight: 500;
	color: var(--color-text-maxcontrast);
	padding: 0 4px;
	border-radius: 4px;
	background: var(--color-background-hover);
	line-height: 1.3;
}

.line-menu-context-emoji {
	display: block;
	width: 100%;
}
</style>
