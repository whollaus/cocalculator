<script setup>
import { elementBoundary, focusBoundary, clearBoundary, renderedSheetElement } from './editor/element-boundaries.js'
import { viewportDecorations } from './editor/decorations.js'
import { classifyLine } from './engine.js'
import { persistedRowIds, persistedRowMetadata } from './editor/persisted-rows.js'
import { sameTablePresentation, sameWidgetSnapshot } from './editor/widget-equality.js'
import { watchEditorProps } from './services/editor-watch.js'
import { isMobileMenuViewport, keyboardReducesViewport, menuPlacement, menuPlacementStyle, shouldAvoidMobileAutoFocus, visibleViewport } from './services/menu-placement.js'
import { ref, toRaw, computed, onMounted, onBeforeUnmount, watch, nextTick, getCurrentInstance, h, render, defineAsyncComponent } from 'vue'
import { Compartment, EditorSelection, EditorState, StateEffect, StateField, Prec, Transaction, RangeSet } from '@codemirror/state'
import { EditorView, Decoration, GutterMarker, WidgetType, gutter, gutterLineClass, keymap, drawSelection } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, undo, redo, isolateHistory } from '@codemirror/commands'
import { templateForDisplay } from './services/template-labels.js'
import { commands, editorKeyboardHint } from './services/editor-commands.js'
import { translate as t, translatePlural as n } from '@nextcloud/l10n'
import FileReference from './FileReference.vue'
import OpenInNewIcon from 'vue-material-design-icons/OpenInNew.vue'
const loadLineNumberMenu = () => import('./LineNumberMenu.vue')
const LineNumberMenu = defineAsyncComponent(loadLineNumberMenu)
import LineNote from './LineNote.vue'
import InlineNote from './InlineNote.vue'
import InlineInput from './InlineInput.vue'
import { fillingTransactionAllowed, inlineDefinitionEdit, inputLiteral, touchesInputDefinition } from './services/input-fields.js'
import { fitInlineNoteTitle } from './services/inline-note-layout.js'
import SelectionToolbar from './SelectionToolbar.vue'
import { selectedSourceLines, selectionStatistics } from './services/selection-statistics.js'
import { applyTextFormat, isTextFormat, selectedTextFormat, textFormatStyle, TEXT_FORMAT_KEYS } from './services/text-format.js'
const InlineNoteDialog = defineAsyncComponent(() => import('./InlineNoteDialog.vue'))
import { changeInlineNote, inlineNotesExtension, mapInlineNotes, pasteInlineNotes, restoreInlineNotes } from './services/inline-notes.js'
import { freshInlineContent, isInputField, INLINE_CLIPBOARD_TYPE, inlineClipboard, inlineNoteColorStyle, inlineNotesForIds, inlinePasteChange, mapInlineEdits, MAX_INLINE_PER_LINE, readInlineClipboard, sameInlineNotes } from './services/inline-annotations.js'
const CounterDialog = defineAsyncComponent(() => import('./CounterDialog.vue'))
const BarDialog = defineAsyncComponent(() => import('./BarDialog.vue'))
import { barSource, isBarExpression, readBarSource } from './services/bar-rows.js'
const NoteDialog = defineAsyncComponent(() => import('./NoteDialog.vue'))
const FootnoteDialog = defineAsyncComponent(() => import('./FootnoteDialog.vue'))
import { changeLineNote, lineNotesExtension, restoreLineNotes } from './services/line-notes.js'
import { changeLineColor, colorsForIds, lineColorClass, lineColorsExtension, restoreLineColors } from './services/line-colors.js'
import { changeTableColor, isTableColor, restoreTableColors, tableColorsExtension, tableColorsForIds } from './services/table-colors.js'
import { changeTableBorder, isTableBorder, restoreTableBorders, tableBordersExtension, tableBordersForIds } from './services/table-borders.js'
import { changeTableWidth, isTableWidth, restoreTableWidths, tableWidthsExtension, tableWidthsForIds } from './services/table-widths.js'
import { headingLevel, sectionRange, changeCollapsedSection, restoreCollapsedSections, collapsedSectionsExtension, collapsedSectionsForIds } from './services/section-collapse.js'
import { notesForIds, sameNotes } from './services/annotations.js'
import { lineIdentityExtension, mapLineIds, restoreLineIds } from './services/line-identities.js'
import { createLineId, readableReferenceSource, referenceCompletion, referenceToken, survivingReferenceUses } from './services/line-references.js'
import { selectedRowIds } from './services/row-moves.js'
import { lineDeletionChange } from './services/line-deletion.js'
import { CHART_CLIPBOARD_TYPE, chartClipboard, readChartClipboard, pastedChartColors } from './services/chart-clipboard.js'
import { copiedLineText, lineInsertionChange } from './services/line-clipboard.js'
import { ROW_CUT_CLIPBOARD_TYPE, wholeCutRows, cutPasteLine } from './services/row-cut-clipboard.js'
import { copyText, flashResult, RESULT_DRAG_TYPE, startResultDrag } from './services/clipboard.js'
import { formatRowsWithResults, selectedLineRangeCoversContent } from './services/text-export.js'
import { showError, showInfo, showSuccess } from './services/notifications.js'
import { templateInsertionChange } from './services/calculation-templates.js'
import { variableCompletion } from './services/completions.js'
import { COMMAND_CATEGORIES, isSlashCommandLine, matchSlashCommand, filterPaletteCommands, getCategoryCounts } from './services/command-palette.js'
import FormatListBulleted from 'vue-material-design-icons/FormatListBulleted.vue'
import ViewDashboardOutline from 'vue-material-design-icons/ViewDashboardOutline.vue'
import Calculator from 'vue-material-design-icons/Calculator.vue'
import CurrencyEur from 'vue-material-design-icons/CurrencyEur.vue'
import CalendarMonthOutline from 'vue-material-design-icons/CalendarMonthOutline.vue'
import Variable from 'vue-material-design-icons/Variable.vue'
import FlashOutline from 'vue-material-design-icons/FlashOutline.vue'
import FileDocumentOutline from 'vue-material-design-icons/FileDocumentOutline.vue'
import Magnify from 'vue-material-design-icons/Magnify.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import ArrowTopRightIcon from 'vue-material-design-icons/ArrowTopRight.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import { noteMarkdown, safeNoteUrl, smartPasteUrl, toggleEmphasis, toggleLink } from './services/markdown.js'
import { emojiForCode, replaceEmojiShortcodes } from './services/emojis.js'
import { placeholderCompletion, replacePlaceholders, resolvePlaceholder } from './services/placeholders.js'
import { FOOTNOTE_REF_PATTERN, isFootnoteDefinition, parseFootnoteDefinition, collectFootnoteDefinitions, nextAvailableFootnoteId, findFootnoteReferences, insertFootnotePlan } from './services/footnotes.js'
import { fileIdFromText, fileReferenceCaret, fileReferenceLines, fileReferencePaste, isPreviewableImageMime, soleFileReference } from './services/file-references.js'
import CounterRow from './CounterRow.vue'
import { counterSource, readCounterSource, isCounterExpression, incrementCounter } from './services/counter-rows.js'
import TimerRow from './TimerRow.vue'
import CodeRow from './CodeRow.vue'
import { DEFAULT_CODE_LANGUAGE, codeLanguageFromQuery, codeSource, codeSourceFits, isCodeExpression, readCodeSource, transformFencedCodeBlocks } from './services/code-rows.js'
import { codeInputView, focusCodeInputView } from './services/code-editor.js'
import { formatExactDuration, isTimerExpression, readTimerSource, sameTimers, stoppedTimer, timerElapsedMs, timerSource, timersForIds, toggleTimer } from './services/timer-rows.js'
import HabitRow from './HabitRow.vue'
const HabitDialog = defineAsyncComponent(() => import('./HabitDialog.vue'))
import { isHabitExpression, readHabitSource, writeHabitSource, habitTitleToVariableName } from './services/habit-rows.js'
import TableRow from './TableRow.vue'
import { createTableScrollSync } from './services/table-scroll.js'
import BarRow from './BarRow.vue'
import ChartRow from './ChartRow.vue'
import { highlightSource, sourceHighlight } from './services/source-highlight.js'
import { focusLineEdge } from './services/line-focus.js'
const ChartPeriodDialog = defineAsyncComponent(() => import('./ChartPeriodDialog.vue'))
import { defaultComparison } from './services/chart-periods.js'
const ChartDialog = defineAsyncComponent(() => import('./ChartDialog.vue'))
import { isChartExpression, readChartSource, chartSource } from './services/chart-rows.js'
import VariableBlockRow from './VariableBlockRow.vue'
import { isVariableBlock, newVariableBlock, readVariableBlock, variableBlockSource, variableEntryResult } from './services/variable-blocks.js'
import CalloutRow from './CalloutRow.vue'
import { isCalloutExpression, isCalloutHeader, isCalloutContinuation, isQuoteType, isQuoteStart, parseCalloutBlock, formatCalloutSource, calloutSource, readCalloutSource, COLOR_TO_CALLOUT_TYPE } from './services/callout-rows.js'
import TocRow from './TocRow.vue'
import { isTocExpression, readTocSource, writeTocSource, collectHeadings } from './services/toc.js'
import { TABLE_COLUMN_MIN, invalidTableMessage, isTableExpression, readTableSource, resizeTableLine, tableBlockSource, tableCell, tableColumnMap, tableColumnsAbove, tableEndOverhang, tableKeywordFooterKind, tableKeywordRole, tableSections, tableSource } from './services/table-rows.js'
import { TABLE_CLIPBOARD_TYPE, tableClipboard, readTableClipboard, copiedLineTableClipboard, prepareTableClipboard, pastedTableIdentityEffect, pastedTableEffects } from './services/table-clipboard.js'
import { tableCellPasteChanges } from './services/table-cell-paste.js'
import { parseTableClipboardToBlock } from './services/table-paste.js'
import { changeTimer, restoreTimers, timerStateExtension } from './services/timer-state.js'
import { cachedFileInfo, fileOpenUrl, loadFileInfo, openFileReference } from './services/file-reference-lookup.js'
import { pickNextcloudFiles } from './services/file-reference-picker.js'
import { continueMarkdownList, indentMarkdownList, isMarkdownListNote, markdownListDepth, outdentMarkdownList, toggleMarkdownTask } from './services/markdown-lists.js'
import { lineTags, trailingCommentIndex, uniqueTags } from './services/tags.js'
import { MAX_CALC_LINES, MAX_CONTAINER_CHARS, MAX_LINE_CHARS } from './document.js'
import { toSourceText, toEditorText, inputLineChange, useFinalInputLine, lineNumberDigits, lineNumberColumnWidth } from './services/editor-text.js'
import { getSublinesForLine, getSublineAtOffset, computeSublineMove } from './services/soft-breaks.js'

const props = defineProps({ sheetId: { type: String, default: '' }, currencyRates: { type: Object, default: () => ({}) }, text: { type: String, required: true }, lineIds: { type: Array, required: true }, lineNotes: { type: Object, default: () => ({}) }, inlineNotes: { type: Object, default: () => ({}) }, lineColors: { type: Object, default: () => ({}) }, tableColors: { type: Object, default: () => ({}) }, tableBorders: { type: Object, default: () => ({}) }, tableWidths: { type: Object, default: () => ({}) }, timers: { type: Object, default: () => ({}) }, collapsedSections: { type: Object, default: () => ({}) }, rows: { type: Array, required: true }, areaTotalText: { type: String, default: '' }, chartSettings: { type: Object, default: () => ({}) }, chartColors: { type: Object, default: () => ({}) }, indexes: { type: Object, required: true }, templates: { type: Array, default: () => [] }, areaAlias: { type: String, required: true }, areaCount: { type: Number, default: 1 }, label: { type: String, required: true }, editorId: { type: String, required: true }, readonly: { type: Boolean, default: false }, fillMode: { type: Boolean, default: false }, numberFormat: { type: String, default: 'de-AT' }, showLineNumbers: { type: Boolean, default: true }, copiedLine: { type: Object, default: null }, cutRowsHandler: { type: Function, default: () => false }, pasteCutRowsHandler: { type: Function, default: () => false }, rowPreview: { type: Function, required: true }, moveHistoryHandler: { type: Function, default: () => false }, collapsed: { type: Boolean, default: false }, sheetTitle: { type: String, default: '' }, timezone: { type: String, default: '' }, userName: { type: String, default: '' }, areaActions: { type: Object, default: null } })
const templateReadonly = computed(() => props.readonly || props.fillMode)
const placeholderContext = computed(() => ({
	locale: props.numberFormat?.startsWith('en') ? 'en-US' : 'de-DE',
	timezone: props.timezone || props.chartSettings?.timezone || (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'),
	userName: props.userName,
	sheetTitle: props.sheetTitle || (props.label ? props.label.replace(/^Rechnungen und Notizen in\s+/, '') : ''),
	areaAlias: props.areaAlias,
	currency: 'EUR',
}))
const emit = defineEmits(['change', 'edit-branch', 'focus', 'insert-reference', 'jump-reference', 'delete-request', 'copy-line', 'clear-cut', 'rename-variable', 'currency-rate', 'paste-currency-rates', 'chart-colors', 'move-row', 'area-action'])
// Read lazily so gutter menus rendered outside Vue's tree still see current area state.
const areaActionsState = () => props.areaActions
const noteDialog = ref(null), inlineDialog = ref(null), barDialog = ref(null), newCounterDialog = ref(null), chartDialog = ref(null), habitDialog = ref(null), inlineAction = ref(null), footnoteDialog = ref(null)
const markedLines = ref([])
const selectionSummary = computed(() => selectionStatistics(props.rows, markedLines.value, { numberFormat: props.numberFormat }))
const referencePreview = ref(null)
const referencePreviewId = `${props.editorId}-reference-preview`
let referencePreviewAnchor, referencePreviewTimer
let suppressedInlineSelection = null
const tableSizeCounts = [2, 3, 4, 5, 6, 7, 8]
const host = ref(null), menu = ref(null), slashMenuRef = ref(null), tableSize = ref(null), tableSizeSelected = ref(1), selected = ref(0), completion = ref(null), completionSelected = ref(0), currentLine = ref(0), copyFeedback = ref('')
let updateActionsQueued = false
function queueEditorActions() {
	if (updateActionsQueued) return
	updateActionsQueued = true
	queueMicrotask(() => { updateActionsQueued = false; if (view) { updateMenu(); updateInlineAction() } })
}
let slashOnFinalInputRow = null
let view, suppressedLine = null, suppressedCompletion = null
let releaseTitlePointer = null
let identities, notes, inlineNotes, colors, tableColorState, tableBorderState, tableWidthState, timers, collapsedSectionState, allowDeletion = false, deletionPending = false
let editingCodeId = null
let codeFocusToken = 0
let codeLanguageGuard = 0
const editable = new Compartment()
const editableConfiguration = () => [EditorView.editable.of(!templateReadonly.value), EditorState.readOnly.of(templateReadonly.value)]
const localHistory = new Compartment()
const numberColumn = new Compartment()
const appContext = getCurrentInstance().appContext
const numberDigits = computed(() => props.showLineNumbers ? lineNumberDigits(props.text) : 0)
const numberColumnStyle = computed(() => ({ '--cocalculator-line-number-width': numberDigits.value ? lineNumberColumnWidth(numberDigits.value) : '0px' }))
const activeCategory = ref('all')
const menuFocusColumn = ref('commands')
const categoryIcons = {
	all: FormatListBulleted,
	structure: ViewDashboardOutline,
	math: Calculator,
	units: CurrencyEur,
	calendar: CalendarMonthOutline,
	variables: Variable,
	placeholders: FlashOutline,
	templates: FileDocumentOutline,
}

const displayedTemplates = computed(() => props.templates.map(templateForDisplay))
const templateCommands = computed(() => displayedTemplates.value.map(template => ({ id: `template-${template.id}`, title: template.title, detail: template.description, keywords: 'template templates vorlage vorlagen', template, category: 'templates', badge: t('cocalculator', 'Template') })))
const variableCommands = computed(() => {
	if (!props.indexes.symbols?.length) return []
	return props.indexes.symbols.map(s => {
		const isLocal = s.alias === props.areaAlias
		const insertName = isLocal ? s.name : `${s.alias}.${s.name}`
		return {
			id: `var-${s.alias}-${s.name}-${s.line}`,
			title: insertName,
			detail: `${s.value ? `${s.value} · ` : ''}${isLocal ? t('cocalculator', 'Row {row}', { row: s.line }, { escape: false, sanitize: false }) : t('cocalculator', 'Area {area} (row {number})', { area: s.alias, number: s.line }, { escape: false, sanitize: false })}`,
			insert: insertName,
			category: 'variables',
			badge: isLocal ? t('cocalculator', 'Variable') : t('cocalculator', 'Area {area}', { area: s.alias }, { escape: false, sanitize: false }),
			keywords: `variable symbol wert ${s.name} ${s.alias} ${s.source || ''}`,
			variable: true,
		}
	})
})
const allCommands = computed(() => [...commands, ...templateCommands.value, ...variableCommands.value])
const categoryCounts = computed(() => getCategoryCounts(allCommands.value, menu.value?.query || ''))
const matches = computed(() => menu.value ? filterPaletteCommands(allCommands.value, menu.value.query || '', activeCategory.value) : [])
const hasResults = computed(() => props.rows.some(row => row.result && !row.error && row.result !== '—'))
const activeResult = computed(() => {
	const row = props.rows[currentLine.value]
	const value = row?.error || row?.result
	return value ? t('cocalculator', 'Row {row}: {value}', { row: currentLine.value + 1, value }, { escape: false, sanitize: false }) : ''
})
const refresh = StateEffect.define()
const captionChanged = StateEffect.define()
// A label-only edit can reuse the widget until evaluation catches up with its source.
const pendingCaption = StateField.define({
	create: () => null,
	update(previous, transaction) {
		const edit = transaction.effects.find(effect => effect.is(captionChanged))
		if (edit) return edit.value
		return transaction.docChanged || transaction.effects.some(effect => effect.is(refresh)) ? null : previous
	},
})
const codeEditChanged = StateEffect.define()
const tableViewportChanged = StateEffect.define()
const tableViewport = StateField.define({
	create: () => 0,
	update: (width, transaction) => transaction.effects.find(effect => effect.is(tableViewportChanged))?.value ?? width,
})
function measureTableViewport() {
	if (!view) return
	const editor = view
	editor.requestMeasure({
		key: tableViewport,
		read: () => editor.dom.querySelector('.table-widget')?.clientWidth || 0,
		// CodeMirror is still updating during the write phase. Dispatch after it finishes.
		write: width => queueMicrotask(() => {
			if (view === editor && width > 0 && width !== editor.state.field(tableViewport)) {
				editor.dispatch({ effects: tableViewportChanged.of(width), annotations: Transaction.addToHistory.of(false) })
			}
		}),
	})
}
const fileInfoChanged = StateEffect.define()
const focusChanged = StateEffect.define()
const results = StateField.define({ create: () => props.rows, update: (rows, transaction) => transaction.effects.find(e => e.is(refresh))?.value ?? rows })
const editorFocused = StateField.define({ create: () => false, update: (focused, transaction) => transaction.effects.find(e => e.is(focusChanged))?.value ?? focused })
class CalloutContinuationGutterMarker extends GutterMarker {
	constructor() { super(); this.elementClass = 'gutter-callout-continuation' }
	eq(other) { return other instanceof CalloutContinuationGutterMarker }
	toDOM() {
		const span = document.createElement('span')
		span.className = 'gutter-callout-continuation'
		return span
	}
}
function openTableRowMenu(id, returnFocus = null) {
	const line = view?.dom.querySelector(`[data-table-line="${CSS.escape(id)}"]`)?.closest('.table-line')
	if (!line) return false
	line.dispatchEvent(new CustomEvent('cocalculator-open-table-menu', { detail: { returnFocus } }))
	return true
}
function openLineNumberMenuForId(id) {
	const triggerWrap = view?.dom.querySelector(`.line-number-trigger[data-line-id="${CSS.escape(id)}"]`)
	if (!triggerWrap) return false
	triggerWrap.dispatchEvent(new CustomEvent('cocalculator-open-line-menu'))
	return true
}
class LineNumberMarker extends GutterMarker {
	constructor(number, id, insertionTarget, canDelete, readonly, canPaste, canNote, hasNote, annotated, color, canRename, hasBar, tableRole, hasTracker, hasCallout = false, hasChart = false, canFold = false, isFolded = false) { super(); this.insertionTarget = insertionTarget; this.canMove = props.areaCount > 1; this.hasChart = hasChart; this.color = color; this.annotated = annotated; this.number = number; this.id = id; this.canDelete = canDelete; this.readonly = readonly; this.canPaste = canPaste; this.canNote = canNote; this.hasNote = hasNote; this.canRename = canRename; this.hasBar = hasBar; this.tableRole = tableRole; this.hasTracker = hasTracker; this.hasCallout = hasCallout; this.canFold = canFold; this.isFolded = isFolded }
	eq(other) { return this.insertionTarget === other.insertionTarget && this.canMove === other.canMove && this.number === other.number && this.id === other.id && this.canDelete === other.canDelete && this.readonly === other.readonly && this.canPaste === other.canPaste && this.canNote === other.canNote && this.hasNote === other.hasNote && this.annotated === other.annotated && this.color === other.color && this.canRename === other.canRename && this.hasBar === other.hasBar && this.tableRole === other.tableRole && this.hasTracker === other.hasTracker && this.hasCallout === other.hasCallout && this.hasChart === other.hasChart && this.canFold === other.canFold && this.isFolded === other.isFolded }
	toDOM() {
		const element = document.createElement('span')
		element.className = `line-number-trigger${this.annotated ? ' line-number-inline-annotated' : ''}`
		element.dataset.lineId = this.id
		if (this.readonly) { element.textContent = this.number; return element }
		// Mount the popover and its command tree only when a row action opens.
		const trigger = document.createElement('button')
		trigger.type = 'button'
		trigger.className = 'line-number-action line-number-idle'
		const number = document.createElement('span')
		number.className = 'line-number-label'
		number.textContent = this.number
		trigger.append(number)
		trigger.title = t('cocalculator', 'Actions for row {number}', { number: this.number })
		trigger.setAttribute('aria-label', trigger.title)
		trigger.setAttribute('aria-haspopup', 'menu')
		trigger.setAttribute('aria-expanded', 'false')
		element.append(trigger)
		element.addEventListener('cocalculator-open-line-menu', async () => {
			if (trigger.isConnected) {
				const { default: menuComponent } = await loadLineNumberMenu()
				if (!element.isConnected) return
				if (trigger.isConnected) {
					trigger.remove()
					this.mountMenu(element, menuComponent)
				}
			}
			const button = element.querySelector('.line-number-action')
			button?.focus({ preventScroll: true })
			button?.dispatchEvent(new CustomEvent('cocalculator-open-row-menu'))
		})
		trigger.addEventListener('click', async () => {
			if (this.tableRole && isMobileMenuViewport(window) && openTableRowMenu(this.id, trigger)) return
			const { default: menuComponent } = await loadLineNumberMenu()
			if (!trigger.isConnected) return
			trigger.remove()
			this.mountMenu(element, menuComponent)
			const button = element.querySelector('.line-number-action')
			button?.focus({ preventScroll: true })
			button?.click()
		})
		return element
	}
	mountMenu(element, menuComponent) {
		const vnode = h(menuComponent, { number: this.number, insertionTarget: this.insertionTarget, canDelete: this.canDelete, canPaste: this.canPaste, canMove: this.canMove, canNote: this.canNote, canFold: this.canFold, isFolded: this.isFolded, onFold: () => toggleSectionCollapse(this.id, !this.isFolded), canRename: this.canRename, hasBar: this.hasBar, tableRole: this.tableRole, hasTracker: this.hasTracker, hasCallout: this.hasCallout, hasChart: this.hasChart, onChart: () => openChart(this.id, true), onEditChart: () => openChart(this.id), onVariableBlock: () => addVariableBlock(this.id), onCallout: () => addCalloutFromMenu(this.id), onEditCallout: () => editCalloutFromMenu(this.id), onBar: () => openBar(this.id, 'menu'), onEditBar: () => openBar(this.id), onTable: () => addTableFromMenu(this.id), onEditTable: triggerEl => openTableRowMenu(this.id, triggerEl), onTableBlock: () => insertTableFromMenu(this.id, 'block'), onTableHeader: () => insertTableFromMenu(this.id, 'header'), onTableRowInsert: () => insertTableFromMenu(this.id, 'row'), onTableFooter: () => insertTableFromMenu(this.id, 'footer'), onTableRow: position => insertTableLine(this.id, position), onTracker: () => openHabitConfig(this.id, 'menu'), onEditTracker: () => openHabitConfig(this.id), onCounter: () => addCounterFromMenu(this.id), onTimer: () => addTimerFromMenu(this.id), onCode: language => addCodeFromMenu(this.id, language), onField: () => addFieldFromMenu(this.id), onRename: () => requestVariableRename(this.id), hasNote: this.hasNote, color: this.color, onColor: color => setLineColor(this.id, color), onNote: () => openLineNote(this.id), actionFocus: rowActionFocus,
			onCopy: () => copyNumberedLine(this.id), onCopyWithResults: () => copyNumberedLineWithResults(this.id), onCut: () => copyNumberedLine(this.id, true), onMove: () => emit('move-row', this.id),
			onPaste: position => pasteNumberedLine(this.id, position), onDelete: () => deleteNumberedLine(this.id),
			onParagraph: position => insertBesideElement(this.id, position),
			onInsertSnippet: ({ text, block, selectName, variable }) => insertSnippetAtLine(this.id, text, block, selectName, variable),
			onInsertFile: () => insertPickedFiles(false, this.number),
			onInsertImage: () => insertPickedFiles(true, this.number),
			onTransformLine: ({ type, lineNumber, language }) => transformLine(lineNumber, type, language),
			onInlineFormat: item => applyInlineFormatAtCursor(this.id, item),
			onFootnote: () => openFootnoteAtLine(this.id),
			areaActions: areaActionsState,
			onAreaAction: payload => emit('area-action', payload),
			placeholderContext: placeholderContext.value,
			symbols: props.indexes.symbols,
			templates: displayedTemplates.value,
			onInsertTemplate: template => insertTemplateAtLine(this.id, template),
			areaAlias: props.areaAlias })
		vnode.appContext = appContext
		render(vnode, element)
	}
	destroy(element) { if (!this.readonly) render(null, element) }
}
function canRenameRow(row, line, id) {
	return Boolean(row?.name && row.id === id && (row.source === line.text || classifyLine(line.text).name === row.name))
}
class EmptyNumberMarker extends GutterMarker {
	constructor(id, number, last) {
		super()
		this.id = id
		this.number = number
		this.last = last
	}
	eq(other) { return this.id === other.id && this.number === other.number && this.last === other.last }
	toDOM(editor) {
		const button = emptyRowButton(editor, this.id)
		button.classList.add('empty-number-action')
		button.classList.toggle('empty-insert-last', this.last)
		button.dataset.insertRow = this.number
		const number = document.createElement('span')
		number.textContent = this.number
		number.setAttribute('aria-hidden', 'true')
		button.append(number)
		return button
	}
}

function menuTableRole(source) {
	if (!tableKeywordRole(source)) return null
	const parsed = readTableSource(source)
	if (!parsed || (parsed.role !== 'footer' && parsed.cells.length < TABLE_COLUMN_MIN)) return null
	return parsed.role
}

function lineMenuInsertionTarget(source, tableRole) {
	if (!source.trim()) return 'empty'
	if (tableRole === 'row') return 'cell'
	if (replacedWidgetLine(source) || (source.includes('/') && soleFileReference(source, window.location.origin))) return 'element'
	return 'text'
}

function numberedLineMarker(editor, block) {
	const { state } = editor
	const ids = state.field(identities.field)
	const line = state.doc.lineAt(block.from)
	const number = line.number
	if (!line.length && !templateReadonly.value) return new EmptyNumberMarker(ids[number - 1], number, number === state.doc.lines)
	const lineTexts = decorationLines(state, state.field(results)).texts
	const row = state.field(results)[number - 1]
	if (isCalloutContinuation(line.text)) {
		let h = number - 2
		while (h >= 0 && isCalloutContinuation(lineTexts[h])) h--
		if (h >= 0 && (isCalloutHeader(lineTexts[h]) || isQuoteStart(lineTexts, h))) {
			return new CalloutContinuationGutterMarker()
		}
	}
	const section = sectionRange(lineTexts, number - 1)
	const canFold = Boolean(section)
	const isFolded = Boolean(canFold && state.field(collapsedSectionState.field)[ids[number - 1]])
	const hasBar = Boolean(row?.kind === 'bar' && row.source === line.text) || isBarExpression(line.text)
	const tableRole = menuTableRole(line.text)
	const hasTracker = Boolean(row?.kind === 'habit' && row.source === line.text) || isHabitExpression(line.text)
	const hasCallout = Boolean(row?.kind === 'callout') || isCalloutExpression(line.text) || isCalloutHeader(line.text) || isQuoteStart(lineTexts, number - 1)
	return new LineNumberMarker(number, ids[number - 1], lineMenuInsertionTarget(line.text, tableRole), number < state.doc.lines || line.length > 0, templateReadonly.value, Boolean(props.copiedLine), !templateReadonly.value, Boolean(state.field(notes.field)[ids[number - 1]]), Boolean(state.field(inlineNotes.field)[ids[number - 1]]?.some(range => !isTextFormat(range))), state.field(colors.field)[ids[number - 1]] || null, canRenameRow(row, line, ids[number - 1]), hasBar, tableRole, hasTracker, hasCallout, isChartExpression(line.text), canFold, isFolded)
}
const numberActions = gutter({
	class: 'cm-lineNumbers',
	lineMarker: numberedLineMarker,
	lineMarkerChange: update => update.transactions.some(t => t.effects.some(effect =>
		effect.is(refresh) || effect.is(changeLineNote) || effect.is(restoreLineNotes)
		|| effect.is(changeLineColor) || effect.is(restoreLineColors) || effect.is(changeInlineNote)
		|| effect.is(restoreInlineNotes) || effect.is(pasteInlineNotes) || effect.is(changeCollapsedSection)
		|| effect.is(restoreCollapsedSections))),
})
const numberExtensions = () => props.showLineNumbers ? [numberActions] : []
class LineColorMarker extends GutterMarker {
	constructor(color) { super(); this.elementClass = lineColorClass(color) }
	eq(other) { return this.elementClass === other.elementClass }
}
function coloredGutterMarkers(state) {
	const ids = state.field(identities.field), selectedColors = state.field(colors.field)
	if (!Object.keys(selectedColors).length) return RangeSet.empty
	return RangeSet.of(ids.flatMap((id, index) => selectedColors[id] ? [new LineColorMarker(selectedColors[id]).range(state.doc.line(index + 1).from)] : []))
}
const coloredGutters = StateField.define({
	create: coloredGutterMarkers,
	update: (markers, transaction) => transaction.docChanged || transaction.effects.some(effect => effect.is(changeLineColor) || effect.is(restoreLineColors)) ? coloredGutterMarkers(transaction.state) : markers,
	provide: field => gutterLineClass.from(field),
})
function saveRowDetail(id, effect, userEvent) {
	const ids = view.state.field(identities.field)
	const doc = view.state.doc
	const finalInput = id === ids.at(-1) && !doc.line(doc.lines).length
	const transaction = { effects: [effect], userEvent, annotations: isolateHistory.of('full') }
	if (finalInput) {
		const error = tableInsertError(doc.length, doc.length, '\n', false)
		if (error) { showError(error); return false }
		// Keep the chosen row and its metadata together when adding the next input row.
		transaction.changes = { from: doc.length, insert: '\n' }
		transaction.effects.push(restoreLineIds.of([...ids, createLineId()]))
		transaction.selection = { anchor: doc.length }
	}
	view.dispatch(transaction)
	return true
}
function setLineColor(id, color) {
	if (!view || templateReadonly.value || deletionPending || !view.state.field(identities.field).includes(id)) return
	if ((view.state.field(colors.field)[id] || null) === color) return
	saveRowDetail(id, changeLineColor.of({ id, color }), 'input.line-color')
	view.focus()
}
function setTableColor(id, color) {
	if (!view || templateReadonly.value || deletionPending || !view.state.field(identities.field).includes(id)) return
	const next = color || null
	if ((view.state.field(tableColorState.field)[id] || null) === next) return
	view.dispatch({ effects: changeTableColor.of({ id, color: next }), userEvent: 'input.table-color', annotations: isolateHistory.of('full') })
	view.focus()
}
function setTableBorder(id, border) {
	if (!view || templateReadonly.value || deletionPending || !view.state.field(identities.field).includes(id)) return
	if ((view.state.field(tableBorderState.field)[id] || null) === border) return
	view.dispatch({ effects: changeTableBorder.of({ id, border }), userEvent: 'input.table-border', annotations: isolateHistory.of('full') })
	view.focus()
}
function setTableWidth(id, width) {
	if (!view || templateReadonly.value || deletionPending || !view.state.field(identities.field).includes(id)) return
	if ((view.state.field(tableWidthState.field)[id] || null) === width) return
	view.dispatch({ effects: changeTableWidth.of({ id, width }), userEvent: 'input.table-width', annotations: isolateHistory.of('full') })
	view.focus()
}
function gutterInsertButton(number) {
	return view?.dom.querySelector('.cm-lineNumbers .empty-number-action[data-insert-row="' + number + '"]')
}
let caretInsertButton
function syncCaretInsertButton() {
	const selection = view?.state.selection.main
	const line = selection?.empty && view.state.doc.lineAt(selection.head)
	const button = line && !line.length ? gutterInsertButton(line.number) : null
	if (button === caretInsertButton) return
	caretInsertButton?.classList.remove('empty-insert-caret')
	button?.classList.add('empty-insert-caret')
	caretInsertButton = button
}
function exposeNumberActions() {
	for (const gutter of view?.dom.querySelectorAll(':scope > .cm-scroller > .cm-gutters[aria-hidden="true"]') || []) {
		gutter.setAttribute('aria-hidden', 'false')
	}
}
function requestVariableRename(id) {
	if (!view || templateReadonly.value || deletionPending) return false
	hideReferencePreview()
	menu.value = null
	completion.value = null
	inlineAction.value = null
	emit('rename-variable', id)
	return true
}
function renameVariableAtCursor() {
	if (!view || templateReadonly.value || !view.state.selection.main.empty) return false
	const line = view.state.doc.lineAt(view.state.selection.main.head)
	const row = view.state.field(results)[line.number - 1]
	if (!row || row.source !== line.text) return false
	const offset = view.state.selection.main.head - line.from
	const reference = row.variableReferences?.find(ref => ref.id && offset >= ref.sourceFrom && offset <= ref.sourceTo)
	return reference ? !reference.fieldId && requestVariableRename(reference.id) : row.name ? requestVariableRename(row.id) : false
}
function insertCurrentDate() {
	if (!view || templateReadonly.value) return false
	const dateStr = resolvePlaceholder('datum', placeholderContext.value) || ''
	const selection = view.state.selection.main
	view.dispatch({
		changes: { from: selection.from, to: selection.to, insert: dateStr },
		selection: { anchor: selection.from + dateStr.length },
		userEvent: 'input.complete',
		scrollIntoView: true,
	})
	return true
}
function currencyAnchor(event) { return event.target.closest?.('[data-currency-pair]') }
function currencyPointerDown(event) {
	if (!currencyAnchor(event) || event.button !== 0) return false
	event.preventDefault(); return true
}
// A click in the empty part of a table, tracker, timer or bar line must not
// place the caret there. That selected the whole row, so Delete removed it in
// one keypress. Preventing the click also keeps the open title or cell focused,
// so close that field when the click lands outside it.
function clickPlacesEditorCaret(target) {
	const line = target?.closest?.('.cm-line')
	if (!(line instanceof HTMLElement) || !view?.contentDOM.contains(line)) return false
	return !line.matches('.line-chart, .line-code, .line-table, .line-timer, .line-bar, .line-habit, .line-callout, .line-variable-block')
}
function releaseCodeEditor(target) {
	// The native language menu closes with a click outside the row. That click
	// must not leave the code field in the same moment the language changes.
	if (!editingCodeId || Date.now() < codeLanguageGuard) return
	const id = editingCodeId
	const row = view?.dom.querySelector(`[data-code-line="${CSS.escape(id)}"]`)
	if (row?.contains(target)) return
	codeFocusToken += 1
	const field = row?.querySelector('.code-input')
	const active = document.activeElement
	if (field instanceof HTMLElement && active instanceof Node && (active === field || field.contains(active))) active.blur()
	editingCodeId = null
	view?.dispatch({ effects: codeEditChanged.of(null), annotations: Transaction.addToHistory.of(false), scrollIntoView: false })
	// Closing removes the field and returns focus to the editor. The stored
	// caret is at the left edge of this atomic line, where Delete removes the
	// row. A plain line places its own caret in this gesture, so leave that
	// click alone until pointerup. A gutter click can put the caret back on
	// the code line after we moved it; check again when the gesture ends.
	const placesCaret = clickPlacesEditorCaret(target)
	const settle = () => {
		window.removeEventListener('pointerup', settle, true)
		window.removeEventListener('pointercancel', settle, true)
		parkCaretOffCode(id)
	}
	if (!placesCaret) parkCaretOffCode(id)
	if (window.event?.type === 'pointerdown') {
		window.addEventListener('pointerup', settle, true)
		window.addEventListener('pointercancel', settle, true)
	}
}
const inlineLabelControls = [
	'.element-title-editor', '.code-language-field', '.code-actions', '.bar-title-field',
	'.counter-actions', '.chart-actions', '.timer-actions', '.habit-title-actions',
	'.callout-tools', '.toc-actions', '.toc-fold-btn', '.variable-actions',
].join(', ')

function releaseInlineTitle(target) {
	releaseCodeEditor(target)
	const active = document.activeElement
	if (active?.closest(inlineLabelControls)) {
		// Keep the field in place until its own buttons receive their click.
		// Blank space on a widget can suppress the browser's normal blur.
		const control = target?.closest?.('.element-title-editor, .code-language-field, button, input, select, textarea')
		if (!active.closest('.cm-line')?.contains(control)) active.blur()
		return
	}
	if (active instanceof HTMLElement && active.matches('.chart-period-select, .chart-change-btn, [data-chart-segment][tabindex="0"]')) {
		if (!active.closest('.chart-row-heading')?.contains(target)) active.blur()
		return
	}
	if (active instanceof HTMLButtonElement && active.matches('.table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu')) {
		if (target === active || active.contains(target)) return
		if (target?.closest?.('.cocalculator-table-menu, .table-cell-input, .table-cell, .table-sum, .table-sum-action')) return
		if (active.closest('.table-line')?.contains(target?.closest?.('.table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu'))) return
		active.blur()
		return
	}
	if (active?.matches('.callout-text') && !active.closest('.callout-row')?.contains(target?.closest?.('.callout-text, .callout-header'))) active.blur()
}
function releaseTableCell(target) {
	if (target?.closest?.('.table-cell-links')) return
	const active = document.activeElement
	const cell = target?.closest?.('.table-cell')
	const next = cell?.querySelector?.('.table-cell-input')
	if (next instanceof HTMLTextAreaElement && next !== active) {
		next.focus()
		const pos = next.value.length
		next.setSelectionRange(pos, pos)
		return
	}
	if (active instanceof HTMLElement && active.matches('.table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu')) {
		if (target === active || active.contains(target)) return
		if (target?.closest?.('.cocalculator-table-menu')) return
		if (active.closest('.table-line')?.contains(target?.closest?.('.table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu'))) return
		active.blur()
		return
	}
	if (!(active instanceof HTMLTextAreaElement) || !active.classList.contains('table-cell-input')) return
	const action = target?.closest?.('.table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu')
	if (cell?.contains(active) || action && active.closest('.table-line')?.contains(action)) return
	active.blur()
}
function blockTableSidePointer(event) {
	if (event.target?.closest?.('.chart-row')) return false
	if (event.button !== 0) return false
	const target = event.target
	if (target?.closest?.('.cm-line.line-table')) {
		releaseInlineTitle(target)
		if (target.closest('.table-cell-input, .table-cell-links, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu, .cocalculator-table-menu, .table-sum')) return false
		event.preventDefault()
		releaseTableCell(target)
		return true
	}
	if (target?.closest?.('.cm-line.line-habit')) {
		releaseInlineTitle(target)
		releaseTableCell(target)
		if (target.closest('.habit-title-wrap, .habit-title, .habit-icon-btn, .habit-settings-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn, .habit-strip-pager, .habit-jump-today-btn, .habit-pager-btn, .habit-action-btn, .habit-day-check, .habit-add-count-btn, .month-day-btn, .cocalculator-habit-modal, .cocalculator-habit-month-modal')) return false
		event.preventDefault()
		return true
	}
	if (target?.closest?.('.cm-line.line-counter')) {
		if (target.closest('input, button')) return false
		event.preventDefault(); return true
	}
	if (target?.closest?.('.cm-line.line-timer')) {
		releaseInlineTitle(target)
		releaseTableCell(target)
		if (target.closest('.timer-title, .timer-toggle, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-icon-btn, .timer-total')) return false
		event.preventDefault()
		return true
	}
	if (target?.closest?.('.cm-line.line-code')) {
		releaseInlineTitle(target)
		releaseTableCell(target)
		if (target.closest('.code-preview, .code-input, .code-language, .code-copy, .code-add-btn, .code-paragraph-btn, .code-delete-btn')) return false
		event.preventDefault()
		const row = target.closest('.code-row')
		if (row && !row.classList.contains('is-readonly') && !row.classList.contains('is-editing')) {
			const id = row.dataset.codeLine
			if (id) openCodeEditor(id)
		}
		return true
	}
	if (target?.closest?.('.variable-block')) return false
	if (target?.closest?.('.cm-line:is(.line-callout, .line-variable-block)')) {
		releaseInlineTitle(target)
		releaseTableCell(target)
		if (target.closest('.callout-title, .callout-text, .callout-header, .callout-fold-btn, .callout-color-btn, .callout-color-picker, .callout-color-swatch, .callout-add-btn, .callout-paragraph-btn, .callout-delete-btn')) return false
		event.preventDefault()
		return true
	}
	if (target?.closest?.('.cm-line.line-bar')) {
		const fill = target.closest?.('.bar-fill-hit')
		const row = fill?.closest?.('.bar-row')
		// A second click on the same bar's fill keeps the open title in place.
		if (!(row && row.contains(document.activeElement))) releaseInlineTitle(target)
		releaseTableCell(target)
		if (target.closest('.bar-title, .bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn')) return false
		event.preventDefault()
		// The colored fill opens the title field and its icons. The empty part does not.
		if (row && !row.classList.contains('is-readonly')) {
			const input = row.querySelector('.bar-title')
			if (input instanceof HTMLInputElement && !input.readOnly && document.activeElement !== input) {
				input.focus()
				const end = input.value.length
				input.setSelectionRange(end, end)
			}
		}
		return true
	}
	return false
}
function editorPointerDown(event) {
	if (event.button === 0 && (templateReadonly.value || event.ctrlKey || event.metaKey) && event.target.closest?.('[data-note-href]')) {
		// Keep CodeMirror from moving the caret or replacing the link before the click.
		event.preventDefault()
		return true
	}
	if (blockTableSidePointer(event)) return true
	return currencyPointerDown(event)
}
function currencyClick(event) {
	const anchor = currencyAnchor(event)
	if (!view || !anchor) return openNoteLink(event)
	const number = view.state.doc.lineAt(Number(anchor.dataset.currencyFrom)).number
	const row = props.rows[number - 1]
	if (row?.source !== view.state.doc.line(number).text) return false
	event.preventDefault(); hideReferencePreview(); menu.value = null; completion.value = null; inlineAction.value = null
	emit('focus'); emit('currency-rate', { id: row.id, pair: anchor.dataset.currencyPair }); return true
}
function currencyKeyDown(event) {
	if (currencyAnchor(event) && ['Enter', ' '].includes(event.key)) return currencyClick(event)
	return false
}
function tableSizeKeyDown(event) {
	if (!tableSize.value || event.ctrlKey || event.metaKey || event.altKey) return false
	if (/^[2-8]$/.test(event.key)) {
		event.preventDefault()
		chooseTableSize(Number(event.key))
		return true
	}
	return false
}
function rowActionFocus() {
	const focused = document.activeElement
	if (!view || focused !== document.body && !view.dom.contains(focused) && !focused.closest('.cocalculator-line-menu')) return false
	return view.contentDOM
}
class LineNoteMarker extends WidgetType {
	constructor(id, number, text, readonly) { super(); this.id = id; this.number = number; this.text = text; this.readonly = readonly }
	eq(other) { return this.id === other.id && this.number === other.number && this.text === other.text && this.readonly === other.readonly }
	toDOM() {
		const element = document.createElement('span')
		element.className = 'row-note-widget'
		const vnode = h(LineNote, { text: this.text, number: this.number, readonly: this.readonly, tooltipId: `${props.editorId}-${this.id}-note-preview`, onOpen: () => openLineNote(this.id) })
		vnode.appContext = appContext
		render(vnode, element)
		return element
	}
	destroy(element) { render(null, element) }
}
function openLineNote(id) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	const text = view.state.field(notes.field)[id] || ''
	if (!number || (templateReadonly.value && !text)) return
	view.dispatch({ selection: { anchor: view.state.doc.line(number).from }, scrollIntoView: true })
	noteDialog.value = { id, number, text }
	emit('focus')
}
function closeLineNote() { noteDialog.value = null }
function noteReturnFocus() { return view?.contentDOM?.isConnected ? view.contentDOM : false }
function openFootnoteDialog(config) {
	menu.value = null
	completion.value = null
	footnoteDialog.value = config
}
function closeFootnoteDialog() {
	if (footnoteDialog.value && view) {
		const { from, to } = footnoteDialog.value
		if (view.state.sliceDoc(from, to).startsWith('/')) {
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
		}
	}
	footnoteDialog.value = null
	view?.focus()
}
function footnoteReturnFocus() { return view?.contentDOM?.isConnected ? view.contentDOM : false }
function saveFootnote({ id, content }) {
	if (!view || !footnoteDialog.value || templateReadonly.value) return
	const { from, to } = footnoteDialog.value
	const plan = insertFootnotePlan(view.state.doc, { from, to, id, content })
	footnoteDialog.value = null
	view.dispatch({
		changes: plan.changes,
		selection: plan.selection,
		userEvent: 'input.complete',
		scrollIntoView: true,
	})
	view.focus()
}
let habitFocusId = null, habitFocusSelector = '.habit-settings-btn'
function habitReturnFocus() {
	if (!view?.dom) return false
	if (!habitFocusId) return view.contentDOM
	const row = view.dom.querySelector(`[data-habit-line="${CSS.escape(habitFocusId)}"]`)
	// Return to a control on the same tracker without moving the editor caret.
	return row?.querySelector(habitFocusSelector) || view.contentDOM
}

function saveLineNote(text) {
	const id = noteDialog.value?.id
	if (!view || templateReadonly.value || !view.state.field(identities.field).includes(id)) return
	if ((view.state.field(notes.field)[id] || '') !== text.trim()
		&& !saveRowDetail(id, changeLineNote.of({ id, text }), 'input.note')) return
	closeLineNote()
}
function focusChart(id, kind = 'title') {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	view.dispatch({ selection: { anchor: view.state.doc.line(number).from }, scrollIntoView: true })
	const focus = () => {
		const row = view?.dom.querySelector(`[data-chart-line="${id}"] .chart-row`)
		const control = (kind === 'delete' ? row?.querySelector('.chart-change-btn') || row?.querySelector('.chart-period-select') || row?.querySelector('.chart-delete') : null) || row?.querySelector('.chart-title')
		control?.focus()
		if (control instanceof HTMLInputElement) control.setSelectionRange(0, 0)
	}
	focus(); queueMicrotask(focus)
}
function enterAdjacentChart(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return false
	const range = view.state.selection.main
	if (!range.empty || view.state.selection.ranges.length !== 1) return false
	const line = view.state.doc.lineAt(range.head), next = line.number + direction
	if (next < 1 || next > view.state.doc.lines || !isChartExpression(view.state.doc.line(next).text)) return false
	if (horizontal && range.head !== (direction < 0 ? line.from : line.to)) return false
	if (!horizontal && view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return false
	focusChart(view.state.field(identities.field)[next - 1], direction < 0 ? 'delete' : 'title'); return true
}
function openChart(id, insert = false) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const existing = !insert && isChartExpression(line.text)
	menu.value = null; completion.value = null; inlineAction.value = null; hideReferencePreview()
	chartFocusSelector = document.activeElement?.closest('.chart-add-btn') ? '.chart-add-btn' : '.chart-edit'
	chartFocusId = id
	chartDialog.value = { id, source: line.text, existing, below: !existing && Boolean(line.text.trim()), config: existing ? readChartSource(line.text) : null }
	view.dispatch({ selection: { anchor: line.from } })
	emit('focus')
}
let chartFocusId = null, chartHistoryPending = false, chartFocusSelector = '.chart-edit'
function closeChart() {
	chartDialog.value = null
	// NcModal releases its trap before the leave transition. Restore the trigger
	// after NcDialog confirms closure, when its next activation can open a new form.
	nextTick(() => {
		if (!view || !chartFocusId || chartDialog.value) return
		const row = view.dom.querySelector(`[data-chart-line="${CSS.escape(chartFocusId)}"]`)
		const target = row?.querySelector(chartFocusSelector) || row?.querySelector('.chart-title') || view.contentDOM
		target.focus({ preventScroll: true })
		target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		view.requestMeasure()
	})
}
function saveChart(source, colors) {
	if (!view || templateReadonly.value || !chartDialog.value || deletionPending) return
	const dialog = chartDialog.value, number = view.state.field(identities.field).indexOf(dialog.id) + 1
	if (!number || view.state.doc.line(number).text !== dialog.source) { showInfo(t('cocalculator', 'The row has changed. Open the chart again.')); closeChart(); return }
	if (!readChartSource(source)) { showError(t('cocalculator', 'The chart is invalid.')); return }
	const line = view.state.doc.line(number)
	const insert = (dialog.below ? `\n${source}` : source) + (!dialog.existing && line.to === view.state.doc.length ? '\n' : '')
	const from = dialog.below ? line.to : line.from
	const nextSource = toSourceText(view.state.doc.sliceString(0, from) + insert + view.state.doc.sliceString(line.to))
	if (nextSource.length > MAX_CONTAINER_CHARS || nextSource.split('\n').length > MAX_CALC_LINES) { showError(t('cocalculator', 'This area is full. Use another area.')); return }
	view.dispatch({ changes: { from, to: line.to, insert }, selection: { anchor: from }, userEvent: 'input.chart', annotations: isolateHistory.of('full') })
	const id = view.state.field(identities.field)[number - 1 + (dialog.below ? 1 : 0)]
	if (colors) emit('chart-colors', { id, colors })
	chartHistoryPending = true
	chartFocusId = id
	if (!dialog.existing) chartFocusSelector = '.chart-title'
	closeChart()
}
function focusChartTitle(id, selection) {
	const focus = () => {
		const input = view?.dom.querySelector(`[data-chart-line="${CSS.escape(id)}"] .chart-title`)
		if (!(input instanceof HTMLInputElement)) return
		input.focus()
		input.setSelectionRange(selection?.start ?? input.value.length, selection?.end ?? input.value.length)
	}
	focus(); queueMicrotask(focus)
}
function setChartTitle(id, title) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number), config = readChartSource(line.text)
	if (!config) return
	let insert
	try { insert = chartSource({ ...config, title }) } catch { return }
	if (insert === line.text) return
	const active = document.activeElement
	const selection = active instanceof HTMLInputElement && active.classList.contains('chart-title') ? { start: active.selectionStart, end: active.selectionEnd } : null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type',
		effects: captionChanged.of({ id, source: insert, kind: 'chart', caption: { editableTitle: title, title: title || t('cocalculator', 'Chart') } }) })
	chartHistoryPending = true
	emit('focus')
	if (selection) focusChartTitle(id, selection)
}
function setChartLegend(id, legendVisible) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number), config = readChartSource(line.text)
	if (!config) return
	let insert
	try { insert = chartSource({ ...config, legendVisible }) } catch (error) { showError(error.message); return }
	if (insert === line.text) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.chart', annotations: isolateHistory.of('full') })
	chartHistoryPending = true
	emit('focus')
	nextTick(() => view?.dom.querySelector(`[data-chart-line="${CSS.escape(id)}"] .chart-legend-toggle`)?.focus({ preventScroll: true }))
}
function setChartPeriod(id, metric) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number), config = readChartSource(line.text)
	if (!config) return
	if (['eigen', 'auswahl', 'bereich'].includes(metric)) {
		openChart(id)
		chartFocusSelector = '.chart-period-select'
		chartDialog.value = { ...chartDialog.value, periodOnly: true, initialChoice: metric === 'bereich' ? 'eigen' : metric }
		return
	}
	const source = props.indexes.chartSources.find(source => source.id === config.sources[0]?.id)
	let insert
	try { insert = chartSource({ ...config, metric, ...(config.periods ? { periods: defaultComparison(source, metric) } : {}) }) } catch { return }
	if (insert === line.text) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.chart', annotations: isolateHistory.of('full') })
	chartHistoryPending = true
	emit('focus')
	nextTick(() => view?.dom.querySelector(`[data-chart-line="${CSS.escape(id)}"] .chart-period-select`)?.focus({ preventScroll: true }))
}
function deleteChartFromDialog() {
	const dialog = chartDialog.value
	if (!view || templateReadonly.value || !dialog?.existing || deletionPending) return
	const number = view.state.field(identities.field).indexOf(dialog.id) + 1
	if (!number || view.state.doc.line(number).text !== dialog.source) {
		showInfo(t('cocalculator', 'The row has changed. Open the chart again.'))
		closeChart()
		return
	}
	chartDialog.value = null
	removeChart(dialog.id, { focusEditor: true })
}
function removeChart(id, options) {
	emit('focus')
	if (deleteNumberedLine(id, options)) chartHistoryPending = true
}
function runUnfocusedChartHistory(direction) {
	if (!chartHistoryPending || !view || templateReadonly.value || deletionPending || props.collapsed) return false
	return props.moveHistoryHandler(direction) || (direction === 'redo' ? redo : undo)(view)
}
const chartObservers = new WeakMap()
class ChartMarker extends WidgetType {
	constructor(id, chart) { super(); this.id = id; this.chart = chart; this.readonly = templateReadonly.value; this.numberFormat = props.numberFormat }
	eq(other) { return this.id === other.id && this.readonly === other.readonly && this.numberFormat === other.numberFormat && sameWidgetSnapshot(this.chart, other.chart) }
	render(element) {
		element.className = 'chart-widget'; element.dataset.chartLine = this.id
		const vnode = h(ChartRow, { chart: this.chart, readonly: this.readonly, numberFormat: this.numberFormat,
			onSource: id => emit('jump-reference', id, { highlight: true }),
			onLegend: visible => setChartLegend(this.id, visible), onPeriod: metric => setChartPeriod(this.id, metric), onTitle: title => setChartTitle(this.id, title), onEdit: () => openChart(this.id), onAddBelow: () => openChart(this.id, true), onParagraph: () => insertPlainLineBelow(this.id),
			onRemove: () => removeChart(this.id), onLeave: direction => leaveBar(this.id, direction),
			onHistory: direction => {
				if (templateReadonly.value) return
				const editingTitle = document.activeElement?.classList.contains('chart-title')
				const editingPeriod = document.activeElement?.classList.contains('chart-period-select')
				const editingChange = document.activeElement?.classList.contains('chart-change-btn')
				const editingLegend = document.activeElement?.classList.contains('chart-legend-toggle')
				if (!props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view)
				nextTick(() => {
					const number = view?.state.field(identities.field).indexOf(this.id) + 1
					if (number && isChartExpression(view.state.doc.line(number).text)) {
						if (editingTitle) focusChartTitle(this.id)
						else if (editingLegend) view.dom.querySelector(`[data-chart-line="${CSS.escape(this.id)}"] .chart-legend-toggle`)?.focus({ preventScroll: true })
						else if (editingChange) view.dom.querySelector(`[data-chart-line="${CSS.escape(this.id)}"] .chart-change-btn`)?.focus({ preventScroll: true })
						else if (editingPeriod) view.dom.querySelector(`[data-chart-line="${CSS.escape(this.id)}"] .chart-period-select`)?.focus({ preventScroll: true })
						else focusChart(this.id)
					}
					else view?.focus()
				})
			},
		})
		vnode.appContext = appContext; render(vnode, element)
		if (!chartObservers.has(element) && typeof ResizeObserver !== 'undefined') {
			let height = element.offsetHeight
			const observer = new ResizeObserver(() => { if (height !== element.offsetHeight) { height = element.offsetHeight; view?.requestMeasure() } })
			observer.observe(element); chartObservers.set(element, observer)
		}
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { chartObservers.get(element)?.disconnect(); chartObservers.delete(element); render(null, element) }
	ignoreEvent() { return true }
}
let barReturnId = '', barReturnSelector = ''
function openBar(id, origin = 'edit') {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number), row = view.state.field(results)[number - 1]
	const current = origin === 'edit' && row?.source === line.text && row.kind === 'bar' ? row : null
	const existing = Boolean(current) || (origin === 'edit' && isBarExpression(line.text))
	const config = (existing ? readBarSource(current?.expression || line.text) : null) || { expression: '50', label: existing ? 'Balken' : '', color: 'blue', value: '', prefix: '', suffix: '' }
	if (current && readBarSource(current.expression)) { config.prefix = line.text.slice(0, current.expressionFrom) + config.prefix; config.suffix += line.text.slice(current.expressionFrom + current.expression.length) }
	menu.value = null; completion.value = null; inlineAction.value = null; hideReferencePreview()
	barReturnId = ''
	const opener = origin === 'plus' ? '.bar-add-btn' : document.activeElement?.closest('.bar-settings-btn') ? '.bar-settings-btn' : ''
	barDialog.value = { id, source: line.text, existing, below: !existing && Boolean(line.text.trim()), config, opener }
	emit('focus')
}
function closeBar(reason) {
	const dialog = barDialog.value
	barReturnSelector = dialog?.opener
	barReturnId = dialog && (reason === 'escape' || (reason !== 'save' && !dialog.existing)) ? dialog.id : ''
	barDialog.value = null
}
function previewBarSource(source) {
	const dialog = barDialog.value
	return dialog ? props.rowPreview(props.editorId, dialog.id, source, dialog.below) : null
}
function blurOpenBarEdit() {
	const active = document.activeElement
	if (active instanceof HTMLElement && active.matches('.bar-title, .bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn')) active.blur()
}
function barReturnFocus() {
	const opener = barReturnId && (barReturnSelector ? view?.dom.querySelector(`[data-bar-line="${CSS.escape(barReturnId)}"] ${barReturnSelector}`) : view?.contentDOM)
	if (opener) return opener
	// false tells the dialog trap not to move focus. Returning the gear left
	// it focused and visible after Speichern and after a click outside.
	blurOpenBarEdit()
	setTimeout(blurOpenBarEdit, 0)
	return false
}
function focusBarTitle(id, selection) {
	const focus = () => {
		const input = view?.dom.querySelector(`[data-bar-line="${CSS.escape(id)}"] .bar-title`)
		if (!(input instanceof HTMLInputElement)) return false
		input.focus()
		const start = selection?.start ?? input.value.length
		const end = selection?.end ?? start
		input.setSelectionRange(start, end)
		return document.activeElement === input
	}
	focus()
	// The sheet echo can rebuild the bar after this call returns.
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function setBarTitle(id, title) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readBarSource(line.text)
	if (!parsed) return
	const insert = `${parsed.prefix}${barSource({ expression: parsed.expression, label: title, color: parsed.color, value: parsed.value })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	const active = document.activeElement
	const editing = active instanceof HTMLInputElement && active.classList.contains('bar-title')
	const selection = editing ? { start: active.selectionStart ?? title.length, end: active.selectionEnd ?? title.length } : null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type',
		effects: captionChanged.of({ id, source: insert, kind: 'bar', caption: { label: title } }) })
	if (selection) focusBarTitle(id, selection)
}
// The browser tab order inside the editor starts at the content element, not at
// the caret, so Tab from a plain line can land on a field above the next bar.
const VARIABLE_CONTROLS = '.variable-block input:not([tabindex="-1"]), .variable-block textarea, .variable-block button:not([tabindex="-1"])'
const TAB_STOP = VARIABLE_CONTROLS + ', .cm-note-link-open, .counter-title, .counter-actions button, .counter-value, .counter-input, .counter-increment, .chart-title, .chart-actions button, .chart-period-select, .chart-change-btn, [data-chart-segment][tabindex="0"], .chart-legend-toggle, .chart-legend-entry[tabindex="0"], .chart-source-link:not([tabindex="-1"]), .bar-title, .bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn, .table-cell-input, .table-sum.result-action, .table-sum-action, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu, .inline-input-value:not([readonly]), .timer-title, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-toggle, .habit-title, .habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn, .callout-fold-btn, .callout-title, .callout-color-btn, .callout-add-btn, .callout-paragraph-btn, .callout-delete-btn, .callout-text, .code-add-btn, .code-paragraph-btn, .code-delete-btn, .toc-title, .toc-paragraph-btn, .toc-delete-btn, .toc-fold-btn, .toc-item'
function lineTabStops(line) {
	if (!(line instanceof Element)) return []
	const selector = line.querySelector('.variable-block') ? VARIABLE_CONTROLS
		: line.querySelector('.chart-row') ? '.chart-title, .chart-actions button, .chart-period-select, .chart-change-btn, [data-chart-segment][tabindex="0"], .chart-legend-toggle, .chart-legend-entry[tabindex="0"], .chart-source-link:not([tabindex="-1"])'
		: line.querySelector('.bar-row') ? '.bar-title, .bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn'
		: line.querySelector('.table-line') ? '.table-cell-input, .table-cell-link, .table-sum.result-action, .table-sum-action, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu'
		: line.querySelector('.inline-input-value') ? '.inline-input-value:not([readonly]), .cm-note-link-open'
		: line.querySelector('.code-row') ? '.code-language:not(:disabled), .code-preview, .code-add-btn, .code-paragraph-btn, .code-delete-btn, .code-copy'
		: line.querySelector('.counter-row') ? '.counter-title, .counter-actions button, .counter-value, .counter-input, .counter-increment'
		: line.querySelector('.timer-row') ? '.timer-title, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-toggle'
		: line.querySelector('.habit-title') ? '.habit-title, .habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn'
		: line.querySelector('.callout-row') ? '.callout-fold-btn, .callout-title, .callout-color-btn, .callout-add-btn, .callout-paragraph-btn, .callout-delete-btn, .callout-text'
		: line.querySelector('.cocalculator-toc-card') ? '.toc-title, .toc-paragraph-btn, .toc-delete-btn, .toc-fold-btn, .toc-item'
		: '.cm-note-link-open'
	return [...line.querySelectorAll(selector)].filter(control => !control.disabled)
}
function focusTabStop(control, atStart) {
	if (!(control instanceof HTMLElement) && !(control instanceof SVGElement)) return false
	control.focus()
	if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
		const pos = atStart ? 0 : control.value.length
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}
function focusTabOnLine(line, atStart) {
	const controls = lineTabStops(line)
	if (!controls.length) return false
	return focusTabStop(atStart ? controls[0] : controls.at(-1), atStart)
}
function focusTabFromLine(line, direction) {
	let sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	while (sibling) {
		if (lineTabStops(sibling).length) {
			focusTabOnLine(sibling, direction > 0)
			return true
		}
		sibling = direction < 0 ? sibling.previousElementSibling : sibling.nextElementSibling
	}
	return false
}
// A gap is identified by the number of source rows above it. The two
// adjoining element edges therefore insert at exactly the same position.
function elementBlock(number) {
	const { doc } = view.state
	if (number < 1 || number > doc.lines) return null
	const line = doc.line(number)
	const id = view.state.field(identities.field)[number - 1]
	const kind = view.state.field(results)[number - 1]?.kind
	let first = number, last = number
	if (isTableExpression(line.text)) {
		while (first > 1 && isTableExpression(doc.line(first - 1).text)) first--
		while (last < doc.lines && isTableExpression(doc.line(last + 1).text)) last++
	} else if (isCalloutExpression(line.text) || /^\s*>/.test(line.text)) {
		const lines = editorSource(doc).lines
		while (first > 1 && isCalloutContinuation(lines[first - 1]) && /^\s*>/.test(lines[first - 2])) first--
		const block = parseCalloutBlock(lines, first - 1)
		if (!block) return null
		last = block.endIndex + 1
		return { first, last, singleWidget: true }
	} else if (!replacedWidgetLine(line.text) && !soleFileReference(line.text, window.location.origin)
		&& !['heading', 'section', 'total', 'subtotal', 'tag-summary'].includes(kind)
		&& !(kind === 'note' && isMarkdownListNote(line.text)) && !isFootnoteDefinition(line.text)
		&& !view.state.field(inlineNotes.field)[id]?.some(isInputField)) {
		return null
	}
	if (view.state.field(collapsedSectionState.field)[id]) {
		const section = sectionRange(editorSource(doc).lines, first - 1)
		if (section) return { first, last: Math.min(section.endIndex + 1, lastSheetRow()), singleWidget: true }
	}
	return { first, last }
}
function lastSheetRow() {
	const doc = view.state.doc
	return doc.lines > 1 && !doc.line(doc.lines).length ? doc.lines - 1 : doc.lines
}
function outerLine(target) {
	const line = target?.closest?.('.cm-content > .cm-line')
	return line && view.contentDOM.contains(line) ? line.closest('.code-row')?.closest('.cm-line') || line : null
}
function showElementEdge(block, after) {
	if (!block || templateReadonly.value || deletionPending) return false
	codeFocusToken++
	if (editingCodeId) {
		editingCodeId = null
		view.dispatch({ effects: codeEditChanged.of(null), annotations: Transaction.addToHistory.of(false) })
	}
	focusBoundary(view, block, after)
	return true
}
function insertAtGap(gap) {
	if (!view || templateReadonly.value || deletionPending) return
	const { doc } = view.state
	const end = gap === doc.lines
	const at = end ? doc.length : doc.line(gap + 1).from
	const anchor = at + (end ? 1 : 0)
	const error = tableInsertError(at, at, '\n', false)
	if (error) { showError(error); return }
	// A blank line following a collapsed heading still belongs to that
	// heading. Reveal it in the same undoable insertion transaction.
	const effects = []
	const collapsed = view.state.field(collapsedSectionState.field)
	const ids = view.state.field(identities.field)
	for (const id of Object.keys(collapsed)) {
		const index = ids.indexOf(id)
		if (index < 0 || index >= gap) continue
		const range = sectionRange(editorSource(doc).lines, index)
		if (range && gap <= range.endIndex + 1) effects.push(changeCollapsedSection.of({ id, collapsed: false }))
	}
	view.dispatch({ changes: { from: at, insert: '\n' }, selection: { anchor }, effects, userEvent: 'input', annotations: isolateHistory.of('full'), scrollIntoView: true })
	view.focus()
}
function insertBesideElement(id, position) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const block = elementBlock(number) || { first: number, last: number }
	insertAtGap(position === 'above' ? block.first - 1 : block.last)
}
function navigateFromGap(gap, direction, motion) {
	const number = direction < 0 ? gap : gap + 1
	if (number < 1 || number > view.state.doc.lines) return false
	const block = elementBlock(number)
	if (motion === 'across' && block) return showElementEdge(block, direction > 0)
	// Removing a decoration can redraw this DOM line. Resolve the next
	// control only after the insertion point has been removed.
	clearBoundary(view)
	if (block) {
		const pos = view.state.doc.line(block.singleWidget ? block.first : number).from
		const node = view.domAtPos(pos).node
		const row = outerLine(node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)
		if (motion === 'tab' && focusTabOnLine(row, direction > 0)) return true
		if (replacedWidgetLine(view.state.doc.line(number).text)) {
			leaveWidgetTowards(number - direction, direction)
			return true
		}
		const control = row?.querySelector('.file-reference button:enabled, .inline-input-value:not([readonly])')
		if (control) { control.focus(); return true }
	}
	const line = view.state.doc.line(number)
	focusEditorCaret(direction < 0 ? line.to : line.from)
	return true
}
function deleteAtElementEdge(marker) {
	if (deletionPending) return
	const row = outerLine(marker)
	if (!row) return
	const doc = view.state.doc
	const number = doc.lineAt(view.posAtDOM(row, 0)).number
	// A callout is one displayed row, even when its source spans several lines.
	const last = row.classList.contains('line-callout') ? elementBlock(number)?.last : number
	const changes = lineDeletionChange(doc, number, last)
	if (!changes) return
	view.dispatch({ changes, selection: { anchor: changes.from }, userEvent: 'delete.boundary',
		annotations: isolateHistory.of('full'), scrollIntoView: true })
	if (view.state.doc !== doc) view.focus()
}
function elementBoundaryKey(event) {
	if (!view || templateReadonly.value || event.isComposing || event.altKey || event.defaultPrevented) return
	const target = event.target
	const marker = target.closest?.('.sheet-insertion-point')
	let handled = false
	if (marker && !event.ctrlKey && !event.metaKey) {
		const gap = Number(marker.dataset.gap)
		if ((event.key === 'Enter' || event.key === ' ') && !event.shiftKey) { insertAtGap(gap); handled = true }
		else if (!event.shiftKey && event.key === (marker.dataset.edge === 'end' ? 'Backspace' : 'Delete')) {
			deleteAtElementEdge(marker)
			handled = true
		} else if (event.key === 'Tab') handled = navigateFromGap(gap, event.shiftKey ? -1 : 1, 'tab')
		else if (!event.shiftKey && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
			navigateFromGap(gap, ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1, ['ArrowLeft', 'ArrowRight'].includes(event.key) ? 'across' : 'enter')
			handled = true
		}
	} else if ((target === view.contentDOM || marker || target.closest?.('button')) && !event.shiftKey && (event.ctrlKey || event.metaKey)
		&& (['Home', 'End'].includes(event.key) || event.metaKey && ['ArrowUp', 'ArrowDown'].includes(event.key))) {
		const after = event.key === 'End' || event.key === 'ArrowDown'
		handled = showElementEdge(elementBlock(after ? lastSheetRow() : 1), after)
		if (!handled && marker) { focusEditorCaret(after ? view.state.doc.length : 0); handled = true }
	} else if (event.key === 'Escape' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
		const row = outerLine(target)
		if (variableComponents.get(target.closest?.('.variable-widget'))?.dismiss()) {
			event.preventDefault()
			event.stopImmediatePropagation()
			return
		}
		if (menu.value || contextMenu.value || tableSize.value || completion.value || target.closest?.('[role="menu"], [role="dialog"], .counter-input, .habit-day-inline-input')
			|| row?.querySelector('[aria-haspopup][aria-expanded="true"], .habit-week-popover, .cm-tooltip-autocomplete')) return
		const number = row ? view.state.doc.lineAt(view.posAtDOM(row, 0)).number : target === view.contentDOM ? view.state.doc.lineAt(view.state.selection.main.head).number : 0
		handled = showElementEdge(elementBlock(number), false)
	}
	if (handled) { event.preventDefault(); event.stopImmediatePropagation() }
}
let clickedElementEdge = false
function elementEdgePointer(event) {
	clickedElementEdge = false
	if (!view || templateReadonly.value || event.button !== 0 || !event.isPrimary || event.shiftKey || event.metaKey || event.ctrlKey) return
	const row = outerLine(event.target)
	if (!row) return
	if (event.target.closest('button, input, select, textarea, a, .code-input, [role="menu"], [role="dialog"], [role="button"]') && !event.target.closest('.sheet-insertion-point')) return
	const rect = row.getBoundingClientRect()
	const style = getComputedStyle(row)
	const element = renderedSheetElement(row)?.getBoundingClientRect()
	const left = event.clientX < (element?.left ?? rect.left + parseFloat(style.paddingLeft))
	const right = event.clientX >= (element?.right ?? rect.right - parseFloat(style.paddingRight))
	const top = event.clientY - rect.top <= 4
	const bottom = rect.bottom - event.clientY <= 4
	if (!(left || right || top || bottom)) return
	const side = left || right
	const after = side ? (style.direction === 'rtl' ? left : right) : bottom
	const number = view.state.doc.lineAt(view.posAtDOM(row, 0)).number
	const block = elementBlock(number)
	if (!block || (!side && number !== (after && !block.singleWidget ? block.last : block.first))) return
	clickedElementEdge = showElementEdge(block, after)
	if (clickedElementEdge) { event.preventDefault(); event.stopImmediatePropagation() }
}
function elementEdgeClick(event) {
	const marker = event.target.closest?.('.sheet-insertion-point')
	if (marker && !event.detail) {
		event.preventDefault()
		event.stopImmediatePropagation()
		insertAtGap(Number(marker.dataset.gap))
	} else if (clickedElementEdge && event.detail) { event.preventDefault(); event.stopImmediatePropagation() }
	clickedElementEdge = false
}
function editorTab(event) {
	if (event.key !== 'Tab' || event.altKey || event.metaKey || event.ctrlKey || event.isComposing || !view) return
	if (event.target instanceof Element && event.target.closest('.code-row, .sheet-insertion-point')) return
	// Escape arms CodeMirror's tab-focus mode. Clear it so this order wins.
	view.inputState.tabFocusMode = -1
	if (menu.value || tableSize.value || (completion.value && !view.composing)) return
	const target = event.target
	if (!(target instanceof Element) || target.closest('[role="dialog"], [role="menu"], .cocalculator-table-menu')) return
	// TableRow owns the complete cell/action path, including adjacent plain
	// lines. The generic widget search below would skip those lines.
	if (target.closest('.table-line')) return
	const forward = !event.shiftKey
	if (target.closest('.empty-row-insert')) return
	if (forward && target === view.contentDOM && view.state.selection.main.empty) {
		const line = view.state.doc.lineAt(view.state.selection.main.head)
		const button = !line.length && (gutterInsertButton(line.number) || view.contentDOM.querySelector('.empty-insert-caret .empty-row-insert'))
		if (button) {
			event.preventDefault()
			event.stopPropagation()
			button.focus()
			return
		}
	}
	if (target.closest('.cocalculator-habit-row') && !target.closest('.habit-title, .habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn')) return
	if (target.closest('.cocalculator-habit-row') && forward && target.closest('.habit-delete-btn')) return
	const current = target.closest(TAB_STOP)
	if (current && view.contentDOM.contains(current)) {
		const line = current.closest('.cm-line')
		const controls = lineTabStops(line)
		const neighbor = controls[controls.indexOf(current) + (forward ? 1 : -1)]
		if (neighbor) {
			event.preventDefault()
			event.stopPropagation()
			focusTabStop(neighbor, forward)
			return
		}
		if (current.closest('.chart-row, .variable-block')) {
			const id = current.closest('.chart-widget')?.dataset.chartLine || current.closest('.variable-widget')?.dataset.variableLine
			const number = view.state.field(identities.field).indexOf(id) + 1
			const direction = forward ? 1 : -1
			const next = number + direction
			// Charts continue into the immediate row, including ordinary text.
			// Falling through to browser tab order would jump into the result gutter.
			if (number && next >= 1 && next <= view.state.doc.lines) {
				event.preventDefault()
				event.stopPropagation()
				const sibling = forward ? line?.nextElementSibling : line?.previousElementSibling
				if (!focusTabOnLine(sibling, forward)) leaveWidgetTowards(number, direction)
			}
			return
		}
		if (focusTabFromLine(line, forward ? 1 : -1)) {
			event.preventDefault()
			event.stopPropagation()
		}
		return
	}
	if (target !== view.contentDOM && !view.contentDOM.contains(target)) return
	if (handleListIndent(forward ? 'indent' : 'outdent')) {
		event.preventDefault()
		event.stopPropagation()
		return
	}
	const selection = view.state.selection
	if (selection.ranges.length !== 1 || !selection.main.empty) return
	const lines = [...view.contentDOM.querySelectorAll(':scope > .cm-line')]
	const line = lines[view.state.doc.lineAt(selection.main.head).number - 1]
	const links = [...line?.querySelectorAll('.cm-note-link-open') || []]
	const nextLink = forward
		? links.find(link => view.posAtDOM(link) >= selection.main.head)
		: links.reverse().find(link => view.posAtDOM(link) <= selection.main.head)
	if (nextLink && focusTabStop(nextLink, forward)) {
		event.preventDefault()
		event.stopPropagation()
		return
	}
	if (line && focusTabFromLine(line, forward ? 1 : -1)) {
		event.preventDefault()
		event.stopPropagation()
	}
}
function blurActiveWidgetEdit() {
	blurOpenBarEdit()
	blurOpenTimerEdit()
	blurOpenHabitEdit()
	const active = document.activeElement
	if (active instanceof HTMLElement && view?.dom.contains(active)) active.blur()
}
function leaveWidgetTowards(number, direction = 1) {
	if (!view) return
	const step = direction < 0 ? -1 : 1
	const targetNumber = number + step
	if (targetNumber >= 1 && targetNumber <= view.state.doc.lines) {
		const target = view.state.doc.line(targetNumber)
		const neighborId = view.state.field(identities.field)[targetNumber - 1]
		if (neighborId && readVariableBlock(target.text)) { blurActiveWidgetEdit(); focusVariableBlock(neighborId, step < 0 ? 'end' : 'start'); return }
		if (neighborId && isChartExpression(target.text)) { blurActiveWidgetEdit(); focusChart(neighborId, step < 0 ? 'delete' : 'title'); return }
		if (neighborId && isBarExpression(target.text)) {
			blurActiveWidgetEdit()
			focusBarControl(neighborId, step < 0 ? 'delete' : 'title')
			return
		}
		if (neighborId && isTableExpression(target.text)) {
			blurActiveWidgetEdit()
			focusTableEdge(neighborId, step < 0 ? 'end' : 'start')
			return
		}
		if (neighborId && isCounterExpression(target.text)) {
			focusCounterControl(neighborId, direction < 0 ? 'start' : 'title')
			return
		}
		if (neighborId && isTimerExpression(target.text)) {
			blurActiveWidgetEdit()
			focusTimerControl(neighborId, step < 0 ? 'start' : 'title')
			return
		}
		if (neighborId && isHabitExpression(target.text)) {
			blurActiveWidgetEdit()
			focusHabitControl(neighborId, step < 0 ? 'delete' : 'title')
			return
		}
		if (neighborId && isCodeExpression(target.text)) {
			blurActiveWidgetEdit()
			focusCodeEdge(neighborId, step < 0 ? 'end' : 'start')
			return
		}
		if (neighborId && (isCalloutExpression(target.text) || isCalloutHeader(target.text) || isQuoteStart(editorLines(), targetNumber - 1))) {
			blurActiveWidgetEdit()
			focusCalloutControl(neighborId, step < 0 ? 'text' : 'title')
			return
		}
		if (neighborId && isCalloutContinuation(target.text)) {
			let h = targetNumber - 1
			while (h >= 1 && isCalloutContinuation(view.state.doc.line(h).text)) h--
			if (h >= 1 && (isCalloutHeader(view.state.doc.line(h).text) || isQuoteStart(editorLines(), h - 1))) {
				const calloutId = view.state.field(identities.field)[h - 1]
				blurActiveWidgetEdit()
				focusCalloutControl(calloutId, 'text')
				return
			}
		}
		if (neighborId && isTocExpression(target.text)) {
			blurActiveWidgetEdit()
			focusTocControl(neighborId, step < 0 ? 'end' : 'title')
			return
		}
		if (replacedWidgetLine(target.text)) {
			blurActiveWidgetEdit()
			return
		}
		blurActiveWidgetEdit()
		focusEditorCaret(step < 0 ? target.to : target.from)
		return
	}
	if (!showElementEdge(elementBlock(number), step > 0)) blurActiveWidgetEdit()
}
function leaveBar(id, direction = 1) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	leaveWidgetTowards(number, direction ?? 1)
}
function saveBar(source) {
	if (!view || templateReadonly.value || !barDialog.value || deletionPending) return
	const dialog = barDialog.value, number = view.state.field(identities.field).indexOf(dialog.id) + 1
	if (!number || view.state.doc.line(number).text !== dialog.source) { showInfo(t('cocalculator', 'The row has changed. Open the bar again.')); closeBar(); return }
	const row = previewBarSource(source)
	if (!row?.bar || row.error) { showError(row?.error || t('cocalculator', 'Could not insert the progress bar.')); return }
	const line = view.state.doc.line(number)
	const nextInputLine = !dialog.existing && line.to === view.state.doc.length
	const insert = (dialog.below ? `\n${source}` : `${dialog.config.prefix}${source}${dialog.config.suffix}`) + (nextInputLine ? '\n' : '')
	const from = dialog.below ? line.to : line.from
	const nextSource = toSourceText(view.state.doc.sliceString(0, from) + insert + view.state.doc.sliceString(line.to))
	if (nextSource.length > MAX_CONTAINER_CHARS || nextSource.split('\n').length > MAX_CALC_LINES || source.length + dialog.config.prefix.length + dialog.config.suffix.length > MAX_LINE_CHARS) { showError(t('cocalculator', 'The progress bar exceeds the row or sheet size limit.')); return }
	view.dispatch({ changes: { from, to: line.to, insert }, userEvent: 'input.bar', annotations: isolateHistory.of('full'), scrollIntoView: true })
	closeBar('save')
}
function deleteBarFromDialog() {
	if (!view || templateReadonly.value || !barDialog.value?.existing || deletionPending) return
	const id = barDialog.value.id
	closeBar()
	if (id) deleteNumberedLine(id, { focusEditor: true })
}
class BarMarker extends WidgetType {
	constructor(id, bar, error) { super(); this.id = id; this.bar = bar; this.error = error; this.readonly = templateReadonly.value }
	eq(other) { return this.id === other.id && JSON.stringify(this.bar) === JSON.stringify(other.bar) && this.error === other.error && this.readonly === other.readonly }
	render(element) {
		element.className = 'bar-widget'
		element.dataset.barLine = this.id
		const vnode = h(BarRow, {
			lineId: this.id,
			title: this.bar?.label || '',
			fill: this.bar?.fill ?? 0,
			color: this.bar?.color || 'blue',
			error: this.error || '',
			readonly: this.readonly,
			onTitle: title => setBarTitle(this.id, title),
			onOpenConfig: () => openBar(this.id),
			onAddBelow: () => openBar(this.id, 'plus'),
			onParagraph: () => insertPlainLineBelow(this.id),
			onRemove: () => { blurOpenBarEdit(); deleteNumberedLine(this.id) },
			onLeave: direction => leaveBar(this.id, direction),
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		if ((event.type === 'mousedown' || event.type === 'pointerdown') && event.button === 0) {
			const target = event.target
			if (!target?.closest?.('.bar-title, .bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn')) return false
		}
		return true
	}
}
function refreshEditorLayout(immediate = false) {
	if (!view) return
	if (view.viewState) {
		view.viewState.mustMeasureContent = 'refresh'
	}
	if (immediate) {
		try {
			view.measure(true)
		} catch {
			view.requestMeasure()
		}
	} else {
		view.requestMeasure()
	}
}
const variableComponents = new WeakMap()
class VariableBlockMarker extends WidgetType {
	constructor(id, block, definitions) {
		super()
		this.id = id
		this.block = block
		this.readonly = templateReadonly.value
		this.results = definitions.map(variableEntryResult)
	}
	eq(other) {
		return this.id === other.id && this.readonly === other.readonly && sameWidgetSnapshot(this.block, other.block)
			&& sameWidgetSnapshot(this.results, other.results)
	}
	render(element) {
		element.className = 'variable-widget'
		element.dataset.variableLine = this.id
		const vnode = h(VariableBlockRow, {
			key: this.id, lineId: this.id, block: this.block, results: this.results, readonly: this.readonly,
			save: (patch, typing) => updateVariableBlock(this.id, patch, typing),
			onAddBelow: () => addVariableBlock(this.id),
			onParagraph: () => insertPlainLineBelow(this.id),
			onRemove: () => deleteNumberedLine(this.id),
			complete: (value, cursor) => variableCompletion(value, cursor, () => props.indexes.symbols, props.areaAlias),
			onRename: requestVariableRename,
			onLeave: direction => leaveWidgetTowards(view.state.field(identities.field).indexOf(this.id) + 1, direction),
			onResize: () => { if (view) refreshEditorLayout(true) },
			onHistory: direction => { if (!templateReadonly.value && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
		variableComponents.set(element, vnode.component.exposed)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { variableComponents.delete(element); render(null, element) }
	ignoreEvent() { return true }
}
function updateVariableBlock(id, patch, typing) {
	const target = menuLine(id)
	if (!target) return false
	const { line } = target
	const block = readVariableBlock(line.text)
	if (!block) return false
	const insert = variableBlockSource({ ...block, ...patch })
	if (line.text === insert) return true
	if (toSourceText(view.state.doc.toString()).length - line.length + insert.length > MAX_CONTAINER_CHARS || !readVariableBlock(insert)) {
		showError(t('cocalculator', 'The variable block exceeds the calculation limits.'))
		return false
	}
	view.dispatch({ changes: { from: line.from, to: line.to, insert },
		userEvent: typing ? 'input.type' : 'input.variables', annotations: typing ? [] : isolateHistory.of('full') })
	return view.state.doc.line(target.number).text === insert
}
function variableWidget(id) {
	return view?.dom.querySelector('[data-variable-line="' + CSS.escape(id) + '"]')
}
function focusVariableBlock(id, edge) {
	const focus = () => {
		const widget = variableWidget(id)
		if (!widget) return false
		if (edge) return focusLineEdge(widget.closest('.cm-line'), edge)
		const add = widget.querySelector('.variable-add')
		if (!add) return false
		add.focus()
		return true
	}
	nextTick(() => { if (!focus()) requestAnimationFrame(focus) })
}
function addVariableBlock(id) {
	const target = menuLine(id)
	if (!target) return
	const { line } = target
	const below = Boolean(line.text.trim())
	// Include the next input row in the same undo step as the block.
	const insert = (below ? '\n' : '') + variableBlockSource(newVariableBlock()) + (line.to === view.state.doc.length ? '\n' : '')
	const from = below ? line.to : line.from
	const error = tableInsertError(from, line.to, insert, false)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from, to: line.to, insert }, userEvent: 'input.variables', annotations: isolateHistory.of('full'), scrollIntoView: true })
	focusVariableBlock(view.state.field(identities.field)[line.number - (below ? 0 : 1)])
}

const calloutLayoutCleanup = new WeakMap()
class CalloutMarker extends WidgetType {
	constructor(id, block) { super(); this.id = id; this.block = block; this.readonly = templateReadonly.value }
	eq(other) { return this.id === other.id && this.readonly === other.readonly && JSON.stringify(this.block) === JSON.stringify(other.block) }
	render(element) {
		element.className = 'callout-widget'
		element.dataset.calloutLine = this.id
		if (!calloutLayoutCleanup.has(element) && typeof ResizeObserver !== 'undefined') {
			let lastHeight = element.offsetHeight
			const observer = new ResizeObserver(() => {
				const currentHeight = element.offsetHeight
				if (currentHeight !== lastHeight) {
					lastHeight = currentHeight
					refreshEditorLayout(false)
				}
			})
			observer.observe(element)
			calloutLayoutCleanup.set(element, () => observer.disconnect())
		}
		const vnode = h(CalloutRow, {
			lineId: this.id,
			type: this.block.header.type,
			color: this.block.header.color,
			title: this.block.header.title,
			text: this.block.text,
			collapsed: this.block.header.collapsed,
			hasText: this.block.hasText,
			readonly: this.readonly,
			onTitle: title => setCalloutTitle(this.id, title),
			onText: text => setCalloutText(this.id, text),
			onColor: color => setCalloutColor(this.id, color),
			onToggleFold: () => toggleCalloutFold(this.id),
			onAddBelow: () => addCalloutBelow(this.id),
			onParagraph: () => insertPlainLineBelowCallout(this.id),
			onRemove: () => removeCallout(this.id),
			onLeave: direction => leaveCallout(this.id, direction),
			onResize: () => refreshEditorLayout(true),
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) {
		calloutLayoutCleanup.get(element)?.()
		calloutLayoutCleanup.delete(element)
		render(null, element)
	}
	ignoreEvent() {
		return true
	}
}
const inlineNoteLayoutCleanup = new WeakMap()
class InputFieldMarker extends WidgetType {
	constructor(lineId, note) { super(); this.lineId = lineId; this.note = note; this.readonly = props.readonly; this.fillMode = props.fillMode; this.numberFormat = props.numberFormat }
	eq(other) { return this.lineId === other.lineId && JSON.stringify(this.note) === JSON.stringify(other.note) && this.readonly === other.readonly && this.fillMode === other.fillMode && this.numberFormat === other.numberFormat }
	render(element) {
		element.className = 'inline-input-field'
		const vnode = h(InlineInput, { note: this.note, readonly: this.readonly, fillMode: this.fillMode, numberFormat: this.numberFormat,
			tooltipId: `${props.editorId}-${this.note.id}-input-preview`, onOpen: () => openInlineNote(this.lineId, this.note.id), onFocus: () => emit('focus'),
			onValue: value => {
				const note = view?.state.field(inlineNotes.field)[this.lineId]?.find(note => note.id === this.note.id)
				if (!props.readonly && note) view.dispatch({ effects: changeInlineNote.of({ lineId: this.lineId, note: { ...note, value } }), userEvent: 'input.field' })
			},
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
			onNext: input => {
				const inputs = [...document.querySelectorAll('#cocalculator-app .inline-input-value:not([readonly])')]
				inputs[inputs.indexOf(input) + 1]?.focus()
			} })
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	// Reuse the native input while its value/result changes. Replacing the widget
	// on each keystroke would lose focus and the caret.
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent() { return true }
}
class InlineNoteMarker extends WidgetType {
	constructor(lineId, note) { super(); this.readonly = templateReadonly.value; this.lineId = lineId; this.note = note }
	eq(other) { return this.lineId === other.lineId && JSON.stringify(this.note) === JSON.stringify(other.note) && this.readonly === other.readonly }
	toDOM(editor) {
		const element = document.createElement('span')
		element.className = 'inline-note-label-anchor'
		element.style.cssText = inlineNoteColorStyle(this.note.color)
		const vnode = h(InlineNote, { ...this.note, readonly: templateReadonly.value, tooltipId: `${props.editorId}-${this.note.id}-inline-preview`, onOpen: () => openInlineNote(this.lineId, this.note.id) })
		vnode.appContext = appContext
		render(vnode, element)
		inlineNoteLayoutCleanup.set(element, fitInlineNoteTitle(editor, element, this.note.id))
		return element
	}
	destroy(element) { inlineNoteLayoutCleanup.get(element)?.(); inlineNoteLayoutCleanup.delete(element); render(null, element) }
}
function inlineSelection() {
	if (!view || templateReadonly.value || view.composing || view.state.selection.ranges.length !== 1) return null
	const selection = view.state.selection.main, line = view.state.doc.lineAt(selection.from)
	if (selection.empty || view.state.doc.lineAt(selection.to).number !== line.number) return null
	const lineId = view.state.field(identities.field)[line.number - 1]
	const from = selection.from - line.from, to = selection.to - line.from
	const ranges = view.state.field(inlineNotes.field)[lineId] || []
	if (ranges.length >= MAX_INLINE_PER_LINE || ranges.some(range => !isTextFormat(range) && range.from < to && range.to > from)) return null
	return { lineId, from, to, source: inlineSource(view.state.sliceDoc(selection.from, selection.to)), signature: `${lineId}:${from}:${to}` }
}
function inlineSource(text) {
	return text.replace(/@\{([a-zA-Z0-9_-]{1,80})\}/g, (_token, id) => {
		const target = props.indexes.referenceTargetMap.get(id)
		return !target ? t('cocalculator', '[Missing source]') : target.error ? t('cocalculator', '[Source error]') : target.value || t('cocalculator', '[No result]')
	})
}
function updateInlineAction() {
	if (!view || view.state.selection.ranges.every(range => range.empty)) {
		if (markedLines.value.length) markedLines.value = []
		inlineAction.value = null
		return
	}
	if (!view || view.composing || (!view.hasFocus && !toolbarFocused()) || noteDialog.value || inlineDialog.value || newCounterDialog.value || barDialog.value || chartDialog.value) { inlineAction.value = null; markedLines.value = []; return }
	const signature = view.state.selection.ranges.map(range => `${range.from}:${range.to}`).join('|')
	markedLines.value = signature === suppressedInlineSelection ? [] : selectedSourceLines(view.state.doc, view.state.selection.ranges, view.state.field(identities.field))
	const selection = formattingSelection()
	if (!selection || selection.signature === suppressedInlineSelection) { inlineAction.value = null; return }
	const first = view.coordsAtPos(view.state.selection.main.from), last = view.coordsAtPos(view.state.selection.main.to)
	// A wrapped single-line selection can end outside the rendered viewport.
	const bounds = view.dom.getBoundingClientRect()
	const selFrom = view.state.selection.main.from, selTo = view.state.selection.main.to
	const selText = view.state.sliceDoc(selFrom, selTo)
	inlineAction.value = { ...selection, editorId: props.editorId, canNote: Boolean(inlineSelection()), selectedText: selText, from: selFrom, to: selTo, anchor: { left: first?.left ?? bounds.left, top: first?.top ?? Math.max(8, bounds.top), bottom: last?.bottom ?? Math.min(window.innerHeight - 8, bounds.bottom) } }
}
let pendingToolbarFocus = false, pendingToolbarFocusTimer = null
function markToolbarFocusPending() {
	pendingToolbarFocus = true
	if (pendingToolbarFocusTimer) clearTimeout(pendingToolbarFocusTimer)
	pendingToolbarFocusTimer = setTimeout(() => {
		pendingToolbarFocus = false
		pendingToolbarFocusTimer = null
		syncFocus()
		updateInlineAction()
	}, 60)
}
function toolbarFocused() { return pendingToolbarFocus || document.activeElement?.closest?.('.cocalculator-selection-toolbar')?.dataset.editorId === props.editorId }
function formattingSelection() {
	if (!view || templateReadonly.value || view.composing || view.state.selection.ranges.length !== 1) return null
	const selection = view.state.selection.main
	if (selection.empty || view.state.doc.lineAt(selection.from).number !== view.state.doc.lineAt(selection.to).number) return null
	// A file row is inserted and opened as a whole. Formatting its stored link is not offered.
	if (soleFileReference(view.state.doc.lineAt(selection.from).text, window.location.origin) || isTimerExpression(view.state.doc.lineAt(selection.from).text) || isCounterExpression(view.state.doc.lineAt(selection.from).text) || isTableExpression(view.state.doc.lineAt(selection.from).text) || isCodeExpression(view.state.doc.lineAt(selection.from).text) || isTocExpression(view.state.doc.lineAt(selection.from).text)) return null
	const ids = view.state.field(identities.field), ranges = view.state.field(inlineNotes.field), segments = []
	for (let number = view.state.doc.lineAt(selection.from).number; number <= view.state.doc.lineAt(selection.to).number; number++) {
		const line = view.state.doc.line(number), from = Math.max(line.from, selection.from) - line.from, to = Math.min(line.to, selection.to) - line.from
		if (from < to) segments.push({ lineId: ids[number - 1], from, to, format: selectedTextFormat(ranges[ids[number - 1]] || [], from, to) })
	}
	if (!segments.length) return null
	const format = Object.fromEntries(TEXT_FORMAT_KEYS.filter(key => segments[0].format[key] !== undefined && segments.every(segment => segment.format[key] === segments[0].format[key])).map(key => [key, segments[0].format[key]]))
	return { segments, format, signature: `${selection.from}:${selection.to}` }
}
function formatSelection(patch) {
	const selection = formattingSelection()
	if (!selection) return false
	const next = { ...view.state.field(inlineNotes.field) }
	for (const segment of selection.segments) {
		const ranges = applyTextFormat(next[segment.lineId] || [], segment.from, segment.to, patch)
		if (ranges.length > MAX_INLINE_PER_LINE) { showInfo(t('cocalculator', 'This row already has too many formatting ranges and notes.')); return true }
		if (ranges.length) next[segment.lineId] = ranges
		else delete next[segment.lineId]
	}
	view.dispatch({ effects: restoreInlineNotes.of(next), userEvent: 'input.format', annotations: isolateHistory.of('full') })
	view.focus(); updateInlineAction()
	return true
}
function toggleSelectionStyle(key, editor, marker, closeMarker = marker) {
	const selection = formattingSelection()
	return selection ? formatSelection({ [key]: !selection.format[key] }) : marker ? applyEmphasis(editor, marker, closeMarker) : false
}
function editSelectionLink(editor) {
	if (!formattingSelection()) return applyLink(editor)
	updateInlineAction()
	nextTick(() => [...document.querySelectorAll('.cocalculator-selection-toolbar')].find(toolbar => toolbar.dataset.editorId === props.editorId)?.querySelector('[aria-label="Link"]')?.click())
	return true
}
function closeSelectionToolbar(returnFocus = false) {
	if (!inlineAction.value && !markedLines.value.length) return
	suppressedInlineSelection = inlineAction.value?.signature || view.state.selection.ranges.map(range => `${range.from}:${range.to}`).join('|')
	inlineAction.value = null
	markedLines.value = []
	if (returnFocus) view?.focus()
	syncFocus()
}
function selectionToolbarBlur(target) {
	if (pendingToolbarFocus || toolbarFocused()) return
	if (target && !view?.dom.contains(target)) closeSelectionToolbar()
}

function handleSelectionWrapFormula(formulaKey) {
	if (!view || templateReadonly.value) return
	const selection = view.state.selection.main
	if (selection.empty) return
	const from = selection.from, to = selection.to
	const text = view.state.sliceDoc(from, to).trim()
	let wrapped = ''
	switch (formulaKey) {
		case 'sum':
			wrapped = `sum(${text})`
			break
		case 'average':
			wrapped = `average(${text})`
			break
		case 'round':
			wrapped = `round(${text}; 2)`
			break
		case 'min':
			wrapped = `min(${text}; 0)`
			break
		case 'max':
			wrapped = `max(${text}; 0)`
			break
		case 'rabatt':
			wrapped = `(${text}) - 20%`
			break
		case 'aufschlag':
			wrapped = `(${text}) + 20%`
			break
		case 'brutto':
			wrapped = `(${text}) netto in brutto`
			break
		case 'netto':
			wrapped = `(${text}) brutto in netto`
			break
		default:
			wrapped = `${formulaKey}(${text})`
	}
	view.dispatch({
		changes: { from, to, insert: wrapped },
		selection: { anchor: from + wrapped.length },
		userEvent: 'input.complete',
		scrollIntoView: true,
	})
	closeSelectionToolbar(true)
}

function handleSelectionAsVariable(name) {
	if (!view || templateReadonly.value || !name) return
	const selection = view.state.selection.main
	if (selection.empty) return
	const from = selection.from, to = selection.to
	const text = view.state.sliceDoc(from, to).trim()
	const line = view.state.doc.lineAt(from)
	const cleanName = name.trim().replace(/\s+/g, '_')
	let newText = `${cleanName} = ${text}`
	if (selection.from === line.from && selection.to === line.to) {
		view.dispatch({
			changes: { from: line.from, to: line.to, insert: newText },
			selection: { anchor: line.from + newText.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	} else {
		view.dispatch({
			changes: { from, to, insert: newText },
			selection: { anchor: from + newText.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	}
	closeSelectionToolbar(true)
}

function handleSelectionAsCallout() {
	if (!view || templateReadonly.value) return
	const selection = view.state.selection.main
	const line = view.state.doc.lineAt(selection.from)
	const from = selection.empty ? line.from : selection.from
	const to = selection.empty ? line.to : selection.to
	const text = view.state.sliceDoc(from, to).trim() || 'Hinweis hier eingeben'
	const calloutText = `> [!NOTE]\n> ${text}`
	if (selection.empty || (selection.from === line.from && selection.to === line.to)) {
		view.dispatch({
			changes: { from: line.from, to: line.to, insert: calloutText },
			selection: { anchor: line.from + calloutText.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	} else {
		view.dispatch({
			changes: { from, to, insert: calloutText },
			selection: { anchor: from + calloutText.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	}
	closeSelectionToolbar(true)
}

function handleSelectionWrapCode() {
	if (!view || templateReadonly.value) return
	const selection = view.state.selection.main
	if (selection.empty) return
	const from = selection.from, to = selection.to
	const text = view.state.sliceDoc(from, to)
	const codeText = `\`${text}\``
	view.dispatch({
		changes: { from, to, insert: codeText },
		selection: { anchor: from + codeText.length },
		userEvent: 'input.complete',
		scrollIntoView: true,
	})
	closeSelectionToolbar(true)
}

const contextMenu = ref(null)

function onContextMenu(event) {
	if (props.readonly) return false
	if (event.target.closest('input, textarea, select')) return false
	event.preventDefault()
	event.stopPropagation()
	if (!view) return false

	menu.value = null

	const coords = { x: event.clientX, y: event.clientY }
	const pos = view.posAtCoords(coords)
	const currentSel = view.state.selection.main
	let hasSelection = !currentSel.empty

	if (pos !== null) {
		if (hasSelection && (pos < currentSel.from || pos > currentSel.to)) {
			view.dispatch({ selection: { anchor: pos } })
			hasSelection = false
		} else if (!hasSelection) {
			view.dispatch({ selection: { anchor: pos } })
		}
	} else if (!hasSelection) {
		view.dispatch({ selection: { anchor: view.state.doc.length } })
	}

	view.focus()
	closeSelectionToolbar()

	const sel = view.state.selection.main
	const line = view.state.doc.lineAt(sel.head)
	const selText = !sel.empty ? view.state.sliceDoc(sel.from, sel.to) : ''
	const lineNumber = line.number
	const lineId = view.state.field(identities.field)[lineNumber - 1]
	if (!lineId) return false
	const row = view.state.field(results)[lineNumber - 1]
	const lineTexts = []
	for (let n = 1; n <= view.state.doc.lines; n++) lineTexts.push(view.state.doc.line(n).text)
	const section = sectionRange(lineTexts, lineNumber - 1)
	const canFold = Boolean(section)
	const isFolded = Boolean(canFold && view.state.field(collapsedSectionState.field)[lineId])
	const hasBar = Boolean(row?.kind === 'bar' && row.source === line.text) || isBarExpression(line.text)
	const tableRole = menuTableRole(line.text)
	const hasTracker = Boolean(row?.kind === 'habit' && row.source === line.text) || isHabitExpression(line.text)
	const hasCallout = Boolean(row?.kind === 'callout') || isCalloutExpression(line.text) || isCalloutHeader(line.text) || isQuoteStart(lineTexts, lineNumber - 1)
	const hasChart = isChartExpression(line.text)
	const canRename = canRenameRow(row, line, lineId)
	const canDelete = lineNumber < view.state.doc.lines || line.length > 0
	const canMove = props.areaCount > 1
	const canNote = !templateReadonly.value
	const hasNote = Boolean(view.state.field(notes.field)[lineId])
	const color = view.state.field(colors.field)[lineId] || null

	const menuPosition = menuPlacement(
		{ left: event.clientX, top: event.clientY, bottom: event.clientY },
		visibleViewport(window), 300, 4)

	contextMenu.value = {
		x: menuPosition.left,
		y: Math.max(10, event.clientY),
		menuStyle: menuPlacementStyle(menuPosition),
		insertionTarget: lineMenuInsertionTarget(line.text, tableRole),
		lineNumber,
		lineId,
		hasSelection,
		selectedText: selText,
		canDelete,
		canPaste: true,
		canMove,
		canNote,
		canFold,
		isFolded,
		canRename,
		hasBar,
		tableRole,
		hasTracker,
		hasCallout,
		hasChart,
		hasNote,
		color,
	}
	return true
}

function closeContextMenu() {
	contextMenu.value = null
}

function actFromContextMenu(fn) {
	if (!contextMenu.value) return
	const currentContextMenu = { ...contextMenu.value }
	contextMenu.value = null
	fn(currentContextMenu)
}

function contextMenuCut() {
	if (!view || templateReadonly.value) return
	const selection = view.state.selection.main
	if (selection.empty) return
	const text = view.state.sliceDoc(selection.from, selection.to)
	if (typeof navigator !== 'undefined' && navigator.clipboard) {
		navigator.clipboard.writeText(text).catch(() => {})
	}
	view.dispatch({
		changes: { from: selection.from, to: selection.to, insert: '' },
		selection: { anchor: selection.from },
		userEvent: 'delete.cut',
	})
	view.focus()
}

function contextMenuCopy() {
	if (!view) return
	const selection = view.state.selection.main
	if (selection.empty) return
	const text = view.state.sliceDoc(selection.from, selection.to)
	if (typeof navigator !== 'undefined' && navigator.clipboard) {
		navigator.clipboard.writeText(text).catch(() => {})
	}
	view.focus()
}

async function contextMenuPaste() {
	if (!view || templateReadonly.value) return
	if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
		try {
			const text = await navigator.clipboard.readText()
			if (text) {
				const selection = view.state.selection.main
				view.dispatch({
					changes: { from: selection.from, to: selection.to, insert: text },
					selection: { anchor: selection.from + text.length },
					userEvent: 'input.paste',
					scrollIntoView: true,
				})
			}
		} catch {}
	}
	view.focus()
}

function contextMenuDeleteLine() {
	if (!view || templateReadonly.value) return
	const selection = view.state.selection.main
	const line = view.state.doc.lineAt(selection.head)
	const from = line.from
	const to = line.number < view.state.doc.lines ? line.to + 1 : line.to
	view.dispatch({
		changes: { from, to, insert: '' },
		selection: { anchor: from },
		userEvent: 'delete.line',
		scrollIntoView: true,
	})
	view.focus()
}

function contextMenuInsertSnippet({ text, block = false }) {
	insertSnippet(text, { block })
}
function openSelectedInlineNote() {
	const selection = inlineSelection()
	if (!selection) return false
	suppressedInlineSelection = formattingSelection()?.signature
	inlineAction.value = null
	inlineDialog.value = { lineId: selection.lineId, source: selection.source, existing: false,
		note: { id: createLineId(), from: selection.from, to: selection.to, title: '', description: '' } }
	emit('focus')
	return true
}
function openInlineNote(lineId, noteId) {
	if (!view) return
	const note = view.state.field(inlineNotes.field)[lineId]?.find(range => range.id === noteId)
	const number = view.state.field(identities.field).indexOf(lineId) + 1
	if (!note || !number) return
	const line = view.state.doc.line(number)
	suppressedInlineSelection = formattingSelection()?.signature || null
	inlineAction.value = null
	inlineDialog.value = { lineId, note: { ...note }, source: inlineSource(line.text.slice(note.from, note.to)), existing: true }
	emit('focus')
}
function closeInlineNote() { inlineDialog.value = null }
function saveInlineNote(note) {
	if (!view || templateReadonly.value || !inlineDialog.value) return
	const dialog = inlineDialog.value
	const number = view.state.field(identities.field).indexOf(dialog.lineId) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	let edit
	try { edit = inlineDefinitionEdit(line.text, dialog.original || dialog.note, note, { numberFormat: props.numberFormat }) }
	catch (error) { showInfo(error.message); return }
	view.dispatch({ ...(edit.changes ? { changes: { ...edit.changes, from: line.from + edit.changes.from, to: line.from + edit.changes.to } } : {}), effects: changeInlineNote.of({ lineId: dialog.lineId, note: edit.note }), userEvent: 'input.inline-note', annotations: isolateHistory.of('full') })
	closeInlineNote()
}
function removeInlineNote() {
	if (!view || templateReadonly.value || !inlineDialog.value) return
	const dialog = inlineDialog.value, number = view.state.field(identities.field).indexOf(dialog.lineId) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	view.dispatch({ ...(isInputField(dialog.note) ? { changes: { from: line.from + dialog.note.from, to: line.from + dialog.note.to, insert: inputLiteral(dialog.note, { numberFormat: props.numberFormat }) } } : {}), effects: changeInlineNote.of({ lineId: dialog.lineId, remove: dialog.note.id }), userEvent: 'delete.inline-note', annotations: isolateHistory.of('full') })
	closeInlineNote()
}
function releaseSectionFocus() {
	const blur = () => {
		if (!view) return
		const active = document.activeElement
		if (active instanceof HTMLElement && view.dom.contains(active)) active.blur()
	}
	blur()
	// Menus and dialogs return focus after the deletion transaction.
	setTimeout(blur, 0)
}
function deleteNumberedLine(id, { focusEditor = false } = {}) {
	if (!view || templateReadonly.value) return false
	const number = view.state.field(identities.field).indexOf(id) + 1
	const before = view.state.doc
	const changes = lineDeletionChange(before, number)
	if (!changes) return false
	view.dispatch({ changes, selection: { anchor: changes.from }, userEvent: 'delete.line', annotations: isolateHistory.of('full') })
	if (view.state.doc.eq(before)) return false
	if (focusEditor) nextTick(() => view?.focus())
	else releaseSectionFocus()
	return true
}
async function copyLinesWithResults(startIndex, endIndex) {
	if (!view) return false
	const state = view.state
	const allRows = state.field(results) || props.rows || []
	const from = Math.max(0, startIndex)
	const to = Math.min(allRows.length - 1, endIndex)
	if (to < from) return false
	const slice = allRows.slice(from, to + 1)
	const includeTotal = Boolean(props.areaTotalText) && selectedLineRangeCoversContent(allRows, from, to)
	const output = formatRowsWithResults(slice, {
		inlineNotes: state.field(inlineNotes.field) || props.inlineNotes || {},
		referenceTargets: props.indexes.referenceTargets,
		totalText: props.areaTotalText,
		includeTotal,
		trimEmptyEdges: includeTotal,
	})
	if (!output) {
		showInfo(t('cocalculator', 'Nothing to copy.'))
		return true
	}
	try {
		await copyText(output)
		showSuccess(t('cocalculator', 'Copied with results.'))
	} catch {
		showError(t('cocalculator', 'Could not copy to the clipboard.'))
	}
	return true
}
async function copySelectionWithResults() {
	if (!view) return false
	const sel = view.state.selection.main
	const doc = view.state.doc
	const start = doc.lineAt(sel.from).number - 1
	let end = doc.lineAt(sel.to).number - 1
	if (!sel.empty && sel.to > sel.from) {
		const endLine = doc.lineAt(sel.to)
		if (sel.to === endLine.from) end = Math.max(start, endLine.number - 2)
	}
	await copyLinesWithResults(start, end)
	view.focus()
	return true
}
async function copyNumberedLineWithResults(id) {
	if (!view) return false
	const index = view.state.field(identities.field).indexOf(id)
	if (index < 0) return false
	await copyLinesWithResults(index, index)
	view.focus()
	return true
}
async function copyNumberedLine(id, cut = false) {
	if (!view || templateReadonly.value || deletionPending) return
	const editor = view, before = view.state.doc, beforeNotes = view.state.field(notes.field), beforeInline = view.state.field(inlineNotes.field), beforeColors = view.state.field(colors.field), beforeTable = view.state.field(tableColorState.field), beforeBorders = view.state.field(tableBorderState.field), beforeWidths = view.state.field(tableWidthState.field), beforeTimers = view.state.field(timers.field)
	const number = view.state.field(identities.field).indexOf(id) + 1
	const text = copiedLineText(before, number)
	if (text === null) return
	const timerState = beforeTimers[id]
	emit('clear-cut')
	emit('copy-line', { text, id, sheetId: props.sheetId, chartColors: isChartExpression(text) && props.chartColors[id] ? { ...props.chartColors[id] } : null, currencyRates: JSON.parse(JSON.stringify(props.currencyRates[id] || {})), lineNote: view.state.field(notes.field)[id] || '', inlineNotes: (view.state.field(inlineNotes.field)[id] || []).map(range => ({ ...range })), color: beforeColors[id] || null, tableColor: beforeTable[id] || null, tableBorder: beforeBorders[id] || null, tableWidth: beforeWidths[id] || null, timer: timerState ? stoppedTimer(timerState, new Date()) : null })
	try { await copyText(`${text}\n`) }
	catch { showInfo(t('cocalculator', 'Paste this row from the row menu. The system clipboard is unavailable.')) }
	if (view !== editor) return
	if (cut) {
		if (templateReadonly.value || !view.state.doc.eq(before) || !sameNotes(beforeNotes, view.state.field(notes.field)) || !sameInlineNotes(beforeInline, view.state.field(inlineNotes.field)) || !sameNotes(beforeColors, view.state.field(colors.field)) || !sameNotes(beforeTable, view.state.field(tableColorState.field)) || !sameNotes(beforeBorders, view.state.field(tableBorderState.field)) || !sameNotes(beforeWidths, view.state.field(tableWidthState.field)) || !sameTimers(beforeTimers, view.state.field(timers.field))) { view.focus(); showInfo(t('cocalculator', 'The row changed before it could be cut.')); return }
		props.cutRowsHandler([id])
	} else view.focus()
}
function pasteNumberedLine(id, position) {
	if (!view || templateReadonly.value || deletionPending || !props.copiedLine) return false
	const number = view.state.field(identities.field).indexOf(id) + 1
	try {
		const target = view.state.doc.line(number)
		const beforeLine = position === 'above' || !target.length && number === view.state.doc.lines ? number : number + 1
		if (props.copiedLine.cutToken && props.pasteCutRowsHandler(`${props.copiedLine.text}\n`, beforeLine, props.copiedLine.cutToken)) return true
		let copied = freshInlineContent(props.copiedLine.text, props.copiedLine.inlineNotes || [])
		let tableCopy = copiedLineTableClipboard(props.copiedLine, `${props.copiedLine.text}\n`)
		if (tableCopy) {
			tableCopy = prepareTableClipboard(tableCopy, props.sheetId)
			copied = { text: tableCopy.text.slice(0, -1), ranges: mapInlineEdits(copied.ranges, `${props.copiedLine.text}\n`, tableCopy.edits) }
		}
		const edit = lineInsertionChange(view.state.doc, number, copied.text, position)
		if (!edit) return false
		view.dispatch({ changes: edit.changes, selection: { anchor: edit.anchor }, effects: [...(tableCopy ? [pastedTableIdentityEffect(view.state.doc, view.state.field(identities.field), { ...edit, position: edit.anchor - copied.text.length }, tableCopy)] : []), ...(props.copiedLine.lineNote ? [changeLineNote.of({ position: edit.anchor, text: props.copiedLine.lineNote })] : []), ...(props.copiedLine.color ? [changeLineColor.of({ position: edit.anchor, color: props.copiedLine.color })] : []), ...(props.copiedLine.tableColor ? [changeTableColor.of({ position: edit.anchor, color: props.copiedLine.tableColor })] : []), ...(props.copiedLine.tableBorder ? [changeTableBorder.of({ position: edit.anchor, border: props.copiedLine.tableBorder })] : []), ...(props.copiedLine.tableWidth ? [changeTableWidth.of({ position: edit.anchor, width: props.copiedLine.tableWidth })] : []), ...(props.copiedLine.timer ? [changeTimer.of({ position: edit.anchor, state: props.copiedLine.timer })] : []), ...(props.copiedLine.inlineNotes?.length ? [pasteInlineNotes.of({ position: edit.anchor - copied.text.length, ranges: copied.ranges })] : [])], userEvent: 'input.paste.line', annotations: isolateHistory.of('full'), scrollIntoView: true })
		if (tableCopy?.missingReferences) showInfo(t('cocalculator', 'Some cell references are missing in the destination sheet. Copy their source rows too or select the references again.'))
		if (props.copiedLine.chartColors && readChartSource(copied.text)) emit('chart-colors', { id: view.state.field(identities.field)[view.state.doc.lineAt(edit.anchor).number - 1], colors: { ...props.copiedLine.chartColors } })
		emit('paste-currency-rates', { id: view.state.field(identities.field)[view.state.doc.lineAt(edit.anchor).number - 1], rates: props.copiedLine.currencyRates || {} })
		view.focus()
		return true
	} catch (error) { view.focus(); showInfo(error.message); return false }
}
class LineReference extends WidgetType {
	constructor(id, target, variable = false) { super(); this.id = id; this.target = target; this.variable = variable }
	eq(other) { return this.id === other.id && this.variable === other.variable && JSON.stringify(this.target) === JSON.stringify(other.target) }
	toDOM() {
		const chip = document.createElement('span')
		chip.className = `line-reference${this.variable ? ' variable-reference' : ''}${!this.target || this.target.error || !this.target.value ? ' line-reference-missing' : ''}`
		const value = document.createElement('span')
		value.className = 'line-reference-value'
		value.textContent = !this.target ? t('cocalculator', '[Missing source]') : this.target.error ? t('cocalculator', '[Source error]') : this.target.value || t('cocalculator', '[No result]')
		chip.append(value)
		chip.setAttribute('role', 'button')
		chip.tabIndex = 0
		const description = this.variable ? `${variableTooltip(this.target)}\n${t('cocalculator', 'Jump to source')}` : this.target ? `${this.target.areaTitle || this.target.alias} · ${t('cocalculator', 'Row {row}', { row: this.target.line }, { escape: false, sanitize: false })}\n${readableReferenceSource(this.target.source, props.indexes.referenceTargetMap)}\n${this.target.error || this.target.value || t('cocalculator', 'No calculation')}\n${t('cocalculator', 'Jump to source')}`
			: t('cocalculator', 'The source row was deleted or is missing.')
		chip.setAttribute('aria-label', `${this.variable ? t('cocalculator', 'Variable {name}', { name: this.target.name }, { escape: false, sanitize: false }) : t('cocalculator', 'Live row reference')}: ${chip.textContent}. ${description}`)
		chip.addEventListener('mouseenter', () => showReferencePreview(chip, this.target, this.variable))
		chip.addEventListener('mouseleave', () => hideReferencePreview(chip))
		chip.addEventListener('focus', () => showReferencePreview(chip, this.target, this.variable, true))
		chip.addEventListener('blur', () => hideReferencePreview(chip))
		chip.addEventListener('pointerdown', event => { event.preventDefault(); event.stopPropagation() })
		chip.addEventListener('click', event => { event.preventDefault(); hideReferencePreview(); emit('jump-reference', this.id) })
		chip.addEventListener('keydown', event => {
			if (event.key === 'F2' && this.variable && !this.target?.fieldId && requestVariableRename(this.id)) { event.preventDefault(); event.stopPropagation(); return }
			if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); hideReferencePreview(); emit('jump-reference', this.id) }
		})
		return chip
	}
	destroy(element) { hideReferencePreview(element) }
	ignoreEvent() { return true }
}
function variableTooltip(reference) {
	return `${reference.name}${reference.line ? ` · ${reference.alias} · ${t('cocalculator', 'Row {row}', { row: reference.line }, { escape: false, sanitize: false })}` : ''}\n${readableReferenceSource(reference.source, props.indexes.referenceTargetMap)}\n${reference.error || reference.value}`
}
function hideReferencePreview(anchor) {
	if (!referencePreviewAnchor || (anchor && anchor !== referencePreviewAnchor)) return
	clearTimeout(referencePreviewTimer); referencePreviewTimer = undefined
	referencePreviewAnchor?.removeAttribute('aria-describedby')
	referencePreviewAnchor = undefined
	referencePreview.value = null
	document.removeEventListener('scroll', dismissReferencePreview, true)
	window.removeEventListener('resize', dismissReferencePreview)
	document.removeEventListener('keydown', referencePreviewKeydown, true)
}
function dismissReferencePreview() { hideReferencePreview() }
function referencePreviewKeydown(event) { if (event.key === 'Escape') hideReferencePreview() }
function showReferencePreview(anchor, target, variable, focused = false, hint = t('cocalculator', 'Click to jump to the source')) {
	if (anchor === referencePreviewAnchor || noteDialog.value || inlineDialog.value || newCounterDialog.value || barDialog.value || chartDialog.value || menu.value || completion.value || inlineAction.value) return
	hideReferencePreview()
	referencePreviewAnchor = anchor
	document.addEventListener('scroll', dismissReferencePreview, true)
	window.addEventListener('resize', dismissReferencePreview)
	document.addEventListener('keydown', referencePreviewKeydown, true)
	const show = async () => {
		referencePreviewTimer = undefined
		if (anchor !== referencePreviewAnchor || !anchor.isConnected || !focused && !anchor.matches(':hover')) { hideReferencePreview(anchor); return }
		const rect = anchor.getBoundingClientRect(), width = Math.min(300, window.innerWidth - 24)
		referencePreview.value = { name: variable ? target.name : '', alias: target?.alias, line: target?.line,
			value: target?.error || target?.value || (target ? t('cocalculator', 'No result') : t('cocalculator', 'Missing source')),
			hint: target && !target.error ? hint : '', style: { width: `${width}px`, left: `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`, top: `${rect.bottom + 8}px`, visibility: 'hidden' } }
		anchor.setAttribute('aria-describedby', referencePreviewId)
		await nextTick()
		if (anchor !== referencePreviewAnchor || !referencePreview.value) return
		const height = document.getElementById(referencePreviewId)?.getBoundingClientRect().height || 0
		const below = rect.bottom + 8
		const top = below + height <= window.innerHeight - 12 ? below : rect.top - height - 8
		referencePreview.value.style = { ...referencePreview.value.style, top: `${Math.max(12, Math.min(top, window.innerHeight - height - 12))}px`, visibility: 'visible' }
	}
	if (focused) show()
	else referencePreviewTimer = setTimeout(show, 350)
}
function sourceVariableHover(event) {
	const anchor = event.target.closest?.('[data-variable-offset]')
	if (!view || !anchor || anchor.contains(event.relatedTarget)) return
	const line = view.state.doc.lineAt(view.posAtDOM(anchor)), row = props.rows[line.number - 1]
	const offset = Number(anchor.dataset.variableOffset)
	if (row?.source !== line.text) return
	const reference = row.variableReferences?.find(item => item.sourceFrom === offset)
	const definition = !reference && row.name ? props.indexes.symbols.find(symbol => symbol.alias === props.areaAlias && symbol.name === row.name && symbol.line === line.number) : null
	const target = reference || (row.name ? { name: row.name, alias: props.areaAlias, line: line.number, source: row.source, value: definition?.value || '', error: row.error } : null)
	if (target) showReferencePreview(anchor, target, true, false, '')
}
function sourceVariableLeave(event) {
	const anchor = event.target.closest?.('[data-variable-offset]')
	if (anchor && !anchor.contains(event.relatedTarget)) hideReferencePreview(anchor)
}
class SubtotalLabel extends WidgetType {
	constructor(from, label = 'Zwischensumme') { super(); this.from = from; this.label = label }
	toDOM(editor) {
		const label = document.createElement('span')
		label.textContent = this.label
		label.addEventListener('pointerdown', event => {
			if (event.button !== 0) return
			event.preventDefault()
			event.stopPropagation()
			editor.dispatch({ selection: { anchor: this.from } })
			editor.focus()
		})
		return label
	}
	ignoreEvents() { return false }
}
class SectionDivider extends WidgetType {
	constructor(from, label) { super(); this.from = from; this.label = label }
	eq(other) { return this.from === other.from && this.label === other.label }
	toDOM(editor) {
		const divider = document.createElement('span')
		divider.className = `section-divider${this.label ? ' section-divider-labeled' : ''}`
		if (this.label) {
			const label = document.createElement('span')
			label.className = 'section-divider-label'
			label.textContent = this.label
			divider.append(label)
		}
		divider.addEventListener('pointerdown', event => {
			if (event.button !== 0) return
			event.preventDefault()
			event.stopPropagation()
			editor.dispatch({ selection: { anchor: this.from } })
			editor.focus()
		})
		return divider
	}
	ignoreEvents() { return false }
}
class SoftBreakWidget extends WidgetType {
	eq() { return true }
	get lineBreaks() { return 1 }
	toDOM() {
		const span = document.createElement('span')
		span.className = 'cm-soft-break'
		const br = document.createElement('br')
		span.appendChild(br)
		return span
	}
	ignoreEvent() { return false }
	coordsAt(dom, pos, side) {
		const lineEl = dom.closest('.cm-line')
		if (!lineEl) return null
		const lineRect = lineEl.getBoundingClientRect()
		const style = window.getComputedStyle(lineEl)
		const lineHeight = parseFloat(style.lineHeight) || 32
		const paddingLeft = parseFloat(style.paddingLeft) || 16
		const paddingTop = parseFloat(style.paddingTop) || 0

		const breaks = Array.from(lineEl.querySelectorAll('.cm-soft-break'))
		const breakIndex = breaks.indexOf(dom)
		if (breakIndex < 0) return null

		const fontSize = parseFloat(style.fontSize) || 16
		const cursorHeight = Math.round(fontSize * 1.15) || 18
		const textPaddingTop = Math.max(0, Math.round((lineHeight - cursorHeight) / 2))

		if (pos <= 0) {
			const prev = dom.previousSibling
			if (prev) {
				const range = document.createRange()
				range.selectNodeContents(prev)
				const rects = range.getClientRects()
				if (rects.length > 0) {
					const lastRect = rects[rects.length - 1]
					return {
						left: lastRect.right,
						right: lastRect.right,
						top: lineRect.top + paddingTop + breakIndex * lineHeight + textPaddingTop,
						bottom: lineRect.top + paddingTop + breakIndex * lineHeight + textPaddingTop + cursorHeight,
					}
				}
			}
			const top = lineRect.top + paddingTop + breakIndex * lineHeight + textPaddingTop
			return {
				left: lineRect.left + paddingLeft,
				right: lineRect.left + paddingLeft,
				top,
				bottom: top + cursorHeight,
			}
		}

		const sublineIndex = breakIndex + 1
		const top = lineRect.top + paddingTop + sublineIndex * lineHeight + textPaddingTop
		const bottom = top + cursorHeight
		const left = lineRect.left + paddingLeft
		return { left, right: left, top, bottom }
	}
}
const softBreakWidget = new SoftBreakWidget()
class NoteBullet extends WidgetType {
	constructor(depth = 0) { super(); this.depth = depth }
	eq(other) { return this.depth === other.depth }
	toDOM() {
		const bullet = document.createElement('span')
		bullet.className = `cm-note-bullet${this.depth > 0 ? ` cm-note-bullet-depth-${Math.min(this.depth, 4)}` : ''}`
		bullet.dataset.depth = String(this.depth)
		bullet.textContent = '•'
		bullet.setAttribute('aria-hidden', 'true')
		return bullet
	}
}
class NoteCheckbox extends WidgetType {
	constructor(from, to, checked, label, readonly) { super(); this.from = from; this.to = to; this.checked = checked; this.label = label; this.readonly = readonly }
	eq(other) { return this.from === other.from && this.to === other.to && this.checked === other.checked && this.label === other.label && this.readonly === other.readonly }
	toDOM(editor) {
		const wrap = document.createElement('span')
		wrap.className = 'cm-note-checkbox-wrap'
		const input = document.createElement('input')
		input.type = 'checkbox'
		input.className = 'cm-note-checkbox'
		input.checked = this.checked
		input.disabled = this.readonly
		input.setAttribute('aria-label', this.label ? t('cocalculator', 'Task: {title}', { title: this.label }, { escape: false }) : t('cocalculator', 'Untitled task'))
		input.title = this.checked ? t('cocalculator', 'Mark as open') : t('cocalculator', 'Mark as done')
		input.addEventListener('pointerdown', event => event.stopPropagation())
		input.addEventListener('click', event => {
			event.preventDefault()
			event.stopPropagation()
			if (templateReadonly.value || editor.composing) return
			const line = editor.state.doc.lineAt(this.from)
			const task = noteMarkdown(line.text).list
			if (task?.kind !== 'task' || line.from + task.from !== this.from || line.from + task.to !== this.to) return
			const change = toggleMarkdownTask(line.text)
			editor.dispatch({ changes: { ...change, from: line.from + change.from, to: line.from + change.to }, userEvent: 'input.complete', annotations: isolateHistory.of('full') })
			editor.focus()
		})
		wrap.append(input)
		return wrap
	}
}
function createChevronSvg(collapsed) {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
	svg.setAttribute('viewBox', '0 0 24 24')
	svg.setAttribute('width', '18')
	svg.setAttribute('height', '18')
	svg.setAttribute('aria-hidden', 'true')
	svg.setAttribute('class', 'heading-fold-icon')
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
	path.setAttribute('d', collapsed
		? 'M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z'
		: 'M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z')
	path.setAttribute('fill', 'currentColor')
	svg.appendChild(path)
	return svg
}
class HeadingFoldWidget extends WidgetType {
	constructor(id) {
		super()
		this.id = id
	}
	eq(other) {
		return this.id === other.id
	}
	toDOM() {
		const btn = document.createElement('button')
		btn.type = 'button'
		btn.className = 'heading-fold-btn'
		btn.title = t('cocalculator', 'Collapse section')
		btn.setAttribute('aria-label', t('cocalculator', 'Collapse section'))
		btn.setAttribute('tabindex', '-1')
		btn.appendChild(createChevronSvg(false))
		btn.addEventListener('pointerdown', event => event.stopPropagation())
		btn.addEventListener('click', event => {
			event.preventDefault()
			event.stopPropagation()
			toggleSectionCollapse(this.id, true)
		})
		return btn
	}
	ignoreEvent() { return true }
}
class FoldPlaceholderWidget extends WidgetType {
	constructor(id, count) {
		super()
		this.id = id
		this.count = count
	}
	eq(other) {
		return this.id === other.id && this.count === other.count
	}
	toDOM() {
		const span = document.createElement('span')
		span.className = 'heading-fold-placeholder'
		span.textContent = '⋯'
		span.title = n('cocalculator', 'One row hidden. Click to expand.', '%n rows hidden. Click to expand.', this.count)
		span.setAttribute('aria-label', span.title)
		span.setAttribute('role', 'button')
		span.setAttribute('tabindex', '0')
		span.addEventListener('pointerdown', event => event.stopPropagation())
		span.addEventListener('click', event => {
			event.preventDefault()
			event.stopPropagation()
			toggleSectionCollapse(this.id, false)
		})
		span.addEventListener('keydown', event => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault()
				event.stopPropagation()
				toggleSectionCollapse(this.id, false)
			}
		})
		return span
	}
	ignoreEvent() { return true }
}
function toggleSectionCollapse(id, collapsed) {
	if (!view || templateReadonly.value) return
	const ids = view.state.field(identities.field)
	const lineIndex = ids.indexOf(id)
	if (lineIndex < 0) return
	const line = view.state.doc.line(lineIndex + 1)
	const currentPos = view.state.selection.main.head
	const isAlreadyOnLine = currentPos >= line.from && currentPos <= line.to
	const targetPos = isAlreadyOnLine ? currentPos : line.to
	view.dispatch({
		effects: changeCollapsedSection.of({ id, collapsed: Boolean(collapsed) }),
		selection: { anchor: targetPos },
		scrollIntoView: true,
		userEvent: 'input.fold-section',
		annotations: isolateHistory.of('full'),
	})
	view.focus()
	nextTick(() => {
		if (view && document.activeElement !== view.contentDOM) {
			view.focus()
		}
	})
}
function isAtomicWidget(decoration) {
	return decoration.spec.widget instanceof BarMarker || decoration.spec.widget instanceof InputFieldMarker || decoration.spec.widget instanceof LineReference || decoration.spec.widget instanceof NoteCheckbox || decoration.spec.widget instanceof NoteBullet || decoration.spec.widget instanceof FileReferenceMarker || decoration.spec.widget instanceof TimerMarker || decoration.spec.widget instanceof CounterMarker || decoration.spec.widget instanceof CodeMarker || decoration.spec.widget instanceof TableMarker || decoration.spec.widget instanceof HabitMarker || decoration.spec.widget instanceof VariableBlockMarker || decoration.spec.widget instanceof CalloutMarker || decoration.spec.widget instanceof FoldPlaceholderWidget || decoration.spec.widget instanceof TocMarker || decoration.spec.widget instanceof EmojiMarker || decoration.spec.widget instanceof FootnoteRefMarker
}

// CodeMirror documents and identity fields are immutable across transactions.
let sourceDocument, sourceSnapshot, identityField, sourceIds
function editorSource(doc) {
	if (sourceDocument !== doc) {
		const text = doc.toString()
		sourceSnapshot = { text: toSourceText(text), lines: text.split('\n') }
		sourceDocument = doc
	}
	return sourceSnapshot
}
function persistedIds(field, count) {
	if (field !== identityField || sourceIds.length !== count) {
		identityField = field
		sourceIds = persistedRowIds(field, count, toRaw(props.lineIds))
	}
	return sourceIds
}
let indexedDocument, indexedRows, indexedLines
function decorationLines(state, rows) {
	if (indexedDocument === state.doc && indexedRows === rows) return indexedLines
	if (indexedDocument !== state.doc) {
		const { text, lines: texts } = editorSource(state.doc)
		indexedDocument = state.doc
		indexedLines = { texts, footnotes: text.includes('[^') ? collectFootnoteDefinitions(texts) : {}, direct: null }
	}
	const { texts } = indexedLines
	const direct = new Set()
	for (let i = 0; i < texts.length; i++) {
		const row = rows[i], source = texts[i]
		// During an input transaction the evaluated row can still describe the
		// previous source. Keep structural detection on the original code path.
		if (!row || row.source !== source || source.includes('\u2028')
			|| !['calculation', 'definition', 'section', 'subtotal', 'total', 'tag-summary', 'note'].includes(row.kind)
			|| row.kind === 'note' && /^\s*(?:>|#|https?:|\/|\[)/i.test(source)) direct.add(i)
	}
	indexedRows = rows
	indexedLines.direct = direct
	return indexedLines
}
// Numeric rows have only their own line color and note. All other widgets
// may depend on selections, adjacent blocks or values elsewhere in the sheet.
function plainCalculation(row, source) {
	return row?.kind === 'calculation' && !row.error && row.source === source && !row.references?.length
		&& !row.variableReferences?.length && !row.currencyConversions?.length && !row.tags?.length
		&& !(row.commentFrom >= 0) && !source.includes('\u2028')
}
function reusableInlineLine(previous, state, index, source) {
	const row = state.field(results)[index]
	if (row !== previous.field(results)[index] || !plainCalculation(row, source)
		|| previous.doc.line(index + 1).text !== source) return false
	const id = state.field(identities.field)[index]
	if (id !== previous.field(identities.field)[index]) return false
	// A note widget also depends on read-only status. Rebuild whenever
	// a note is present so a permission change updates its actions.
	return !state.field(notes.field)[id] && !previous.field(notes.field)[id]
		&& !state.field(inlineNotes.field)[id]?.length && !previous.field(inlineNotes.field)[id]?.length
		&& state.field(colors.field)[id] === previous.field(colors.field)[id]
}
function emptyRowButton(editor, id) {
	const button = document.createElement('button')
	button.type = 'button'
	button.className = 'empty-row-insert'
	button.tabIndex = -1
	button.title = t('cocalculator', 'Insert element')
	button.setAttribute('aria-label', button.title)
	button.setAttribute('aria-haspopup', 'menu')
	// Keep the caret (and this row's button) visible until click, including
	// the synthesized click that follows touchend on a phone.
	button.addEventListener('pointerdown', event => {
		if (event.button === 0) event.preventDefault()
	})
	button.addEventListener('click', () => {
		if (templateReadonly.value) return
		const number = editor.state.field(identities.field).indexOf(id) + 1
		if (!number) return
		const line = editor.state.doc.line(number)
		if (line.length) return
		editor.dispatch({ selection: { anchor: line.from }, userEvent: 'select' })
		emit('focus')
		completion.value = null
		menu.value = {
			empty: true, insertMenu: true, anchor: button, query: '',
			from: line.from, to: line.from, lineId: id, lineNumber: number,
			canDelete: number < editor.state.doc.lines, canMove: props.areaCount > 1,
			canNote: true, color: editor.state.field(colors.field)[id] || null,
			...menuPlacement(button.getBoundingClientRect(), visibleViewport(window)),
		}
	})
	button.addEventListener('keydown', event => {
		if (event.key === 'Tab' && event.shiftKey) {
			event.preventDefault()
			event.stopPropagation()
			editor.focus()
		}
	})
	return button
}

class EmptyRowInsert extends WidgetType {
	constructor(id) { super(); this.id = id }
	eq(other) { return this.id === other.id }
	toDOM(editor) { return emptyRowButton(editor, this.id) }
}

const viewportMarks = viewportDecorations((state, index) => {
	const rows = state.field(results)
	const ranges = decorationLines(state, rows).direct.has(index) ? [] : decorate(state, rows, index)
	const line = state.doc.line(index + 1)
	if (!line.length && !state.readOnly) {
		if (line.number === state.doc.lines) ranges.push(Decoration.line({ class: 'trailing-empty-row' }).range(line.from))
		if (!props.showLineNumbers) {
			const active = state.selection.main.empty && state.selection.main.head === line.from
			ranges.push(Decoration.line({ class: active ? 'empty-insert-row empty-insert-caret' : 'empty-insert-row' }).range(line.from),
				Decoration.widget({ widget: new EmptyRowInsert(state.field(identities.field)[index]), side: -1 }).range(line.from))
		}
	}
	// Keep the variable name in the same decoration layer across both the
	// source edit and the subsequent refresh of calculated rows. Removing
	// its span between them replaces the adjacent text node holding the caret.
	const row = rows[index]
	if (row?.kind === 'definition') {
		const line = state.doc.line(index + 1)
		const syntax = row.source === line.text ? row : classifyLine(line.text)
		if (syntax.kind === 'definition' && syntax.name && syntax.nameFrom >= 0) ranges.push(variableNameMark(line, syntax))
	}
	return ranges
}, isAtomicWidget, reusableInlineLine)
const marks = StateField.define({
	create: state => decorate(state, props.rows),
	update: (decorations, transaction) => transaction.docChanged || transaction.selection || transaction.effects.some(e => e.is(refresh) || e.is(codeEditChanged) || e.is(tableViewportChanged) || e.is(fileInfoChanged) || e.is(focusChanged) || e.is(changeLineNote) || e.is(restoreLineNotes) || e.is(changeLineColor) || e.is(restoreLineColors) || e.is(changeTableColor) || e.is(restoreTableColors) || e.is(changeTableBorder) || e.is(restoreTableBorders) || e.is(changeTableWidth) || e.is(restoreTableWidths) || e.is(changeInlineNote) || e.is(restoreInlineNotes) || e.is(pasteInlineNotes) || e.is(changeTimer) || e.is(restoreTimers) || e.is(changeCollapsedSection) || e.is(restoreCollapsedSections)) ? decorate(transaction.state, transaction.state.field(results)) : decorations,
	// Outer marks wrap replacement widgets such as live reference values, too.
	provide: field => [EditorView.decorations.from(field, ranges => ranges.update({ filter: (_from, _to, decoration) => !decoration.spec.outer })),
		EditorView.outerDecorations.from(field, ranges => ranges.update({ filter: (_from, _to, decoration) => decoration.spec.outer }))],
})
let pickingFiles = false
class EmojiMarker extends WidgetType {
	constructor(emoji) { super(); this.emoji = emoji }
	eq(other) { return this.emoji === other.emoji }
	toDOM() {
		const span = document.createElement('span')
		span.className = 'cm-note-emoji'
		span.textContent = this.emoji
		span.setAttribute('aria-label', this.emoji)
		return span
	}
	ignoreEvent() { return false }
}
class FootnoteRefMarker extends WidgetType {
	constructor(id, footnoteMap, onJump, from) {
		super()
		this.id = id
		this.footnoteMap = footnoteMap
		this.onJump = onJump
		this.from = from
	}
	eq(other) {
		return this.id === other.id && this.from === other.from && this.footnoteMap?.[this.id]?.content === other.footnoteMap?.[other.id]?.content
	}
	toDOM() {
		const sup = document.createElement('sup')
		sup.className = 'cm-note-footnote-ref'
		sup.dataset.footnoteId = this.id
		if (this.from != null) sup.dataset.footnoteFrom = String(this.from)
		sup.textContent = `[${this.id}]`
		sup.setAttribute('role', 'button')
		sup.tabIndex = 0
		const def = this.footnoteMap?.[this.id]
		const title = def ? t('cocalculator', 'Footnote [^{id}]: {text} ({action})', { id: this.id, text: def.content, action: t('cocalculator', 'click to jump') }, { escape: false, sanitize: false }) : t('cocalculator', 'Footnote [^{id}] (no definition for [^{id}]: found)', { id: this.id }, { escape: false, sanitize: false })
		sup.title = title
		sup.setAttribute('aria-label', title)
		sup.addEventListener('mousedown', event => {
			event.preventDefault()
			event.stopPropagation()
		})
		sup.addEventListener('click', event => {
			event.preventDefault()
			event.stopPropagation()
			this.onJump?.(this.id)
		})
		sup.addEventListener('keydown', event => {
			if (event.key === 'Tab') {
				event.preventDefault()
				event.stopPropagation()
				navigateFromFootnoteMarker(this.from, event.shiftKey ? -1 : 1)
				return
			}
			if (event.key === 'Escape') {
				event.preventDefault()
				event.stopPropagation()
				returnFootnoteFocusToEditor(this.from)
				return
			}
			if (event.key === 'ArrowLeft') {
				event.preventDefault()
				event.stopPropagation()
				returnFootnoteFocusToEditor(this.from)
				return
			}
			if (event.key === 'ArrowRight') {
				event.preventDefault()
				event.stopPropagation()
				if (!view) return
				const afterPos = Math.min(view.state.doc.length, (this.from ?? 0) + this.id.length + 3)
				view.dispatch({ selection: { anchor: afterPos }, scrollIntoView: true })
				view.focus()
				return
			}
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault()
				event.stopPropagation()
				this.onJump?.(this.id)
			}
		})
		return sup
	}
	ignoreEvent() { return true }
}
function jumpToFootnote(footnoteId) {
	if (!view) return false
	const doc = view.state.doc
	for (let i = 1; i <= doc.lines; i++) {
		const line = doc.line(i)
		const def = parseFootnoteDefinition(line.text)
		if (def && def.id === footnoteId) {
			view.dispatch({ selection: { anchor: line.to }, scrollIntoView: true })
			view.focus()
			return true
		}
	}
	showInfo(t('cocalculator', 'No definition for footnote [^{id}] was found in the current area.', { id: footnoteId }, { escape: false, sanitize: false }))
	return false
}
function getDocumentFootnoteRefs() {
	if (!view) return []
	const refs = []
	const doc = view.state.doc
	for (let i = 1; i <= doc.lines; i++) {
		const line = doc.line(i)
		if (isFootnoteDefinition(line.text)) continue
		for (const match of line.text.matchAll(FOOTNOTE_REF_PATTERN)) {
			refs.push({
				id: match[1],
				pos: line.from + match.index,
				line: i,
			})
		}
	}
	return refs
}
function focusFootnoteRef(ref) {
	if (!view || !ref) return false
	view.dispatch({ effects: EditorView.scrollIntoView(ref.pos, { y: 'nearest' }) })
	const el = view.dom.querySelector(`.cm-note-footnote-ref[data-footnote-from="${ref.pos}"]`)
		|| view.dom.querySelector(`.cm-note-footnote-ref[data-footnote-id="${ref.id}"]`)
	if (el) {
		el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		el.focus()
		return true
	}
	return false
}
function returnFootnoteFocusToEditor(from) {
	if (!view) return
	if (from != null) {
		const pos = Math.min(view.state.doc.length, Math.max(0, from))
		view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
	}
	view.focus()
}
function navigateFromFootnoteMarker(currentFrom, direction) {
	if (!view) return
	const refs = getDocumentFootnoteRefs()
	if (!refs.length) {
		view.focus()
		return
	}
	let currentIndex = refs.findIndex(r => r.pos === currentFrom)
	if (currentIndex === -1) {
		const activeEl = document.activeElement
		const id = activeEl?.dataset?.footnoteId
		if (id) {
			currentIndex = refs.findIndex(r => r.id === id)
		}
	}
	if (currentIndex === -1) {
		view.focus()
		return
	}
	const targetIndex = currentIndex + direction
	if (targetIndex >= 0 && targetIndex < refs.length) {
		focusFootnoteRef(refs[targetIndex])
	} else if (targetIndex >= refs.length) {
		const currentRef = refs[currentIndex]
		const afterPos = Math.min(view.state.doc.length, currentRef.pos + currentRef.id.length + 3)
		view.dispatch({ selection: { anchor: afterPos }, scrollIntoView: true })
		view.focus()
	} else {
		const currentRef = refs[currentIndex]
		view.dispatch({ selection: { anchor: currentRef.pos }, scrollIntoView: true })
		view.focus()
	}
}
function focusFootnoteFromEditor(direction = 1) {
	if (!view) return false
	const refs = getDocumentFootnoteRefs()
	if (!refs.length) return false
	const head = view.state.selection.main.head
	if (direction > 0) {
		const next = refs.find(r => r.pos >= head)
		if (next) {
			return focusFootnoteRef(next)
		}
		return false
	} else {
		const prev = [...refs].reverse().find(r => r.pos < head)
		if (prev) {
			return focusFootnoteRef(prev)
		}
		return false
	}
}
class FileReferenceMarker extends WidgetType {
	constructor(file) { super(); this.file = file }
	eq(other) { return this.file.id === other.file.id && this.file.label === other.file.label && this.file.image === other.file.image && this.file.unnamed === other.file.unnamed }
	toDOM() {
		const element = document.createElement('span')
		element.className = 'file-reference-widget'
		const vnode = h(FileReference, {
			fileId: this.file.id, label: this.file.label, image: this.file.image, unnamed: this.file.unnamed,
			onOpen: () => openFileReference(this.file.id),
			onResolved: () => view?.dispatch({ effects: fileInfoChanged.of(this.file.id) }),
		})
		vnode.appContext = appContext
		render(vnode, element)
		return element
	}
	destroy(element) { render(null, element) }
	ignoreEvent() { return true }
}
class CodeMarker extends WidgetType {
	constructor(spec) { super(); this.spec = spec }
	eq(other) { return JSON.stringify(this.spec) === JSON.stringify(other.spec) }
	render(element) {
		element.className = 'code-widget'
		const vnode = h(CodeRow, {
			lineId: this.spec.id, language: this.spec.language, text: this.spec.text, editing: this.spec.editing, readonly: this.spec.readonly,
			onEdit: () => openCodeEditor(this.spec.id),
			onClose: () => closeCodeEditor(this.spec.id),
			onDismiss: () => closeCodeEditor(this.spec.id),
			onText: (text, caret) => writeCode(this.spec.id, this.spec.language, text, caret),
			onLanguage: language => writeCode(this.spec.id, language, this.spec.text, null, true),
			onAddBelow: () => addCodeBelow(this.spec.id, this.spec.language),
			onParagraph: () => { closeCodeEditor(this.spec.id); insertPlainLineBelow(this.spec.id) },
			onRemove: () => { closeCodeEditor(this.spec.id); deleteNumberedLine(this.spec.id) },
			onLeave: direction => leaveCode(this.spec.id, direction),
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		if ((event.type === 'mousedown' || event.type === 'pointerdown') && event.button === 0) {
			const target = event.target
			if (!target?.closest?.('.code-preview, .code-input, .code-language, .code-copy, .code-add-btn, .code-paragraph-btn, .code-delete-btn')) return false
		}
		return true
	}
}
function codePresentation(line, id) {
	const parsed = readCodeSource(line.text)
	if (!parsed) return null
	return { id, language: parsed.language, text: parsed.text, readonly: templateReadonly.value, editing: !templateReadonly.value && editingCodeId === id }
}
function codeLineNumber(id) {
	if (!view || !id) return 0
	return view.state.field(identities.field).indexOf(id) + 1
}
class TocMarker extends WidgetType {
	constructor(spec) { super(); this.spec = spec }
	eq(other) { return JSON.stringify(this.spec) === JSON.stringify(other.spec) }
	render(element) {
		element.className = 'toc-widget'
		const vnode = h(TocRow, {
			lineId: this.spec.id,
			title: this.spec.title,
			collapsed: this.spec.collapsed,
			headings: this.spec.headings,
			readonly: this.spec.readonly,
			onTitle: title => setTocTitle(this.spec.id, title),
			onToggleFold: () => toggleTocFold(this.spec.id),
			onJump: lineNumber => jump(lineNumber, { highlight: true }),
			onParagraph: () => insertPlainLineBelow(this.spec.id),
			onRemove: () => deleteNumberedLine(this.spec.id),
			onLeave: direction => leaveToc(this.spec.id, direction),
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		if ((event.type === 'mousedown' || event.type === 'pointerdown') && event.button === 0) {
			const target = event.target
			if (!target?.closest?.('.toc-item, .toc-paragraph-btn, .toc-delete-btn, .toc-fold-btn, .toc-title, .toc-icon-btn, .toc-header')) return false
		}
		return true
	}
}
function focusTocTitle(id, selection) {
	const focus = () => {
		const input = view?.dom.querySelector(`[data-toc-line="${CSS.escape(id)}"] .toc-title`)
		if (!(input instanceof HTMLInputElement)) return false
		input.focus()
		const start = selection?.start ?? input.value.length
		const end = selection?.end ?? start
		input.setSelectionRange(start, end)
		return document.activeElement === input
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function setTocTitle(id, title) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readTocSource(line.text)
	if (!parsed) return
	const insert = writeTocSource({ title, collapsed: parsed.collapsed })
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	const active = document.activeElement
	const editing = active instanceof HTMLInputElement && active.classList.contains('toc-title')
	const selection = editing ? { start: active.selectionStart ?? title.length, end: active.selectionEnd ?? title.length } : null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type' })
	if (selection) focusTocTitle(id, selection)
}
function toggleTocFold(id) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readTocSource(line.text)
	if (!parsed) return
	const insert = writeTocSource({ title: parsed.title, collapsed: !parsed.collapsed })
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type' })
}
function leaveToc(id, direction = 1) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	leaveWidgetTowards(number, direction ?? 1)
}
function replacedWidgetLine(text) {
	return Boolean(readVariableBlock(text)) || isChartExpression(text) || isCodeExpression(text) || isTimerExpression(text) || isCounterExpression(text) || isTableExpression(text) || isBarExpression(text) || isHabitExpression(text) || isCalloutExpression(text) || isCalloutHeader(text) || isCalloutContinuation(text) || isTocExpression(text)
}
function selectionTouchesLine(number) {
	if (!view || !number || number > view.state.doc.lines) return false
	const line = view.state.doc.line(number)
	return view.state.selection.ranges.some(range => range.from <= line.to && range.to >= line.from)
}
function caretBesideCode(number) {
	if (!view || !number) return null
	for (let n = number + 1; n <= view.state.doc.lines; n++) {
		const candidate = view.state.doc.line(n)
		if (!replacedWidgetLine(candidate.text)) return candidate.from
	}
	for (let n = number - 1; n >= 1; n--) {
		const candidate = view.state.doc.line(n)
		if (!replacedWidgetLine(candidate.text)) return candidate.to
	}
	return null
}
function parkCaretOffCode(id) {
	if (!view) return
	const number = codeLineNumber(id)
	if (!selectionTouchesLine(number)) return
	const anchor = caretBesideCode(number)
	if (anchor == null) {
		if (document.activeElement === view.contentDOM) view.contentDOM.blur()
		return
	}
	const restore = document.activeElement
	view.dispatch({ selection: { anchor }, userEvent: 'select', scrollIntoView: false, annotations: Transaction.addToHistory.of(false) })
	if (restore instanceof HTMLElement && restore.isConnected && restore !== view.contentDOM && document.activeElement !== restore) restore.focus({ preventScroll: true })
}
function codeEditorFor(id) {
	if (!view || !id) return null
	return codeInputView(view.dom.querySelector(`[data-code-line="${CSS.escape(id)}"] .code-input`))
}
function focusCodeInput(id, selection) {
	const token = ++codeFocusToken
	const focus = () => {
		if (token !== codeFocusToken || editingCodeId !== id || !view) return false
		const input = view.dom.querySelector(`[data-code-line="${CSS.escape(id)}"] .code-input`)
		return focusCodeInputView(input, selection)
	}
	focus()
	queueMicrotask(() => {
		if (token !== codeFocusToken) return
		if (!focus()) requestAnimationFrame(() => { if (token === codeFocusToken) focus() })
	})
}
function openCodeEditor(id, caret = 'end') {
	if (!view || templateReadonly.value || deletionPending) return
	editingCodeId = id
	view.dispatch({ effects: codeEditChanged.of(id), annotations: Transaction.addToHistory.of(false) })
	focusCodeInput(id, caret === 'start' ? { start: 0, end: 0 } : null)
}
function closeCodeEditor(id) {
	if (!editingCodeId || (id && editingCodeId !== id)) return
	const token = ++codeFocusToken
	const row = view?.dom.querySelector(`[data-code-line="${CSS.escape(id)}"]`)
	const active = document.activeElement
	if (active instanceof HTMLElement && row?.contains(active)) active.blur()
	editingCodeId = null
	view?.dispatch({ effects: codeEditChanged.of(null), annotations: Transaction.addToHistory.of(false), scrollIntoView: false })
	// Leave the row. The stored caret sits on this atomic line, where Delete
	// would remove it. A plain neighbor receives the caret instead.
	const anchor = caretBesideCode(codeLineNumber(id))
	const place = () => {
		if (!view || token !== codeFocusToken) return
		const current = document.activeElement
		if (current instanceof HTMLElement && current.closest?.('.code-row')) current.blur()
		if (anchor == null) {
			if (document.activeElement === view.contentDOM) view.contentDOM.blur()
			return
		}
		if (view.state.selection.main.head !== anchor) {
			view.dispatch({ selection: { anchor }, userEvent: 'select', scrollIntoView: false, annotations: Transaction.addToHistory.of(false) })
		}
		if (document.activeElement !== view.contentDOM) view.focus()
	}
	place()
	requestAnimationFrame(place)
}
function focusCodeLanguage(id) {
	codeLanguageGuard = Date.now() + 350
	const token = ++codeFocusToken
	const focus = () => {
		if (token !== codeFocusToken || !view) return false
		const select = view.dom.querySelector(`[data-code-line="${CSS.escape(id)}"] .code-language`)
		if (!(select instanceof HTMLSelectElement) || select.disabled) return false
		select.focus({ preventScroll: true })
		return document.activeElement === select
	}
	focus()
	queueMicrotask(() => {
		if (token !== codeFocusToken) return
		if (!focus()) requestAnimationFrame(() => { if (token === codeFocusToken) focus() })
	})
}
function writeCode(id, language, text, caret, fromLanguage = false) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readCodeSource(line.text)
	if (!parsed) return
	const active = document.activeElement
	const languageField = fromLanguage || (active instanceof HTMLSelectElement && active.classList.contains('code-language'))
	const inner = codeEditorFor(id)
	const selection = caret || (inner ? { start: inner.state.selection.main.from, end: inner.state.selection.main.to } : null)
	const source = codeSourceFits(language, text)
	if (!source) {
		showError(t('cocalculator', 'The code exceeds the row length limit.'))
		if (inner && inner.state.doc.toString() !== parsed.text) {
			inner.dispatch({
				changes: { from: 0, to: inner.state.doc.length, insert: parsed.text },
				selection: { anchor: parsed.text.length },
				userEvent: 'code.revert',
				annotations: Transaction.addToHistory.of(false),
			})
		}
		focusCodeInput(id, { start: parsed.text.length, end: parsed.text.length })
		return
	}
	const insert = `${parsed.prefix}${source}${parsed.suffix}`
	if (insert === line.text) {
		if (languageField) focusCodeLanguage(id)
		else if (selection) focusCodeInput(id, selection)
		return
	}
	// Keep each edit separate from the row insertion and from the next keystroke.
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type', annotations: isolateHistory.of('full') })
	if (languageField) focusCodeLanguage(id)
	else if (editingCodeId === id && selection) focusCodeInput(id, selection)
}
function leaveCode(id, direction = 1) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	if (editingCodeId === id) {
		codeFocusToken += 1
		editingCodeId = null
		view.dispatch({ effects: codeEditChanged.of(null), annotations: Transaction.addToHistory.of(false) })
	}
	leaveWidgetTowards(number, direction ?? 1)
}
function focusCodeEdge(id, edge) {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-code-line="${CSS.escape(id)}"]`)
		if (!row) return false
		const control = edge === 'end'
			? row.querySelector('.code-copy') || row.querySelector('.code-delete-btn') || row.querySelector('.code-paragraph-btn') || row.querySelector('.code-add-btn') || row.querySelector('.code-input') || row.querySelector('.code-preview')
			: row.querySelector('.code-input') || row.querySelector('.code-preview') || row.querySelector('.code-language')
		if (!(control instanceof HTMLElement) || control.disabled) return false
		if (control.classList.contains('code-input')) return focusCodeInputView(control, edge === 'end' ? 'end' : 'start')
		control.focus()
		return document.activeElement === control
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function adjacentCodeOrVariableTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isCodeExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	const variables = Boolean(readVariableBlock(next.text))
	if (!variables && !isCodeExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, variables, edge: direction < 0 ? 'end' : 'start' } : null
}
function enterAdjacentCodeOrVariables(direction, horizontal) {
	const target = adjacentCodeOrVariableTarget(direction, horizontal)
	if (!target) return false
	if (target.variables) focusVariableBlock(target.id, target.edge)
	else focusCodeEdge(target.id, target.edge)
	return true
}
class CounterMarker extends WidgetType {
	constructor(spec) { super(); this.spec = spec }
	eq(other) { return JSON.stringify(this.spec) === JSON.stringify(other.spec) }
	render(element) {
		element.className = 'counter-widget'
		const vnode = h(CounterRow, {
			lineId: this.spec.id, title: this.spec.title, value: this.spec.value, step: this.spec.step,
			readonly: this.spec.readonly, numberFormat: this.spec.numberFormat,
			onChange: (patch, expected) => changeCounterRow(this.spec.id, patch, expected),
			onIncrement: () => changeCounterRow(this.spec.id, null),
			onAddBelow: () => addCounterFromMenu(this.spec.id, true),
			onParagraph: () => insertPlainLineBelow(this.spec.id),
			onRemove: options => deleteNumberedLine(this.spec.id, options),
			onLeave: direction => leaveTimer(this.spec.id, direction),
			onHistory: direction => { if (!templateReadonly.value && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		if (['mousedown', 'pointerdown'].includes(event.type) && event.button === 0) return Boolean(event.target?.closest?.('input, button, .counter-row [role="dialog"]'))
		return true
	}
}
function focusCounterControl(id, kind = 'title') {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-counter-line="${CSS.escape(id)}"]`)
		const control = (kind === 'start' && row?.querySelector('.counter-increment:not(:disabled)')) || row?.querySelector('.counter-title')
		if (!control) return false
		control.focus()
		return document.activeElement === control
	}
	focus(); queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function changeCounterRow(id, patch, expected) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number), current = readCounterSource(line.text)
	if (!current) return
	if (expected && Object.entries(expected).some(([key, value]) => current[key] !== value)) {
		showError(t('cocalculator', 'The counter has changed. Edit the current values again.'))
		return
	}
	try {
		const next = patch || { value: incrementCounter(current) }
		const insert = current.prefix + counterSource({ ...current, ...next }) + current.suffix
		if (insert === line.text) return
		if (insert.length > MAX_LINE_CHARS || toSourceText(view.state.doc.toString()).length + insert.length - line.length > MAX_CONTAINER_CHARS) throw new Error(t('cocalculator', 'The counter exceeds the row or sheet size limit.'))
		const active = document.activeElement
		const selection = active instanceof HTMLInputElement && active.classList.contains('counter-title') ? [active.selectionStart, active.selectionEnd] : null
		view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: patch && Object.keys(patch).length === 1 && 'title' in patch ? 'input.type' : 'input.counter', ...(patch && Object.keys(patch).length === 1 && 'title' in patch ? {} : { annotations: isolateHistory.of('full') }) })
		if (selection) queueMicrotask(() => {
			const input = view?.dom.querySelector(`[data-counter-line="${CSS.escape(id)}"] .counter-title`)
			input?.focus(); input?.setSelectionRange(...selection)
		})
	} catch (error) { showError(error.message) }
}
let counterReturnFocus
function addCounterFromMenu(id, below = false) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const opener = document.activeElement
	counterReturnFocus = () => opener?.isConnected && opener !== document.body ? opener : view?.contentDOM || false
	menu.value = null
	completion.value = null
	inlineAction.value = null
	newCounterDialog.value = { id, source: line.text, below, config: { title: '', value: '0', step: '1' } }
}
function saveNewCounter(config) {
	if (!view || templateReadonly.value || deletionPending || !newCounterDialog.value) return
	const { id, below, source: previous } = newCounterDialog.value
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number || view.state.doc.line(number).text !== previous) {
		showInfo(t('cocalculator', 'The row has changed.'))
		newCounterDialog.value = null
		return
	}
	const line = view.state.doc.line(number), source = counterSource(config)
	const replace = !below && !line.text.trim()
	const insert = replace ? source : `\n${source}${line.to === view.state.doc.length ? '\n' : ''}`
	const from = replace ? line.from : line.to, to = line.to
	const nextSource = toSourceText(view.state.doc.sliceString(0, from) + insert + view.state.doc.sliceString(to))
	if (nextSource.length > MAX_CONTAINER_CHARS || nextSource.split('\n').length > MAX_CALC_LINES) { showError(t('cocalculator', 'The counter exceeds the sheet size limit.')); return }
	view.dispatch({ changes: { from, to, insert }, userEvent: 'input.counter', annotations: isolateHistory.of('full'), scrollIntoView: true })
	const newId = view.state.field(identities.field)[replace ? number - 1 : number]
	counterReturnFocus = () => view?.dom.querySelector(`[data-counter-line="${CSS.escape(newId)}"] .counter-increment`) || view?.contentDOM || false
	newCounterDialog.value = null
	focusCounterControl(newId, 'start')
}

class TimerMarker extends WidgetType {
	constructor(spec) { super(); this.spec = spec }
	eq(other) { return JSON.stringify(this.spec) === JSON.stringify(other.spec) }
	render(element) {
		element.className = 'timer-widget'
		const vnode = h(TimerRow, {
			lineId: this.spec.id, title: this.spec.title, exact: this.spec.exact, running: this.spec.running, readonly: this.spec.readonly,
			onTitle: title => setTimerTitle(this.spec.id, title),
			onToggle: () => toggleTimerRow(this.spec.id),
			onAddBelow: () => addTimerBelow(this.spec.id),
			onParagraph: () => insertPlainLineBelow(this.spec.id),
			onRemove: () => { blurOpenTimerEdit(); deleteNumberedLine(this.spec.id) },
			onLeave: direction => leaveTimer(this.spec.id, direction),
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		if ((event.type === 'mousedown' || event.type === 'pointerdown') && event.button === 0) {
			const target = event.target
			if (!target?.closest?.('.timer-title, .timer-toggle, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-icon-btn, .timer-total')) return false
		}
		return true
	}
}
function timerPresentation(state, line, id, row) {
	const parsed = readTimerSource(line.text)
	if (!parsed) return null
	const stored = state.field(timers.field)[id]
	const running = Boolean(stored?.startedAt)
	// A just-started or just-stopped timer is ahead of the calculated row.
	// Use that row only while it still describes the same running state.
	const live = row?.kind === 'timer' && row.source === line.text && Boolean(row.timer?.running) === running ? row.timer : null
	return {
		id, title: parsed.title, readonly: templateReadonly.value,
		exact: live?.exact || formatExactDuration(timerElapsedMs(stored, new Date())),
		running,
	}
}
function focusTimerTitle(id, selection) {
	const focus = () => {
		const input = view?.dom.querySelector(`[data-timer-line="${CSS.escape(id)}"] .timer-title`)
		if (!(input instanceof HTMLInputElement)) return false
		input.focus()
		const start = selection?.start ?? input.value.length
		const end = selection?.end ?? start
		input.setSelectionRange(start, end)
		return document.activeElement === input
	}
	focus()
	// The sheet echo can rebuild the timer after this call returns.
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function setTimerTitle(id, title) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readTimerSource(line.text)
	if (!parsed) return
	const insert = `${parsed.prefix}${timerSource(title)}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	const active = document.activeElement
	const editing = active instanceof HTMLInputElement && active.classList.contains('timer-title')
	const selection = editing ? { start: active.selectionStart ?? title.length, end: active.selectionEnd ?? title.length } : null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type' })
	// Rewriting the line rebuilds the timer. Put the caret back in the open field.
	if (selection) focusTimerTitle(id, selection)
}
function blurOpenTimerEdit() {
	const active = document.activeElement
	if (active instanceof HTMLElement && active.matches('.timer-title, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-icon-btn, .timer-total')) active.blur()
}
function addTimerBelow(id) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const source = timerSource('')
	const atEnd = line.to === view.state.doc.length
	const insert = `\n${source}${atEnd ? '\n' : ''}`
	const nextSource = toSourceText(view.state.doc.sliceString(0, line.to) + insert + view.state.doc.sliceString(line.to))
	if (nextSource.length > MAX_CONTAINER_CHARS || nextSource.split('\n').length > MAX_CALC_LINES || source.length > MAX_LINE_CHARS) {
		showError(t('cocalculator', 'The timer exceeds the row or sheet size limit.'))
		return
	}
	view.dispatch({ changes: { from: line.to, insert }, userEvent: 'input.timer', annotations: isolateHistory.of('full'), scrollIntoView: true })
	const newId = view.state.field(identities.field)[number]
	if (!newId) return
	focusTimerTitle(newId)
}
function toggleTimerRow(id) {
	if (!view || templateReadonly.value || !view.state.field(identities.field).includes(id)) return
	const next = toggleTimer(view.state.field(timers.field)[id], new Date())
	view.dispatch({ effects: changeTimer.of({ id, state: next }), userEvent: 'input.timer', annotations: isolateHistory.of('full') })
}
function leaveTimer(id, direction = 1) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	leaveWidgetTowards(number, direction ?? 1)
}
class HabitMarker extends WidgetType {
	constructor(spec) { super(); this.spec = spec }
	eq(other) { return JSON.stringify(this.spec) === JSON.stringify(other.spec) }
	render(element) {
		element.className = 'habit-widget'
		const vnode = h(HabitRow, {
			lineId: this.spec.id,
			title: this.spec.title,
			entries: this.spec.entries,
			options: this.spec.options,
			variableName: this.spec.variableName || '',
			readonly: this.spec.readonly,
			onTitle: title => setHabitTitle(this.spec.id, title),
			onToggleDate: iso => toggleHabitDate(this.spec.id, iso),
			onValueDate: (iso, val) => setHabitDateValue(this.spec.id, iso, val),
			onToggleCount: index => toggleHabitCount(this.spec.id, index),
			onValueCount: (index, val) => setHabitCountValue(this.spec.id, index, val),
			onAddCount: () => addHabitCountBox(this.spec.id),
			onOpenConfig: () => openHabitConfig(this.spec.id),
			onAddBelow: () => openHabitConfig(this.spec.id, 'plus'),
			onParagraph: () => insertPlainLineBelow(this.spec.id),
			onRemove: () => { blurOpenHabitEdit(); deleteNumberedLine(this.spec.id) },
			onLeave: direction => leaveHabit(this.spec.id, direction),
			onHistory: direction => { if (!props.readonly && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		if ((event.type === 'mousedown' || event.type === 'pointerdown') && event.button === 0) {
			const target = event.target
			if (!target?.closest?.('.cocalculator-habit-row, .habit-title-wrap, .habit-title, .habit-icon-btn, .habit-settings-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn, .habit-strip-pager, .habit-jump-today-btn, .habit-pager-btn, .habit-action-btn, .habit-day-check, .habit-add-count-btn, .month-day-btn, .cocalculator-habit-month-modal, .cocalculator-habit-modal, .cocalculator-habit-value-modal, .cocalculator-habit-info-modal, .habit-info-btn')) return false
		}
		return true
	}
}
function habitPresentation(line, id, row) {
	const parsed = readHabitSource(line.text)
	if (!parsed) return null
	const derived = parsed.title ? habitTitleToVariableName(parsed.title) : ''
	return {
		id,
		title: parsed.title,
		entries: parsed.entries,
		options: parsed.options,
		variableName: row?.name || derived || 'tracker',
		readonly: templateReadonly.value,
	}
}
function focusHabitTitle(id, selection) {
	const focus = () => {
		const input = view?.dom.querySelector(`[data-habit-line="${CSS.escape(id)}"] .habit-title`)
		if (!(input instanceof HTMLInputElement)) return false
		input.focus()
		if (!selection) return document.activeElement === input
		const start = selection.select ? 0 : (selection.start ?? input.value.length)
		const end = selection.select ? input.value.length : (selection.end ?? start)
		input.setSelectionRange(start, end)
		return document.activeElement === input
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function setHabitTitle(id, title) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readHabitSource(line.text)
	if (!parsed) return
	const insert = `${parsed.prefix}${writeHabitSource({ ...parsed, title })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	const active = document.activeElement
	const editing = active instanceof HTMLInputElement && active.classList.contains('habit-title')
	const selection = editing ? { start: active.selectionStart ?? title.length, end: active.selectionEnd ?? title.length } : null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.type' })
	if (selection) focusHabitTitle(id, selection)
}
function blurOpenHabitEdit() {
	const active = document.activeElement
	if (active instanceof HTMLElement && active.matches('.habit-title, .habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn, .habit-icon-btn')) active.blur()
}
function insertConfiguredTracker(line, config) {
	const source = writeHabitSource(config)
	const below = Boolean(line.text.trim())
	const from = below ? line.to : line.from
	const atEnd = line.to === view.state.doc.length
	const insert = below ? `\n${source}${atEnd ? '\n' : ''}` : source
	const error = tableInsertError(from, line.to, insert, false)
	if (error) { showError(error); return }
	view.dispatch({
		changes: { from, to: line.to, insert },
		selection: { anchor: below ? from + 1 : from },
		userEvent: 'input.habit',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
	})
	return view.state.field(identities.field)[below ? line.number : line.number - 1]
}
function toggleHabitDate(id, iso) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readHabitSource(line.text)
	if (!parsed) return
	const entries = { ...(parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries) ? parsed.entries : {}) }
	if (entries[iso]) {
		delete entries[iso]
	} else {
		entries[iso] = 1
	}
	const insert = `${parsed.prefix}${writeHabitSource({ ...parsed, entries })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.habit', annotations: isolateHistory.of('full') })
}
function setHabitDateValue(id, iso, value) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readHabitSource(line.text)
	if (!parsed) return
	const entries = { ...(parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries) ? parsed.entries : {}) }
	if (value <= 0) {
		delete entries[iso]
	} else {
		entries[iso] = value
	}
	const insert = `${parsed.prefix}${writeHabitSource({ ...parsed, entries })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.habit', annotations: isolateHistory.of('full') })
}
function toggleHabitCount(id, index) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readHabitSource(line.text)
	if (!parsed) return
	let entries = Array.isArray(parsed.entries) ? [...parsed.entries] : [0, 0, 0, 0, 0]
	const willBeChecked = !entries[index]
	entries[index] = willBeChecked ? 1 : 0
	const options = { ...(parsed.options || {}) }
	const timestamps = { ...(options.timestamps || {}) }
	if (willBeChecked) {
		const now = new Date()
		const pad = n => String(n).padStart(2, '0')
		timestamps[index] = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
	} else {
		delete timestamps[index]
	}
	if (Object.keys(timestamps).length > 0) {
		options.timestamps = timestamps
	} else {
		delete options.timestamps
	}
	const insert = `${parsed.prefix}${writeHabitSource({ ...parsed, entries, options })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.habit', annotations: isolateHistory.of('full') })
}
function setHabitCountValue(id, index, value) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readHabitSource(line.text)
	if (!parsed) return
	let entries = Array.isArray(parsed.entries) ? [...parsed.entries] : [0, 0, 0, 0, 0]
	entries[index] = value <= 0 ? 0 : value
	const options = { ...(parsed.options || {}) }
	const timestamps = { ...(options.timestamps || {}) }
	if (entries[index] > 0) {
		const now = new Date()
		const pad = n => String(n).padStart(2, '0')
		timestamps[index] = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
	} else {
		delete timestamps[index]
	}
	if (Object.keys(timestamps).length > 0) {
		options.timestamps = timestamps
	} else {
		delete options.timestamps
	}
	const insert = `${parsed.prefix}${writeHabitSource({ ...parsed, entries, options })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.habit', annotations: isolateHistory.of('full') })
}
function addHabitCountBox(id) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readHabitSource(line.text)
	if (!parsed) return
	let entries = Array.isArray(parsed.entries) ? [...parsed.entries] : [0, 0, 0, 0, 0]
	if (entries.length >= 500) return
	entries.push(0)
	const insert = `${parsed.prefix}${writeHabitSource({ ...parsed, entries })}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.habit', annotations: isolateHistory.of('full') })
}
function openHabitConfig(id, origin = 'edit') {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const creating = origin !== 'edit'
	const spec = creating ? { title: 'Tracker', entries: {}, options: {} } : readHabitSource(line.text)
	if (!spec) return
	menu.value = null; completion.value = null; inlineAction.value = null; hideReferencePreview()
	habitFocusId = origin === 'menu' ? null : id
	habitFocusSelector = origin === 'plus' ? '.habit-add-btn' : '.habit-settings-btn'
	habitDialog.value = { id, source: line.text, spec, creating }
	emit('focus')
}
function saveHabitConfig(updatedSpec) {
	if (!view || templateReadonly.value || !habitDialog.value || deletionPending) return
	const dialog = habitDialog.value
	const number = view.state.field(identities.field).indexOf(dialog.id) + 1
	if (!number || view.state.doc.line(number).text !== dialog.source) {
		showInfo(t('cocalculator', 'The row has changed.'))
		habitDialog.value = null
		return
	}
	const line = view.state.doc.line(number)
	if (dialog.creating) {
		const newId = insertConfiguredTracker(line, updatedSpec)
		if (!newId) return
		habitFocusId = newId
		habitFocusSelector = '.habit-day-check:not(:disabled)'
		nextTick(() => habitReturnFocus()?.focus?.())
		habitDialog.value = null
		return
	}
	const parsed = readHabitSource(line.text)
	const insert = `${parsed?.prefix || ''}${writeHabitSource(updatedSpec)}${parsed?.suffix || ''}`
	habitDialog.value = null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent: 'input.habit', annotations: isolateHistory.of('full') })
}
function deleteHabitFromDialog() {
	if (!view || templateReadonly.value || !habitDialog.value || habitDialog.value.creating || deletionPending) return
	const id = habitDialog.value.id
	habitDialog.value = null
	if (id) deleteNumberedLine(id, { focusEditor: true })
}
function leaveHabit(id, direction = 1) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	leaveWidgetTowards(number, direction ?? 1)
}
class TableMarker extends WidgetType {
	constructor(spec) { super(); this.spec = spec }
	eq(other) { return sameTablePresentation(this.spec, other.spec) }
	render(element) {
		element.className = 'table-widget'
		const vnode = h(TableRow, {
			lineId: this.spec.id, role: this.spec.role, kind: this.spec.kind, columns: this.spec.columns, cells: this.spec.cells,
			warning: this.spec.warning, hint: this.spec.hint, error: this.spec.error, readonly: this.spec.readonly, color: this.spec.color, border: this.spec.border, width: this.spec.width,
			activeFooters: this.spec.activeFooters, hasCol0Calc: this.spec.hasCol0Calc,
			onCell: (index, value, userEvent) => setTableCell(this.spec.id, index, value, userEvent),
			onPasteCells: (index, rows) => pasteTableCells(this.spec.id, index, rows),
			onLeave: () => leaveTable(this.spec.id),
			onAdd: () => addTableRow(this.spec.id),
			onBelow: () => insertTableLine(this.spec.id, 'below'),
			onAbove: () => insertTableLine(this.spec.id, 'above'),
			onHeader: () => insertTableLine(this.spec.id, 'header'),
			onSum: () => insertTableLine(this.spec.id, 'sum'),
			onToggleFooter: footerKind => toggleTableFooter(this.spec.id, footerKind),
			onRemove: () => deleteNumberedLine(this.spec.id),
			onColumn: delta => resizeTableColumns(this.spec.id, delta),
			onPlain: () => continueAfterTable(this.spec.id),
			onParagraph: () => insertPlainLineBelow(this.spec.id),
			onStep: direction => focusPlainLineBeside(this.spec.id, direction),
			onColor: color => setTableColor(this.spec.id, color),
			onBorder: border => setTableBorder(this.spec.id, border),
			onWidth: width => setTableWidth(this.spec.id, width),
			onResize: () => view?.requestMeasure(),
			onHistory: direction => { if (!templateReadonly.value && !props.moveHistoryHandler(direction)) (direction === 'redo' ? redo : undo)(view) },
			onUseResult: ({ value, insert, event }) => {
				const lineNumber = view ? view.state.field(identities.field).indexOf(this.spec.id) + 1 : 1
				useResult(value, lineNumber, event, insert)
			},
			onInsertReference: id => emit('insert-reference', id),
			onRowActions: () => openLineNumberMenuForId(this.spec.id),
		})
		vnode.appContext = appContext
		render(vnode, element)
	}
	toDOM() { const element = document.createElement('span'); this.render(element); return element }
	updateDOM(element) { this.render(element); return true }
	destroy(element) { render(null, element) }
	ignoreEvent(event) {
		// ignoreEvent skips the editor handler and does not call preventDefault.
		// A click in the empty part of the row would still drop the caret on the line.
		if ((event.type === 'mousedown' || event.type === 'pointerdown') && event.button === 0) {
			const target = event.target
			if (!target?.closest?.('.table-cell-input, .table-cell-links, .table-add-row, .table-paragraph-btn, .table-delete-btn, .table-row-menu, .cocalculator-table-menu, .table-sum, .table-sum-wrap, .table-sum-action, .table-sum-actions, .table-sum-reference-action, .table-row-footer, .table-footer-badge')) return false
		}
		return true
	}
	// The line caret belongs at the end of the row, beside the cells.
	coordsAt(dom) {
		const rect = dom.getBoundingClientRect()
		if (!rect.height) return null
		return { left: rect.right, right: rect.right, top: rect.top, bottom: rect.bottom }
	}
}
function tablePresentation(line, id, row, color = null, border = null, width = null) {
	if (!isTableExpression(line.text)) return null
	const stored = isTableColor(color) ? color : null
	const storedBorder = isTableBorder(border) ? border : null
	const storedWidth = isTableWidth(width) ? width : null
	const parsed = readTableSource(line.text)
	const role = parsed?.role || tableKeywordRole(line.text) || 'row'
	const kind = parsed?.kind || tableKeywordFooterKind(line.text) || (role === 'footer' ? 'sum' : null)
	const live = row?.source === line.text && String(row.kind || '').startsWith('table-') ? row.table : null
	if (!parsed) return { id, role, kind, columns: 1, cells: [], warning: '', hint: '', error: row?.error || invalidTableMessage(role), readonly: true, color: stored, border: storedBorder, width: storedWidth, activeFooters: [], hasCol0Calc: false }
	const cells = live?.cells || (role === 'footer' ? [] : parsed.cells.map(source => ({ source, result: '', error: '' })))
	const columns = cells.length || parsed.cells.length || 1
	return {
		id, role, kind, columns, cells,
		warning: live?.warning || '',
		hint: live?.hint || '',
		error: '',
		readonly: templateReadonly.value,
		color: stored,
		border: storedBorder,
		width: storedWidth,
		activeFooters: live?.activeFooters || (role === 'footer' ? [kind || 'sum'] : []),
		hasCol0Calc: Boolean(live?.hasCol0Calc),
	}
}
function focusTableCell(id, index = 0) {
	const focusCell = () => {
		const input = view?.dom.querySelectorAll(`[data-table-line="${CSS.escape(id)}"] .table-cell-input`)[index]
		if (!input) return false
		input.focus()
		return document.activeElement === input
	}
	queueMicrotask(() => { if (!focusCell()) requestAnimationFrame(focusCell) })
}
function focusTableEdge(id, edge) {
	const focusEdge = () => {
		const line = view?.dom.querySelector(`[data-table-line="${CSS.escape(id)}"]`)?.closest('.cm-line')
		if (!line) return false
		const inputs = [...line.querySelectorAll('.table-cell-input, a.table-link-text')]
		const menu = line.querySelector('.table-row-menu')
		const control = edge === 'start' ? inputs[0] || menu : menu || inputs.at(-1)
		if (!(control instanceof HTMLElement)) return false
		control.focus()
		if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
			const pos = edge === 'start' ? 0 : control.value.length
			control.setSelectionRange(pos, pos)
		}
		return document.activeElement === control
	}
	focusEdge()
	queueMicrotask(() => { if (!focusEdge()) requestAnimationFrame(focusEdge) })
}
function adjacentTableTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isTableExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	if (!isTableExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, edge: direction < 0 ? 'end' : 'start' } : null
}
function enterAdjacentTable(direction, horizontal) {
	const target = adjacentTableTarget(direction, horizontal)
	if (!target) return false
	focusTableEdge(target.id, target.edge)
	return true
}
const onTableWidgetScroll = createTableScrollSync()
let activeTableRun = null
function clearActiveTableRun() {
	if (activeTableRun) {
		activeTableRun.forEach(el => el.classList.remove('table-run-active'))
		activeTableRun = null
	}
}
function markTableRunActive(target) {
	const line = target?.closest?.('.cm-line.line-table')
	if (!line) {
		clearActiveTableRun()
		return
	}
	if (activeTableRun?.includes(line)) return
	clearActiveTableRun()
	const run = []
	let cur = line
	while (cur?.classList.contains('line-table')) {
		run.push(cur)
		cur = cur.previousElementSibling
	}
	cur = line.nextElementSibling
	while (cur?.classList.contains('line-table')) {
		run.push(cur)
		cur = cur.nextElementSibling
	}
	run.forEach(el => el.classList.add('table-run-active'))
	activeTableRun = run
}
let onTablePointerOver, onTableFocusIn, onTablePointerLeave, onTableFocusOut
function focusBarControl(id, kind) {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-bar-line="${CSS.escape(id)}"]`)
		const control = kind === 'delete'
			? row?.querySelector('.bar-delete-btn') || row?.querySelector('.bar-paragraph-btn') || row?.querySelector('.bar-add-btn') || row?.querySelector('.bar-title')
			: kind === 'paragraph'
				? row?.querySelector('.bar-paragraph-btn') || row?.querySelector('.bar-add-btn') || row?.querySelector('.bar-title')
				: kind === 'plus' ? row?.querySelector('.bar-add-btn') || row?.querySelector('.bar-title') : row?.querySelector('.bar-title')
		if (!(control instanceof HTMLElement)) return false
		control.focus()
		if (control instanceof HTMLInputElement) control.setSelectionRange(0, 0)
		return document.activeElement === control
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function adjacentBarTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isBarExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	if (!isBarExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, kind: direction < 0 ? 'delete' : 'title' } : null
}
function enterAdjacentBar(direction, horizontal) {
	const target = adjacentBarTarget(direction, horizontal)
	if (!target) return false
	focusBarControl(target.id, target.kind)
	return true
}
function focusTimerControl(id, kind) {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-timer-line="${CSS.escape(id)}"]`)
		if (!row) return false
		const chain = kind === 'delete'
			? ['.timer-delete-btn', '.timer-paragraph-btn', '.timer-add-btn', '.timer-toggle', '.timer-title']
			: kind === 'paragraph'
				? ['.timer-paragraph-btn', '.timer-add-btn', '.timer-delete-btn', '.timer-toggle', '.timer-title']
				: kind === 'plus'
					? ['.timer-add-btn', '.timer-paragraph-btn', '.timer-delete-btn', '.timer-toggle', '.timer-title']
					: kind === 'start'
						? ['.timer-toggle', '.timer-delete-btn', '.timer-paragraph-btn', '.timer-add-btn', '.timer-title']
						: ['.timer-title']
		const control = chain.map(selector => row.querySelector(selector)).find(item => item instanceof HTMLElement && !item.disabled)
		if (!(control instanceof HTMLElement)) return false
		control.focus()
		if (control instanceof HTMLInputElement) {
			const pos = kind === 'title' ? 0 : control.value.length
			control.setSelectionRange(pos, pos)
		}
		return document.activeElement === control
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function adjacentTimerTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isTimerExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	if (!isTimerExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, kind: direction < 0 ? 'start' : 'title' } : null
}
function enterAdjacentTimer(direction, horizontal) {
	const target = adjacentTimerTarget(direction, horizontal)
	if (!target) return false
	focusTimerControl(target.id, target.kind)
	return true
}
function adjacentCounterTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isCounterExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	if (!isCounterExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, kind: direction < 0 ? 'start' : 'title' } : null
}
function enterAdjacentCounter(direction, horizontal) {
	const target = adjacentCounterTarget(direction, horizontal)
	if (!target) return false
	focusCounterControl(target.id, target.kind)
	return true
}
function focusHabitControl(id, kind) {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-habit-line="${CSS.escape(id)}"]`)
		if (!row) return false
		if (kind === 'delete' || kind === 'last') {
			const customEvent = new CustomEvent('habit-focus-field', {
				detail: { position: 'last' },
				cancelable: true,
			})
			row.dispatchEvent(customEvent)
			if (customEvent.defaultPrevented) return true
		} else if (kind === 'first') {
			const customEvent = new CustomEvent('habit-focus-field', {
				detail: { position: 'first' },
				cancelable: true,
			})
			row.dispatchEvent(customEvent)
			if (customEvent.defaultPrevented) return true
		}
		const chain = kind === 'delete'
			? ['.habit-delete-btn', '.habit-paragraph-btn', '.habit-add-btn', '.habit-settings-btn', '.habit-title']
			: kind === 'paragraph'
				? ['.habit-paragraph-btn', '.habit-add-btn', '.habit-settings-btn', '.habit-title']
				: kind === 'plus'
					? ['.habit-add-btn', '.habit-settings-btn', '.habit-title']
					: kind === 'settings'
						? ['.habit-settings-btn', '.habit-title']
						: ['.habit-title']
		const control = chain.map(selector => row.querySelector(selector)).find(item => item instanceof HTMLElement && !item.disabled)
		if (!(control instanceof HTMLElement)) return false
		control.focus()
		if (control instanceof HTMLInputElement) {
			const pos = kind === 'title' ? 0 : control.value.length
			control.setSelectionRange(pos, pos)
		}
		return document.activeElement === control
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function adjacentHabitTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isHabitExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	if (!isHabitExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, kind: direction < 0 ? 'delete' : 'title' } : null
}
function enterAdjacentHabit(direction, horizontal) {
	const target = adjacentHabitTarget(direction, horizontal)
	if (!target) return false
	focusHabitControl(target.id, target.kind)
	return true
}
let lastTableCellEdit = null
function pasteTableCells(id, index, rows) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	try {
		const changes = tableCellPasteChanges(view.state.doc, number, index, rows)
		if (changes) view.dispatch({ changes, userEvent: 'input.paste.table-cells', annotations: isolateHistory.of('full') })
		lastTableCellEdit = null
	} catch (error) { showError(error.message) }
}
function setTableCell(id, index, value, userEvent = 'input.type') {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readTableSource(line.text)
	if (!parsed || parsed.role === 'footer') return
	const cells = parsed.cells.slice()
	while (cells.length <= index) cells.push('')
	const next = tableCell(value)
	if (cells[index] === next) return
	cells[index] = next
	const insert = `${parsed.prefix}${tableSource(parsed.role, cells)}${parsed.suffix}`
	if (insert === line.text || insert.length > MAX_LINE_CHARS) return
	const error = tableInsertError(line.from, line.to, insert)
	if (error) { showError(error); return }
	const key = `${id}:${index}`
	const isolate = userEvent !== 'input.type' ? 'full' : lastTableCellEdit !== key ? 'before' : null
	view.dispatch({ changes: { from: line.from, to: line.to, insert }, userEvent, ...(isolate ? { annotations: isolateHistory.of(isolate) } : {}) })
	lastTableCellEdit = key
}
function leaveTable(id) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	leaveWidgetTowards(number, 1)
}
function addTableRow(id) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const parsed = readTableSource(view.state.doc.line(number).text)
	if (!parsed || parsed.role === 'footer') return
	insertTableLine(id, 'below')
}
function insertTableLine(id, kind) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const parsed = readTableSource(line.text)
	if (!parsed) return
	if (kind === 'above' && parsed.role === 'header') return
	if (kind === 'header' && parsed.role === 'header') return
	if (kind === 'sum' && parsed.role !== 'row') return
	const lines = editorLines()
	const section = tableSections(lines).find(s => number - 1 >= s.start && number - 1 <= s.end)
	let targetIndex = number - 1
	if (kind === 'header' && section && section.header == null) targetIndex = section.start
	// Consecutive summaries belong together. Insert data before the first one.
	if (kind === 'above' && parsed.role === 'footer') targetIndex = section?.footer ?? targetIndex
	const count = tableColumnMap(lines).get(targetIndex) || parsed.cells.length
	if (count < TABLE_COLUMN_MIN) return
	const role = kind === 'sum' ? 'footer' : kind === 'header' ? 'header' : 'row'
	const text = tableSource(role, Array(count).fill(''))
	const targetLine = (kind === 'above' || kind === 'header') ? view.state.doc.line(targetIndex + 1) : line
	const at = (kind === 'above' || kind === 'header') ? targetLine.from : line.to
	const insert = (kind === 'above' || kind === 'header') ? `${text}\n` : `\n${text}`
	const error = tableInsertError(at, at, insert)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from: at, to: at, insert }, effects: changeTableWidth.of({ position: (kind === 'above' || kind === 'header') ? at : at + 1, width: view.state.field(tableWidthState.field)[id] || null }), userEvent: 'input.complete', annotations: isolateHistory.of('full'), scrollIntoView: true })
	if (role === 'footer') return
	const insertedIndex = (kind === 'above' || kind === 'header') ? targetIndex : number
	focusTableCell(view.state.field(identities.field)[insertedIndex], 0)
}
const FOOTER_ORDER = ['sum', 'average', 'median', 'min', 'max', 'count']
function toggleTableFooter(id, kind) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const lineIndex = number - 1
	const sections = tableSections(lines)
	const section = sections.find(s => lineIndex >= s.start && lineIndex <= s.end)
	if (!section) return
	const footers = section.footers?.length ? section.footers : (section.footer != null ? [section.footer] : [])

	const existingIndex = footers.find(idx => (readTableSource(lines[idx])?.kind || 'sum') === kind)
	if (existingIndex != null) {
		const targetId = view.state.field(identities.field)[existingIndex]
		if (targetId) deleteNumberedLine(targetId)
		return
	}

	const columns = tableColumnMap(lines).get(lineIndex) || 2
	const text = tableSource('footer', Array(columns).fill(''), kind)
	const targetKindOrder = FOOTER_ORDER.indexOf(kind)

	let insertAfterIndex = null
	let insertBeforeIndex = null
	for (const fIdx of footers) {
		const fKind = readTableSource(lines[fIdx])?.kind || 'sum'
		const fOrder = FOOTER_ORDER.indexOf(fKind)
		if (fOrder < targetKindOrder) {
			insertAfterIndex = fIdx
		} else if (insertBeforeIndex == null && fOrder > targetKindOrder) {
			insertBeforeIndex = fIdx
		}
	}

	if (insertAfterIndex != null) {
		const targetLine = view.state.doc.line(insertAfterIndex + 1)
		const at = targetLine.to
		const insert = `\n${text}`
		view.dispatch({ changes: { from: at, to: at, insert }, effects: changeTableWidth.of({ position: at + 1, width: view.state.field(tableWidthState.field)[id] || null }), userEvent: 'input.complete', annotations: isolateHistory.of('full') })
	} else if (insertBeforeIndex != null) {
		const targetLine = view.state.doc.line(insertBeforeIndex + 1)
		const at = targetLine.from
		const insert = `${text}\n`
		view.dispatch({ changes: { from: at, to: at, insert }, effects: changeTableWidth.of({ position: at, width: view.state.field(tableWidthState.field)[id] || null }), userEvent: 'input.complete', annotations: isolateHistory.of('full') })
	} else {
		const lastLine = view.state.doc.line(section.end + 1)
		const at = lastLine.to
		const insert = `\n${text}`
		view.dispatch({ changes: { from: at, to: at, insert }, effects: changeTableWidth.of({ position: at + 1, width: view.state.field(tableWidthState.field)[id] || null }), userEvent: 'input.complete', annotations: isolateHistory.of('full') })
	}
}
function focusPlainLineBeside(id, direction) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const targetNumber = number + direction
	if (targetNumber >= 1 && targetNumber <= view.state.doc.lines) {
		const target = view.state.doc.line(targetNumber)
		if (isTableExpression(target.text)) return
		const neighborId = view.state.field(identities.field)[targetNumber - 1]
		if (neighborId && readVariableBlock(target.text)) { focusVariableBlock(neighborId, direction < 0 ? 'end' : 'start'); return }
		if (neighborId && isChartExpression(target.text)) { focusChart(neighborId, direction < 0 ? 'delete' : 'title'); return }
		// Up from the top table row, or Left at the start of its first field, returns to the bar delete button.
		if (neighborId && isBarExpression(target.text)) {
			focusBarControl(neighborId, direction < 0 ? 'delete' : 'title')
			return
		}
		if (neighborId && isCounterExpression(target.text)) {
			focusCounterControl(neighborId, direction < 0 ? 'start' : 'title')
			return
		}
		if (neighborId && isTimerExpression(target.text)) {
			focusTimerControl(neighborId, direction < 0 ? 'start' : 'title')
			return
		}
		if (neighborId && isCodeExpression(target.text)) {
			focusCodeEdge(neighborId, direction < 0 ? 'end' : 'start')
			return
		}
		if (neighborId && isHabitExpression(target.text)) {
			focusHabitControl(neighborId, direction < 0 ? 'delete' : 'title')
			return
		}
		focusEditorCaret(direction < 0 ? target.to : target.from)
		return
	}
	// Navigation at a document boundary must not create a paragraph.
	if (!showElementEdge(elementBlock(number), direction > 0)) {
		const boundary = view.state.doc.line(number)
		focusEditorCaret(direction < 0 ? boundary.from : boundary.to)
	}
}
function focusEditorCaret(anchor, head = anchor) {
	if (!view) return
	// Blur the plus button before focusing the editor. Focusing contentDOM
	// while that button is focused leaves the button in place. Chrome can
	// then put the caret at the start; put it back on the plain line.
	const active = document.activeElement
	const fromWidget = active instanceof HTMLElement && active !== view.contentDOM && view.dom.contains(active)
	if (fromWidget) active.blur()
	const place = () => {
		if (!view) return
		if (anchor != null && (view.state.selection.main.anchor !== anchor || view.state.selection.main.head !== head)) {
			view.dispatch({ selection: { anchor, head }, userEvent: 'select', scrollIntoView: true })
		}
		if (document.activeElement !== view.contentDOM) view.focus()
	}
	place()
	// Only widget-to-editor transitions need Chromium's deferred caret repair.
	// A subsequent edit or selection belongs to the user.
	if (!fromWidget) return
	const placedDoc = view.state.doc
	const repair = () => {
		if (view?.state.doc === placedDoc && document.activeElement === view.contentDOM
			&& (anchor !== head || view.state.selection.main.empty)) place()
	}
	requestAnimationFrame(() => { repair(); requestAnimationFrame(repair) })
}
function insertPlainLineBelow(id) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const at = line.to
	const error = tableInsertError(at, at, '\n', isTableExpression(line.text))
	if (error) { showError(error); return }
	// The inserted break belongs to the new line. The caret starts there.
	view.dispatch({ changes: { from: at, to: at, insert: '\n' }, selection: { anchor: at + 1 }, userEvent: 'input', annotations: isolateHistory.of('full'), scrollIntoView: true })
	focusEditorCaret(at + 1)
}
function continueAfterTable(id) {
	const place = () => queueMicrotask(() => placeAfterTable(id))
	// pointerdown fires before mouseup. Placing the caret immediately scrolls
	// the editor under the pointer, and the click then lands at the top.
	if (window.event?.type === 'pointerdown') {
		const finish = () => {
			window.removeEventListener('pointerup', finish, true)
			window.removeEventListener('pointercancel', finish, true)
			place()
		}
		window.addEventListener('pointerup', finish, true)
		window.addEventListener('pointercancel', finish, true)
		return
	}
	place()
}
function placeAfterTable(id) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	// hasFocus is true only when the caret itself is in the editor. A focused
	// plus button does not count, so Escape still leaves the table.
	if (view.hasFocus) {
		const head = view.state.doc.lineAt(view.state.selection.main.head).number
		if (head !== number) return
	}
	let end = number
	while (end < view.state.doc.lines && isTableExpression(view.state.doc.line(end + 1).text)) end += 1
	const endId = view.state.field(identities.field)[end - 1]
	focusPlainLineBeside(endId, 1)
}
function editorLines() {
	const lines = []
	for (let number = 1; number <= view.state.doc.lines; number++) lines.push(view.state.doc.line(number).text)
	return lines
}
function tableInsertError(from, to, insert, isTable = true) {
	if (insert.split('\n').some(line => line.length > MAX_LINE_CHARS)) return isTable ? t('cocalculator', 'A table row is too long.') : t('cocalculator', 'A row is too long.')
	const next = view.state.doc.sliceString(0, from) + insert + view.state.doc.sliceString(to)
	const source = toSourceText(next)
	if (source.length > MAX_CONTAINER_CHARS || source.split('\n').length > MAX_CALC_LINES) return isTable ? t('cocalculator', 'This table exceeds the area size limit.') : t('cocalculator', 'This area is full.')
	return ''
}
function resizeTableColumns(id, delta) {
	if (!view || templateReadonly.value) return
	const index = view.state.field(identities.field).indexOf(id)
	if (index < 0) return
	const lines = editorLines()
	const current = tableColumnMap(lines).get(index)
	if (!current) return
	const resized = resizeTableLine(lines, index, current + delta)
	if (!resized?.changes.length) return
	view.dispatch({
		changes: resized.changes.map(change => {
			const line = view.state.doc.line(change.index + 1)
			return { from: line.from, to: line.to, insert: change.text }
		}),
		userEvent: 'input.table', annotations: isolateHistory.of('full'),
	})
}
function closeTableSize() { tableSize.value = null }
function openTableSize(lineNumber, below = false) {
	tableSizeSelected.value = 1
	const line = view.state.doc.line(lineNumber)
	const coords = view.coordsAtPos(line.from)
	if (!coords) { tableSize.value = { lineNumber, below }; return }
	tableSize.value = { lineNumber, below, ...menuPlacement(coords, visibleViewport(window), 272) }
}
function chooseTableSize(columns) {
	if (!view || templateReadonly.value || !tableSize.value) return
	const lineNumber = tableSize.value.lineNumber
	const below = Boolean(tableSize.value.below)
	const line = lineNumber <= view.state.doc.lines ? view.state.doc.line(lineNumber) : null
	if (!line || line.number !== lineNumber || (!below && line.text.trim())) {
		tableSize.value = null
		showInfo(t('cocalculator', 'The row has changed. The table could not be inserted.'))
		return
	}
	const block = tableBlockSource(columns)
	const atEnd = line.to === view.state.doc.length
	const insert = below ? `\n${block}${atEnd ? '\n' : ''}` : block
	const from = below ? line.to : line.from
	const error = tableInsertError(from, line.to, insert)
	if (error) { showError(error); return }
	tableSize.value = null
	view.dispatch({ changes: { from, to: line.to, insert }, userEvent: 'input.complete', annotations: isolateHistory.of('full'), scrollIntoView: true })
	// Inserting into an empty line moves its old identity to the end of the block.
	const headerIndex = below ? line.number : line.number - 1
	focusTableCell(view.state.field(identities.field)[headerIndex], 0)
}
function menuLine(id) {
	if (!view || templateReadonly.value || deletionPending) return null
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return null
	return { number, line: view.state.doc.line(number) }
}
function transformLine(lineNumber, type, codeLanguage = DEFAULT_CODE_LANGUAGE) {
	if (!view || templateReadonly.value || deletionPending) return
	if (lineNumber < 1 || lineNumber > view.state.doc.lines) return
	const line = view.state.doc.line(lineNumber)
	const rawText = line.text
	const id = view.state.field(identities.field)[lineNumber - 1]

	let cleanText = ''
	if (isCalloutExpression(rawText)) {
		const parsed = readCalloutSource(rawText)
		cleanText = [parsed?.title, parsed?.text].filter(Boolean).join(' ').trim()
	} else if (isCodeExpression(rawText)) {
		const parsed = readCodeSource(rawText)
		cleanText = (parsed?.text || '').trim()
	} else {
		// Strip existing markdown prefixes (headings, checklists, bullet lists, numbered lists, blockquotes/callouts)
		cleanText = rawText.replace(/^(?:#{1,6}\s+|- \[[ xX]\]\s+|\* \[[ xX]\]\s+|[-*+]\s+|\d+\.\s+|>\s*(?:\[![a-zA-Z]+\][+-]?)?\s*)/, '').trim()
	}

	if (type === 'callout') {
		const source = calloutSource({ type: 'info', color: 'blue', title: cleanText, text: '' })
		const error = tableInsertError(line.from, line.to, source, false)
		if (error) { showError(error); return }
		view.dispatch({
			changes: { from: line.from, to: line.to, insert: source },
			userEvent: 'input.callout',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		if (id) focusCalloutTitle(id)
		return
	}

	if (type === 'quote') {
		const source = calloutSource({ type: 'quote', color: 'gray', title: '', text: cleanText })
		const error = tableInsertError(line.from, line.to, source, false)
		if (error) { showError(error); return }
		view.dispatch({
			changes: { from: line.from, to: line.to, insert: source },
			userEvent: 'input.callout',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		if (id) focusCalloutText(id)
		return
	}

	if (type === 'code') {
		const source = codeSourceFits(codeLanguage || DEFAULT_CODE_LANGUAGE, cleanText)
		if (!source) { showError(t('cocalculator', 'A row is too long.')); return }
		const error = tableInsertError(line.from, line.to, source, false)
		if (error) { showError(error); return }
		view.dispatch({
			changes: { from: line.from, to: line.to, insert: source },
			userEvent: 'input.code',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		if (id) openCodeEditor(id)
		return
	}

	let newText = ''
	let cursorOffset = null

	switch (type) {
		case 'heading1':
			newText = cleanText ? `# ${cleanText}` : '# '
			cursorOffset = newText.length
			break
		case 'heading2':
			newText = cleanText ? `## ${cleanText}` : '## '
			cursorOffset = newText.length
			break
		case 'heading3':
			newText = cleanText ? `### ${cleanText}` : '### '
			cursorOffset = newText.length
			break
		case 'checklist':
			newText = cleanText ? `- [ ] ${cleanText}` : '- [ ] '
			cursorOffset = newText.length
			break
		case 'bullet_list':
			newText = `* ${cleanText}`
			cursorOffset = newText.length
			break
		case 'numbered_list':
			newText = cleanText ? `1. ${cleanText}` : '1. '
			cursorOffset = newText.length
			break
		case 'plain':
		default:
			newText = cleanText
			cursorOffset = newText.length
			break
	}

	const anchor = line.from + cursorOffset
	view.dispatch({
		changes: { from: line.from, to: line.to, insert: newText },
		selection: { anchor },
		userEvent: 'input.transform',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
	})
	focusEditorCaret(anchor)
}

function insertSnippetAtLine(id, text, block = false, selectName = false, variable = false) {
	if (!view || templateReadonly.value || deletionPending) return
	const target = menuLine(id)
	if (!target) return
	if (variable && menuTableRole(target.line.text) === 'row') {
		const cell = menuTableCell(id)
		if (cell) insertCellToken(cell, text)
		return
	}
	if (block) {
		const nameEnd = selectName && text.includes(' =') ? text.indexOf(' =') : -1
		if (!target.line.text.trim()) {
			const sel = nameEnd >= 0
				? { anchor: target.line.from, head: target.line.from + nameEnd }
				: { anchor: target.line.from + text.length }
			view.dispatch({
				changes: { from: target.line.from, to: target.line.to, insert: text },
				selection: sel,
				userEvent: 'input.complete',
				annotations: isolateHistory.of('full'),
				scrollIntoView: true,
			})
			focusEditorCaret(sel.anchor, sel.head)
		} else {
			const at = target.line.to
			const insert = `\n${text}`
			const sel = nameEnd >= 0
				? { anchor: at + 1, head: at + 1 + nameEnd }
				: { anchor: at + insert.length }
			view.dispatch({
				changes: { from: at, to: at, insert },
				selection: sel,
				userEvent: 'input.complete',
				annotations: isolateHistory.of('full'),
				scrollIntoView: true,
			})
			focusEditorCaret(sel.anchor, sel.head)
		}
	} else {
		const selection = view.state.selection.main
		const isCursorOnLine = selection.head >= target.line.from && selection.head <= target.line.to
		const from = isCursorOnLine ? selection.from : target.line.to
		const to = isCursorOnLine ? selection.to : target.line.to

		let textToInsert = text
		if (from > target.line.from && text !== '@' && !text.startsWith(' ')) {
			const charBefore = view.state.doc.sliceString(from - 1, from)
			if (!/\s/.test(charBefore)) {
				textToInsert = ' ' + text
			}
		}

		view.dispatch({
			changes: { from, to, insert: textToInsert },
			selection: { anchor: from + textToInsert.length },
			userEvent: 'input.complete',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		focusEditorCaret(from + textToInsert.length)
	}
}
function applyInlineFormatAtCursor(id, item) {
	if (!view || templateReadonly.value || deletionPending || !item) return
	const target = menuLine(id)
	if (!target) return
	const selection = view.state.selection.main
	const isCursorOnLine = selection.head >= target.line.from && selection.head <= target.line.to
	const from = isCursorOnLine ? selection.from : target.line.to
	const to = isCursorOnLine ? selection.to : target.line.to

	if (item.rawInsert !== undefined) {
		const insert = String(item.rawInsert)
		const caret = from + insert.length
		view.dispatch({
			changes: { from, to, insert },
			selection: { anchor: caret },
			userEvent: 'input.complete',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		focusEditorCaret(caret)
		return
	}

	if (item.isLink) {
		if (from < to) {
			const selected = view.state.sliceDoc(from, to)
			const result = toggleLink(selected)
			const anchor = from + result.selectionStart
			const head = from + result.selectionEnd
			view.dispatch({
				changes: { from, to, insert: result.text },
				selection: { anchor, head },
				userEvent: 'input.complete',
				annotations: isolateHistory.of('full'),
				scrollIntoView: true,
			})
			focusEditorCaret(anchor, head)
			return
		}
		const beforeText = view.state.sliceDoc(target.line.from, from)
		const urlMatch = beforeText.match(/(https?:\/\/[^\s<")]+)\s*$/)
		if (urlMatch) {
			const url = urlMatch[1]
			const urlStart = from - urlMatch[0].length
			const placeholder = item.placeholder || 'Link'
			const insert = `[${placeholder}](${url})`
			const anchor = urlStart + 1
			const head = anchor + placeholder.length
			view.dispatch({
				changes: { from: urlStart, to, insert },
				selection: { anchor, head },
				userEvent: 'input.complete',
				annotations: isolateHistory.of('full'),
				scrollIntoView: true,
			})
			focusEditorCaret(anchor, head)
			return
		}
		const lead = from > target.line.from && !/\s/.test(view.state.sliceDoc(from - 1, from)) ? ' ' : ''
		const placeholder = item.placeholder || 'Link'
		const insert = `${lead}[${placeholder}](https://)`
		const anchor = from + lead.length + 1
		const head = anchor + placeholder.length
		view.dispatch({
			changes: { from, to, insert },
			selection: { anchor, head },
			userEvent: 'input.complete',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		focusEditorCaret(anchor, head)
		return
	}

	const open = item.wrapOpen || ''
	const close = item.wrapClose || ''
	const placeholder = item.placeholder || 'Text'
	if (from < to) {
		const selected = view.state.sliceDoc(from, to)
		const insert = `${open}${selected}${close}`
		const anchor = from + open.length
		const head = anchor + selected.length
		view.dispatch({
			changes: { from, to, insert },
			selection: { anchor, head },
			userEvent: 'input.complete',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		focusEditorCaret(anchor, head)
		return
	}
	const lead = from > target.line.from && !/\s/.test(view.state.sliceDoc(from - 1, from)) ? ' ' : ''
	const insert = `${lead}${open}${placeholder}${close}`
	const anchor = from + lead.length + open.length
	const head = anchor + placeholder.length
	view.dispatch({
		changes: { from, to, insert },
		selection: { anchor, head },
		userEvent: 'input.complete',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
	})
	focusEditorCaret(anchor, head)
}
function insertTemplateAtLine(id, template) {
	if (!view || templateReadonly.value || deletionPending) return
	const target = menuLine(id)
	if (!target) return
	try {
		const emptyLine = !target.line.text.trim()
		const from = emptyLine ? target.line.from : target.line.to
		const to = emptyLine ? target.line.to : target.line.to
		const prefix = emptyLine ? '' : '\n'
		const edit = templateInsertionChange(view.state.doc, { from, to, empty: from === to }, template.source, { numberFormat: props.numberFormat })
		const finalChanges = prefix
			? { from: edit.changes.from, to: edit.changes.to, insert: prefix + edit.changes.insert }
			: edit.changes
		const offset = prefix.length
		const finalSelection = {
			anchor: edit.selection.anchor + offset,
			head: (edit.selection.head ?? edit.selection.anchor) + offset,
		}
		const finalRanges = (edit.ranges || []).map(r => ({
			...r,
			from: r.from + offset,
			to: r.to + offset,
		}))
		view.dispatch({
			changes: finalChanges,
			selection: finalSelection,
			effects: pasteInlineNotes.of({ position: edit.position + offset, ranges: finalRanges }),
			userEvent: 'input.template',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		view.focus()
		if (Object.keys(edit.renamed || {}).length) {
			showInfo(t('cocalculator', 'Template variable names were adjusted to avoid existing names.'))
		}
	} catch (error) {
		showError(t('cocalculator', 'Could not insert the template: {error}', { error: error.message }))
	}
}
function openFootnoteAtLine(id) {
	if (!view || templateReadonly.value || deletionPending) return
	const target = menuLine(id)
	if (!target) return
	const selection = view.state.selection.main
	const isCursorOnLine = selection.head >= target.line.from && selection.head <= target.line.to
	const pos = isCursorOnLine ? selection.head : target.line.to
	const nextId = nextAvailableFootnoteId(view.state.doc.toString())
	openFootnoteDialog({ from: pos, to: pos, id: nextId, content: '' })
}
function insertTableFromMenu(id, part = 'block') {
	if (!view || templateReadonly.value || deletionPending) return
	const target = menuLine(id)
	if (!target) return
	const line = target.line
	const below = Boolean(line.text.trim())
	const lines = editorLines()
	const targetNumber = below ? target.number + 1 : target.number
	const aboveCount = tableColumnsAbove(lines, targetNumber)
	const count = aboveCount || 3
	let insert = ''
	if (part === 'block') {
		insert = tableBlockSource(count)
	} else if (part === 'header') {
		insert = tableSource('header', Array(count).fill(''))
	} else if (part === 'row') {
		insert = tableSource('row', Array(count).fill(''))
	} else if (part === 'footer') {
		insert = tableSource('footer', Array(count).fill(''))
	}
	const atEnd = line.to === view.state.doc.length
	const fullInsert = below ? `\n${insert}${atEnd ? '\n' : ''}` : insert
	const from = below ? line.to : line.from
	const error = tableInsertError(from, line.to, fullInsert)
	if (error) { showError(error); return }

	const aboveId = aboveCount ? view.state.field(identities.field)[targetNumber - 2] : null
	const width = aboveId ? (view.state.field(tableWidthState.field)[aboveId] || null) : null
	const effects = width ? [changeTableWidth.of({ position: from, width })] : []

	view.dispatch({
		changes: { from, to: line.to, insert: fullInsert },
		effects,
		userEvent: 'input.table',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
	})
	const headerIndex = below ? line.number : line.number - 1
	const headerId = view.state.field(identities.field)[headerIndex]
	if (part === 'footer') {
		if (headerId) leaveTable(headerId)
	} else {
		if (headerId) focusTableCell(headerId, 0)
	}
}
function addFieldFromMenu(id) {
	if (!view || templateReadonly.value || deletionPending) return
	const target = menuLine(id)
	if (!target) return
	const selection = view.state.selection.main
	const isCursorOnLine = selection.head >= target.line.from && selection.head <= target.line.to
	const from = isCursorOnLine ? selection.from - target.line.from : target.line.to - target.line.from
	const to = isCursorOnLine ? selection.to - target.line.from : from
	const original = { id: createLineId(), from, to, title: '', description: '' }
	inlineDialog.value = { lineId: id, source: '', existing: false, original, note: { ...original, type: 'input', value: '' } }
	emit('focus')
}
function addTableFromMenu(id) {
	insertTableFromMenu(id, 'block')
}
function addTimerFromMenu(id) {
	const target = menuLine(id)
	if (!target) return
	if (target.line.text.trim()) { addTimerBelow(id); return }
	const source = timerSource('')
	const error = tableInsertError(target.line.from, target.line.to, source, false)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from: target.line.from, to: target.line.to, insert: source }, userEvent: 'input.timer', annotations: isolateHistory.of('full'), scrollIntoView: true })
	focusTimerTitle(id)
}
function addCodeBelow(id, language = DEFAULT_CODE_LANGUAGE) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const line = view.state.doc.line(number)
	const source = codeSource(language, '')
	const atEnd = line.to === view.state.doc.length
	const insert = `\n${source}${atEnd ? '\n' : ''}`
	const error = tableInsertError(line.to, line.to, insert, false)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from: line.to, insert }, userEvent: 'input.code', annotations: isolateHistory.of('full'), scrollIntoView: true })
	const newId = view.state.field(identities.field)[number]
	if (newId) openCodeEditor(newId)
}
function addCodeFromMenu(id, language = DEFAULT_CODE_LANGUAGE) {
	const target = menuLine(id)
	if (!target) return
	if (target.line.text.trim()) { addCodeBelow(id, language); return }
	const source = codeSource(language, '')
	const error = tableInsertError(target.line.from, target.line.to, source, false)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from: target.line.from, to: target.line.to, insert: source }, userEvent: 'input.code', annotations: isolateHistory.of('full'), scrollIntoView: true })
	openCodeEditor(id)
}
function focusCallout(id, field = 'title', caret = null) {
	const element = view?.dom.querySelector(`[data-callout-line="${CSS.escape(id)}"]`)
	if (!element) return false
	if (field === 'text') {
		const textarea = element.querySelector('.callout-text')
		if (textarea instanceof HTMLTextAreaElement) {
			textarea.focus()
			if (caret !== null) {
				const pos = caret === 'end' ? textarea.value.length : caret === 'start' ? 0 : Math.max(0, Math.min(caret, textarea.value.length))
				textarea.setSelectionRange(pos, pos)
			}
			return true
		}
	}
	const input = element.querySelector('.callout-title')
	if (input instanceof HTMLInputElement) {
		input.focus()
		if (caret !== null) {
			const pos = caret === 'end' ? input.value.length : caret === 'start' ? 0 : Math.max(0, Math.min(caret, input.value.length))
			input.setSelectionRange(pos, pos)
		}
		return true
	}
	const textarea = element.querySelector('.callout-text')
	if (textarea instanceof HTMLTextAreaElement) {
		textarea.focus()
		if (caret !== null) {
			const pos = caret === 'end' ? textarea.value.length : caret === 'start' ? 0 : Math.max(0, Math.min(caret, textarea.value.length))
			textarea.setSelectionRange(pos, pos)
		}
		return true
	}
	return false
}
function focusCalloutTitle(id, selection = null) {
	const caret = selection ? selection.start : 'end'
	const focus = () => focusCallout(id, 'title', caret)
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function focusCalloutText(id, selection = null) {
	const caret = selection ? selection.start : 'end'
	const focus = () => focusCallout(id, 'text', caret)
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function focusCalloutControl(id, kind = 'title') {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-callout-line="${CSS.escape(id)}"]`)
		if (!row) return false
		if (kind === 'text') {
			const textarea = row.querySelector('.callout-text')
			if (textarea instanceof HTMLTextAreaElement) {
				textarea.focus()
				textarea.setSelectionRange(textarea.value.length, textarea.value.length)
				return document.activeElement === textarea
			}
			const chain = ['.callout-fold-btn', '.callout-delete-btn', '.callout-paragraph-btn', '.callout-add-btn', '.callout-color-btn', '.callout-title']
			const control = chain.map(selector => row.querySelector(selector)).find(item => item instanceof HTMLElement && !item.disabled)
			if (control instanceof HTMLElement) {
				control.focus()
				if (control instanceof HTMLInputElement) {
					control.setSelectionRange(control.value.length, control.value.length)
				}
				return document.activeElement === control
			}
		}
		const input = row.querySelector('.callout-title')
		if (input instanceof HTMLInputElement) {
			input.focus()
			input.setSelectionRange(0, 0)
			return document.activeElement === input
		}
		const textarea = row.querySelector('.callout-text')
		if (textarea instanceof HTMLTextAreaElement) {
			textarea.focus()
			textarea.setSelectionRange(0, 0)
			return document.activeElement === textarea
		}
		return false
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function setCalloutTitle(id, title) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	if (!block) return
	const from = view.state.doc.line(number).from
	const to = view.state.doc.line(block.endIndex + 1).to
	const insert = calloutSource({
		type: block.header.type,
		color: block.header.color,
		collapsed: block.header.collapsed,
		title,
		text: block.text,
	})
	if (insert === view.state.doc.sliceString(from, to) || insert.length > MAX_LINE_CHARS) return
	const active = document.activeElement
	const editing = active instanceof HTMLInputElement && active.classList.contains('callout-title')
	const selection = editing ? { start: active.selectionStart ?? title.length, end: active.selectionEnd ?? title.length } : null
	view.dispatch({ changes: { from, to, insert }, userEvent: 'input.type' })
	if (selection) focusCalloutTitle(id, selection)
}
function setCalloutColor(id, color) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	if (!block) return
	const from = view.state.doc.line(number).from
	const to = view.state.doc.line(block.endIndex + 1).to
	const type = isQuoteType(block.header.type) ? block.header.type : COLOR_TO_CALLOUT_TYPE[color] || 'info'
	const insert = calloutSource({
		type,
		color,
		collapsed: block.header.collapsed,
		title: block.header.title,
		text: block.text,
	})
	if (insert === view.state.doc.sliceString(from, to)) return
	view.dispatch({ changes: { from, to, insert }, userEvent: 'input.color' })
}
function toggleCalloutFold(id) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	if (!block || !block.header.title.trim()) return
	const from = view.state.doc.line(number).from
	const to = view.state.doc.line(block.endIndex + 1).to
	const nextCollapsed = !block.header.collapsed
	const insert = calloutSource({
		type: block.header.type,
		color: block.header.color,
		collapsed: nextCollapsed,
		title: block.header.title,
		text: block.text,
	})
	if (insert === view.state.doc.sliceString(from, to)) return
	view.dispatch({ changes: { from, to, insert }, userEvent: 'input.fold' })
	nextTick(() => refreshEditorLayout(true))
}
function setCalloutText(id, text) {
	if (!view || templateReadonly.value) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	if (!block) return
	const insert = calloutSource({
		type: block.header.type,
		color: block.header.color,
		collapsed: block.header.collapsed,
		title: block.header.title,
		text,
	})
	const from = view.state.doc.line(number).from
	const to = view.state.doc.line(block.endIndex + 1).to
	if (insert === view.state.doc.sliceString(from, to) || insert.length > MAX_LINE_CHARS) return
	const active = document.activeElement
	const editing = active instanceof HTMLTextAreaElement && active.classList.contains('callout-text')
	const selection = editing ? { start: active.selectionStart ?? text.length, end: active.selectionEnd ?? text.length } : null
	view.dispatch({ changes: { from, to, insert }, userEvent: 'input.type' })
	if (selection) focusCalloutText(id, selection)
}
function addCalloutBelow(id) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	const targetEnd = block ? block.endIndex + 1 : number
	const endLine = view.state.doc.line(targetEnd)
	const source = calloutSource({ type: 'info', color: 'blue' })
	const insert = `\n${source}`
	const error = tableInsertError(endLine.to, endLine.to, insert, false)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from: endLine.to, insert }, userEvent: 'input.callout', annotations: isolateHistory.of('full'), scrollIntoView: true })
	const newId = view.state.field(identities.field)[targetEnd]
	if (newId) focusCalloutTitle(newId)
}
function insertPlainLineBelowCallout(id) {
	if (!view || templateReadonly.value || deletionPending) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	const targetEnd = block ? block.endIndex + 1 : number
	const endLine = view.state.doc.line(targetEnd)
	const at = endLine.to
	view.dispatch({ changes: { from: at, insert: '\n' }, selection: { anchor: at + 1 }, userEvent: 'input.type', scrollIntoView: true })
	focusEditorCaret(at + 1)
}
function removeCallout(id) {
	if (!view || templateReadonly.value) return false
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return false
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	if (!block) return false
	const startLine = view.state.doc.line(number)
	const endLine = view.state.doc.line(block.endIndex + 1)
	let from = startLine.from
	let to = endLine.to
	if (to < view.state.doc.length) to += 1
	else if (from > 0) from -= 1
	view.dispatch({ changes: { from, to, insert: '' }, userEvent: 'delete.callout', annotations: isolateHistory.of('full') })
	releaseSectionFocus()
	return true
}
function leaveCallout(id, direction = 1) {
	if (!view) return
	const number = view.state.field(identities.field).indexOf(id) + 1
	if (!number) return
	const lines = editorLines()
	const block = parseCalloutBlock(lines, number - 1)
	const targetNumber = direction < 0 ? number : (block ? block.endIndex + 1 : number)
	leaveWidgetTowards(targetNumber, direction ?? 1)
}
function addCalloutFromMenu(id) {
	const target = menuLine(id)
	if (!target) return
	if (target.line.text.trim()) { addCalloutBelow(id); return }
	const source = calloutSource({ type: 'info', color: 'blue' })
	const error = tableInsertError(target.line.from, target.line.to, source, false)
	if (error) { showError(error); return }
	view.dispatch({ changes: { from: target.line.from, to: target.line.to, insert: source }, userEvent: 'input.callout', annotations: isolateHistory.of('full'), scrollIntoView: true })
	focusCalloutTitle(id)
}
function editCalloutFromMenu(id) {
	focusCalloutTitle(id)
}
function adjacentCalloutTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isCalloutExpression(line.text) || isCalloutHeader(line.text) || isCalloutContinuation(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	let headerNumber = null
	if (direction > 0) {
		if (isCalloutExpression(next.text) || isCalloutHeader(next.text) || isQuoteStart(editorLines(), nextNumber - 1)) headerNumber = nextNumber
	} else {
		if (isCalloutExpression(next.text) || isCalloutHeader(next.text) || isQuoteStart(editorLines(), nextNumber - 1)) {
			headerNumber = nextNumber
		} else if (isCalloutContinuation(next.text)) {
			let h = nextNumber - 1
			while (h >= 1 && isCalloutContinuation(view.state.doc.line(h).text)) h--
			if (h >= 1 && (isCalloutExpression(view.state.doc.line(h).text) || isCalloutHeader(view.state.doc.line(h).text) || isQuoteStart(editorLines(), h - 1))) headerNumber = h
		}
	}
	if (!headerNumber) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[headerNumber - 1]
	return id ? { id, kind: direction < 0 ? 'text' : 'title' } : null
}
function enterAdjacentCallout(direction, horizontal) {
	const target = adjacentCalloutTarget(direction, horizontal)
	if (!target) return false
	focusCalloutControl(target.id, target.kind)
	return true
}
function focusTocControl(id, kind = 'title') {
	const focus = () => {
		const row = view?.dom.querySelector(`[data-toc-line="${CSS.escape(id)}"]`)
		if (!row) return false
		if (kind === 'end') {
			const items = [...row.querySelectorAll('.toc-item')].filter(el => el instanceof HTMLElement && !el.disabled)
			const lastItem = items.at(-1)
			if (lastItem) {
				lastItem.focus()
				return document.activeElement === lastItem
			}
		}
		const control = row.querySelector('.toc-title')
		if (!(control instanceof HTMLInputElement)) return false
		control.focus()
		const pos = kind === 'end' ? control.value.length : 0
		control.setSelectionRange(pos, pos)
		return document.activeElement === control
	}
	focus()
	queueMicrotask(() => { if (!focus()) requestAnimationFrame(focus) })
}
function adjacentTocTarget(direction, horizontal) {
	if (!view || view.composing || menu.value || completion.value || tableSize.value) return null
	const selection = view.state.selection
	const range = selection.main
	if (selection.ranges.length !== 1 || !range.empty) return null
	const line = view.state.doc.lineAt(range.head)
	if (isTocExpression(line.text)) return null
	const nextNumber = line.number + direction
	if (nextNumber < 1 || nextNumber > view.state.doc.lines) return null
	const next = view.state.doc.line(nextNumber)
	if (!isTocExpression(next.text)) return null
	if (horizontal) {
		const atEdge = direction < 0 ? range.head === line.from : range.head === line.to
		if (!atEdge) return null
	} else if (view.state.doc.lineAt(view.moveVertically(range, direction > 0).head).number === line.number) return null
	const id = view.state.field(identities.field)[nextNumber - 1]
	return id ? { id, kind: direction < 0 ? 'end' : 'title' } : null
}
function enterAdjacentToc(direction, horizontal) {
	const target = adjacentTocTarget(direction, horizontal)
	if (!target) return false
	focusTocControl(target.id, target.kind)
	return true
}
function fileInsertError(from, to, insert) {
	if (insert.split('\n').some(line => line.length > MAX_LINE_CHARS)) return t('cocalculator', 'A filename is too long.')
	const next = view.state.doc.sliceString(0, from) + insert + view.state.doc.sliceString(to)
	const source = toSourceText(next)
	if (source.length > MAX_CONTAINER_CHARS || source.split('\n').length > MAX_CALC_LINES) return t('cocalculator', 'These files exceed the area size limit.')
	return ''
}
function replaceWithFileLines(from, to, files, userEvent) {
	const line = view.state.doc.lineAt(from)
	const placed = fileReferenceCaret(fileReferenceLines(files), { from, to, docLength: view.state.doc.length, lineFrom: line.from, lineTo: line.to })
	const error = fileInsertError(from, to, placed.insert)
	if (error) { showError(error); return false }
	view.dispatch({ changes: { from, to, insert: placed.insert }, selection: { anchor: placed.anchor }, userEvent, scrollIntoView: true })
	view.focus()
	return true
}
async function insertPickedFiles(images, lineNumber) {
	if (pickingFiles || !view || templateReadonly.value) return
	pickingFiles = true
	try {
		const files = await pickNextcloudFiles({ images })
		if (!view || templateReadonly.value || !files?.length) {
			if (files && !files.length) showError(t('cocalculator', 'Select a file.'))
			return
		}
		const target = view.state.doc.line(Math.min(lineNumber, view.state.doc.lines))
		if (target.number !== lineNumber) return
		if (!target.text.trim()) {
			replaceWithFileLines(target.from, target.to, files, 'input.complete')
		} else {
			const at = target.to
			const insert = `\n${fileReferenceLines(files)}`
			view.dispatch({ changes: { from: at, to: at, insert }, selection: { anchor: at + insert.length }, userEvent: 'input.complete', scrollIntoView: true })
			view.focus()
		}
	} catch { showError(t('cocalculator', 'Could not open the file picker.')) }
	finally { pickingFiles = false }
}
async function finishFilePaste(editor, doc, from, to, expected, planned) {
	let label = planned.label
	if (!label) {
		try {
			const info = await loadFileInfo(planned.id)
			label = info?.name || 'Datei'
		} catch { label = 'Datei' }
	}
	if (!view || editor.state.doc !== doc || editor.state.sliceDoc(from, to) !== expected) { showInfo(t('cocalculator', 'The row has changed. The file link could not be inserted.')); return }
	replaceWithFileLines(from, to, [{ id: planned.id, label }], 'input.paste')
}
function pasteFileReference(event, editor) {
	if (templateReadonly.value || editor.state.selection.ranges.length !== 1) return false
	const selection = editor.state.selection.main
	if (editor.state.doc.lineAt(selection.from).number !== editor.state.doc.lineAt(selection.to).number) return false
	const planned = fileReferencePaste(editor.state.sliceDoc(selection.from, selection.to), event.clipboardData?.getData('text/plain'), window.location.origin)
	if (!planned) return false
	event.preventDefault()
	const line = editor.state.doc.lineAt(selection.from)
	const replaceLine = selection.empty && !line.text.trim()
	const from = replaceLine ? line.from : selection.from
	const to = replaceLine ? line.to : selection.to
	void finishFilePaste(editor, editor.state.doc, from, to, editor.state.sliceDoc(from, to), planned)
	return true
}
class LinkOpenMarker extends WidgetType {
	constructor(href) { super(); this.href = href }
	eq(other) { return this.href === other.href }
	toDOM() {
		const link = document.createElement('a')
		link.className = 'cm-note-link-open'
		link.href = this.href
		if (!this.href.startsWith('mailto:')) link.target = '_blank'
		link.rel = 'noopener noreferrer'
		link.title = t('cocalculator', 'Open link')
		link.setAttribute('aria-label', t('cocalculator', 'Open link: {url}', { url: this.href }, { escape: false, sanitize: false }))
		render(h(OpenInNewIcon, { size: 16 }), link)
		return link
	}
	destroy(link) { render(null, link) }
}

const linkOpenHint = computed(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform)
	? t('cocalculator', 'Open with ⌘+click or ⌘+Enter')
	: t('cocalculator', 'Open with Ctrl+click or Ctrl+Enter'))

function noteLinkAttributes(href) {
	if (!href) return {}
	return {
		'data-note-href': href,
		title: templateReadonly.value ? href : `${href} · ${linkOpenHint.value}`,
		...(templateReadonly.value ? { href, target: '_blank', rel: 'noopener noreferrer' } : {}),
	}
}
function openReferencedHref(href) {
	const id = fileIdFromText(href, window.location.origin)
	if (id) { openFileReference(id); return }
	const url = safeNoteUrl(href)
	if (!url) return
	if (url.startsWith('mailto:')) window.location.href = url
	else window.open(url, '_blank', 'noopener,noreferrer')
}
function variableNameMark(line, row) {
	const from = line.from + row.nameFrom
	return Decoration.mark({ class: 'cm-variable-definition', attributes: { 'data-variable-offset': String(row.nameFrom) } }).range(from, from + row.name.length)
}
function decorate(state, rows, inlineIndex = null) {
	const decorations = []
	const { texts: lineTexts, direct, footnotes: footnoteDefs } = decorationLines(state, rows)
	const edit = state.field(pendingCaption)
	let tableStart = 0, tableEnd = -1, overhang
	let skipThrough = -1
	const indices = inlineIndex === null ? direct : [inlineIndex]
	for (const index of indices) {
		let i = index
		if (i <= skipThrough || i >= rows.length) continue
		const line = state.doc.line(i + 1)
		const id = state.field(identities.field)[i], note = state.field(notes.field)[id]
		let row = rows[i]
		if (edit && edit.id === id && edit.source === line.text && row?.kind === edit.kind && row[edit.kind] && row.source !== line.text) {
			row = { ...row, source: line.text, [edit.kind]: { ...row[edit.kind], ...edit.caption } }
		}
		const colorClass = lineColorClass(state.field(colors.field)[id])
		if (colorClass) decorations.push(Decoration.line({ attributes: { class: colorClass } }).range(line.from))
		if (note) {
			decorations.push(Decoration.line({ attributes: { class: 'line-has-note' } }).range(line.from))
			decorations.push(Decoration.widget({ widget: new LineNoteMarker(id, i + 1, note, templateReadonly.value), side: -1 }).range(line.from))
		}
		// Plain arithmetic has no inline syntax or widgets. Its result and any
		// line-level decoration are already covered by the gutter and code above.
		if (plainCalculation(row, line.text) && !state.field(inlineNotes.field)[id]?.length) continue
		if (isVariableBlock(line.text)) {
			const block = row.source === line.text && row.block ? row.block : readVariableBlock(line.text)
			if (block) {
				decorations.push(Decoration.line({ attributes: { class: 'line-variable-block' } }).range(line.from))
				decorations.push(Decoration.replace({ widget: new VariableBlockMarker(id, block, row.definitions || []) }).range(line.from, line.to))
				continue
			}
		}
		if (isCalloutExpression(line.text) || isCalloutHeader(line.text) || isQuoteStart(lineTexts, i)) {
			const block = parseCalloutBlock(lineTexts, i)
			if (block) {
				const endLine = state.doc.line(block.endIndex + 1)
				decorations.push(Decoration.line({ attributes: { class: 'line-callout' } }).range(line.from))
				decorations.push(Decoration.replace({ widget: new CalloutMarker(id, block) }).range(line.from, endLine.to))
				skipThrough = block.endIndex
				continue
			}
		}
		if (row.kind === 'chart' && row.chart && row.source === line.text) {
			decorations.push(Decoration.line({ attributes: { class: 'line-chart' } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new ChartMarker(id, row.chart) }).range(line.from, line.to))
			continue
		}
		if (row.kind === 'bar' && row.bar && row.source === line.text) {
			decorations.push(Decoration.line({ attributes: { class: 'line-bar', style: `${inlineNoteColorStyle(row.bar.color)}; --bar-fill: ${row.bar.fill ?? 0}%`, ...(row.error ? { title: row.error } : {}) } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new BarMarker(id, row.bar, row.error) }).range(line.from, line.to))
			continue
		}
		const counter = readCounterSource(line.text)
		if (counter) {
			decorations.push(Decoration.line({ attributes: { class: 'line-counter' } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new CounterMarker({ ...counter, id, readonly: templateReadonly.value, numberFormat: props.numberFormat }) }).range(line.from, line.to))
			continue
		}
		const timer = timerPresentation(state, line, id, row)
		if (timer) {
			decorations.push(Decoration.line({ attributes: { class: 'line-timer' } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new TimerMarker(timer) }).range(line.from, line.to))
			continue
		}
		const code = codePresentation(line, id)
		if (code) {
			decorations.push(Decoration.line({ attributes: { class: 'line-code' } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new CodeMarker(code) }).range(line.from, line.to))
			continue
		}
		const habit = habitPresentation(line, id, row)
		if (habit) {
			decorations.push(Decoration.line({ attributes: { class: 'line-habit' } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new HabitMarker(habit) }).range(line.from, line.to))
			continue
		}
		const parsedToc = readTocSource(line.text)
		if (parsedToc) {
			decorations.push(Decoration.line({ attributes: { class: 'line-toc' } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new TocMarker({
				id,
				title: parsedToc.title,
				collapsed: parsedToc.collapsed,
				headings: collectHeadings(lineTexts, state.field(identities.field)),
				readonly: templateReadonly.value,
			}) }).range(line.from, line.to))
			continue
		}
		const table = tablePresentation(line, id, row, state.field(tableColorState.field)[id], state.field(tableBorderState.field)[id], state.field(tableWidthState.field)[id])
		if (table) {
			if (i > tableEnd) {
				tableStart = tableEnd = i
				while (tableStart > 0 && isTableExpression(lineTexts[tableStart - 1])) tableStart--
				while (tableEnd + 1 < lineTexts.length && isTableExpression(lineTexts[tableEnd + 1])) tableEnd++
				const run = lineTexts.slice(tableStart, tableEnd + 1)
				const ids = state.field(identities.field), widths = state.field(tableWidthState.field)
				overhang = tableEndOverhang(run, run.map((_, offset) => widths[ids[tableStart + offset]]), state.field(tableViewport))
			}
			const ends = overhang.get(i - tableStart)
			const tableClass = [
				'line-table',
				i === tableStart ? 'table-run-top' : '',
				i === tableEnd ? 'table-run-bottom' : '',
				ends?.top ? 'table-round-top-end' : '',
				ends?.bottom ? 'table-round-bottom-end' : '',
			].filter(Boolean).join(' ')
			decorations.push(Decoration.line({ attributes: { class: tableClass, ...(table.error || table.warning ? { title: table.error || table.warning } : {}) } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new TableMarker(table) }).range(line.from, line.to))
			continue
		}
		const inline = state.field(inlineNotes.field)[id] || []
		const showLinkIcons = !templateReadonly.value
		for (const tag of row.source === line.text ? row.tags || [] : lineTags(line.text)) {
			decorations.push(Decoration.mark({ class: 'cm-tag', attributes: { 'data-tag': tag.key } }).range(line.from + tag.from, line.from + tag.to))
		}
		if (inline.some(range => !isTextFormat(range))) decorations.push(Decoration.line({ attributes: { class: 'line-inline-annotated' } }).range(line.from))
		for (const range of inline) {
			if (isTextFormat(range)) {
				const href = range.href && safeNoteUrl(range.href)
				const editing = state.field(editorFocused) && state.selection.ranges.some(selection => selection.from <= line.from + range.to && selection.to >= line.from + range.from)
				decorations.push(Decoration.mark({ outer: true, tagName: range.href && templateReadonly.value ? 'a' : 'span',
					class: ['text-format', ...['bold', 'italic', 'underline', 'strike', 'small', 'color', 'background'].filter(key => range[key]).map(key => `text-format-${key}`), ...(range.href ? [editing ? 'cm-note-link-label' : 'cm-note-link'] : [])].join(' '),
					attributes: { style: textFormatStyle(range), ...(href ? noteLinkAttributes(href) : {}) } }).range(line.from + range.from, line.from + range.to))
				if (showLinkIcons && href && !inline.some(next => next.from === range.to && next.href === range.href)) {
					decorations.push(Decoration.widget({ widget: new LinkOpenMarker(href), side: 1 }).range(line.from + range.to))
				}
				continue
			}
			if (isInputField(range)) {
				decorations.push(Decoration.replace({ widget: new InputFieldMarker(id, range) }).range(line.from + range.from, line.from + range.to))
				continue
			}
			decorations.push(Decoration.mark({ outer: true, class: 'inline-note-range', inclusive: true, attributes: { style: inlineNoteColorStyle(range.color), 'data-inline-note-range': range.id } }).range(line.from + range.from, line.from + range.to))
			decorations.push(Decoration.widget({ widget: new InlineNoteMarker(id, range), side: -1 }).range(line.from + range.from))
		}
		const commentIndex = row.commentFrom >= 0 ? row.commentFrom : (row.source !== line.text ? trailingCommentIndex(line.text) : -1)
		const markdownSource = commentIndex >= 0 ? line.text.slice(0, commentIndex) : line.text
		const markdown = ['heading', 'note'].includes(row.kind) && !row.error ? noteMarkdown(markdownSource) : null
		const file = markdown ? soleFileReference(line.text, window.location.origin) : null
		if (file) {
			const info = cachedFileInfo(file.id)
			const image = !info?.missing && (info?.mime ? isPreviewableImageMime(info.mime) : file.image)
			decorations.push(Decoration.line({ attributes: { class: `line-file${image ? ' line-file-image' : ''}` } }).range(line.from))
			decorations.push(Decoration.replace({ widget: new FileReferenceMarker({ ...file, image }) }).range(line.from, line.to))
			continue
		}
		if (['heading', 'section', 'subtotal', 'total', 'tag-summary', 'definition'].includes(row.kind) || row.error) decorations.push(Decoration.line({ attributes: { class: `line-${row.kind}${markdown?.heading ? ` line-heading-${markdown.heading.level}` : ''}`, ...(row.error ? { title: row.error } : {}) } }).range(line.from))
		else if (row.kind === 'note' && !row.result && line.text.trim().length > 0) decorations.push(Decoration.line({ attributes: { class: 'line-no-result' } }).range(line.from))
		const selected = state.field(editorFocused) && state.selection.ranges.some(range => range.from <= line.to && range.to >= line.from)
		const isSectionReplaced = row.kind === 'section' && !selected && !row.error && !row.tags?.length && !inline.some(range => !isTextFormat(range)) && /^\s*---(?:\s+|$)/.test(line.text)
		if (!isSectionReplaced && line.text.includes('\u2028')) {
			for (let offset = 0; offset < line.length; offset++) {
				if (line.text[offset] === '\u2028') {
					decorations.push(Decoration.replace({ widget: softBreakWidget }).range(line.from + offset, line.from + offset + 1))
				}
			}
		}
		// Skip derived positions during the transaction before recalculation catches
		// up with an edit. The active line retains names for editing; elsewhere
		// variable values share the existing row-reference presentation/navigation.
		if (row.source === line.text) {
			for (const conversion of row.currencyConversions || []) {
				if (!Number.isInteger(conversion.from) || !Number.isInteger(conversion.to) || conversion.from < 0 || conversion.to > line.length || conversion.to <= conversion.from) continue
				const hint = conversion.rate ? `1 ${conversion.base} = ${conversion.rate.rate} ${conversion.quote}\n${t('cocalculator', 'Rate date: {date}', { date: conversion.rate.date }, { escape: false, sanitize: false })}\n${conversion.rate.stale ? t('cocalculator', 'Older exchange rate · click to edit') : t('cocalculator', 'Click to edit')}` : t('cocalculator', 'View or manually enter an exchange rate')
				decorations.push(Decoration.mark({ class: `cm-currency-target${conversion.rate?.stale ? ' currency-stale' : ''}`, attributes: {
					'data-currency-pair': conversion.pair, 'data-currency-from': String(line.from + conversion.from), title: hint, tabindex: '0', role: 'button', 'aria-label': t('cocalculator', 'View the exchange rate from {base} to {quote}', { base: conversion.base, quote: conversion.quote }, { escape: false, sanitize: false }),
				} }).range(line.from + conversion.from, line.from + conversion.to))
			}
			if (row.kind !== 'definition' && row.name && row.nameFrom >= 0) decorations.push(variableNameMark(line, row))
			for (const reference of row.variableReferences || []) {
				const from = reference.sourceFrom, to = reference.sourceTo
				if (from < 0 || to > line.length || line.text.slice(from, to) !== reference.name) continue
				decorations.push((templateReadonly.value || !selected) && !reference.error && reference.value
					? Decoration.replace({ widget: new LineReference(reference.id, reference, true) }).range(line.from + from, line.from + to)
					: Decoration.mark({ class: 'cm-variable-use', attributes: { 'data-variable-offset': String(from) } }).range(line.from + from, line.from + to))
			}
		}
		const active = (from, to) => state.field(editorFocused) && state.selection.ranges.some(range => range.from <= to && range.to >= from)
		for (const reference of row.references || []) {
			// Expression positions can follow a label or an assignment; use source positions.
			const token = referenceToken(reference.id)
			const from = reference.sourceFrom
			if (from >= 0 && line.text.startsWith(token, from)) decorations.push(Decoration.replace({ widget: new LineReference(reference.id, props.indexes.referenceTargetMap.get(reference.id)) })
				.range(line.from + from, line.from + from + token.length))
		}
		if (markdown) {
			if (markdown.list) {
				const list = markdown.list
				const depth = markdownListDepth(list.indent)
				decorations.push(Decoration.line({ attributes: { class: `line-note-list${depth > 0 ? ` line-note-list-depth-${Math.min(depth, 4)}` : ''}${list.checked ? ' line-note-checked' : ''}`, 'data-list-depth': String(depth) } }).range(line.from))
				if (list.kind !== 'ordered') decorations.push(Decoration.replace({ widget: list.kind === 'task'
					? new NoteCheckbox(line.from + list.from, line.from + list.to, list.checked, list.content, templateReadonly.value)
					: new NoteBullet(depth) }).range(line.from + list.from, line.from + list.to))
			}
			const delimiter = (from, to, visible) => {
				if (from >= to) return
				decorations.push((visible ? Decoration.mark({ class: 'cm-note-delimiter' }) : Decoration.replace({})).range(from, to))
			}
			if (markdown.heading) {
				delimiter(line.from + markdown.heading.from, line.from + markdown.heading.to, selected)
			}
			for (const link of markdown.links) {
				const from = line.from + link.from, to = line.from + link.to
				const visible = active(from, to)
				if (link.markdown) {
					delimiter(from, line.from + link.labelFrom, visible)
					delimiter(line.from + link.labelTo, to, visible)
				}
				const href = link.fileId ? fileOpenUrl(link.fileId) : link.url
				decorations.push(Decoration.mark({
					tagName: templateReadonly.value ? 'a' : 'span',
					class: visible ? 'cm-note-link-label' : 'cm-note-link',
					attributes: noteLinkAttributes(href),
				}).range(line.from + link.labelFrom, line.from + link.labelTo))
				if (showLinkIcons && !inline.some(range => range.href && range.from < link.labelTo && range.to > link.labelFrom)) {
					decorations.push(Decoration.widget({ widget: new LinkOpenMarker(href), side: 1 }).range(to))
				}
			}
			for (const format of markdown.formats) {
				const from = line.from + format.from, to = line.from + format.to
				const visible = active(from, to)
				const openDelim = format.openDelimiter ?? format.delimiter
				const closeDelim = format.closeDelimiter ?? format.delimiter
				delimiter(from, from + openDelim, visible)
				delimiter(to - closeDelim, to, visible)
				decorations.push(Decoration.mark({ class: `cm-note-${format.type}` }).range(from + openDelim, to - closeDelim))
			}
			for (const item of (markdown.emojis || [])) {
				const from = line.from + item.from, to = line.from + item.to
				const visible = active(from, to)
				if (visible) {
					decorations.push(Decoration.mark({ class: 'cm-note-emoji-raw' }).range(from, to))
				} else {
					decorations.push(Decoration.replace({ widget: new EmojiMarker(item.emoji) }).range(from, to))
				}
			}
			for (const footnote of (markdown.footnotes || [])) {
				const from = line.from + footnote.from, to = line.from + footnote.to
				const visible = active(from, to)
				if (visible) {
					decorations.push(Decoration.mark({ class: 'cm-note-footnote-raw' }).range(from, to))
				} else {
					decorations.push(Decoration.replace({ widget: new FootnoteRefMarker(footnote.id, footnoteDefs, id => jumpToFootnote(id), from) }).range(from, to))
				}
			}
			if (markdown.footnoteDef) {
				const from = line.from, to = line.from + markdown.footnoteDef.contentFrom
				const visible = active(from, to)
				if (visible) {
					decorations.push(Decoration.mark({ class: 'cm-note-footnote-def-raw' }).range(from, to))
				} else {
					decorations.push(Decoration.mark({ class: 'cm-note-footnote-def-badge', attributes: { title: t('cocalculator', 'Definition of footnote [^{id}]', { id: markdown.footnoteDef.id }, { escape: false, sanitize: false }) } }).range(from, to))
				}
			}
			if (markdown.heading) {
				const section = sectionRange(lineTexts, i)
				if (section) {
					const isCollapsed = Boolean(state.field(collapsedSectionState.field)[id])
					if (isCollapsed) {
						const endLine = state.doc.line(section.endIndex + 1)
						decorations.push(Decoration.replace({ widget: new FoldPlaceholderWidget(id, section.count) }).range(line.to, endLine.to))
						skipThrough = section.endIndex
					} else {
						decorations.push(Decoration.widget({ widget: new HeadingFoldWidget(id), side: 1 }).range(line.to))
					}
				}
			}
			if (commentIndex >= 0 && commentIndex < line.length) {
				decorations.push(Decoration.mark({ class: 'cm-line-comment' }).range(line.from + commentIndex, line.to))
				const commentText = line.text.slice(commentIndex)
				const commentFootnotes = findFootnoteReferences(commentText)
				for (const footnote of commentFootnotes) {
					const from = line.from + commentIndex + footnote.from, to = line.from + commentIndex + footnote.to
					const visible = active(from, to)
					if (visible) {
						decorations.push(Decoration.mark({ class: 'cm-note-footnote-raw' }).range(from, to))
					} else {
						decorations.push(Decoration.replace({ widget: new FootnoteRefMarker(footnote.id, footnoteDefs, id => jumpToFootnote(id), from) }).range(from, to))
					}
				}
			}
			continue
		}
		if (commentIndex >= 0 && commentIndex < line.length) {
			decorations.push(Decoration.mark({ class: 'cm-line-comment' }).range(line.from + commentIndex, line.to))
			const commentText = line.text.slice(commentIndex)
			const commentFootnotes = findFootnoteReferences(commentText)
			for (const footnote of commentFootnotes) {
				const from = line.from + commentIndex + footnote.from, to = line.from + commentIndex + footnote.to
				const visible = active(from, to)
				if (visible) {
					decorations.push(Decoration.mark({ class: 'cm-note-footnote-raw' }).range(from, to))
				} else {
					decorations.push(Decoration.replace({ widget: new FootnoteRefMarker(footnote.id, footnoteDefs, id => jumpToFootnote(id), from) }).range(from, to))
				}
			}
		}
		if (selected || row.error || row.tags?.length || inline.some(range => !isTextFormat(range))) continue
		// Decorations only: stored text, copying, calculations and undo retain the source.
		if (row.kind === 'section') {
			const prefix = /^\s*---(?:\s+|$)/.exec(line.text)
			if (prefix) decorations.push(Decoration.replace({ widget: new SectionDivider(line.from, line.text.slice(prefix[0].length).trim()) }).range(line.from, line.to))
		} else if (['subtotal', 'total'].includes(row.kind) && !row.name) {
			const functionName = row.kind === 'total' ? 'total' : 'subtotal'
			const label = row.kind === 'total' ? t('cocalculator', 'Grand total') : t('cocalculator', 'Subtotal')
			const codeEnd = commentIndex >= 0 ? commentIndex : line.length
			const code = line.text.slice(0, codeEnd)
			const suffix = new RegExp(`\\s*:\\s*${functionName}\\(\\)\\s*$`).exec(code)
			if (suffix && code.slice(0, suffix.index).trim()) decorations.push(Decoration.replace({}).range(line.from + suffix.index, line.from + codeEnd))
			else if (code.trim() === `${functionName}()`) decorations.push(Decoration.replace({ widget: new SubtotalLabel(line.from, label) }).range(line.from, line.from + codeEnd))
		}
	}
	if (inlineIndex !== null) return decorations
	for (let i = rows.length; i < state.doc.lines; i++) {
		const line = state.doc.line(i + 1)
		if (line.text.includes('\u2028')) {
			for (let offset = 0; offset < line.length; offset++) {
				if (line.text[offset] === '\u2028') {
					decorations.push(Decoration.replace({ widget: softBreakWidget }).range(line.from + offset, line.from + offset + 1))
				}
			}
		}
	}
	return Decoration.set(decorations, true)
}
function syncFocus() {
	queueMicrotask(() => { const focused = view?.hasFocus || toolbarFocused(); if (view && view.state.field(editorFocused) !== focused) view.dispatch({ effects: focusChanged.of(focused) }) })
}
// A new calculated value keeps its mounted buttons, their focus and their
// listeners. Structural transitions (e.g. result to error) rebuild the marker.
const mountedResults = new Map()
function refreshMountedResults(rows) {
	for (const [wrapper, { id, index, value, label, copyBtn }] of mountedResults) {
		const row = rows[index]
		if (row?.id !== id) continue
		value.sourceValue = row.sourceValue || row.result
		if (label.data === row.result) continue
		label.data = row.result
		wrapper.setAttribute('aria-label', t('cocalculator', 'Copy, insert or drag {value} into the area', { value: row.result }, { escape: false, sanitize: false }))
		copyBtn.setAttribute('aria-label', t('cocalculator', 'Copy {value}', { value: row.result }, { escape: false, sanitize: false }))
	}
}
class ResultMarker extends GutterMarker {
	constructor(row, annotated) { super(); this.readonly = templateReadonly.value; this.annotated = annotated; this.id = row.id; this.result = row.result; this.sourceValue = row.sourceValue || row.result; this.error = row.error; this.warning = row.currencyWarning; this.exact = row.timer?.exact || ''; this.kind = row.kind; this.lineNumber = row.index + 1 }
	get liveCalculation() { return this.kind === 'calculation' && this.id && !this.error && this.result && this.result !== '—' }
	eq(other) {
		return this.id === other.id && this.kind === other.kind && this.lineNumber === other.lineNumber && this.annotated === other.annotated
			&& this.readonly === other.readonly && this.error === other.error && this.warning === other.warning && this.exact === other.exact
			&& (this.liveCalculation && other.liveCalculation || this.result === other.result && this.sourceValue === other.sourceValue)
	}
	destroy(element) { mountedResults.delete(element) }
	toDOM() {
		const el = document.createElement('span')
		el.className = `line-result result-${this.kind}${this.error ? ' result-error' : ''}${this.annotated ? ' result-inline-annotated' : ''}`
		el.textContent = this.error ? '' : this.result
		if (this.error || this.result === '—') {
			el.title = this.error || this.result
			if (this.error) {
				el.tabIndex = 0
				el.setAttribute('aria-label', t('cocalculator', 'Row {row}: {value}', { row: this.lineNumber, value: this.error }, { escape: false, sanitize: false }))
				el.addEventListener('click', event => {
					if (!isMobileMenuViewport(window)) return
					event.stopPropagation()
					openMobileResultSheet({
						id: this.id,
						lineNumber: this.lineNumber,
						result: this.error,
						sourceValue: this.error,
						exact: '',
						readonly: true,
						isError: true,
						trigger: el,
					})
				})
			}
		} else {
			el.tabIndex = -1
			const exact = this.kind === 'timer' && this.exact
			const exactLabel = exact ? t('cocalculator', '{result}, exactly {exact}. {hint}', { result: this.result, exact: this.exact, hint: templateReadonly.value ? t('cocalculator', 'Click to copy') : t('cocalculator', 'Click to copy, double-click to insert') }, { escape: false, sanitize: false }) : ''
			if (exact) el.setAttribute('aria-label', exactLabel)

			const value = { sourceValue: this.sourceValue }
			const wrapper = document.createElement('div')
			wrapper.className = 'line-result-wrap result-action'
			wrapper.tabIndex = 0
			wrapper.draggable = true
			wrapper.setAttribute('role', 'button')
			wrapper.setAttribute('aria-label', t('cocalculator', 'Copy, insert or drag {value} into the area', { value: this.result }, { escape: false, sanitize: false }))
			if (exact) wrapper.setAttribute('aria-label', exactLabel)
			wrapper.addEventListener('dragstart', event => {
				if (event.target.closest('.result-reference-action')) return
				startResultDrag(event, value.sourceValue)
			})
			wrapper.addEventListener('click', event => {
				if (event.target.closest('.result-reference-action, .result-copy-action')) return
				if (isMobileMenuViewport(window)) {
					event.stopPropagation()
					openMobileResultSheet({
						id: this.id,
						lineNumber: this.lineNumber,
						result: el.textContent || this.result,
						sourceValue: value.sourceValue,
						exact: this.kind === 'timer' ? this.exact : '',
						readonly: this.readonly,
						isError: false,
						trigger: wrapper,
					})
					return
				}
				if (window.matchMedia('(pointer: coarse)').matches) {
					wrapper.focus({ preventScroll: true })
					return
				}
				useResult(value.sourceValue, this.lineNumber, event)
			})
			wrapper.addEventListener('dblclick', event => {
				if (event.target.closest('.result-reference-action, .result-copy-action')) return
				useResult(value.sourceValue, this.lineNumber, event, true)
			})
			wrapper.addEventListener('keydown', event => {
				if (event.target !== wrapper) return
				if (event.key !== 'Enter' && event.key !== ' ') return
				event.preventDefault()
				useResult(value.sourceValue, this.lineNumber, event)
			})

			const actions = document.createElement('span')
			actions.className = 'result-actions'

			if (!this.readonly && this.id) {
				const refBtn = document.createElement('button')
				refBtn.type = 'button'
				refBtn.className = 'result-action-btn result-reference-action'
				refBtn.tabIndex = 0
				refBtn.draggable = true
				refBtn.setAttribute('aria-label', t('cocalculator', 'Insert row {row} as a live reference', { row: this.lineNumber }, { escape: false, sanitize: false }))
				const refIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
				refIcon.classList.add('result-action-icon')
				refIcon.setAttribute('viewBox', '0 0 24 24')
				refIcon.setAttribute('width', '14')
				refIcon.setAttribute('height', '14')
				refIcon.setAttribute('aria-hidden', 'true')
				refIcon.setAttribute('focusable', 'false')
				const refPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
				refPath.setAttribute('d', 'M5,17.59L15.59,7H9V5H19V15H17V8.41L6.41,19L5,17.59Z')
				refIcon.append(refPath)
				refBtn.append(refIcon)
				refBtn.addEventListener('dragstart', event => startResultDrag(event, referenceToken(this.id)))
				refBtn.addEventListener('pointerdown', event => { event.stopPropagation() })
				refBtn.addEventListener('mousedown', event => { event.stopPropagation() })
				refBtn.addEventListener('click', event => {
					event.stopPropagation()
					event.preventDefault()
					emit('insert-reference', this.id)
				})
				refBtn.addEventListener('keydown', event => {
					if (event.key === 'Enter' || event.key === ' ') {
						event.stopPropagation()
						event.preventDefault()
						emit('insert-reference', this.id)
					}
				})
				actions.append(refBtn)
			}

			const copyBtn = document.createElement('button')
			copyBtn.type = 'button'
			copyBtn.className = 'result-action-btn result-copy-action'
			copyBtn.tabIndex = 0
			copyBtn.draggable = true
			copyBtn.setAttribute('aria-label', t('cocalculator', 'Copy {value}', { value: this.result }, { escape: false, sanitize: false }))
			const copyIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
			copyIcon.classList.add('result-action-icon')
			copyIcon.setAttribute('viewBox', '0 0 24 24')
			copyIcon.setAttribute('width', '14')
			copyIcon.setAttribute('height', '14')
			copyIcon.setAttribute('aria-hidden', 'true')
			copyIcon.setAttribute('focusable', 'false')
			const copyPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
			copyPath.setAttribute('d', 'M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z')
			copyIcon.append(copyPath)
			copyBtn.append(copyIcon)
			copyBtn.addEventListener('dragstart', event => startResultDrag(event, value.sourceValue))
			copyBtn.addEventListener('pointerdown', event => { event.stopPropagation() })
			copyBtn.addEventListener('mousedown', event => { event.stopPropagation() })
			copyBtn.addEventListener('click', event => {
				event.stopPropagation()
				event.preventDefault()
				useResult(value.sourceValue, this.lineNumber, event)
			})
			copyBtn.addEventListener('dblclick', event => {
				event.stopPropagation()
				event.preventDefault()
				useResult(value.sourceValue, this.lineNumber, event, true)
			})
			copyBtn.addEventListener('keydown', event => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.stopPropagation()
					event.preventDefault()
					useResult(value.sourceValue, this.lineNumber, event)
				}
			})
			actions.append(copyBtn)

			wrapper.append(actions, el)
			if (this.liveCalculation) mountedResults.set(wrapper, { id: this.id, index: this.lineNumber - 1, value, label: el.firstChild, copyBtn })
			return wrapper
		}
		return el
	}
}
class SectionMarker extends GutterMarker {
	constructor() { super(); this.elementClass = 'result-section-gutter' }
	eq(other) { return other instanceof SectionMarker }
}
const sectionMarker = new SectionMarker()
function openEmptyLineCommands(event) {
	if (tableSize.value) tableSize.value = null
	if (!view || templateReadonly.value || view.composing || noteDialog.value || inlineDialog.value || newCounterDialog.value || barDialog.value || chartDialog.value || event.button !== 0) return
	// Capture the whole row, including its empty result gutter. Use the actual
	// block bounds so unused space below the last row isn't treated as a line.
	const height = (event.clientY - view.documentTop) / view.scaleY
	const block = view.lineBlockAtHeight(height)
	if (height < block.top || height >= block.bottom) return
	const line = view.state.doc.lineAt(block.from)
	if (line.text.trim()) return
	event.preventDefault()
	suppressedLine = null
	selected.value = 0
	activeCategory.value = 'all'
	menuFocusColumn.value = 'commands'
	// Open without inserting a slash: viewing/cancelling commands must not save
	// temporary content or create a file for an otherwise empty sheet.
	menu.value = { empty: true, query: '', from: line.from, to: line.to, inline: false }
	view.dispatch({ selection: { anchor: line.from }, userEvent: 'select', scrollIntoView: true })
	view.focus()
	updateMenu()
}
function openCommandPaletteShortcut() {
	if (!view || templateReadonly.value || view.composing || noteDialog.value || inlineDialog.value || newCounterDialog.value || barDialog.value || chartDialog.value || footnoteDialog.value) return false
	if (menu.value) { dismiss(); return true }
	closeSelectionToolbar(false)
	const selection = view.state.selection.main
	if (selection.empty && !view.hasFocus) view.focus()
	if (!view.coordsAtPos(selection.head)) {
		view.dispatch({ effects: EditorView.scrollIntoView(selection.head) })
	}
	const line = view.state.doc.lineAt(selection.head)
	suppressedLine = null
	selected.value = 0
	activeCategory.value = 'all'
	menuFocusColumn.value = 'commands'
	if (!selection.empty) {
		menu.value = { empty: true, fromSelection: true, query: '', from: selection.head, to: selection.head, inline: true }
		updateMenu()
		if (!shouldAvoidMobileAutoFocus(window)) nextTick(() => slashMenuRef.value?.focusSearch())
		return true
	}
	if (!line.text.trim()) {
		menu.value = { empty: true, query: '', from: line.from, to: line.to, inline: false }
		updateMenu()
		return true
	}
	const rel = selection.head - line.from
	const slashMatch = matchSlashCommand(line.text, rel)
	if (slashMatch) {
		updateMenu()
		return true
	}
	menu.value = { empty: true, query: '', from: selection.head, to: selection.head, inline: true }
	updateMenu()
	return true
}
function updateMenu() {
	if (tableSize.value && view) {
		const lineNumber = tableSize.value.lineNumber
		// A table inserted below a populated row keeps the picker open while that row still has text.
		if (lineNumber > view.state.doc.lines || (!tableSize.value.below && view.state.doc.line(lineNumber).text.trim())) tableSize.value = null
	}
	if (!view || view.composing || templateReadonly.value) { menu.value = null; completion.value = null; return }
	if (menu.value?.insertMenu) {
		const { anchor, lineId } = menu.value
		const number = view.state.field(identities.field).indexOf(lineId) + 1
		if (!number || !anchor.isConnected || view.state.doc.line(number).length) menu.value = null
		else menu.value = { ...menu.value, lineNumber: number, top: undefined, bottom: undefined, ...menuPlacement(anchor.getBoundingClientRect(), visibleViewport(window)) }
		return
	}
	// A dialog's closing animation may still be releasing focus after the
	// sheet is clickable again. The plus retains its explicit target above.
	if (noteDialog.value || inlineDialog.value || newCounterDialog.value || barDialog.value || chartDialog.value || habitDialog.value || footnoteDialog.value) {
		menu.value = null
		completion.value = null
		return
	}
	const selection = view.state.selection.main, line = view.state.doc.lineAt(selection.head)
	currentLine.value = line.number - 1
	if (!selection.empty && !menu.value?.fromSelection) { menu.value = null; completion.value = null; return }
	const cursorCoords = () => view.coordsAtPos(menu.value?.fromSelection ? selection.from : selection.head)
	const empty = Boolean(menu.value?.empty && ((menu.value.from === line.from && !line.text.trim()) || (menu.value.inline && menu.value.from === selection.head)))
	const slashMatch = empty ? { inline: Boolean(menu.value?.inline), from: selection.head - line.from, to: selection.head - line.from, query: '' } : matchSlashCommand(line.text, selection.head - line.from)
	if (slashMatch && (suppressedLine !== line.text || empty)) {
		completion.value = null
		const query = slashMatch.query
		if (query !== menu.value?.query) {
			selected.value = 0
			if (query && activeCategory.value !== 'all') {
				const inCat = filterPaletteCommands(allCommands.value, query, activeCategory.value)
				if (!inCat.length) activeCategory.value = 'all'
			}
		}
		const ids = view.state.field(identities.field)
		const lineId = ids[line.number - 1]
		const row = view.state.field(results)[line.number - 1]
		const lineTexts = editorSource(view.state.doc).lines
		const section = sectionRange(lineTexts, line.number - 1)
		const canFold = Boolean(section)
		const isFolded = Boolean(canFold && view.state.field(collapsedSectionState.field)[lineId])
		const rowSource = empty ? line.text : line.text.slice(0, slashMatch.from) + line.text.slice(slashMatch.to)
		const hasBar = Boolean(row?.kind === 'bar' && row.source === rowSource) || isBarExpression(rowSource)
		const tableRole = menuTableRole(rowSource)
		const hasTracker = Boolean(row?.kind === 'habit' && row.source === rowSource) || isHabitExpression(rowSource)
		const hasCallout = Boolean(row?.kind === 'callout') || isCalloutExpression(rowSource) || isCalloutHeader(rowSource) || isQuoteStart(lineTexts, line.number - 1)
		const coords = cursorCoords()
		if (!coords) return
		const palettePosition = menuPlacement(coords, visibleViewport(window))
		menu.value = {
			empty,
			fromSelection: Boolean(menu.value?.fromSelection),
			query,
			from: line.from + slashMatch.from,
			to: line.from + slashMatch.to,
			inline: slashMatch.inline,
			insertionTarget: lineMenuInsertionTarget(rowSource, tableRole),
			lineId,
			lineNumber: line.number,
			canDelete: line.number < view.state.doc.lines || line.length > 0,
			canMove: props.areaCount > 1,
			canNote: !templateReadonly.value,
			canFold,
			isFolded,
			canRename: canRenameRow(row, line, lineId),
			hasBar,
			tableRole,
			hasTracker,
			hasCallout,
			hasChart: isChartExpression(rowSource),
			hasNote: Boolean(view.state.field(notes.field)[lineId]),
			color: view.state.field(colors.field)[lineId] || null,
			...palettePosition,
		}
		return
	}
	menu.value = null
	const candidate = placeholderCompletion(line.text, selection.head - line.from, placeholderContext.value)
		|| (view.hasFocus && line.text.includes('@') && referenceCompletion(line.text, selection.head - line.from, props.indexes.referenceTargetMap, view.state.field(identities.field)[line.number - 1]))
		|| (!isMarkdownListNote(line.text, hasLocalVariable) && variableCompletion(line.text, selection.head - line.from, () => props.indexes.symbols, props.areaAlias))
	const signature = candidate ? `${line.number}:${selection.head}:${candidate.prefix}` : ''
	if (!candidate || signature === suppressedCompletion) { completion.value = null; return }
	const coords = cursorCoords()
	if (!coords) { completion.value = null; return }
	const position = menuPlacement(coords, visibleViewport(window), 320)
	if (signature !== completion.value?.signature) completionSelected.value = 0
	completion.value = { ...candidate, from: line.from + candidate.from, to: line.from + candidate.to, signature, ...position }
}
function dismiss(reason) {
	if (!view) return
	const command = menu.value
	const restoreCaret = command?.insertMenu && reason === 'escape'
	const selection = view.state.selection.main
	const line = view.state.doc.lineAt(selection.head)
	menu.value = null
	menuFocusColumn.value = 'commands'
	if (command && !command.empty && !command.inline && command.from === line.from && command.to === line.to && isSlashCommandLine(line.text)) {
		suppressedLine = null
		view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, selection: { anchor: line.from }, userEvent: 'delete.backward' })
		return
	}
	suppressedLine = line.text
	if (restoreCaret) view.focus()
}
function actFromSlashMenu(fn, { removeFinalSeparator = false } = {}) {
	if (!menu.value || templateReadonly.value) return
	const currentMenu = { ...menu.value }
	const { from, to, empty } = currentMenu
	menu.value = null
	if (view && !empty && to > from && to <= view.state.doc.length) {
		// A command typed on the final input row temporarily added its own
		// separator. Consume it with the command and keep existing blank rows.
		const consumeSeparator = removeFinalSeparator && slashOnFinalInputRow === currentMenu.lineId
			&& !currentMenu.inline && to === view.state.doc.length - 1
		view.dispatch({
			changes: { from, to: consumeSeparator ? to + 1 : to, insert: '' },
			selection: { anchor: from },
			userEvent: 'delete.backward',
		})
		// Clearing a source intentionally renews its identity. Target the resulting
		// row, not the now-retired ID of the slash command.
		currentMenu.lineNumber = view.state.doc.lineAt(from).number
		currentMenu.lineId = view.state.field(identities.field)[currentMenu.lineNumber - 1]
	}
	fn(currentMenu)
}
function clearSlashQuery() {
	if (!view || !menu.value || templateReadonly.value) return
	const { from, to, empty, inline } = menu.value
	if (!empty && to > from && to <= view.state.doc.length) {
		if (inline) {
			menu.value = null
			view.dispatch({
				changes: { from, to, insert: '/' },
				selection: { anchor: from + 1 },
				userEvent: 'delete.backward',
			})
			return
		}
		const line = view.state.doc.lineAt(from)
		const leadMatch = /^(\s*\/)/.exec(line.text)
		const keepLen = leadMatch ? leadMatch[1].length : 1
		view.dispatch({
			changes: { from: line.from + keepLen, to, insert: '' },
			selection: { anchor: line.from + keepLen },
			userEvent: 'delete.backward',
		})
	}
	view.focus()
}
function selectCategory(categoryId) {
	activeCategory.value = categoryId
	menuFocusColumn.value = 'commands'
	selected.value = 0
	view?.focus()
}
function onHoverCommand(index) {
	selected.value = index
	menuFocusColumn.value = 'commands'
}
function choose(command) {
	if (!menu.value || templateReadonly.value) return
	const { from, to, inline } = menu.value
	if (command.chart) {
		actFromSlashMenu(m => openChart(m.lineId, true))
		return
	}
	if (command.bar) {
		actFromSlashMenu(m => openBar(m.lineId, 'menu'))
		return
	}
	if (command.habit) {
		actFromSlashMenu(m => openHabitConfig(m.lineId, 'menu'))
		return
	}
	if (command.placeholder) {
		const val = resolvePlaceholder(command.placeholder, placeholderContext.value) || ''
		menu.value = null
		view.dispatch({ changes: { from, to, insert: val }, selection: { anchor: from + val.length }, userEvent: 'input.complete' })
		view.focus()
		return
	}
	if (command.variableBlock) {
		actFromSlashMenu(m => addVariableBlock(m.lineId))
		return
	}
	if (command.files) {
		actFromSlashMenu(m => insertPickedFiles(Boolean(command.images), m.lineNumber))
		return
	}
	if (command.table === 'block') {
		const line = view.state.doc.lineAt(from)
		const lineNumber = line.number
		menu.value = null
		if (from === line.from && to === line.to && isSlashCommandLine(line.text)) {
			view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, selection: { anchor: line.from }, userEvent: 'delete.backward' })
			openTableSize(lineNumber)
		} else {
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
			openTableSize(lineNumber, true)
		}
		return
	}
	const tag = command.tagFunction ? uniqueTags(props.rows.flatMap(row => row.tags || []))[0]?.name || 'Reise' : null
	const insert = tag ? `${command.tagFunction}(${JSON.stringify(tag)})` : command.insert || ''
	if (command.template) {
		try {
			const edit = templateInsertionChange(view.state.doc, { from, to, empty: from === to }, command.template.source, { numberFormat: props.numberFormat })
			menu.value = null
			view.dispatch({ changes: edit.changes, selection: edit.selection, effects: pasteInlineNotes.of({ position: edit.position, ranges: edit.ranges }), userEvent: 'input.template', annotations: isolateHistory.of('full'), scrollIntoView: true })
			view.focus()
			if (Object.keys(edit.renamed).length) showInfo(t('cocalculator', 'Template variable names were adjusted to avoid existing names.'))
		} catch (error) { showError(t('cocalculator', 'Could not insert the template: {error}', { error: error.message })) }
		return
	}
	menu.value = null
	if (command.callout) {
		const line = view.state.doc.lineAt(from)
		const id = view.state.field(identities.field)[line.number - 1]
		if (inline) {
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
			view.dispatch({ changes: { from: line.to, to: line.to, insert: '\n> [!info] ' }, selection: { anchor: line.to + 11 }, userEvent: 'input.complete' })
			nextTick(() => {
				const nextLine = view.state.doc.line(line.number + 1)
				const nextId = view.state.field(identities.field)[nextLine.number - 1]
				focusCalloutTitle(nextId)
			})
		} else {
			view.dispatch({ changes: { from, to, insert: '> [!info] ' }, userEvent: 'input.complete' })
			focusCalloutTitle(id)
		}
		return
	}
	if (command.quote) {
		const line = view.state.doc.lineAt(from)
		const id = view.state.field(identities.field)[line.number - 1]
		const source = calloutSource({ type: 'quote', color: 'gray', title: '', text: '' })
		if (inline) {
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
			view.dispatch({ changes: { from: line.to, to: line.to, insert: `\n${source}` }, selection: { anchor: line.to + source.length + 1 }, userEvent: 'input.complete' })
			nextTick(() => {
				const nextLine = view.state.doc.line(line.number + 1)
				const nextId = view.state.field(identities.field)[nextLine.number - 1]
				focusCallout(nextId, 'text')
			})
		} else {
			view.dispatch({ changes: { from, to, insert: source }, userEvent: 'input.complete' })
			nextTick(() => focusCallout(id, 'text'))
		}
		return
	}
	if (command.footnote) {
		const nextId = nextAvailableFootnoteId(view.state.doc.toString())
		openFootnoteDialog({ from, to, id: nextId, content: '' })
		return
	}
	if (command.counter) {
		const line = view.state.doc.lineAt(from)
		view.dispatch({ changes: { from, to, insert: '' }, userEvent: 'input.complete' })
		addCounterFromMenu(view.state.field(identities.field)[line.number - 1])
		return
	}
	if (command.timer) {
		const line = view.state.doc.lineAt(from)
		const id = view.state.field(identities.field)[line.number - 1]
		const source = timerSource('')
		if (inline) {
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
			view.dispatch({ changes: { from: line.to, to: line.to, insert: `\n${source}` }, selection: { anchor: line.to + source.length + 1 }, userEvent: 'input.complete' })
			nextTick(() => {
				const nextLine = view.state.doc.line(line.number + 1)
				const nextId = view.state.field(identities.field)[nextLine.number - 1]
				focusTimerTitle(nextId)
			})
		} else {
			view.dispatch({ changes: { from, to, insert: source }, userEvent: 'input.complete' })
			focusTimerTitle(id)
		}
		return
	}
	if (command.toc) {
		if (inline) {
			const line = view.state.doc.lineAt(from)
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
			view.dispatch({ changes: { from: line.to, to: line.to, insert: '\n[toc]' }, selection: { anchor: line.to + 6 }, userEvent: 'input.complete' })
		} else {
			view.dispatch({ changes: { from, to, insert: '[toc]' }, userEvent: 'input.complete' })
		}
		view.focus()
		return
	}
	if (command.code) {
		const line = view.state.doc.lineAt(from)
		const id = view.state.field(identities.field)[line.number - 1]
		const language = codeLanguageFromQuery(/(?:^|\s)\/([^/\s]*)$/.exec(view.state.sliceDoc(from, to))?.[1] || '')
		const source = codeSource(language, '')
		if (inline) {
			view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from }, userEvent: 'delete.backward' })
			view.dispatch({ changes: { from: line.to, to: line.to, insert: `\n${source}` }, userEvent: 'input.complete' })
			nextTick(() => {
				const nextLine = view.state.doc.line(line.number + 1)
				const nextId = view.state.field(identities.field)[nextLine.number - 1]
				openCodeEditor(nextId)
			})
		} else {
			const error = tableInsertError(from, to, source, false)
			if (error) { showError(error); return }
			view.dispatch({ changes: { from, to, insert: source }, userEvent: 'input.complete' })
			openCodeEditor(id)
		}
		return
	}
	if (command.table) {
		const line = view.state.doc.lineAt(from)
		const aboveCount = tableColumnsAbove(editorLines(), line.number)
		const count = aboveCount || 3
		const aboveId = aboveCount ? view.state.field(identities.field)[line.number - 2] : null
		const width = view.state.field(tableWidthState.field)[aboveId] || null
		const insert = tableSource(command.table, Array(count).fill(''))
		const error = tableInsertError(from, to, insert)
		if (error) { showError(error); return }
		const id = view.state.field(identities.field)[line.number - 1]
		view.dispatch({ changes: { from, to, insert }, effects: changeTableWidth.of({ position: from, width }), userEvent: 'input.complete', scrollIntoView: true })
		if (command.table === 'footer') leaveTable(id)
		else focusTableCell(id, 0)
		return
	}
	if (command.field) {
		const line = view.state.doc.lineAt(from), lineId = view.state.field(identities.field)[line.number - 1]
		const original = { id: createLineId(), from: from - line.from, to: to - line.from, title: '', description: '' }
		inlineDialog.value = { lineId, source: '', existing: false, original, note: { ...original, type: 'input', value: '' } }
		emit('focus')
		return
	}
	view.dispatch({ changes: { from, to, insert }, selection: tag ? { anchor: from + insert.indexOf('"') + 1, head: from + insert.lastIndexOf('"') } : command.selectName ? { anchor: from, head: from + insert.indexOf(' =') } : command.select ? { anchor: from, head: from + insert.length } : { anchor: from + insert.length - (command.cursorBack || 0) }, userEvent: 'input.complete' })
	view.focus()
}
function dismissCompletion() {
	if (!completion.value) return false
	suppressedCompletion = completion.value.signature
	completion.value = null
	return true
}
function chooseCompletion(option) {
	if (!completion.value || templateReadonly.value) return
	const { from, to } = completion.value
	completion.value = null
	const insert = option.insert || option.label
	view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.complete' })
	// A fully inserted variable is now also a valid suggestion. Suppress this
	// exact cursor/prefix until another edit, so choosing it does not reopen it.
	suppressedCompletion = `${view.state.doc.lineAt(from).number}:${from + insert.length}:${insert}`
	view.focus()
}
function moveMenu(direction) {
	if (tableSize.value && !view.composing) {
		tableSizeSelected.value = (tableSizeSelected.value + direction + tableSizeCounts.length) % tableSizeCounts.length
		nextTick(() => document.getElementById(`${props.editorId}-tablesize-${tableSizeSelected.value}`)?.scrollIntoView({ block: 'nearest' }))
		return true
	}
	if (completion.value && !view.composing) {
		completionSelected.value = (completionSelected.value + direction + completion.value.options.length) % completion.value.options.length
		nextTick(() => document.getElementById(`${props.editorId}-variable-${completionSelected.value}`)?.scrollIntoView({ block: 'nearest' }))
		return true
	}
	if (!menu.value || view.composing) return false
	if (slashMenuRef.value?.moveSelection(direction)) return true
	if (menuFocusColumn.value === 'categories') {
		const cats = COMMAND_CATEGORIES
		const currentIdx = Math.max(0, cats.findIndex(c => c.id === activeCategory.value))
		const nextIdx = (currentIdx + direction + cats.length) % cats.length
		activeCategory.value = cats[nextIdx].id
		selected.value = 0
		return true
	}
	if (!matches.value.length) return false
	selected.value = (selected.value + direction + matches.value.length) % matches.value.length
	nextTick(() => document.getElementById(`${props.editorId}-command-${selected.value}`)?.scrollIntoView({ block: 'nearest' }))
	return true
}
function focus() { view?.focus() }
function hasLocalVariable(name) {
	return props.indexes.symbols.some(symbol => symbol.alias === props.areaAlias && symbol.name.toLowerCase() === name.toLowerCase())
		|| view.state.field(results).some(row => row.name === name)
}
function continueNoteList() {
	if (!view || templateReadonly.value || view.composing || view.state.selection.ranges.length !== 1) return false
	const selection = view.state.selection.main
	if (!selection.empty) return false
	const line = view.state.doc.lineAt(selection.head)
	const edit = continueMarkdownList(line.text, selection.head - line.from, hasLocalVariable)
	if (!edit) return false
	view.dispatch({ changes: { from: line.from + edit.from, to: line.from + edit.to, insert: edit.insert }, selection: { anchor: line.from + edit.anchor }, userEvent: edit.userEvent, scrollIntoView: true })
	return true
}
function handleListIndent(direction = 'indent') {
	if (!view || templateReadonly.value || view.composing) return false
	const selection = view.state.selection.main
	const doc = view.state.doc
	const startLine = doc.lineAt(selection.from)
	const endLine = doc.lineAt(selection.to)

	if (startLine.number === endLine.number) {
		const line = startLine
		const cursor = selection.head - line.from
		const edit = direction === 'indent'
			? indentMarkdownList(line.text, cursor, hasLocalVariable)
			: outdentMarkdownList(line.text, cursor, hasLocalVariable)
		if (!edit) return false
		view.dispatch({
			changes: { from: line.from + edit.from, to: line.from + edit.to, insert: edit.insert },
			selection: { anchor: line.from + edit.anchor },
			userEvent: edit.userEvent,
			scrollIntoView: true
		})
		return true
	}

	const lines = []
	let anyList = false
	for (let n = startLine.number; n <= endLine.number; n++) {
		const l = doc.line(n)
		if (n === endLine.number && selection.to === l.from && !selection.empty) continue
		const isList = isMarkdownListNote(l.text, hasLocalVariable)
		if (isList) anyList = true
		lines.push({ line: l, isList })
	}
	if (!anyList) return false

	const changes = []
	let anchorShift = 0
	let headShift = 0
	for (const { line, isList } of lines) {
		if (!isList) continue
		if (direction === 'indent') {
			changes.push({ from: line.from, to: line.from, insert: '  ' })
			if (line.from <= selection.from) anchorShift += 2
			if (line.from <= selection.to) headShift += 2
		} else {
			const match = /^(\t| {1,2})/.exec(line.text)
			if (match) {
				const len = match[1].length
				changes.push({ from: line.from, to: line.from + len, insert: '' })
				if (line.from <= selection.from) anchorShift -= len
				if (line.from <= selection.to) headShift -= len
			}
		}
	}
	if (!changes.length) return false
	view.dispatch({
		changes,
		selection: {
			anchor: Math.max(0, selection.anchor + anchorShift),
			head: Math.max(0, selection.head + headShift)
		},
		userEvent: 'input.complete',
		scrollIntoView: true
	})
	return true
}
let isMovingSubline = false
let sublineGoalColumn = null
function moveSubline(dir, extendSelection = false) {
	if (!view || view.composing) return false
	const state = view.state
	const selection = state.selection.main
	const pos = selection.head
	const line = state.doc.lineAt(pos)
	if (isTableExpression(line.text)) return false
	const offsetInLine = pos - line.from

	const curSublines = getSublinesForLine(line.text)
	const curIdx = getSublineAtOffset(curSublines, offsetInLine)
	const curSubline = curSublines[curIdx]
	const curCol = offsetInLine - curSubline.start

	const targetLineNumber = line.number + dir
	const destLine = (targetLineNumber >= 1 && targetLineNumber <= state.doc.lines)
		? state.doc.line(targetLineNumber)
		: null

	if (destLine && isTableExpression(destLine.text)) return false

	const hasCurrentBreaks = curSublines.length > 1
	const hasDestBreaks = destLine ? destLine.text.includes('\u2028') : false

	if (!hasCurrentBreaks && !hasDestBreaks) {
		return false
	}

	if (sublineGoalColumn == null) {
		sublineGoalColumn = curCol
	}
	const goalCol = sublineGoalColumn
	const destSublines = destLine ? getSublinesForLine(destLine.text) : null

	const move = computeSublineMove({ dir, curIdx, curSublines, destSublines, goalCol })
	if (!move) return false

	const targetPos = move.isCrossLine ? (destLine.from + move.offsetInLine) : (line.from + move.offsetInLine)

	try {
		isMovingSubline = true
		view.dispatch({
			selection: extendSelection
				? EditorSelection.range(selection.anchor, targetPos)
				: EditorSelection.cursor(targetPos, move.assoc),
			scrollIntoView: true,
			userEvent: 'select',
		})
	} finally {
		isMovingSubline = false
	}
	return true
}
function handleShiftEnter(editor = view) {
	if (!editor || templateReadonly.value || editor.state.readOnly || editor.composing) return false
	if (tableSize.value) { closeTableSize(); return true }
	if (dismissCompletion()) return true
	if (menu.value) { menu.value = null; return true }
	const selection = editor.state.selection.main
	editor.dispatch({
		changes: { from: selection.from, to: selection.to, insert: '\u2028' },
		selection: { anchor: selection.from + 1 },
		userEvent: 'input',
		scrollIntoView: true,
	})
	return true
}
function handleCodeFenceEnter() {
	if (!view || templateReadonly.value || view.composing || view.state.selection.ranges.length !== 1) return false
	const selection = view.state.selection.main
	if (!selection.empty) return false
	const line = view.state.doc.lineAt(selection.head)
	const match = /^\s*```([a-zA-Z0-9_-]*)\s*$/.exec(line.text)
	if (!match) return false
	const language = codeLanguageFromQuery(match[1])
	const source = codeSource(language, '')
	const from = line.from
	const to = line.to
	const id = view.state.field(identities.field)[line.number - 1]
	view.dispatch({
		changes: { from, to, insert: source },
		userEvent: 'input.code',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
	})
	if (id) {
		nextTick(() => openCodeEditor(id, 'start'))
	}
	return true
}
function handleQuoteEnter() {
	if (!view || templateReadonly.value || view.composing || view.state.selection.ranges.length !== 1) return false
	const selection = view.state.selection.main
	if (!selection.empty) return false
	const line = view.state.doc.lineAt(selection.head)
	const match = /^\s*>\s?(.*)$/.exec(line.text)
	if (!match || isCalloutHeader(line.text) || isCalloutExpression(line.text)) return false
	const quoteText = match[1].trim()
	const id = view.state.field(identities.field)[line.number - 1]
	if (quoteText.length > 0) {
		const source = calloutSource({ type: 'quote', color: 'gray', title: '', text: quoteText })
		const atEnd = line.to === view.state.doc.length
		const insert = `${source}\n${atEnd ? '\n' : ''}`
		const error = tableInsertError(line.from, line.to, insert, false)
		if (error) { showError(error); return false }
		view.dispatch({
			changes: { from: line.from, to: line.to, insert },
			selection: { anchor: line.from + source.length + 1 },
			userEvent: 'input.callout',
			annotations: isolateHistory.of('full'),
			scrollIntoView: true,
		})
		return true
	}
	const source = calloutSource({ type: 'quote', color: 'gray', title: '', text: '' })
	const error = tableInsertError(line.from, line.to, source, false)
	if (error) { showError(error); return false }
	view.dispatch({
		changes: { from: line.from, to: line.to, insert: source },
		userEvent: 'input.callout',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true,
	})
	if (id) {
		nextTick(() => focusCallout(id, 'text'))
	}
	return true
}
function handleEnter() {
	if (!view || templateReadonly.value || view.composing) return false
	if (tableSize.value) { chooseTableSize(tableSizeCounts[tableSizeSelected.value] || 3); return true }
	if (completion.value) { chooseCompletion(completion.value.options[completionSelected.value]); return true }
	if (menu.value) {
		if (slashMenuRef.value?.executeSelected()) return true
		if (menu.value?.insertionTarget && menu.value.insertionTarget !== 'empty') return true
		if (menuFocusColumn.value === 'categories') {
			menuFocusColumn.value = 'commands'
			return true
		}
		if (matches.value.length) { choose(matches.value[selected.value]); return true }
	}
	if (handleCodeFenceEnter()) return true
	if (handleQuoteEnter()) return true
	return continueNoteList() || useTrailingLine()
}
function useTrailingLine() {
	if (!view || templateReadonly.value || view.composing) return false
	return useFinalInputLine(view)
}
function normalizeTrailingLine(previousDoc) {
	const doc = view.state.doc
	if (slashOnFinalInputRow) {
		const row = doc.lines - 1
		if (!row || view.state.field(identities.field)[row - 1] !== slashOnFinalInputRow || !isSlashCommandLine(doc.line(row).text)) slashOnFinalInputRow = null
	}
	const changes = inputLineChange(doc)
	if (!changes) return false
	if (!previousDoc.line(previousDoc.lines).length && isSlashCommandLine(doc.line(doc.lines).text)) {
		slashOnFinalInputRow = view.state.field(identities.field)[doc.lines - 1]
	}
	view.dispatch({ changes })
	return true
}
function insertResult(value, afterLineNumber = view?.state.doc.lines) {
	if (!view || templateReadonly.value || !value) return false
	const lineNumber = Math.max(1, Math.min(view.state.doc.lines, afterLineNumber))
	const line = view.state.doc.line(lineNumber)
	const next = lineNumber < view.state.doc.lines ? view.state.doc.line(lineNumber + 1) : null
	const blank = next?.length === 0 ? next : lineNumber === view.state.doc.lines && line.length === 0 ? line : null
	const from = blank ? blank.from : line.to
	const to = blank ? blank.to : line.to
	const insert = blank ? value : `\n${value}`
	view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input' })
	view.focus()
	return true
}
function menuTableCell(id) {
	if (!id) return null
	const row = view?.dom.querySelector(`.table-row-row[data-table-line="${CSS.escape(id)}"]`)
	const fields = row?.querySelectorAll('.table-cell-input')
	return fields?.[row?.dataset.activeColumn || 0] || fields?.[0]
}
function insertCellToken(input, token, asFormula = true) {
	if (input.readOnly) return false
	const start = input.selectionStart, end = input.selectionEnd
	const next = input.value.slice(0, start) + token + input.value.slice(end)
	const prefix = asFormula && input.closest('.table-row-row') && !next.trimStart().startsWith('=') ? '=' : ''
	if ((prefix + next).length > input.maxLength) {
		showError(t('cocalculator', 'A table cell can contain up to {max} characters.', { max: input.maxLength }))
		return false
	}
	input.value = prefix + next
	const caret = prefix.length + start + token.length
	input.setSelectionRange(caret, caret)
	input.dispatchEvent(new Event('input', { bubbles: true }))
	input.focus()
	return true
}
function insertReference(token, sourceId, menuLineId, asFormula = true) {
	if (!view || templateReadonly.value) return false
	const active = menuTableCell(menuLineId) || document.activeElement
	if (active && active.classList?.contains('table-cell-input') && (host.value?.contains(active) || view.dom?.contains(active))) {
		return insertCellToken(active, token, asFormula)
	}
	const selection = view.state.selection.main
	const line = view.state.doc.lineAt(selection.head)
	if (view.state.field(identities.field)[line.number - 1] === sourceId) return insertResult(token, line.number)
	view.dispatch({ changes: { from: selection.from, to: selection.to, insert: token }, selection: { anchor: selection.from + token.length }, userEvent: 'input.complete' })
	view.focus()
	return true
}

function protectSources(transaction) {
	if (props.readonly && transaction.docChanged) return []
	if ((props.readonly || props.fillMode) && transaction.effects.some(effect => effect.is(changeTimer) || effect.is(restoreTimers))) return []
	if (props.fillMode && !fillingTransactionAllowed(transaction, inlineNotes.field)) return []
	if (touchesInputDefinition(transaction, inlineNotes.field, identities.field)) { queueMicrotask(() => showInfo(t('cocalculator', 'Edit the value in the input field. Click its label to remove the field.'))); return [] }
	if (!transaction.docChanged || allowDeletion || templateReadonly.value) return transaction
	if (deletionPending) return []
	const oldIds = transaction.startState.field(identities.field)
	const nextIds = mapLineIds(transaction, oldIds)
	if (nextIds === oldIds && !transaction.effects.some(effect => effect.is(restoreLineIds))) return transaction
	const positions = new Map(nextIds.map((id, i) => [id, i + 1]))
	const removed = oldIds.filter((id, index) => !positions.has(id)
		|| transaction.startState.doc.line(index + 1).text.trim() && !transaction.newDoc.line(positions.get(id)).text.trim())
	const uses = survivingReferenceUses(props.indexes.referenceUses, removed, props.editorId, transaction.newDoc.toString(), nextIds)
	if (!uses.length) return transaction
	deletionPending = true
	const nextText = toSourceText(transaction.newDoc.toString())
	queueMicrotask(() => emit('delete-request', { uses, action: transaction.isUserEvent('delete.cut') ? 'cut' : 'delete', containerId: props.editorId,
		next: { containerId: props.editorId, text: nextText, lineIds: nextIds.slice(0, nextText.split('\n').length), lineNotes: notesForIds(transaction.startState.field(notes.field), nextIds), inlineNotes: mapInlineNotes(transaction.startState.field(inlineNotes.field), transaction, oldIds, nextIds), lineColors: colorsForIds(transaction.startState.field(colors.field), nextIds), tableColors: tableColorsForIds(transaction.startState.field(tableColorState.field), nextIds), tableBorders: tableBordersForIds(transaction.startState.field(tableBorderState.field), nextIds), tableWidths: tableWidthsForIds(transaction.startState.field(tableWidthState.field), nextIds), timers: timersForIds(transaction.startState.field(timers.field), nextIds, nextText.split('\n')) },
		line: transaction.newDoc.lineAt(transaction.selection.main.head).number,
		cancel: () => { deletionPending = false; view?.focus() },
		apply: () => {
			deletionPending = false
			if (!view || !view.state.doc.eq(transaction.startState.doc)) return
			allowDeletion = true
			const removedLine = transaction.isUserEvent('delete')
			try {
				if (transaction.isUserEvent('undo')) undo(view)
				else if (transaction.isUserEvent('redo')) redo(view)
				else view.dispatch({ changes: transaction.changes, effects: transaction.effects,
					selection: transaction.selection, userEvent: transaction.annotation(Transaction.userEvent),
					annotations: transaction.annotation(isolateHistory) ? isolateHistory.of(transaction.annotation(isolateHistory)) : undefined, scrollIntoView: !removedLine })
			} finally { allowDeletion = false }
			if (removedLine && !transaction.isUserEvent('delete.boundary')) releaseSectionFocus()
			else view.focus()
		},
	}))
	return []
}
const mobileResultSheet = ref(null)
const mobileResultSheetClose = ref(null)

function openMobileResultSheet(payload) {
	mobileResultSheet.value = payload
	nextTick(() => mobileResultSheetClose.value?.$el?.focus?.({ preventScroll: true }))
}

function closeMobileResultSheet({ restoreFocus = false } = {}) {
	const trigger = mobileResultSheet.value?.trigger
	mobileResultSheet.value = null
	if (restoreFocus && trigger instanceof HTMLElement && trigger.isConnected) {
		nextTick(() => trigger.focus({ preventScroll: true }))
	}
}

async function copyFromMobileResultSheet(insert = false) {
	const sheet = mobileResultSheet.value
	if (!sheet) return
	closeMobileResultSheet({ restoreFocus: false })
	await useResult(sheet.sourceValue, sheet.lineNumber, { currentTarget: sheet.trigger || null, detail: 1 }, insert)
}

function insertReferenceFromMobileResultSheet() {
	const id = mobileResultSheet.value?.id
	closeMobileResultSheet({ restoreFocus: false })
	if (id) emit('insert-reference', id)
}

async function useResult(value, lineNumber, event, insert = false) {
	if (!insert && event?.detail > 1) return
	const target = (event?.currentTarget || event?.target)?.closest?.('.line-result-wrap, .result-action') || event?.currentTarget || event?.target
	flashResult(target, insert && !templateReadonly.value)
	try {
		await copyText(value)
		const inserted = insert && insertResult(value, lineNumber)
		copyFeedback.value = inserted ? t('cocalculator', 'Copied {value} and inserted it on the next row.', { value }, { escape: false, sanitize: false }) : t('cocalculator', 'Copied {value}.', { value }, { escape: false, sanitize: false })
	} catch (error) {
		copyFeedback.value = error?.message || t('cocalculator', 'The result could not be copied.')
	}
}
function hasResultDrag(event) {
	return Array.from(event.dataTransfer?.types || []).includes(RESULT_DRAG_TYPE)
}
function dragResultOver(event) {
	if (templateReadonly.value || !hasResultDrag(event)) return false
	event.preventDefault()
	event.dataTransfer.dropEffect = 'copy'
	view.dom.classList.add('result-drag-over')
	return true
}
function leaveResultDrag(event) {
	if (!event.relatedTarget || !view.dom.contains(event.relatedTarget)) view.dom.classList.remove('result-drag-over')
	return false
}
function dropResult(event) {
	view.dom.classList.remove('result-drag-over')
	if (templateReadonly.value || !hasResultDrag(event)) return false
	if (event.target?.closest?.('.table-cell-input')) return false
	const value = event.dataTransfer.getData(RESULT_DRAG_TYPE)
	if (!value) return false
	event.preventDefault()
	const position = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head
	const line = view.state.doc.lineAt(position)
	const blank = line.text.trim() === ''
	const from = blank ? line.from : position
	const to = blank ? line.to : position
	view.dispatch({ changes: { from, to, insert: value }, selection: { anchor: from + value.length }, scrollIntoView: true, userEvent: 'input.drop' })
	view.focus()
	return true
}
function noteSelection(editor) {
	if (templateReadonly.value || editor.composing) return null
	const selection = editor.state.selection.main
	const line = editor.state.doc.lineAt(selection.from)
	if (editor.state.doc.lineAt(selection.to).number !== line.number) return null
	const row = editor.state.field(results)[line.number - 1]
	if (row?.error || (row && !['note', 'heading'].includes(row.kind))) return null
	if (!row && line.text.trim()) return null
	// A file row is one chip or preview. Shortcuts must not wrap its stored link.
	if (soleFileReference(line.text, window.location.origin) || isTimerExpression(line.text) || isCounterExpression(line.text) || isTableExpression(line.text) || isCodeExpression(line.text)) return null
	return selection
}
function applyEmphasis(editor, marker, closeMarker = marker) {
	const selection = noteSelection(editor)
	if (!selection) return false
	const text = editor.state.sliceDoc(selection.from, selection.to)
	const openSize = marker.length
	const closeSize = closeMarker.length
	const before = editor.state.sliceDoc(Math.max(0, selection.from - openSize), selection.from)
	const after = editor.state.sliceDoc(selection.to, Math.min(editor.state.doc.length, selection.to + closeSize))
	const result = toggleEmphasis(text, marker, before, after, closeMarker)
	if (result.action === 'unwrap-boundary') {
		editor.dispatch({
			changes: [{ from: selection.from - openSize, to: selection.from }, { from: selection.to, to: selection.to + closeSize }],
			selection: { anchor: selection.from - openSize, head: selection.to - openSize },
			userEvent: 'delete',
		})
	} else if (result.action === 'insert') {
		editor.dispatch({ changes: { from: selection.head, insert: result.insert }, selection: { anchor: selection.head + result.cursorOffset }, userEvent: 'input.type' })
	} else {
		editor.dispatch({
			changes: { from: selection.from, to: selection.to, insert: result.insert },
			selection: { anchor: selection.from + result.selectionStart, head: selection.from + result.selectionStart + result.selectionLength },
			userEvent: 'input.complete',
		})
	}
	return true
}
function applyLink(editor) {
	const selection = noteSelection(editor)
	if (!selection) return false
	const result = toggleLink(editor.state.sliceDoc(selection.from, selection.to))
	editor.dispatch({
		changes: { from: selection.from, to: selection.to, insert: result.insert },
		selection: { anchor: selection.from + result.selectionStart, head: selection.from + result.selectionEnd },
		userEvent: 'input.complete',
	})
	return true
}
function pasteNoteUrl(event, editor) {
	const selection = noteSelection(editor)
	if (!selection || selection.empty) return false
	const insert = smartPasteUrl(editor.state.sliceDoc(selection.from, selection.to), event.clipboardData?.getData('text/plain'))
	if (!insert) return false
	event.preventDefault()
	editor.dispatch({ changes: { from: selection.from, to: selection.to, insert }, selection: { anchor: selection.from + insert.length }, userEvent: 'input.paste' })
	return true
}
function copyInlineSelection(event, editor) {
	emit('clear-cut')
	if (!event.clipboardData || !editor.hasFocus || editor.state.selection.ranges.length !== 1) return false
	const selection = editor.state.selection.main, line = editor.state.doc.lineAt(selection.from)
	if (event.type === 'cut' && !templateReadonly.value) {
		const ids = wholeCutRows(editor.state.doc, selection, editor.state.field(identities.field))
		if (ids) {
			const cutFrom = editor.state.doc.lineAt(selection.from).from
			const cutTo = editor.state.doc.line(editor.state.doc.lineAt(cutFrom).number + ids.length - 1).to
			const charts = chartClipboard(editor.state.doc, editor.state.field(identities.field), props.chartColors, cutFrom, cutTo)
			const payload = inlineClipboard(editor.state.doc, editor.state.field(identities.field), editor.state.field(inlineNotes.field), cutFrom, cutTo)
			const tables = tableClipboard(editor.state.doc, editor.state.field(identities.field), editor.state.field(tableColorState.field), editor.state.field(tableBorderState.field), editor.state.field(tableWidthState.field), cutFrom, cutTo, false, props.sheetId)
			event.preventDefault()
			props.cutRowsHandler(ids, (text, token) => {
				event.clipboardData.clearData()
				event.clipboardData.setData('text/plain', text)
				event.clipboardData.setData(ROW_CUT_CLIPBOARD_TYPE, token)
				if (charts) event.clipboardData.setData(CHART_CLIPBOARD_TYPE, JSON.stringify({ ...charts, text }))
				if (payload) event.clipboardData.setData(INLINE_CLIPBOARD_TYPE, JSON.stringify({ ...payload, text }))
				if (tables) event.clipboardData.setData(TABLE_CLIPBOARD_TYPE, JSON.stringify({ ...tables, text }))
			})
			return true
		}
	}
	const from = selection.empty ? line.from : selection.from, to = selection.empty ? line.to : selection.to
	const charts = chartClipboard(editor.state.doc, editor.state.field(identities.field), props.chartColors, from, to, selection.empty)
	const payload = inlineClipboard(editor.state.doc, editor.state.field(identities.field), editor.state.field(inlineNotes.field), from, to, selection.empty)
	const tables = tableClipboard(editor.state.doc, editor.state.field(identities.field), editor.state.field(tableColorState.field), editor.state.field(tableBorderState.field), editor.state.field(tableWidthState.field), from, to, selection.empty, props.sheetId)
	if (!payload && !charts && !tables) return false
	event.clipboardData.clearData()
	event.clipboardData.setData('text/plain', (payload || charts || tables).text)
	if (payload) event.clipboardData.setData(INLINE_CLIPBOARD_TYPE, JSON.stringify(payload))
	if (tables) event.clipboardData.setData(TABLE_CLIPBOARD_TYPE, JSON.stringify(tables))
	if (charts) event.clipboardData.setData(CHART_CLIPBOARD_TYPE, JSON.stringify(charts))
	event.preventDefault()
	if (event.type === 'cut' && !templateReadonly.value) editor.dispatch({ changes: { from, to: selection.empty ? Math.min(editor.state.doc.length, line.to + 1) : to }, userEvent: 'delete.cut', annotations: isolateHistory.of('full'), scrollIntoView: true })
	return true
}
function pasteTableData(event, editor) {
	if (templateReadonly.value || editor.state.selection.ranges.length !== 1) return false
	const text = event.clipboardData?.getData('text/plain')
	if (!text) return false
	let block
	try { block = parseTableClipboardToBlock(text) }
	catch (error) { showError(error.message); event.preventDefault(); return true }
	if (!block) return false

	const selection = editor.state.selection.main
	const line = editor.state.doc.lineAt(selection.from)
	const replaceLine = selection.empty && !line.text.trim()

	let from = selection.from
	let to = selection.to
	let insert = block

	if (replaceLine) {
		from = line.from
		to = line.to
	} else if (selection.empty) {
		if (selection.from === line.from) {
			insert = block + '\n'
		} else if (selection.from === line.to) {
			insert = '\n' + block
		} else {
			insert = '\n' + block + '\n'
		}
	} else {
		const startLine = editor.state.doc.lineAt(selection.from)
		const endLine = editor.state.doc.lineAt(selection.to)
		const prefix = selection.from > startLine.from ? '\n' : ''
		const suffix = selection.to < endLine.to ? '\n' : ''
		insert = prefix + block + suffix
	}

	const atEnd = to === editor.state.doc.length
	if (atEnd && !insert.endsWith('\n')) {
		insert += '\n'
	}

	const error = tableInsertError(from, to, insert)
	if (error) {
		showError(error)
		event.preventDefault()
		return true
	}

	event.preventDefault()
	editor.dispatch({
		changes: { from, to, insert },
		selection: { anchor: from + insert.length },
		userEvent: 'input.paste.table',
		annotations: isolateHistory.of('full'),
		scrollIntoView: true
	})
	return true
}
function pasteInlineSelection(event, editor) {
	if (templateReadonly.value || editor.state.selection.ranges.length !== 1) return false
	const text = event.clipboardData?.getData('text/plain')
	const beforeLine = cutPasteLine(editor.state.doc, editor.state.selection.main)
	if (beforeLine && props.pasteCutRowsHandler(text, beforeLine, event.clipboardData?.getData(ROW_CUT_CLIPBOARD_TYPE))) { event.preventDefault(); return true }
	let charts = readChartClipboard(event.clipboardData?.getData(CHART_CLIPBOARD_TYPE), text)
	// The row menu also offers plain-text system clipboard access. Reuse only
	// the exact locally copied row; unrelated pasted formulas get no metadata.
	if (!charts && props.copiedLine?.chartColors && text === `${props.copiedLine.text}\n`) charts = readChartClipboard(JSON.stringify({ text, charts: [{ line: 0, colors: props.copiedLine.chartColors }] }), text)
	let tables = readTableClipboard(event.clipboardData?.getData(TABLE_CLIPBOARD_TYPE), text) || copiedLineTableClipboard(props.copiedLine, text)
	let payload = readInlineClipboard(event.clipboardData?.getData(INLINE_CLIPBOARD_TYPE), text) || (charts || tables ? { text, ranges: [], linewise: (charts || tables).linewise } : null)
	if (!payload) {
		if (text && text.includes('```')) {
			const transformed = transformFencedCodeBlocks(text)
			if (transformed !== text) {
				event.preventDefault()
				const selection = editor.state.selection.main
				const line = editor.state.doc.lineAt(selection.from)
				const emptyLine = selection.empty && line.text.trim().length === 0
				const from = emptyLine ? line.from : selection.from
				const to = emptyLine ? line.to : selection.to
				editor.dispatch({
					changes: { from, to, insert: transformed },
					userEvent: 'input.paste',
					annotations: isolateHistory.of('full'),
					scrollIntoView: true,
				})
				return true
			}
		}
		if (text && text.includes(':') && !text.includes('```')) {
			const withEmojis = replaceEmojiShortcodes(text)
			if (withEmojis !== text) {
				event.preventDefault()
				const selection = editor.state.selection.main
				editor.dispatch({
					changes: { from: selection.from, to: selection.to, insert: withEmojis },
					selection: { anchor: selection.from + withEmojis.length },
					userEvent: 'input.paste',
					annotations: isolateHistory.of('full'),
					scrollIntoView: true,
				})
				return true
			}
		}
		if (text && text.includes('{{') && text.includes('}}') && !text.includes('```')) {
			const withPlaceholders = replacePlaceholders(text, placeholderContext.value)
			if (withPlaceholders !== text) {
				event.preventDefault()
				const selection = editor.state.selection.main
				editor.dispatch({
					changes: { from: selection.from, to: selection.to, insert: withPlaceholders },
					selection: { anchor: selection.from + withPlaceholders.length },
					userEvent: 'input.paste',
					annotations: isolateHistory.of('full'),
					scrollIntoView: true,
				})
				return true
			}
		}
		return pasteFileReference(event, editor) || pasteNoteUrl(event, editor) || pasteTableData(event, editor)
	}
	if (tables) {
		try {
			tables = prepareTableClipboard(tables, props.sheetId)
			payload = { ...payload, text: tables.text, ranges: mapInlineEdits(payload.ranges, text, tables.edits) }
		} catch (error) { event.preventDefault(); showError(error.message); return true }
	}
	const edit = inlinePasteChange(editor.state.doc, editor.state.selection.main, payload)
	event.preventDefault()
	if (tables) {
		const error = tableInsertError(edit.changes.from, edit.changes.to, edit.changes.insert)
		if (error) { showError(error); return true }
	}
	editor.dispatch({ changes: edit.changes, selection: edit.selection,
		effects: [pasteInlineNotes.of({ position: edit.position, ranges: payload.ranges }), ...(tables ? [pastedTableIdentityEffect(editor.state.doc, editor.state.field(identities.field), edit, tables), ...pastedTableEffects(edit.position, tables)] : [])], userEvent: 'input.paste', annotations: isolateHistory.of('full'), scrollIntoView: true })
	if (tables?.missingReferences) showInfo(t('cocalculator', 'Some cell references are missing in the destination sheet. Copy their source rows too or select the references again.'))
	if (charts) for (const colors of pastedChartColors(editor.state.doc, editor.state.field(identities.field), edit.position, payload.text, charts.charts)) emit('chart-colors', colors)
	return true
}
function openNoteLink(event) {
	const href = event.target.closest?.('[data-note-href]')?.dataset.noteHref
	if (!href || event.button !== 0 || !(templateReadonly.value || event.ctrlKey || event.metaKey)) return false
	if (templateReadonly.value && window.getSelection()?.toString()) {
		event.preventDefault()
		return true
	}
	event.preventDefault()
	openReferencedHref(href)
	return true
}
function openNoteLinkAtCaret(editor) {
	const selection = editor.state.selection.main
	if (!selection.empty || editor.composing) return false
	const { node } = editor.domAtPos(selection.head)
	const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement
	const href = element?.closest('[data-note-href]')?.dataset.noteHref
	if (!href) return false
	openReferencedHref(href)
	return true
}
let sourceHighlightTimer
function clearSourceHighlight() {
	clearTimeout(sourceHighlightTimer)
	if (view?.state.field(sourceHighlight).size) view.dispatch({ effects: highlightSource.of(null), annotations: Transaction.addToHistory.of(false) })
}
function revealLineIfCollapsed(lineNumber) {
	if (!view) return
	const ids = view.state.field(identities.field)
	const collapsed = view.state.field(collapsedSectionState.field)
	const lineTexts = []
	for (let n = 1; n <= view.state.doc.lines; n++) lineTexts.push(view.state.doc.line(n).text)
	const effects = []
	for (let i = 0; i < lineNumber - 1; i++) {
		const id = ids[i]
		if (collapsed[id]) {
			const range = sectionRange(lineTexts, i)
			if (range && lineNumber - 1 >= range.startIndex && lineNumber - 1 <= range.endIndex) {
				effects.push(changeCollapsedSection.of({ id, collapsed: false }))
			}
		}
	}
	if (effects.length) {
		view.dispatch({ effects, userEvent: 'input.fold-section', annotations: isolateHistory.of('full') })
	}
}
function jump(lineNumber, { highlight = false, column = null, entryId = null } = {}) {
	if (!view) return
	revealLineIfCollapsed(lineNumber)
	clearTimeout(sourceHighlightTimer)
	const editor = view
	const line = editor.state.doc.line(Math.max(1, Math.min(editor.state.doc.lines, lineNumber)))
	editor.dispatch({ selection: { anchor: line.from }, effects: [highlightSource.of(highlight ? line.from : null), EditorView.scrollIntoView(line.from, { y: highlight ? 'center' : 'nearest' })], annotations: Transaction.addToHistory.of(false) })
	focus()
	if (!highlight) return
	editor.requestMeasure({
		read: () => editor.dom.querySelector('.cm-source-highlight'),
		write: element => queueMicrotask(() => {
			if (view !== editor || !element?.isConnected || !element.classList.contains('cm-source-highlight')) return
			element.scrollIntoView({ block: 'center', inline: 'nearest' })
			if (entryId) {
				variableComponents.get(element.querySelector('.variable-widget'))?.reveal(entryId)
				return
			}
			const cell = column && element.querySelectorAll('.table-cell')[column - 1]?.querySelector('.table-sum.result-action, .table-cell-input, a.table-link-text')
			if (cell) cell.focus({ preventScroll: true })
			else focusLineEdge(element, 'start')
		}),
	})
	sourceHighlightTimer = setTimeout(() => { if (view === editor) editor.dispatch({ effects: highlightSource.of(null), annotations: Transaction.addToHistory.of(false) }) }, 2000)
}
function selectedRows() { return view ? selectedRowIds(view.state.doc, view.state.selection.ranges, props.lineIds) : [] }
function captureState() { return view?.state }
function replaceForMove(container, rows) {
	if (!view) return
	const text = toEditorText(container.text)
	const ids = Array.from({ length: text.split('\n').length }, (_, index) => container.lineIds[index] || createLineId())
	// A cross-area move is one sheet operation. Local history must not resurrect
	// the same row in its old area. The sheet history retains the original states.
	view.setState(view.state.update({ changes: { from: 0, to: view.state.doc.length, insert: text },
		effects: [restoreLineIds.of(ids), restoreLineNotes.of(container.lineNotes || {}), restoreInlineNotes.of(container.inlineNotes || {}), restoreLineColors.of(container.lineColors || {}), restoreTableColors.of(container.tableColors || {}), restoreTableBorders.of(container.tableBorders || {}), restoreTableWidths.of(container.tableWidths || {}), restoreTimers.of(container.timers || {}), restoreCollapsedSections.of(container.collapsedSections || {}), refresh.of(rows), localHistory.reconfigure([])], filter: false }).state)
	view.setState(view.state.update({ effects: localHistory.reconfigure(history()) }).state)
	queueMicrotask(updateMenu)
}
function resetStructureHistory() {
	if (!view) return
	// Keep text, identities and selection, while starting a local history branch
	// after the sheet operation. Its earlier state is held by the sheet history.
	view.setState(view.state.update({ effects: localHistory.reconfigure([]) }).state)
	view.setState(view.state.update({ effects: localHistory.reconfigure(history()) }).state)
}
function restoreState(state, rows) {
	if (!view || !state) return
	view.setState(state)
	// Presentation preferences can have changed since this history state was saved.
	view.dispatch({ effects: [refresh.of(rows), numberColumn.reconfigure(numberExtensions()), editable.reconfigure(editableConfiguration())] })
	view.contentDOM.setAttribute('aria-readonly', String(templateReadonly.value))
	syncFocus()
	queueMicrotask(updateMenu)
}

function insertSnippet(snippet, { block = false } = {}) {
	if (!view || templateReadonly.value) return false
	view.focus()
	const selection = view.state.selection.main
	const line = view.state.doc.lineAt(selection.head)
	if (block && line.text.trim().length > 0) {
		const insertText = '\n' + snippet
		view.dispatch({
			changes: { from: line.to, to: line.to, insert: insertText },
			selection: { anchor: line.to + insertText.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	} else if (block && line.text.trim().length === 0) {
		view.dispatch({
			changes: { from: line.from, to: line.to, insert: snippet },
			selection: { anchor: line.from + snippet.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	} else {
		let textToInsert = snippet
		if (selection.from > line.from && snippet !== '@' && !snippet.startsWith(' ')) {
			const charBefore = view.state.doc.sliceString(selection.from - 1, selection.from)
			if (!/\s/.test(charBefore)) {
				textToInsert = ' ' + snippet
			}
		}
		view.dispatch({
			changes: { from: selection.from, to: selection.to, insert: textToInsert },
			selection: { anchor: selection.from + textToInsert.length },
			userEvent: 'input.complete',
			scrollIntoView: true,
		})
	}
	view.focus()
	return true
}

function openFootnote() {
	if (!view || templateReadonly.value) return false
	const selection = view.state.selection.main
	const from = selection.from, to = selection.to
	const nextId = nextAvailableFootnoteId(view.state.doc.toString())
	openFootnoteDialog({ from, to, id: nextId, content: '' })
	return true
}

defineExpose({ isComposing: () => Boolean(view?.composing), focus, runUnfocusedChartHistory, insertResult, insertReference, insertSnippet, openFootnote, jump, clearSourceHighlight, selectedRows, captureState, replaceForMove, resetStructureHistory, restoreState })

function handleEditorScroll() {
	closeContextMenu()
	if ((view?.hasFocus || menu.value?.insertMenu) && keyboardReducesViewport(window)) {
		queueEditorActions()
		return
	}
	menu.value = null
	completion.value = null
	tableSize.value = null
	inlineAction.value = null
}

let viewportFrame = 0
function onViewportChange() {
	cancelAnimationFrame(viewportFrame)
	viewportFrame = requestAnimationFrame(() => {
		if (menu.value?.insertMenu) {
			updateMenu()
			return
		}
		if (!view?.hasFocus) return
		const viewport = visibleViewport(window)
		const pos = view.state.selection.main.head
		const dom = view.domAtPos(pos).node
		const element = dom.nodeType === Node.ELEMENT_NODE ? dom : dom.parentElement
		const line = element?.closest('.cm-line')?.getBoundingClientRect()
		const coords = line && line.height <= viewport.height ? line : view.coordsAtPos(pos)
		if (coords && (coords.bottom > viewport.top + viewport.height - 4 || coords.top < viewport.top + 4)) {
			view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'center' }) })
		}
		updateMenu()
		updateInlineAction()
	})
}
onMounted(() => {
	window.visualViewport?.addEventListener('resize', onViewportChange)
	window.visualViewport?.addEventListener('scroll', onViewportChange)
	identities = lineIdentityExtension(props.lineIds)
	notes = lineNotesExtension(props.lineNotes, identities.field)
	colors = lineColorsExtension(props.lineColors, identities.field)
	tableColorState = tableColorsExtension(props.tableColors, identities.field)
	tableBorderState = tableBordersExtension(props.tableBorders, identities.field)
	tableWidthState = tableWidthsExtension(props.tableWidths, identities.field)
	collapsedSectionState = collapsedSectionsExtension(props.collapsedSections, identities.field)
	inlineNotes = inlineNotesExtension(props.inlineNotes, identities.field)
	timers = timerStateExtension(props.timers, identities.field)
	view = new EditorView({ parent: host.value, state: EditorState.create({ doc: toEditorText(props.text), extensions: [
		drawSelection(),
		identities.extension, notes.extension, inlineNotes.extension, colors.extension, tableColorState.extension, tableBorderState.extension, tableWidthState.extension, timers.extension, collapsedSectionState.extension, coloredGutters, EditorState.transactionFilter.of(protectSources),
		results, pendingCaption, editorFocused, elementBoundary, tableViewport, marks, viewportMarks, sourceHighlight, localHistory.of(history()), EditorView.lineWrapping,
		EditorView.atomicRanges.of(editor => editor.state.field(marks).update({ filter: (_from, _to, decoration) => isAtomicWidget(decoration) })),
		editable.of(editableConfiguration()),
		numberColumn.of(numberExtensions()),
		EditorView.contentAttributes.of({ 'aria-label': props.label, 'aria-describedby': `${props.editorId}-hint`, 'aria-readonly': String(templateReadonly.value), tabindex: '0', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
		gutter({ class: 'result-gutter', side: 'after', renderEmptyElements: true, lineMarker: (editor, block) => {
			const line = editor.state.doc.lineAt(block.from)
			const row = editor.state.field(results)[line.number - 1]
			if (row?.kind === 'table-header') return null
			if (row?.kind === 'bar' || row?.kind === 'table-row' || row?.kind === 'table-footer') {
				return row?.result ? new ResultMarker(row, false) : null
			}
			if (isTableExpression(line.text) || isCalloutExpression(line.text) || isCalloutHeader(line.text) || isCalloutContinuation(line.text) || isTocExpression(line.text)) return null
			return row?.kind === 'section' ? sectionMarker : row?.error || row?.result ? new ResultMarker(row, Boolean(editor.state.field(inlineNotes.field)[row.id]?.some(range => !isTextFormat(range)))) : null
		}, lineMarkerChange: update => update.transactions.some(t => t.effects.some(e => e.is(refresh) || e.is(changeInlineNote) || e.is(restoreInlineNotes) || e.is(pasteInlineNotes))) }),
		Prec.highest(keymap.of([
			{ key: 'F2', run: renameVariableAtCursor },
			{ key: 'Mod-z', run: () => !props.readonly && props.moveHistoryHandler('undo') },
			{ key: 'Mod-Shift-z', run: () => !props.readonly && props.moveHistoryHandler('redo') },
			{ key: 'Mod-y', run: () => !props.readonly && props.moveHistoryHandler('redo') },
			{ key: 'Mod-/', run: openCommandPaletteShortcut },
			{ key: 'ArrowDown', run: () => moveMenu(1) || enterAdjacentChart(1, false) || enterAdjacentTable(1, false) || enterAdjacentBar(1, false) || enterAdjacentTimer(1, false) || enterAdjacentCounter(1, false) || enterAdjacentHabit(1, false) || enterAdjacentCodeOrVariables(1, false) || enterAdjacentCallout(1, false) || enterAdjacentToc(1, false) || moveSubline(1) },
			{ key: 'ArrowUp', run: () => moveMenu(-1) || enterAdjacentChart(-1, false) || enterAdjacentTable(-1, false) || enterAdjacentBar(-1, false) || enterAdjacentTimer(-1, false) || enterAdjacentCounter(-1, false) || enterAdjacentHabit(-1, false) || enterAdjacentCodeOrVariables(-1, false) || enterAdjacentCallout(-1, false) || enterAdjacentToc(-1, false) || moveSubline(-1) },
			{ key: 'Shift-ArrowDown', run: () => moveSubline(1, true) },
			{ key: 'Shift-ArrowUp', run: () => moveSubline(-1, true) },
			{ key: 'ArrowRight', run: () => {
				if (menu.value && slashMenuRef.value?.stepSubmenu(1)) return true
				if (menu.value && menuFocusColumn.value === 'categories') {
					menuFocusColumn.value = 'commands'
					return true
				}
				return enterAdjacentChart(1, true) || enterAdjacentTable(1, true) || enterAdjacentBar(1, true) || enterAdjacentTimer(1, true) || enterAdjacentCounter(1, true) || enterAdjacentHabit(1, true) || enterAdjacentCodeOrVariables(1, true) || enterAdjacentCallout(1, true) || enterAdjacentToc(1, true)
			} },
			{ key: 'ArrowLeft', run: () => {
				if (menu.value && slashMenuRef.value?.stepSubmenu(-1)) return true
				if (menu.value && menuFocusColumn.value === 'commands' && !menu.value.query) {
					menuFocusColumn.value = 'categories'
					return true
				}
				return enterAdjacentChart(-1, true) || enterAdjacentTable(-1, true) || enterAdjacentBar(-1, true) || enterAdjacentTimer(-1, true) || enterAdjacentCounter(-1, true) || enterAdjacentHabit(-1, true) || enterAdjacentCodeOrVariables(-1, true) || enterAdjacentCallout(-1, true) || enterAdjacentToc(-1, true)
			} },
			{ key: 'Shift-Enter', run: handleShiftEnter },
			{ key: 'Enter', run: handleEnter },
			{ key: 'Tab', run: () => {
				if (tableSize.value) { chooseTableSize(tableSizeCounts[tableSizeSelected.value] || 3); return true }
				if (completion.value && !view.composing) {
					chooseCompletion(completion.value.options[completionSelected.value])
					return true
				}
				if (menu.value && !view.composing) {
					slashMenuRef.value?.focusSearch()
					return true
				}
				if (handleListIndent('indent')) return true
				return focusFootnoteFromEditor(1)
			} },
			{ key: 'Shift-Tab', run: () => {
				if (menu.value && !view.composing) {
					slashMenuRef.value?.focusSearch()
					return true
				}
				if (handleListIndent('outdent')) return true
				return focusFootnoteFromEditor(-1)
			} },
			{ key: 'Escape', run: () => { if (contextMenu.value) { closeContextMenu(); return true } if (tableSize.value) { closeTableSize(); return true } if (dismissCompletion()) return true; if (inlineAction.value || selectionSummary.value) { closeSelectionToolbar(true); return true } if (!menu.value) return false; dismiss(); return true } },
			{ key: 'Mod-b', run: editor => toggleSelectionStyle('bold', editor, '**') },
			{ key: 'Mod-i', run: editor => toggleSelectionStyle('italic', editor, '*') },
			{ key: 'Mod-u', run: editor => toggleSelectionStyle('underline', editor, '<u>', '</u>') },
			{ key: 'Mod-k', run: editSelectionLink },
			{ key: 'Mod-Enter', run: openNoteLinkAtCaret },
			{ key: 'Mod-Shift-c', run: () => { void copySelectionWithResults(); return true } },
			{ key: 'Mod-Shift-m', run: openSelectedInlineNote },
			{ key: 'Mod-;', run: insertCurrentDate },
		])), keymap.of([...defaultKeymap, ...historyKeymap]),
		EditorView.updateListener.of(update => {
			if (update.startState.field(results) !== update.state.field(results)) refreshMountedResults(update.state.field(results))
			if (update.docChanged && update.transactions.some(transaction => transaction.docChanged && !transaction.isUserEvent('undo') && !transaction.isUserEvent('redo'))) chartHistoryPending = false
			if (update.selectionSet && !isMovingSubline) sublineGoalColumn = null
			if (update.geometryChanged || update.viewportChanged) measureTableViewport()
			exposeNumberActions()
			syncCaretInsertButton()
			if ((update.docChanged || update.transactions.some(transaction => transaction.effects.some(effect => effect.is(changeLineNote) || effect.is(restoreLineNotes) || effect.is(changeLineColor) || effect.is(restoreLineColors) || effect.is(changeTableColor) || effect.is(restoreTableColors) || effect.is(changeTableBorder) || effect.is(restoreTableBorders) || effect.is(changeTableWidth) || effect.is(restoreTableWidths) || effect.is(changeInlineNote) || effect.is(restoreInlineNotes) || effect.is(pasteInlineNotes) || effect.is(changeTimer) || effect.is(restoreTimers) || effect.is(changeCollapsedSection) || effect.is(restoreCollapsedSections)))) && !props.readonly) {
				if (update.transactions.some(transaction => transaction.annotation(Transaction.addToHistory) !== false && !transaction.isUserEvent('undo') && !transaction.isUserEvent('redo'))) emit('edit-branch')
				if (normalizeTrailingLine(update.startState.doc)) return
				suppressedLine = null
				suppressedCompletion = null
				const { text: sourceText, lines: sourceLines } = editorSource(update.state.doc)
				const count = Math.max(1, update.state.doc.lines - 1)
				const ids = persistedIds(update.state.field(identities.field), count)
				const stableRows = ids === toRaw(props.lineIds)
				const persist = (extension, previous, normalize, equal = sameNotes) => persistedRowMetadata(update.state.field(extension.field), toRaw(previous), stableRows, ids, sourceLines, equal, normalize)
				const lineNotes = persist(notes, props.lineNotes, notesForIds)
				const inline = persist(inlineNotes, props.inlineNotes, inlineNotesForIds, sameInlineNotes)
				const lineColors = persist(colors, props.lineColors, colorsForIds)
				const tableColors = persist(tableColorState, props.tableColors, tableColorsForIds)
				const tableBorders = persist(tableBorderState, props.tableBorders, tableBordersForIds)
				const tableWidths = persist(tableWidthState, props.tableWidths, tableWidthsForIds)
				const lineTimers = persist(timers, props.timers, timersForIds, sameTimers)
				const collapsedSections = persist(collapsedSectionState, props.collapsedSections, collapsedSectionsForIds)
				if (sourceText !== props.text || !stableRows && (ids.length !== props.lineIds.length || ids.some((id, index) => id !== props.lineIds[index])) || !sameNotes(lineNotes, props.lineNotes) || !sameInlineNotes(inline, props.inlineNotes) || !sameNotes(lineColors, props.lineColors) || !sameNotes(tableColors, props.tableColors) || !sameNotes(tableBorders, props.tableBorders) || !sameNotes(tableWidths, props.tableWidths) || !sameTimers(lineTimers, props.timers) || !sameNotes(collapsedSections, props.collapsedSections)) emit('change', sourceText, ids, lineNotes, inline, lineColors, lineTimers, tableColors, tableBorders, tableWidths, collapsedSections)
			}
			if (update.docChanged || update.selectionSet) { suppressedInlineSelection = null; hideReferencePreview() }
			if (update.docChanged || update.selectionSet || update.geometryChanged || update.focusChanged || update.transactions.some(transaction => transaction.effects.some(effect => effect.is(restoreInlineNotes) || effect.is(refresh)))) queueEditorActions()
		}),
		EditorView.inputHandler.of((editor, from, to, text) => {
			if (templateReadonly.value || editor.composing) return false
			if (text === '}') {
				const line = editor.state.doc.lineAt(from)
				const before = line.text.slice(0, from - line.from)
				const match = /\{\{([a-zA-Z0-9_:-]+)\}$/.exec(before)
				if (match) {
					const val = resolvePlaceholder(match[1], placeholderContext.value)
					if (val !== null) {
						const start = line.from + before.length - match[0].length
						editor.dispatch({
							changes: { from: start, to, insert: val },
							selection: { anchor: start + val.length },
							userEvent: 'input.placeholder',
							scrollIntoView: true,
						})
						return true
					}
				}
			}
			if (text === '*') {
				const line = editor.state.doc.lineAt(from)
				const before = line.text.slice(0, from - line.from)
				const match = /(?<!\*)\*(date|datum)$/i.exec(before)
				if (match) {
					const val = resolvePlaceholder(match[1], placeholderContext.value)
					if (val !== null) {
						const start = line.from + before.length - match[0].length
						editor.dispatch({
							changes: { from: start, to, insert: val },
							selection: { anchor: start + val.length },
							userEvent: 'input.placeholder',
							scrollIntoView: true,
						})
						return true
					}
				}
			}
			if (text === ':') {
				const line = editor.state.doc.lineAt(from)
				const before = line.text.slice(0, from - line.from)
				const match = /(?<!:):([a-zA-Z0-9_+-]+)$/.exec(before)
				if (match) {
					const emoji = emojiForCode(match[1])
					if (emoji) {
						const start = line.from + before.length - match[0].length
						editor.dispatch({
							changes: { from: start, to, insert: emoji },
							selection: { anchor: start + emoji.length },
							userEvent: 'input.emoji',
							scrollIntoView: true,
						})
						return true
					}
					const placeholder = resolvePlaceholder(match[1], placeholderContext.value)
					if (placeholder !== null) {
						const start = line.from + before.length - match[0].length
						editor.dispatch({
							changes: { from: start, to, insert: placeholder },
							selection: { anchor: start + placeholder.length },
							userEvent: 'input.placeholder',
							scrollIntoView: true,
						})
						return true
					}
				}
			}
			return false
		}),
		Prec.highest(EditorView.domEventHandlers({ beforeinput: event => {
			if (event.inputType === 'insertLineBreak' && !event.isComposing && handleShiftEnter(view)) { event.preventDefault(); return true }
			if (['insertParagraph'].includes(event.inputType) && !event.isComposing && handleEnter()) { event.preventDefault(); return true }
			const direction = event.inputType === 'historyUndo' ? 'undo' : event.inputType === 'historyRedo' ? 'redo' : null
			if (!direction || props.readonly || !props.moveHistoryHandler(direction)) return false
			event.preventDefault(); return true
		} })),
		EditorView.domEventHandlers({ focus: () => { syncFocus(); emit('focus'); updateMenu(); updateInlineAction() }, blur: event => { const toToolbar = pendingToolbarFocus || event.relatedTarget?.closest?.('.cocalculator-selection-toolbar')?.dataset.editorId === props.editorId; if (toToolbar) markToolbarFocusPending(); syncFocus(); if (!event.relatedTarget?.closest?.('.cocalculator-line-menu, .emoji-mart, .nc-emoji-picker, [data-floating-vue-portal]')) menu.value = null; completion.value = null; if (!event.relatedTarget?.closest?.('.cocalculator-table-size')) tableSize.value = null; if (!toToolbar) { inlineAction.value = null; markedLines.value = [] } }, scroll: handleEditorScroll, contextmenu: onContextMenu, mouseover: sourceVariableHover, mouseout: sourceVariableLeave, compositionend: () => queueMicrotask(updateMenu), copy: copyInlineSelection, cut: copyInlineSelection, paste: pasteInlineSelection, pointerdown: editorPointerDown, mousedown: blockTableSidePointer, click: currencyClick, keydown: event => { if (tableSizeKeyDown(event)) return true; return currencyKeyDown(event) }, dragover: dragResultOver, dragleave: leaveResultDrag, drop: dropResult }),
	] }) })
	// Widget controls report the event as their own, so the editor handler
	// never sees it. Their mousedown preventDefault would also keep the title
	// focused. Close the field in the capture phase, before that happens.
	view.contentDOM.addEventListener('pointerdown', event => {
		if (event.button !== 0) return
		releaseInlineTitle(event.target)
		if (!event.target?.closest?.('.table-cell-input')) releaseTableCell(event.target)
	}, true)
	view.contentDOM.addEventListener('keydown', elementBoundaryKey, true)
	view.contentDOM.addEventListener('pointerdown', elementEdgePointer, true)
	view.contentDOM.addEventListener('click', elementEdgeClick, true)
	view.contentDOM.addEventListener('keydown', editorTab, true)
	view.contentDOM.addEventListener('scroll', onTableWidgetScroll, true)
	onTablePointerOver = event => markTableRunActive(event.target)
	onTableFocusIn = event => markTableRunActive(event.target)
	onTablePointerLeave = () => clearActiveTableRun()
	onTableFocusOut = event => {
		if (!event.relatedTarget?.closest?.('.cm-line.line-table')) clearActiveTableRun()
	}
	view.contentDOM.addEventListener('pointerover', onTablePointerOver)
	view.contentDOM.addEventListener('focusin', onTableFocusIn)
	view.contentDOM.addEventListener('pointerleave', onTablePointerLeave)
	view.contentDOM.addEventListener('focusout', onTableFocusOut)
	// Clicks on the rest of the page never reach the editor. They still leave
	// an open bar title or a focused gear.
	releaseTitlePointer = event => {
		if (event.button !== 0) return
		releaseInlineTitle(event.target)
	}
	document.addEventListener('pointerdown', releaseTitlePointer, true)
	exposeNumberActions()
	syncCaretInsertButton()
	measureTableViewport()
})
const watchView = (source, callback) => watchEditorProps(source, callback, () => Boolean(view))
watchView([() => props.rows, () => props.templates, () => props.copiedLine, () => props.areaCount], () => {
	view.dispatch({ effects: refresh.of(props.rows) })
})
// The gutter's visibility changes the available line width without resizing
// the outer editor. Remeasure after Vue applies the class so wrapping follows.
watch(hasResults, () => nextTick(() => view?.requestMeasure()))
watch(() => props.collapsed, isCollapsed => { if (!isCollapsed && view) nextTick(() => view?.requestMeasure()) })
watchView(() => props.showLineNumbers, () => { if (view) view.dispatch({ effects: numberColumn.reconfigure(numberExtensions()) }) })
watchView([() => props.readonly, () => props.fillMode, () => props.numberFormat], () => { const readonly = templateReadonly.value; editingCodeId = null; if (view) { menu.value = null; completion.value = null; tableSize.value = null; closeInlineNote(); closeLineNote(); closeBar(); newCounterDialog.value = null; habitDialog.value = null; closeChart(); inlineAction.value = null; view.dispatch({ effects: [editable.reconfigure(editableConfiguration()), refresh.of(props.rows)] }); view.contentDOM.setAttribute('aria-readonly', String(readonly)) } })
watchView([() => props.text, () => props.lineIds, () => props.lineNotes, () => props.inlineNotes, () => props.lineColors, () => props.timers, () => props.tableColors, () => props.tableBorders, () => props.tableWidths, () => props.collapsedSections], () => {
	const { text, lineIds: ids, lineNotes, inlineNotes: inline, lineColors, timers: lineTimers, tableColors, tableBorders, tableWidths, collapsedSections } = props
	const target = toEditorText(text)
	if (view && (text !== editorSource(view.state.doc).text || toRaw(ids) !== persistedIds(view.state.field(identities.field), Math.max(1, view.state.doc.lines - 1)) && ids.some((id, index) => id !== view.state.field(identities.field)[index]) || !sameNotes(lineNotes, view.state.field(notes.field)) || !sameInlineNotes(inline, view.state.field(inlineNotes.field)) || !sameNotes(lineColors, view.state.field(colors.field)) || !sameNotes(tableColors, view.state.field(tableColorState.field)) || !sameNotes(tableBorders, view.state.field(tableBorderState.field)) || !sameNotes(tableWidths, view.state.field(tableWidthState.field)) || !sameTimers(lineTimers, view.state.field(timers.field)) || !sameNotes(collapsedSections, view.state.field(collapsedSectionState.field)))) {
		const count = target.split('\n').length
		view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: target },
			effects: [restoreLineIds.of(Array.from({ length: count }, (_, index) => ids[index] || createLineId())), restoreLineNotes.of(lineNotes), restoreInlineNotes.of(inline), restoreLineColors.of(lineColors), restoreTableColors.of(tableColors || {}), restoreTableBorders.of(tableBorders || {}), restoreTableWidths.of(tableWidths || {}), restoreTimers.of(lineTimers || {}), restoreCollapsedSections.of(collapsedSections || {})], annotations: Transaction.addToHistory.of(false), filter: false })
	}
})
watch([tableSize, tableSizeSelected, menu, selected, matches, completion, completionSelected, activeCategory, menuFocusColumn], () => {
	if (!view) return
	if (tableSize.value) {
		view.contentDOM.setAttribute('aria-controls', `${props.editorId}-tablesize`)
		view.contentDOM.setAttribute('aria-activedescendant', `${props.editorId}-tablesize-${tableSizeSelected.value}`)
	} else if (completion.value?.options.length) {
		view.contentDOM.setAttribute('aria-controls', `${props.editorId}-variables`)
		view.contentDOM.setAttribute('aria-activedescendant', `${props.editorId}-variable-${completionSelected.value}`)
	} else if (menu.value && matches.value.length) {
		view.contentDOM.setAttribute('aria-controls', `${props.editorId}-commands`)
		view.contentDOM.setAttribute('aria-activedescendant', `${props.editorId}-command-${selected.value}`)
	} else {
		view.contentDOM.removeAttribute('aria-controls')
		view.contentDOM.removeAttribute('aria-activedescendant')
	}
})
watch([noteDialog, inlineDialog, barDialog, newCounterDialog, chartDialog, habitDialog, menu, completion, inlineAction], dismissReferencePreview)
onBeforeUnmount(() => {
	cancelAnimationFrame(viewportFrame)
	window.visualViewport?.removeEventListener('resize', onViewportChange)
	window.visualViewport?.removeEventListener('scroll', onViewportChange)
	clearTimeout(sourceHighlightTimer)
	clearTimeout(pendingToolbarFocusTimer)
	hideReferencePreview()
	if (releaseTitlePointer) document.removeEventListener('pointerdown', releaseTitlePointer, true)
	view?.contentDOM.removeEventListener('keydown', elementBoundaryKey, true)
	view?.contentDOM.removeEventListener('pointerdown', elementEdgePointer, true)
	view?.contentDOM.removeEventListener('click', elementEdgeClick, true)
	view?.contentDOM.removeEventListener('keydown', editorTab, true)
	view?.contentDOM.removeEventListener('scroll', onTableWidgetScroll, true)
	if (onTablePointerOver) {
		view?.contentDOM.removeEventListener('pointerover', onTablePointerOver)
		view?.contentDOM.removeEventListener('focusin', onTableFocusIn)
		view?.contentDOM.removeEventListener('pointerleave', onTablePointerLeave)
		view?.contentDOM.removeEventListener('focusout', onTableFocusOut)
	}
	view?.destroy()
	view = null
})
</script>

<template>
	<div class="editor-wrap" :class="{ 'has-note-dialog': noteDialog || inlineDialog || newCounterDialog || barDialog || chartDialog || habitDialog || footnoteDialog, 'has-selection-toolbar': Boolean(inlineAction), 'is-filling': fillMode }">
		<ChartPeriodDialog v-if="chartDialog?.periodOnly" :config="chartDialog.config" :colors="chartDialog.existing ? chartColors[chartDialog.id] : undefined" :sources="indexes.chartSources" :initial-choice="chartDialog.initialChoice" :calculation-settings="chartSettings" :number-format="numberFormat" @save="saveChart" @close="closeChart" />
		<ChartDialog v-else-if="chartDialog" :config="chartDialog.config" :colors="chartDialog.existing ? chartColors[chartDialog.id] : undefined" :existing="chartDialog.existing" :sources="indexes.chartSources" :calculation-settings="chartSettings" :number-format="numberFormat" @save="saveChart" @delete="deleteChartFromDialog" @close="closeChart" />
		<CounterDialog v-if="newCounterDialog" creating :config="newCounterDialog.config" :number-format="numberFormat" :return-focus="() => counterReturnFocus()" @save="saveNewCounter" @close="newCounterDialog = null" />
		<BarDialog v-if="barDialog" :config="barDialog.config" :existing="barDialog.existing" :preview="previewBarSource" :number-format="numberFormat" :return-focus="barReturnFocus" @save="saveBar" @delete="deleteBarFromDialog" @close="closeBar" />
		<HabitDialog v-if="habitDialog" :spec="habitDialog.spec" :existing="!habitDialog.creating" :return-focus="habitReturnFocus" @save="saveHabitConfig" @delete="deleteHabitFromDialog" @close="habitDialog = null" />
		<NoteDialog v-if="noteDialog" :text="noteDialog.text" :number="noteDialog.number" :readonly="readonly || fillMode" :return-focus="noteReturnFocus" @save="saveLineNote" @close="closeLineNote" />
		<InlineNoteDialog v-if="inlineDialog" :note="inlineDialog.note" :source="inlineDialog.source" :existing="inlineDialog.existing" :readonly="readonly || fillMode" :number-format="numberFormat" :return-focus="noteReturnFocus" @save="saveInlineNote" @remove="removeInlineNote" @close="closeInlineNote" />
		<FootnoteDialog v-if="footnoteDialog" :id="footnoteDialog.id" :content="footnoteDialog.content" :return-focus="footnoteReturnFocus" @save="saveFootnote" @close="closeFootnoteDialog" />
		<div ref="host" class="calc-editor" :class="{ 'with-line-numbers': showLineNumbers, 'has-results': hasResults }" :style="numberColumnStyle" @dblclick.capture="openEmptyLineCommands" />
		<span :id="`${editorId}-hint`" class="sr-only">{{ editorKeyboardHint }}</span>
		<span class="sr-only" role="status">{{ activeResult }}</span>
		<span class="sr-only" role="status">{{ copyFeedback }}</span>
		<div v-if="selectionSummary" class="cocalculator-selection-sum" role="status" aria-live="polite" aria-atomic="true" :title="selectionSummary.error || undefined">
			<span>{{ t('cocalculator', 'Selection total:') }}</span><span class="selection-sum-value">{{ selectionSummary.sumText }}</span>
			<span v-if="selectionSummary.error" class="sr-only">{{ selectionSummary.error }}</span>
		</div>
		<Teleport to="body">
			<div v-if="referencePreview" :id="referencePreviewId" class="cocalculator-note-preview cocalculator-reference-preview" :style="referencePreview.style" role="tooltip">
				<dl class="reference-preview-details">
					<template v-if="referencePreview.name"><dt>{{ t('cocalculator', 'Variable:') }}</dt><dd>{{ referencePreview.name }}</dd></template>
					<template v-if="referencePreview.line"><dt>{{ t('cocalculator', 'Row:') }}</dt><dd>{{ referencePreview.line }}<span v-if="areaCount > 1"> {{ t('cocalculator', '(area {area})', { area: referencePreview.alias }, { escape: false, sanitize: false }) }}</span></dd></template>
					<dt>{{ t('cocalculator', 'Value:') }}</dt><dd>{{ referencePreview.value }}</dd>
				</dl>
				<span v-if="referencePreview.hint" class="reference-preview-hint">{{ referencePreview.hint }}</span>
			</div>
			<SelectionToolbar
				v-if="inlineAction"
				:selection="inlineAction"
				@format="formatSelection"
				@note="openSelectedInlineNote"
				@wrap-code="handleSelectionWrapCode"
				@copy-with-results="() => { closeSelectionToolbar(true); void copySelectionWithResults() }"
				@open-slash-menu="openCommandPaletteShortcut"
				@close="closeSelectionToolbar"
				@return-focus="focus"
				@blur="selectionToolbarBlur"
				@interact="markToolbarFocusPending"
			/>
			<LineNumberMenu
				v-if="contextMenu && contextMenu.lineId"
				standalone
				context-menu
				:insertion-target="contextMenu.insertionTarget"
				:has-selection="contextMenu.hasSelection"
				:selected-text="contextMenu.selectedText"
				:menu-style="contextMenu.menuStyle"
				:number="contextMenu.lineNumber"
				:can-delete="contextMenu.canDelete"
				:can-paste="contextMenu.canPaste"
				:can-move="contextMenu.canMove"
				:can-note="contextMenu.canNote"
				:can-fold="contextMenu.canFold"
				:is-folded="contextMenu.isFolded"
				:can-rename="contextMenu.canRename"
				:has-bar="contextMenu.hasBar"
				:table-role="contextMenu.tableRole"
				:has-tracker="contextMenu.hasTracker"
				:has-callout="contextMenu.hasCallout"
				:has-chart="contextMenu.hasChart"
				:has-note="contextMenu.hasNote"
				:color="contextMenu.color"
				:placeholder-context="placeholderContext"
				:symbols="indexes.symbols"
				:templates="displayedTemplates"
				:area-alias="areaAlias"
				@fold="actFromContextMenu(m => toggleSectionCollapse(m.lineId, !m.isFolded))"
				@chart="actFromContextMenu(m => openChart(m.lineId, true))"
				@edit-chart="actFromContextMenu(m => openChart(m.lineId))"
				@variable-block="actFromContextMenu(m => addVariableBlock(m.lineId))"
				@callout="actFromContextMenu(m => addCalloutFromMenu(m.lineId))"
				@edit-callout="actFromContextMenu(m => editCalloutFromMenu(m.lineId))"
				@bar="actFromContextMenu(m => openBar(m.lineId, 'menu'))"
				@edit-bar="actFromContextMenu(m => openBar(m.lineId))"
				@table="actFromContextMenu(m => addTableFromMenu(m.lineId))"
				@edit-table="actFromContextMenu(m => openTableRowMenu(m.lineId))"
				@table-block="actFromContextMenu(m => insertTableFromMenu(m.lineId, 'block'))"
				@table-header="actFromContextMenu(m => insertTableFromMenu(m.lineId, 'header'))"
				@table-row-insert="actFromContextMenu(m => insertTableFromMenu(m.lineId, 'row'))"
				@table-footer="actFromContextMenu(m => insertTableFromMenu(m.lineId, 'footer'))"
				@table-row="position => actFromContextMenu(m => insertTableLine(m.lineId, position))"
				@tracker="actFromContextMenu(m => openHabitConfig(m.lineId, 'menu'))"
				@edit-tracker="actFromContextMenu(m => openHabitConfig(m.lineId))"
				@timer="actFromContextMenu(m => addTimerFromMenu(m.lineId))"
				@counter="actFromContextMenu(m => addCounterFromMenu(m.lineId))"
				@code="language => actFromContextMenu(m => addCodeFromMenu(m.lineId, language))"
				@field="actFromContextMenu(m => addFieldFromMenu(m.lineId))"
				@rename="actFromContextMenu(m => requestVariableRename(m.lineId))"
				@color="color => actFromContextMenu(m => setLineColor(m.lineId, color))"
				@note="actFromContextMenu(m => openLineNote(m.lineId))"
				@copy="actFromContextMenu(m => m.hasSelection ? contextMenuCopy() : copyNumberedLine(m.lineId))"
				@copy-with-results="actFromContextMenu(m => m.hasSelection ? copySelectionWithResults() : copyNumberedLineWithResults(m.lineId))"
				@cut="actFromContextMenu(m => m.hasSelection ? contextMenuCut() : copyNumberedLine(m.lineId, true))"
				@move="actFromContextMenu(m => emit('move-row', m.lineId))"
				@paste="position => actFromContextMenu(m => m.hasSelection ? contextMenuPaste() : (props.copiedLine ? pasteNumberedLine(m.lineId, position) : contextMenuPaste()))"
				@delete="actFromContextMenu(m => deleteNumberedLine(m.lineId))"
				@paragraph="position => actFromContextMenu(m => insertBesideElement(m.lineId, position))"
				@insert-snippet="({ text, block, selectName, variable }) => actFromContextMenu(m => insertSnippetAtLine(m.lineId, text, block, selectName, variable))"
				@insert-file="actFromContextMenu(m => insertPickedFiles(false, m.lineNumber))"
				@insert-image="actFromContextMenu(m => insertPickedFiles(true, m.lineNumber))"
				@transform-line="({ type, lineNumber, language }) => actFromContextMenu(() => transformLine(lineNumber, type, language))"
				@inline-format="item => actFromContextMenu(m => applyInlineFormatAtCursor(m.lineId, item))"
				@footnote="actFromContextMenu(m => openFootnoteAtLine(m.lineId))"
				@insert-template="template => actFromContextMenu(m => insertTemplateAtLine(m.lineId, template))"
				:area-actions="areaActionsState"
				@area-action="payload => actFromContextMenu(() => emit('area-action', payload))"
				@close="closeContextMenu"
			/>
			<div v-if="!readonly && !fillMode && tableSize" :id="`${editorId}-tablesize`" class="cocalculator-command-menu cocalculator-table-size" :style="menuPlacementStyle(tableSize)" role="listbox" :aria-label="t('cocalculator', 'Number of columns')">
				<div class="command-caption">{{ t('cocalculator', 'Columns') }} <span>{{ t('cocalculator', 'Use ↑ ↓ to select, Enter to insert, Esc to close') }}</span></div>
				<div v-for="(count, index) in tableSizeCounts" :id="`${editorId}-tablesize-${index}`" :key="count" class="command-item" :class="{ selected: tableSizeSelected === index }" role="option" :aria-selected="tableSizeSelected === index" @mouseenter="tableSizeSelected = index" @mousedown.prevent="chooseTableSize(count)">
					<strong>{{ t('cocalculator', '{count} columns', { count }, { escape: false, sanitize: false }) }}</strong><span>{{ t('cocalculator', 'Header, one row and a total') }}</span>
				</div>
			</div>
			<LineNumberMenu
				v-if="!readonly && !fillMode && !noteDialog && !inlineDialog && !newCounterDialog && !barDialog && !chartDialog && !habitDialog && !footnoteDialog && menu && menu.lineId"
				:id="`${editorId}-commands`"
				ref="slashMenuRef"
				standalone
				:insert-menu="menu.insertMenu"
				:insertion-target="menu.insertionTarget"
				:external-query="menu.query"
				:menu-style="menuPlacementStyle(menu)"
				:number="menu.lineNumber"
				:can-delete="menu.canDelete"
				:can-paste="Boolean(copiedLine)"
				:can-move="menu.canMove"
				:can-note="menu.canNote"
				:can-fold="menu.canFold"
				:is-folded="menu.isFolded"
				:can-rename="menu.canRename"
				:has-bar="menu.hasBar"
				:table-role="menu.tableRole"
				:has-tracker="menu.hasTracker"
				:has-callout="menu.hasCallout"
				:has-chart="menu.hasChart"
				:has-note="menu.hasNote"
				:color="menu.color"
				:placeholder-context="placeholderContext"
				:symbols="indexes.symbols"
				:templates="displayedTemplates"
				:area-alias="areaAlias"
				@fold="actFromSlashMenu(m => toggleSectionCollapse(m.lineId, !m.isFolded))"
				@chart="actFromSlashMenu(m => openChart(m.lineId, true))"
				@edit-chart="actFromSlashMenu(m => openChart(m.lineId))"
				@variable-block="actFromSlashMenu(m => addVariableBlock(m.lineId))"
				@callout="actFromSlashMenu(m => addCalloutFromMenu(m.lineId))"
				@edit-callout="actFromSlashMenu(m => editCalloutFromMenu(m.lineId))"
				@bar="actFromSlashMenu(m => openBar(m.lineId, 'menu'))"
				@edit-bar="actFromSlashMenu(m => openBar(m.lineId))"
				@table="actFromSlashMenu(m => addTableFromMenu(m.lineId))"
				@edit-table="actFromSlashMenu(m => openTableRowMenu(m.lineId))"
				@table-block="actFromSlashMenu(m => insertTableFromMenu(m.lineId, 'block'))"
				@table-header="actFromSlashMenu(m => insertTableFromMenu(m.lineId, 'header'))"
				@table-row-insert="actFromSlashMenu(m => insertTableFromMenu(m.lineId, 'row'))"
				@table-footer="actFromSlashMenu(m => insertTableFromMenu(m.lineId, 'footer'))"
				@table-row="position => actFromSlashMenu(m => insertTableLine(m.lineId, position))"
				@tracker="actFromSlashMenu(m => openHabitConfig(m.lineId, 'menu'))"
				@edit-tracker="actFromSlashMenu(m => openHabitConfig(m.lineId))"
				@timer="actFromSlashMenu(m => addTimerFromMenu(m.lineId))"
				@counter="actFromSlashMenu(m => addCounterFromMenu(m.lineId))"
				@code="language => actFromSlashMenu(m => addCodeFromMenu(m.lineId, language))"
				@field="actFromSlashMenu(m => addFieldFromMenu(m.lineId))"
				@rename="actFromSlashMenu(m => requestVariableRename(m.lineId))"
				@color="color => actFromSlashMenu(m => setLineColor(m.lineId, color))"
				@note="actFromSlashMenu(m => openLineNote(m.lineId))"
				@copy="actFromSlashMenu(m => copyNumberedLine(m.lineId))"
				@copy-with-results="actFromSlashMenu(m => copyNumberedLineWithResults(m.lineId))"
				@cut="actFromSlashMenu(m => copyNumberedLine(m.lineId, true))"
				@move="actFromSlashMenu(m => emit('move-row', m.lineId))"
				@paste="position => actFromSlashMenu(m => pasteNumberedLine(m.lineId, position))"
				@delete="actFromSlashMenu(m => deleteNumberedLine(m.lineId))"
				@paragraph="position => actFromSlashMenu(m => insertBesideElement(m.lineId, position))"
				@insert-snippet="({ text, block, selectName, variable }) => actFromSlashMenu(m => insertSnippetAtLine(m.lineId, text, block, selectName, variable))"
				@insert-file="actFromSlashMenu(m => insertPickedFiles(false, m.lineNumber))"
				@insert-image="actFromSlashMenu(m => insertPickedFiles(true, m.lineNumber))"
				@transform-line="({ type, lineNumber, language }) => actFromSlashMenu(() => transformLine(lineNumber, type, language))"
				@inline-format="item => actFromSlashMenu(m => applyInlineFormatAtCursor(m.lineId, item))"
				@footnote="actFromSlashMenu(m => openFootnoteAtLine(m.lineId))"
				@insert-template="template => actFromSlashMenu(m => insertTemplateAtLine(m.lineId, template))"
				:area-actions="areaActionsState"
				@area-action="payload => actFromSlashMenu(() => emit('area-action', payload), { removeFinalSeparator: true })"
				@clear-query="clearSlashQuery"
				@close="dismiss"
			/>
			<div v-if="!readonly && !fillMode && completion?.options.length" :id="`${editorId}-variables`" class="cocalculator-command-menu cocalculator-variable-menu" :style="menuPlacementStyle(completion)" role="listbox" :aria-label="completion.kind === 'reference' ? t('cocalculator', 'Row references') : completion.kind === 'placeholder' ? t('cocalculator', 'Placeholders') : t('cocalculator', 'Variables')">
				<div class="command-caption">{{ completion.kind === 'reference' ? t('cocalculator', 'Row references') : completion.kind === 'placeholder' ? t('cocalculator', 'Placeholders') : t('cocalculator', 'Variables') }} <span>{{ t('cocalculator', 'Use ↑ ↓ to select, Enter or Tab to insert, Esc to close') }}</span></div>
				<div v-for="(option, index) in completion.options" :id="`${editorId}-variable-${index}`" :key="`${option.label}-${index}`" class="command-item variable-option" :class="{ selected: completionSelected === index }" role="option" :aria-selected="completionSelected === index" @mousedown.prevent="chooseCompletion(option)" @touchend.prevent="chooseCompletion(option)">
					<span class="variable-summary">
						<strong>{{ option.label }}</strong>
						<span v-if="completion.kind === 'placeholder'" class="variable-location">: {{ option.description }}</span>
						<span v-else-if="completion.kind === 'reference'" class="variable-location">: {{ option.source }}</span>
						<span v-else class="variable-location">: {{ t('cocalculator', 'Row {line} (area {alias})', { line: option.line, alias: option.alias }) }}</span>
					</span>
					<span class="variable-value">{{ option.value }}</span>
				</div>
			</div>
			<div v-if="mobileResultSheet" class="cocalculator-result-sheet-backdrop" @click.self="closeMobileResultSheet({ restoreFocus: true })" @keydown.esc.stop.prevent="closeMobileResultSheet({ restoreFocus: true })">
				<div class="cocalculator-result-sheet" role="dialog" aria-modal="true" :aria-label="mobileResultSheet.isError ? t('cocalculator', 'Error (row {row})', { row: mobileResultSheet.lineNumber }) : t('cocalculator', 'Result (row {row})', { row: mobileResultSheet.lineNumber })">
					<div class="cocalculator-result-sheet-header">
						<h2 class="cocalculator-result-sheet-title">{{ mobileResultSheet.isError ? t('cocalculator', 'Error (row {row})', { row: mobileResultSheet.lineNumber }) : t('cocalculator', 'Result (row {row})', { row: mobileResultSheet.lineNumber }) }}</h2>
						<NcButton ref="mobileResultSheetClose" variant="tertiary-no-background" class="cocalculator-result-sheet-close" :aria-label="t('cocalculator', 'Close')" :title="t('cocalculator', 'Close')" @click="closeMobileResultSheet({ restoreFocus: true })">
							<template #icon><CloseIcon :size="20" /></template>
						</NcButton>
					</div>
					<output class="cocalculator-result-sheet-value" :class="{ 'is-error': mobileResultSheet.isError }">{{ mobileResultSheet.result }}</output>
					<div v-if="mobileResultSheet.exact" class="cocalculator-result-sheet-exact">{{ mobileResultSheet.exact }}</div>
					<div v-if="!mobileResultSheet.isError" class="cocalculator-result-sheet-actions">
						<NcButton variant="primary" alignment="start" @click="copyFromMobileResultSheet(false)">
							<template #icon><ContentCopyIcon :size="20" /></template>
							{{ t('cocalculator', 'Copy') }}
						</NcButton>
						<NcButton v-if="!mobileResultSheet.readonly && mobileResultSheet.id" variant="secondary" alignment="start" @click="insertReferenceFromMobileResultSheet()">
							<template #icon><ArrowTopRightIcon :size="20" /></template>
							{{ t('cocalculator', 'Insert as live reference') }}
						</NcButton>
						<NcButton v-if="!mobileResultSheet.readonly" variant="tertiary" alignment="start" @click="copyFromMobileResultSheet(true)">
							<template #icon><KeyboardReturnIcon :size="20" /></template>
							{{ t('cocalculator', 'Insert value on next row') }}
						</NcButton>
					</div>
				</div>
			</div>
		</Teleport>
	</div>
</template>
