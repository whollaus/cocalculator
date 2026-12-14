<script setup>
import { reconcileSheetListing, hydrateSheetAppearances } from './services/navigation-loading.js'
import { overviewState, sheetRoute, sheetUrl } from './services/sheet-location.js'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActionSeparator from '@nextcloud/vue/components/NcActionSeparator'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcAppContent from '@nextcloud/vue/components/NcAppContent'
import NcButton from '@nextcloud/vue/components/NcButton'
import { keyboardReducesViewport } from './services/menu-placement.js'
import CalculationSurface from './CalculationSurface.vue'
import SheetNavigationSidebar from './SheetNavigationSidebar.vue'
import SheetStatusBanners from './SheetStatusBanners.vue'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcContent from '@nextcloud/vue/components/NcContent'
import SettingsFormField from './SettingsFormField.vue'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { useIsMobile } from '@nextcloud/vue/composables/useIsMobile'
import { getCanonicalLocale, getLanguage, translate as t, translatePlural as n } from '@nextcloud/l10n'
import { emit } from '@nextcloud/event-bus'
import { generateUrl } from '@nextcloud/router'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import VariableIcon from 'vue-material-design-icons/Variable.vue'
import CopyWithResultsIcon from './CopyWithResultsIcon.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import EraserIcon from 'vue-material-design-icons/Eraser.vue'
import LockOutlineIcon from 'vue-material-design-icons/LockOutline.vue'
import LockOpenOutlineIcon from 'vue-material-design-icons/LockOpenOutline.vue'
import NoteTextOutlineIcon from 'vue-material-design-icons/NoteTextOutline.vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import PencilOutlineIcon from 'vue-material-design-icons/PencilOutline.vue'
import PaletteOutlineIcon from 'vue-material-design-icons/PaletteOutline.vue'
import StarIcon from 'vue-material-design-icons/Star.vue'
import StarOutlineIcon from 'vue-material-design-icons/StarOutline.vue'
import TagMultipleOutlineIcon from 'vue-material-design-icons/TagMultipleOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import FolderMoveOutlineIcon from 'vue-material-design-icons/FolderMoveOutline.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import WindowMinimizeIcon from 'vue-material-design-icons/WindowMinimize.vue'
import WindowRestoreIcon from 'vue-material-design-icons/WindowRestore.vue'
import ShareVariantOutlineIcon from 'vue-material-design-icons/ShareVariantOutline.vue'
import ShieldLockOutlineIcon from 'vue-material-design-icons/ShieldLockOutline.vue'
import SigmaIcon from 'vue-material-design-icons/Sigma.vue'
import ViewDashboardOutlineIcon from 'vue-material-design-icons/ViewDashboardOutline.vue'
import TabIcon from 'vue-material-design-icons/Tab.vue'
import ViewColumnOutlineIcon from 'vue-material-design-icons/ViewColumnOutline.vue'
import ViewAgendaOutlineIcon from 'vue-material-design-icons/ViewAgendaOutline.vue'
import ViewGridOutlineIcon from 'vue-material-design-icons/ViewGridOutline.vue'
import TuneVariantIcon from 'vue-material-design-icons/TuneVariant.vue'
import ArrowLeftIcon from 'vue-material-design-icons/ArrowLeft.vue'
import InformationOutlineIcon from 'vue-material-design-icons/InformationOutline.vue'
import FolderEyeOutlineIcon from 'vue-material-design-icons/FolderEyeOutline.vue'
import AlarmIcon from 'vue-material-design-icons/Alarm.vue'
import AlarmOffIcon from 'vue-material-design-icons/AlarmOff.vue'
import DownloadIcon from 'vue-material-design-icons/Download.vue'
import { lineNumberDigits, lineNumberColumnWidth } from './services/editor-text.js'
import SheetIcon from './SheetIcon.vue'
import NoteTrigger from './NoteTrigger.vue'
import { updatedNote } from './services/annotations.js'
import { SHEET_ICONS, isSheetIcon, sheetIcon } from './services/sheet-icons.js'
import { choiceInDirection } from './services/choice-navigation.js'
import { effectiveAreaColor, isSurfaceColor, navigationToggleDarkSurface, surfaceColorClass } from './services/surface-colors.js'
import { MENU_SURFACE_COLORS } from './services/palette-labels.js'
import { calculate, createLineParseCache, formatValue, isSummableValue } from './engine.js'
import { prepareAreaMenu } from './services/area-menu-keyboard.js'
import { useSheetCalculation } from './services/sheet-calculation.js'
import { hasRelativeTemporalText } from './services/calendar-calculations.js'
import { hasHabitText } from './services/habit-rows.js'
import { cloneDocument, createDocument, hasContent, MAX_CONTAINERS, remapDocumentLineIds, setContainerText, sheetTitle, snapshotDocument } from './document.js'
import { createLineIds, collectReferenceTargets, createReferenceIndex, indexReferenceUses, referenceToken, parseReferenceId } from './services/line-references.js'
import { appendLayoutArea, captureStructure, fluidLayout, layoutFitsWidth, layoutGrid, placeLayoutArea, presetLayout, remapLayoutAreas, removeLayoutArea, structureFingerprint, collapsedGridRows } from './services/area-layout.js'
import { contentsFingerprint, createMoveHistory, planRowMove, planRowCut, planRowCutPaste } from './services/row-moves.js'
import { matchesRowCut } from './services/row-cut-clipboard.js'
import { calculationRows } from './services/variable-blocks.js'
import { planVariableRename } from './services/variable-renames.js'
import { planReferenceDeletion } from './services/reference-deletion.js'
import { clearedFormContents, formFieldState } from './services/form-contents.js'
import { createFolder, getFolder, getSettings, getSheetMetadata, listFolders, listSheets, loadSheetAppearances, saveSettings, setSheetPinned, currencyCacheStatus, loadCurrencyCache, getFileReminder, setFileReminder, clearFileReminder } from './services/api.js'
import { copyCurrencyRates, rateFromCache, validCurrencyRate } from './services/currency-rates.js'
import { deleteDocument, isConflict, listFolderReminders, loadSidebarNode, moveEntry, readDocument, readRawDocument, renameDocument, verifyDocument, writeExisting, writeNew } from './services/files.js'
import { createReminderIndex } from './services/reminder-index.js'
import { filesDetailsUrl, filesFolderUrl, isFilesSidebarAvailable, mountFilesSidebarIn, openFilesSidebarNode, subscribeFilesSidebarEvents } from './services/files-sidebar.js'
import { formatReminderDateTime, isFilesRemindersEnabled } from './services/reminders.js'
import { localizedReminderPresets } from './services/reminder-labels.js'
import { APP_FOLDER, canTargetFolder, folderAncestors, folderForSheet, folderLabel, inAppFolder, isValidStorageFolder, navigationSectionsKey, normalizeStorageFolder, parentPath, readCollapsedNavigationSections, toggleCollapsedNavigationSection, writeCollapsedNavigationSections } from './services/folders.js'
import { createDraftSessionId, decodeDraft, listDrafts, prepareEncryptedDraft, pruneConfirmedDrafts, protectMatchingDrafts, recoveryRequiresManualCopy, removeStoredDraft, removeStoredDraftIfUnchanged, storeDraft } from './services/drafts.js'
import { createEncryptionContext, decryptDraftPath, isLocallyProtected, protectionKey, serializeStoredDocument, unlockDocument } from './services/encryption.js'
import { createDraftWriter } from './services/draft-writer.js'
import { copyText, flashResult } from './services/clipboard.js'
import { formatAreaWithResults, formatSheetWithResults, resolveTokens } from './services/text-export.js'
import { showError, showInfo, showSuccess } from './services/notifications.js'
import { createSaveCoordinator } from './services/persistence.js'
import { createPreferenceSaver, defaults, fromApi } from './services/preferences.js'
import { mergeSheetMetadata, normalizePinnedFileIds, syncSheetMetadataInList } from './services/sheet-list.js'
import { loadSheet } from './services/sheet-loader.js'
import { createRevisionChannel } from './services/revision-channel.js'
import { mergeSheetRevisions } from './services/merge-revisions.js'
import { compareSheetRevision, readSheetRevision, writeCheckedRevision } from './services/revisions.js'
import { applyHeaderVisibility, applyTheme } from './services/theme.js'
import { readTemplateLibrary, writeTemplateLibrary } from './services/template-library.js'
import { sheetTags } from './services/tags.js'
import { useDialogEscape } from './services/modal-escape.js'

const NcDialog = defineAsyncComponent(() => import('@nextcloud/vue/components/NcDialog'))
const SurfaceColorPopover = defineAsyncComponent(() => import('./SurfaceColorPopover.vue'))
const EncryptionDialog = defineAsyncComponent(() => import('./EncryptionDialog.vue'))
const NoteDialog = defineAsyncComponent(() => import('./NoteDialog.vue'))
const FolderDialog = defineAsyncComponent(() => import('./FolderDialog.vue'))
const CalcEditor = defineAsyncComponent(() => import('./CalcEditor.vue'))
const SheetOverview = defineAsyncComponent(() => import('./SheetOverview.vue'))
const SettingsPanel = defineAsyncComponent(() => import('./SettingsPanel.vue'))
const CurrencyDialog = defineAsyncComponent(() => import('./CurrencyDialog.vue'))
const VariableInspectorDialog = defineAsyncComponent(() => import('./VariableInspectorDialog.vue'))
const SheetTagsDialog = defineAsyncComponent(() => import('./SheetTagsDialog.vue'))
const SheetReminderDialog = defineAsyncComponent(() => import('./SheetReminderDialog.vue'))

const activeStorageFolder = ref(APP_FOLDER)
const appFolder = computed(() => normalizeStorageFolder(activeStorageFolder.value))

const templates = ref([]), templateEtag = ref(null)
const templatesLoaded = ref(false), templatesLoading = ref(false), templatesSaving = ref(false)
const templatesError = ref(''), templatesConflict = ref(false)
let templateLoadGeneration = 0
async function loadTemplates() {
	if (templatesSaving.value) return
	const generation = ++templateLoadGeneration
	const targetFolder = appFolder.value
	templatesLoading.value = true
	try {
		const library = await readTemplateLibrary(targetFolder)
		if (generation !== templateLoadGeneration || targetFolder !== appFolder.value) return
		templates.value = library.templates
		templateEtag.value = library.etag
		templatesLoaded.value = true
		templatesError.value = ''
		templatesConflict.value = false
	} catch (error) {
		if (generation !== templateLoadGeneration || targetFolder !== appFolder.value) return
		templatesError.value = t('cocalculator', 'Could not load templates: {error}', { error: error.message })
	}
	finally {
		if (generation === templateLoadGeneration) templatesLoading.value = false
	}
}
async function saveTemplates(nextTemplates, { successMessage = t('cocalculator', 'Template saved.') } = {}) {
	if (!templatesLoaded.value || templatesSaving.value || templatesLoading.value || templatesConflict.value) {
		return { ok: false, error: templatesError.value || t('cocalculator', 'Templates are currently unavailable.') }
	}
	templatesSaving.value = true
	try {
		const library = await writeTemplateLibrary(nextTemplates, templateEtag.value, null, appFolder.value)
		templates.value = library.templates
		templateEtag.value = library.etag
		templatesError.value = ''
		showSuccess(successMessage)
		return { ok: true }
	} catch (error) {
		templatesConflict.value = isConflict(error)
		templatesError.value = templatesConflict.value
			? t('cocalculator', 'The templates changed elsewhere. Your edits are still here. Copy them if needed before loading the server version.')
			: t('cocalculator', 'Could not save templates: {error}', { error: error.message })
		return { ok: false, error: templatesError.value, conflict: templatesConflict.value }
	} finally { templatesSaving.value = false }
}

// Keys belong to the currently open sheet only, outside reactive document data.
const encryptionContext = shallowRef(null)
const lockedEnvelope = shallowRef(null)
const encryptionMode = ref('')
const encryptionError = ref('')
const encryptionBusy = ref(false)
const protectionChanged = ref(false)
const encryptedDraftRequest = shallowRef(null)
const draftWriter = createDraftWriter()
let securityGeneration = 0

const sheets = ref([])
const panel = ref('')
// Skip the empty editor on overview startup. Once opened, keep it mounted
// across panel changes to retain selections, scroll position and undo history.
const sheetViewStarted = ref(false)
const sidebarQuery = ref('')
const overview = shallowRef(overviewState())
const navigationSheetsById = computed(() => new Map(sheets.value.map(sheet => [sheet.fileId, sheet])))
const folders = ref([])
const rootFolder = ref(null)
const selectedFolderId = ref('')
const creationFolderId = ref('')
const openedFolders = ref([])
const collapsedNavigationSections = ref({})
const tagDialogSheet = ref(null)
let tagDialogReturnElement = null
const filesRemindersEnabled = ref(isFilesRemindersEnabled())
const reminderIndex = shallowRef(null)
const reminderDialogSheet = ref(null)
let reminderDialogReturnElement = null
const folderRequest = ref(null)
const folderBusy = ref(false)
const folderError = ref('')
const current = ref(createDocument())
const meta = ref(null)
const preferences = ref(defaults())
const currentUserDisplayName = computed(() => (typeof window !== 'undefined' ? (window.OC?.getCurrentUser?.()?.displayName || window.OC?.getCurrentUser?.()?.uid || window.oc_currentUser) : '') || preferences.value.accountId || '')
const pinnedFileIds = ref([])
const pinningFileId = ref('')
const failedDirectId = ref(null)
const ready = ref(false)
const loading = ref(false)
const settingsSaving = ref(false)
const settingsSaveError = ref('')
const saving = ref(false)
const dirty = ref(false)
const problem = ref('')
const conflict = ref(false)
const remoteUpdate = ref(null)
const recoverableDrafts = ref([])
const recoveryDialog = ref(false)
const discardCandidate = shallowRef(null)
const discardCancel = ref(null)
const recoveringDraft = ref(false)
const informationPanel = ref(null)
const editingTitle = ref(false)
const titleInput = ref(null)
let suppressTitleFocusOut = false
let titleRefocusTimer = null
const titleEditor = ref(null)
const titleDraft = ref('')
const titleOriginal = ref('')
const titleFolderId = ref('')
const titleSaving = ref(false)
const sheetSettingsMenuOpen = ref(false)
const areaColorMenuOpen = ref(false)
const sheetColorMenuOpen = ref(false)
const areaArrangementMenuOpen = ref(false)
const sheetReminderMenuOpen = ref(false)
const headerReminderPresets = ref([])
const headerExistingReminder = ref('')
let headerReminderToken = 0
function resetAreaActionsMenu(id) {
	prepareAreaMenu(id)
	headerReminderToken++
	sheetSettingsMenuOpen.value = false
	areaColorMenuOpen.value = false
	sheetColorMenuOpen.value = false
	areaArrangementMenuOpen.value = false
	sheetReminderMenuOpen.value = false
	headerExistingReminder.value = ''
}
const sheetIconDialog = ref(false)
const sheetIconReturnFocus = shallowRef(null)
const encryptionReturnFocus = shallowRef(null)
const containerActionReturnFocus = shallowRef(null)
const surfaceColorTarget = ref(null)
const areaNote = ref(null)
let areaNoteReturnElement = null
const areaNoteContainer = computed(() => areaNote.value?.sheetId === current.value.id
	? current.value.containers.find(container => container.id === areaNote.value.containerId) : null)
const selectedSurfaceColor = computed(() => surfaceColorTarget.value?.containerId
	? current.value.containers.find(area => area.id === surfaceColorTarget.value.containerId)?.color ?? null
	: current.value.color ?? null)
const editingAreaTitleId = ref(null)
const areaTitleInput = ref(null)
const areaTitleEditor = ref(null)
const areaTitleDraft = ref('')
const activeContainer = ref(current.value.containers[0].id)
const editors = new Map()
const containerGridElement = ref(null)
const gridWidth = ref(0)
const gridGap = ref(32)
let gridObserver = null
const deleteDialog = ref(false)
const sheetToDelete = ref(null)
const deleteDialogMessage = computed(() => {
	const title = sheetToDelete.value?.title
	return title ? t('cocalculator', '“{title}” will move to the Nextcloud trash.', { title }) : t('cocalculator', 'This sheet will move to the Nextcloud trash.')
})
const containerAction = ref(null)
const lineDeletion = ref(null)
let lineDeletionAction, renameSubmitted
const copiedLine = shallowRef(null)
const clipboardSheetId = computed(() => `${meta.value?.fileId || 'draft'}:${current.value.id}`)
let rowCut = null
const rowMove = ref(null)
const variableRename = ref(null)
const variableName = ref('')
const moveTargetId = ref('')
const moveBeforeLine = ref('1')
const moveHistoryRevision = ref(0)
const moveHistory = createMoveHistory(10, structureFingerprint)
const moveFeedback = shallowRef(null)
const moveFeedbackElement = ref(null)
let moveFeedbackTimer = null
const areaArrangement = ref(null)
const arrangementMode = ref('place')
const arrangementTargetId = ref('')
const arrangementPosition = ref('right')
const arrangementSize = ref('equal')
const containerActionCancel = ref(null)
const containerActionConfirm = ref(null)
let draftTimer = null
let saveTimer = null
let manualSaveGeneration = 0
let changeNumber = 0
let changePoll = null
let pollInFlight = false
let containerActionFocusTimer = null
let currentDraftKey = null
const pendingDraftRemovals = new Set()
let revisionChannel, broadcastRetry, pendingBroadcast
let broadcastInFlight = false
let baseDocument = null
let sessionDisposed = false
const sessionId = createDraftSessionId()
let restoredDraft = null
let recoveryTarget = null

const calculationNow = ref(new Date())
let calculationClockTimer = null
const hasRunningTimer = computed(() => current.value.containers.some(area => Object.values(area.timers || {}).some(timer => timer?.startedAt)))
function refreshCalculationClock() {
	clearTimeout(calculationClockTimer)
	calculationNow.value = new Date()
	calculationClockTimer = window.setTimeout(refreshCalculationClock, hasRunningTimer.value ? 1000 : 60000 - Date.now() % 60000 + 20)
}
// A local edit invalidates only that area's text checks.
const areaTextInfo = computed(() => current.value.containers.map(area => ({
	id: area.id,
	timeSensitive: computed(() => hasRelativeTemporalText(area.text) || hasHabitText(area.text)),
	numberDigits: computed(() => lineNumberDigits(area.text)),
})))
const usesCalculationClock = computed(() => areaTextInfo.value.some(area => area.timeSensitive.value))
watch(hasRunningTimer, () => refreshCalculationClock())
const transientCurrencyRates = ref({}), currencyErrors = ref({}), currencyCacheInfo = ref(null)
const currencyReloading = ref(false), currencyReloadMessage = ref(''), currencyDialog = ref(null)
const examplesAdding = ref(false), examplesAddMessage = ref('')
let currencyTimer, currencyGeneration = 0
const effectiveCurrencyRates = computed(() => {
	const rates = { ...current.value.currencyRates }
	for (const [id, pairs] of Object.entries(transientCurrencyRates.value)) rates[id] = { ...rates[id], ...pairs }
	return rates
})
const parseCache = createLineParseCache(8000)
const emptySheetTitle = t('cocalculator', 'New sheet')
const calculationTitle = computed(() => sheetTitle(current.value, emptySheetTitle))
const calculated = useSheetCalculation(current, () => ({
	parseCache, deferPresentation: true, sheetTitle: calculationTitle.value, chartColors: current.value.chartColors,
	...(usesCalculationClock.value || hasRunningTimer.value ? { now: calculationNow.value } : {}), currencyRates: effectiveCurrencyRates.value, currencyErrors: currencyErrors.value,
}))
// A chart keeps its assignment object unless a new source needs a color.
// The synchronous edit path and its Vue watcher can see the same result.
let lastColorCalculation, lastColorRegistry
function rememberChartColors() {
	const areas = calculated.value
	const previous = current.value.chartColors
	if (areas === lastColorCalculation && previous === lastColorRegistry) return
	lastColorCalculation = areas
	lastColorRegistry = previous
	const updates = []
	for (const area of areas) for (const row of area.chartRows || []) {
		const assignments = row.chart.colorAssignments
		if (assignments !== previous?.[row.id] && Object.keys(assignments).length) updates.push([row.id, assignments])
	}
	if (updates.length) current.value.chartColors = Object.fromEntries([...Object.entries(previous || {}), ...updates])
}
watch(calculated, rememberChartColors, { immediate: true })
function saveChartColors({ id, colors }) {
	current.value.chartColors = { ...current.value.chartColors, [id]: colors }
	changed()
}
const pendingCurrencyRates = computed(() => calculated.value.flatMap(area => (area.currencyRows || []).flatMap(row => row.currencyConversions
	.filter(conversion => !conversion.rate && !currencyErrors.value[conversion.pair]).map(conversion => ({ ...conversion, id: row.id })))).filter(request => request.id))
watch(() => JSON.stringify(pendingCurrencyRates.value.map(({ id, pair }) => [id, pair])), () => {
	clearTimeout(currencyTimer)
	if (pendingCurrencyRates.value.length) currencyTimer = setTimeout(resolveCurrencyRates, 450)
})
watch([current, () => current.value.id], () => {
	rowCut = null
	currencyGeneration++; clearTimeout(currencyTimer)
	transientCurrencyRates.value = {}; currencyErrors.value = {}; currencyDialog.value = null
	nextTick(() => { if (pendingCurrencyRates.value.length) currencyTimer = setTimeout(resolveCurrencyRates, 450) })
})
watch([ready, loading, lockedEnvelope, encryptionBusy], () => { if (ready.value && !loading.value && !lockedEnvelope.value && !encryptionBusy.value && pendingCurrencyRates.value.length) { clearTimeout(currencyTimer); currencyTimer = setTimeout(resolveCurrencyRates, 450) } })
async function resolveCurrencyRates() {
	if (!ready.value || loading.value || lockedEnvelope.value || encryptionBusy.value || protectionChanged.value) return
	const document = current.value, generation = currencyGeneration, requests = [...pendingCurrencyRates.value]
	if (!requests.length) return
	try {
		const cache = await loadCurrencyCache()
		if (document !== current.value || generation !== currencyGeneration || !ready.value || loading.value || lockedEnvelope.value || encryptionBusy.value || protectionChanged.value) return
		currencyCacheInfo.value = cache
		let changedRate = false
		for (const request of requests) {
			if (!calculated.value.some(area => area.rows.some(row => row.id === request.id && row.currencyConversions?.some(item => item.pair === request.pair && !item.rate)))) continue
			try {
				const rate = rateFromCache(cache, request.base, request.quote)
				const target = readonly.value || conflict.value ? transientCurrencyRates.value : (document.currencyRates ||= {})
				target[request.id] = { ...target[request.id], [request.pair]: rate }
				changedRate ||= target !== transientCurrencyRates.value
			} catch (error) { currencyErrors.value[request.pair] = error.message }
		}
		if (changedRate) changed()
	} catch (error) {
		if (document !== current.value || generation !== currencyGeneration || !ready.value || loading.value || lockedEnvelope.value || encryptionBusy.value || protectionChanged.value) return
		for (const request of requests) currencyErrors.value[request.pair] = error.response?.data?.error || t('cocalculator', 'Could not load the exchange rate. Enter a rate manually.')
	}
}
const currencyFetchedAt = computed(() => currencyCacheInfo.value?.fetchedAt ? new Date(currencyCacheInfo.value.fetchedAt).toLocaleString(getCanonicalLocale()) : t('cocalculator', 'Never retrieved'))
async function refreshCurrencyCache() {
	if (currencyReloading.value) return
	currencyReloading.value = true; currencyReloadMessage.value = ''
	try {
		const cache = await loadCurrencyCache(true)
		currencyCacheInfo.value = cache
		currencyReloadMessage.value = cache.stale ? cache.warning : t('cocalculator', 'Exchange rates reloaded. Sheets keep their saved rates.')
		currencyErrors.value = {}
	} catch (error) { currencyReloadMessage.value = error.response?.data?.error || t('cocalculator', 'Could not reload exchange rates.') }
	finally { currencyReloading.value = false }
}
function openCurrencyRate({ id, pair }) {
	const row = calculated.value.flatMap(area => area.rows).find(row => row.id === id)
	const conversion = row?.currencyConversions?.find(item => item.pair === pair)
	if (!conversion) return
	currencyDialog.value = { sheetId: current.value.id, id, pair, conversion, number: row.index + 1 }
}
function currencyDialogIsCurrent(request) {
	return request?.sheetId === current.value.id && calculated.value.some(area => area.rows.some(row => row.id === request.id && row.currencyConversions?.some(item => item.pair === request.pair)))
}
const currentCurrencyConversion = computed(() => currencyDialog.value?.sheetId === current.value.id
	? calculated.value.flatMap(area => area.rows).find(row => row.id === currencyDialog.value.id)?.currencyConversions?.find(item => item.pair === currencyDialog.value.pair) : null)
async function reloadDialogRate() {
	const request = currencyDialog.value
	const cache = await loadCurrencyCache(true)
	if (!currencyDialogIsCurrent(request)) throw new Error(t('cocalculator', 'The conversion has changed.'))
	currencyCacheInfo.value = cache
	return rateFromCache(cache, request.conversion.base, request.conversion.quote)
}
function saveCurrencyRate(rate) {
	const request = currencyDialog.value
	if (templateReadonly.value || conflict.value || !currencyDialogIsCurrent(request) || !validCurrencyRate(rate, request.pair)) return
	current.value.currencyRates ||= {}
	current.value.currencyRates[request.id] = { ...current.value.currencyRates[request.id], [request.pair]: rate }
	delete currencyErrors.value[request.pair]
	currencyDialog.value = null
	changed()
}
function pasteCurrencyRates({ id, rates }) {
	if (templateReadonly.value || !Object.keys(rates || {}).length || !current.value.containers.some(area => area.lineIds.includes(id))) return
	current.value.currencyRates ||= {}
	current.value.currencyRates[id] = copyCurrencyRates(rates)
	changed()
}
function currencyReturnFocus() { editors.get(activeContainer.value)?.focus(); return false }
function previewRow(containerId, lineId, source, below = false) {
	const containers = current.value.containers.map(container => {
		if (container.id !== containerId) return container
		const lines = container.text.split('\n'), ids = [...container.lineIds]
		const index = ids.indexOf(lineId)
		if (index < 0) { lines.push(source); ids.push('preview-row') }
		else if (below) { lines.splice(index + 1, 0, source); ids.splice(index + 1, 0, 'preview-row') }
		else lines[index] = source
		return { ...container, text: lines.join('\n'), lineIds: ids }
	})
	const area = calculate(containers, current.value.settings, { now: calculationNow.value, currencyRates: effectiveCurrencyRates.value }).find(area => area.id === containerId)
	return area?.rows.find(row => row.id === (below || !area.rows.some(row => row.id === lineId) ? 'preview-row' : lineId)) || null
}
const availableChartSources = computed(() => calculated.value.flatMap(area => area.chartSources || []))
const availableSymbols = computed(() => calculated.value.flatMap(area => area.symbols || []))
const overviewSheetKey = computed(() => meta.value?.fileId || current.value.id)
const variableOverviewFor = ref(null)
let overviewTrigger = null
watch(overviewSheetKey, () => { variableOverviewFor.value = null })

async function openVariableOverview(sheet) {
	const trigger = actionDialogReturnFocus()
	if (sheet?.fileId && sheet.fileId !== meta.value?.fileId && !await openSheet(sheet, { fromNavigation: true })) return
	if (sheet?.fileId && sheet.fileId !== meta.value?.fileId) return
	if (protectionChanged.value) return
	panel.value = ''
	overviewTrigger = trigger
	variableOverviewFor.value = overviewSheetKey.value
	if (lockedEnvelope.value && !encryptionMode.value) openEncryptionDialog('unlock')
}

function jumpFromOverview(id) {
	overviewTrigger = null
	variableOverviewFor.value = null
	nextTick(() => jumpToReference(id, { highlight: true }))
}

function overviewGroup(area, index, rows) {
	const title = areaTabLabel(current.value.containers[index], index) || area.alias
	return { id: area.id, title, alias: area.alias, rows }
}

const overviewVariables = computed(() => calculated.value.flatMap((area, index) => {
	const rows = calculationRows(area.rows).flatMap(row => {
		const fields = row.inputs || []
		const entries = []
		if (row.name) {
			const name = multiple.value ? `${area.alias}.${row.name}` : row.name
			entries.push({
				key: row.id, rowId: row.id, copyValue: name,
				name,
				value: row.error || (row.value ? formatValue(row.value, current.value.settings) : '—'),
				formula: row.kind === 'habit' ? t('cocalculator', 'Tracker') : resolveTokens(row.expression ?? row.source, fields, referenceTargetMap.value),
				line: row.index + 1,
			})
		}
		for (const [index, field] of fields.entries()) {
			const label = field.title.trim() || t('cocalculator', 'Input field {number}', { number: index + 1 })
			const canCopy = row.namedInputIds?.has(field.id) === true
			const name = multiple.value && canCopy ? `${area.alias}.${label}` : label
			entries.push({
				key: `${row.id}:${field.id}`, rowId: row.id, copyValue: canCopy ? name : null,
				name,
				value: field.value.trim() || t('cocalculator', 'Not filled in'),
				formula: t('cocalculator', 'Input field'),
				line: row.index + 1,
			})
		}
		return entries
	})
	return rows.length ? [overviewGroup(area, index, rows)] : []
}))

const overviewResults = computed(() => calculated.value.flatMap((area, index) => {
	const rows = area.rows.filter(row => !row.name && ['calculation', 'subtotal', 'total', 'tag-summary'].includes(row.kind) && row.ast?.type !== 'input')
	if (!rows.length) return []
	const entries = rows.map(row => ({
		rowId: row.id, line: row.index + 1,
		formula: resolveTokens(row.expression, row.inputs, referenceTargetMap.value),
		value: row.error || row.result,
		copyValue: row.value && !row.error ? row.result : null,
	}))
	return [overviewGroup(area, index, entries)]
}))

const referenceTargets = computed(() => collectReferenceTargets(calculated.value, current.value.containers, value => formatValue(value, current.value.settings)))
const referenceAreaIndexes = new WeakMap()
const referenceTargetMap = computed(() => createReferenceIndex(calculated.value, current.value.containers, value => formatValue(value, current.value.settings), referenceAreaIndexes))
const referenceUses = computed(() => {
	const uses = []
	for (const area of calculated.value) {
		for (const row of calculationRows(area.rows)) {
			if (!row.references?.length) continue
			const source = readableReferenceSource(row.source)
			for (const targetId of new Set(row.references.map(reference => reference.id))) {
				uses.push({ targetId, id: row.ownerId ?? row.id, entryId: row.entryId, containerId: area.id, alias: area.alias, line: row.index + 1, source })
			}
		}
	}
	return indexReferenceUses(uses)
})

// Opening a menu or following a reference reads the current index. Background
// editors do not need new props when a different area's indexes change.
const editorIndexes = {
	get chartSources() { return availableChartSources.value },
	get symbols() { return availableSymbols.value },
	get referenceTargets() { return referenceTargets.value },
	get referenceTargetMap() { return referenceTargetMap.value },
	get referenceUses() { return referenceUses.value },
}

function readableReferenceSource(source) {
	return source.replace(/@\{([a-zA-Z0-9_-]{1,80})\}/g, (_token, id) => `[${referenceTargetMap.value.get(id)?.label || t('cocalculator', 'Source missing')}]`)
}
const multiple = computed(() => current.value.containers.length > 1)
const isTabs = computed(() => multiple.value && current.value?.layout?.mode === 'tabs')
const currentActiveContainerId = computed(() => {
	if (current.value.containers.some(c => c.id === activeContainer.value)) {
		return activeContainer.value
	}
	return current.value.containers[0]?.id || ''
})
const areaTabsNav = ref(null)
const tabRefs = new Map()
function setTabRef(id, el) {
	if (el) tabRefs.set(id, el)
	else tabRefs.delete(id)
}
const TAB_MIN_WIDTH = 130
const TAB_GAP = 4
const tabsAvailableWidth = ref(0)
let tabsHeadingObserver = null

function setTabsHeadingRef(element) {
	if (tabsHeadingObserver) {
		tabsHeadingObserver.disconnect()
		tabsHeadingObserver = null
	}
	if (!element) return
	const measure = () => {
		const styles = window.getComputedStyle(element)
		const paddingStart = parseFloat(styles.paddingInlineStart || styles.paddingLeft) || 56
		const paddingEnd = parseFloat(styles.paddingInlineEnd || styles.paddingRight) || 0
		tabsAvailableWidth.value = Math.max(0, Math.floor(element.clientWidth - paddingStart - paddingEnd))
	}
	measure()
	tabsHeadingObserver = new ResizeObserver(entries => {
		for (const entry of entries) {
			if (entry.contentRect?.width) {
				tabsAvailableWidth.value = Math.max(0, Math.floor(entry.contentRect.width))
				return
			}
		}
		measure()
	})
	tabsHeadingObserver.observe(element)
}

watch(isTabs, tabs => {
	if (!tabs && tabsHeadingObserver) {
		tabsHeadingObserver.disconnect()
		tabsHeadingObserver = null
	}
})

const maxVisibleTabs = computed(() => {
	const all = current.value?.containers || []
	const count = all.length
	if (count <= 1 || !tabsAvailableWidth.value) return count

	const addBtnWidth = (!templateReadonly.value && count < MAX_CONTAINERS) ? 38 : 0
	const overflowBtnWidth = 38

	const allFitWidth = count * TAB_MIN_WIDTH + (count - 1) * TAB_GAP + addBtnWidth
	if (tabsAvailableWidth.value >= allFitWidth) {
		return count
	}

	const reserved = addBtnWidth + overflowBtnWidth
	const spaceForTabs = tabsAvailableWidth.value - reserved
	const fitCount = Math.floor((spaceForTabs + TAB_GAP) / (TAB_MIN_WIDTH + TAB_GAP))
	return Math.max(1, Math.min(count - 1, fitCount))
})

const visibleTabs = computed(() => {
	const all = current.value?.containers || []
	const limit = maxVisibleTabs.value
	if (all.length <= limit) return all

	const activeId = currentActiveContainerId.value
	const activeIndex = all.findIndex(c => c.id === activeId)

	if (limit === 1) {
		return [all[activeIndex >= 0 ? activeIndex : 0]]
	}

	if (activeIndex < limit) {
		return all.slice(0, limit)
	}

	const othersCount = limit - 1
	let start = Math.max(1, activeIndex - othersCount + 1)
	let end = start + othersCount
	if (end > all.length) {
		end = all.length
		start = Math.max(1, end - othersCount)
	}
	return [all[0], ...all.slice(start, end)]
})

const overflowTabs = computed(() => {
	const visibleIds = new Set(visibleTabs.value.map(c => c.id))
	return (current.value?.containers || []).filter(c => !visibleIds.has(c.id))
})
function handleTabsWheel(event) {
	if (!event.deltaY && !event.deltaX) return
	const nav = areaTabsNav.value || event.currentTarget
	if (nav && nav.scrollWidth > nav.clientWidth) {
		nav.scrollLeft += (event.deltaY || event.deltaX)
	}
}
function scrollActiveTabIntoView(id = currentActiveContainerId.value) {
	const tabEl = tabRefs.get(id) || areaTitleEditor.value || document.querySelector('#cocalculator-app :is(.area-tab-item.is-active-tab, .area-tab-editor)')
	if (tabEl?.scrollIntoView) {
		tabEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
	}
}
function selectTab(containerId) {
	activeContainer.value = containerId
	nextTick(() => {
		if (editingAreaTitleId.value) return
		editors.get(containerId)?.focus()
		scrollActiveTabIntoView(containerId)
	})
}
function areaTabLabel(areaItem, areaIdx) {
	if (areaIdx === 0) {
		return areaItem.title?.trim() || current.value.title?.trim() || calculationTitle.value
	}
	return areaItem.title?.trim() || ''
}
function areaTabTitle(areaItem, areaIdx) {
	const label = areaTabLabel(areaItem, areaIdx)
	return t('cocalculator', '{label} ({area}) – double-click to rename', { label, area: areaItem.alias }, { escape: false, sanitize: false })
}
const sourceExpandedAreas = ref(new Set())
watch([current, () => current.value.id], () => { sourceExpandedAreas.value = new Set() })
const collapsedAreaIds = computed(() => new Set(
	multiple.value && current.value?.containers
		? current.value.containers.filter(container => container.collapsed === true && !sourceExpandedAreas.value.has(container.id)).map(container => container.id)
		: []
))
const effectiveLayout = computed(() => fluidLayout(current.value.layout, collapsedAreaIds.value))
const areaGrid = computed(() => layoutGrid(effectiveLayout.value))
const layoutFits = computed(() => layoutFitsWidth(areaGrid.value, gridWidth.value, gridGap.value))
const isStacked = computed(() => !layoutFits.value || (multiple.value && areaGrid.value.columns === 1))
watch(containerGridElement, element => {
	gridObserver?.disconnect()
	if (!element) return
	const measure = () => {
		gridWidth.value = element.getBoundingClientRect().width
		const styles = window.getComputedStyle(element)
		gridGap.value = parseFloat(styles.getPropertyValue('--cocalculator-layout-gap')) || 5
	}
	measure()
	gridObserver = new ResizeObserver(measure)
	gridObserver.observe(element)
})
const arrangedAreas = computed(() => areaGrid.value.areas.map(({ id, style }) => {
	const index = current.value.containers.findIndex(area => area.id === id)
	const areaStyle = isTabs.value
		? (id === currentActiveContainerId.value ? { width: '100%', flex: '1 1 auto' } : { display: 'none' })
		: style
	return { container: current.value.containers[index], index, style: areaStyle, calculation: computed(() => calculated.value[index]) }
}))
const hasTopWorkspaceNotice = computed(() => Boolean(
	recoverableDrafts.value.length
	|| remoteUpdate.value
	|| problem.value
	|| readonly.value
	|| (visibleMoveFeedback.value && !readonly.value && (!fillMode.value || visibleMoveFeedback.value.kind === 'form')),
))
const navigationToggleOnDarkSurface = computed(() => {
	const topLeftArea = isTabs.value
		? current.value.containers.find(area => area.id === currentActiveContainerId.value)
		: arrangedAreas.value[0]?.container
	return navigationToggleDarkSurface({
		ready: ready.value,
		panel: panel.value,
		locked: Boolean(lockedEnvelope.value),
		hasTopNotice: hasTopWorkspaceNotice.value,
		sheetColor: current.value?.color,
		topLeftAreaColor: topLeftArea?.color,
	})
})
function isAreaCollapsed(id) {
	return collapsedAreaIds.value.has(id)
}
function parseGridRange(value, fallbackStart, fallbackEnd) {
	const parts = String(value || '').split(' / ').map(v => parseInt(v, 10))
	if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
		return [parts[0], parts[1]]
	}
	return [fallbackStart, fallbackEnd]
}
const areaLayoutBounds = computed(() => {
	const areas = areaGrid.value?.areas || []
	const stacked = isStacked.value
	const raw = areas.map((area, idx) => {
		const [startCol, endCol] = stacked ? [1, 2] : parseGridRange(area.style?.gridColumn, 1, 2)
		const [startRow, endRow] = stacked ? [idx + 1, idx + 2] : parseGridRange(area.style?.gridRow, idx + 1, idx + 2)
		return {
			id: area.id,
			collapsed: isAreaCollapsed(area.id),
			startCol,
			endCol,
			startRow,
			endRow,
		}
	})
	const maxCol = raw.reduce((max, item) => Math.max(max, item.endCol), 2)
	const maxRow = raw.reduce((max, item) => Math.max(max, item.endRow), 2)
	const rowStyle = stacked ? null : collapsedGridRows(areaGrid.value, collapsedAreaIds.value)
	const rowTracks = stacked
		? raw.map(item => (item.collapsed ? 'auto' : 'minmax(0, 1fr)'))
		: ((rowStyle?.gridTemplateRows || '').match(/minmax\([^)]+\)|[^\s]+/g) || [])
	return raw.map(item => {
		let hasOpenGridRow = false
		for (let r = item.startRow; r < item.endRow; r++) {
			if (rowTracks[r - 1] && rowTracks[r - 1] !== 'auto') {
				hasOpenGridRow = true
				break
			}
		}
		return {
			...item,
			maxCol,
			maxRow,
			hasOpenGridRow,
		}
	})
})
function overlapsColumns(a, b) {
	return a.startCol < b.endCol && a.endCol > b.startCol
}
function collapsedBorderBottom(id) {
	if (!isAreaCollapsed(id) || isTabs.value) return false
	const areas = areaGrid.value?.areas
	if (!areas) return false
	const bounds = areaLayoutBounds.value
	const thisArea = bounds.find(a => a.id === id)
	if (!thisArea) return false
	const endRow = thisArea.endRow
	const hasOpenBelow = bounds.some(a => {
		const startRow = a.startRow
		return startRow >= endRow && !isAreaCollapsed(a.id)
	})
	if (hasOpenBelow) return true
	const hasCollapsedDirectlyBelow = bounds.some(a => (
		a.collapsed && a.startRow === endRow && overlapsColumns(a, thisArea)
	))
	if (hasCollapsedDirectlyBelow) return true
	if (!isStacked.value && thisArea.hasOpenGridRow) return true
	const anyOpen = areas.some(a => !isAreaCollapsed(a.id))
	if (!anyOpen) {
		return true
	}
	return false
}
function collapsedBorderTop(id) {
	if (!isAreaCollapsed(id) || isTabs.value) return false
	const areas = areaGrid.value?.areas
	if (!areas) return false
	const bounds = areaLayoutBounds.value
	const thisArea = bounds.find(a => a.id === id)
	if (!thisArea || thisArea.startRow <= 1) return false
	const startRow = thisArea.startRow
	const hasOpenAbove = bounds.some(a => {
		const endRow = a.endRow
		return endRow <= startRow && !isAreaCollapsed(a.id)
	})
	if (!hasOpenAbove) return false
	const directAbove = bounds.filter(a => a.endRow === startRow && overlapsColumns(a, thisArea))
	if (directAbove.length && directAbove.every(a => a.collapsed && collapsedBorderBottom(a.id))) {
		return false
	}
	return true
}
function areaDividerLeft(id) {
	if (!multiple.value || isTabs.value || isStacked.value) return false
	const thisArea = areaLayoutBounds.value.find(a => a.id === id)
	return Boolean(thisArea && thisArea.startCol > 1)
}
function areaDividerTop(id) {
	if (!multiple.value || isTabs.value) return false
	const bounds = areaLayoutBounds.value
	const thisArea = bounds.find(a => a.id === id)
	if (!thisArea || thisArea.startRow <= 1 || thisArea.collapsed) return false
	const directAbove = bounds.filter(a => a.endRow === thisArea.startRow && overlapsColumns(a, thisArea))
	if (directAbove.length && directAbove.every(a => a.collapsed && !a.hasOpenGridRow && collapsedBorderBottom(a.id))) {
		return false
	}
	return true
}
function areaAdjacentRight(id) {
	if (!multiple.value || isTabs.value || isStacked.value) return false
	const thisArea = areaLayoutBounds.value.find(a => a.id === id)
	return Boolean(thisArea && thisArea.endCol < thisArea.maxCol)
}
function areaAdjacentBottom(id) {
	if (!multiple.value || isTabs.value) return false
	const thisArea = areaLayoutBounds.value.find(a => a.id === id)
	return Boolean(thisArea && thisArea.endRow < thisArea.maxRow)
}
function areaAdjacentTop(id) {
	if (!multiple.value || isTabs.value) return false
	const thisArea = areaLayoutBounds.value.find(a => a.id === id)
	return Boolean(thisArea && thisArea.startRow > 1)
}
const sheetLineNumberWidth = computed(() => {
	if (preferences.value?.showLineNumbers === false) return '0px'
	let maxDigits = 1
	for (const area of areaTextInfo.value) {
		if (isAreaCollapsed(area.id)) continue
		const digits = area.numberDigits.value
		if (digits > maxDigits) maxDigits = digits
	}
	return lineNumberColumnWidth(maxDigits)
})
function toggleAreaCollapse(id) {
	if (!multiple.value || isTabs.value) return
	const container = current.value?.containers?.find(container => container.id === id)
	if (!container) return
	// A source jump only reveals the area locally; closing it restores its saved state.
	const wasRevealed = sourceExpandedAreas.value.delete(id)
	if (!wasRevealed) container.collapsed = container.collapsed !== true
	if (container.collapsed) {
		if (document.activeElement instanceof HTMLElement) {
			document.activeElement.blur()
		}
		nextTick(() => {
			if (document.activeElement instanceof HTMLElement && document.activeElement.closest?.('.calculation-container.is-collapsed, .calculation-surface.is-collapsed')) {
				document.activeElement.blur()
			}
		})
		if (activeContainer.value === id) {
			const nextExpanded = current.value.containers.find(c => c.id !== id && !c.collapsed)
			if (nextExpanded) activeContainer.value = nextExpanded.id
		}
	}
	if (!wasRevealed) changed()
}
function handleHeaderClick(containerId, event) {
	if (isTabs.value) return
	if (editingTitle.value || editingAreaTitleId.value === containerId) return
	if (event.target.closest('button, input, select, textarea, a, [role="button"], .cocalculator-actions, .area-heading-actions, .inline-title-editor')) return
	if (multiple.value && isAreaCollapsed(containerId)) {
		toggleAreaCollapse(containerId)
		return
	}
	if (!event.target.closest('.area-heading-title') || event.target.closest('.area-title-editable')) return
	if (!templateReadonly.value) {
		const container = current.value.containers.find(item => item.id === containerId)
		if (container) requestRename(container)
	}
}
watch(multiple, isMultiple => {
	if (!isMultiple && current.value?.containers?.some(container => container.collapsed)) {
		for (const container of current.value.containers) container.collapsed = false
		changed()
	}
})
watch(isTabs, tabs => {
	if (tabs && current.value?.containers?.some(container => container.collapsed)) {
		for (const container of current.value.containers) container.collapsed = false
		changed()
	}
})
const gridRowCount = computed(() => {
	const base = collapsedGridRows(areaGrid.value, collapsedAreaIds.value)
	const rows = base?.gridTemplateRows
	if (!rows) return 1
	const tracks = rows.match(/minmax\([^)]+\)|[^\s]+/g) || []
	return tracks.filter(track => track !== 'auto').length
})
const hasManyGridRows = computed(() => !isTabs.value && !isStacked.value && gridRowCount.value > 2)

const containersGridStyle = computed(() => {
	if (isTabs.value) {
		return {
			display: 'flex',
			flexDirection: 'column',
			width: '100%',
			maxWidth: 'none',
			flex: '1 1 auto',
		}
	}
	const base = collapsedGridRows(areaGrid.value, collapsedAreaIds.value)
	if (hasManyGridRows.value) {
		const tracks = (base.gridTemplateRows || '').match(/minmax\([^)]+\)|[^\s]+/g) || []
		const updatedTracks = tracks.map(track => {
			if (track === 'auto') return 'auto'
			return 'minmax(var(--cocalculator-grid-row-height), 1fr)'
		})
		return {
			...base,
			gridTemplateRows: updatedTracks.join(' '),
		}
	}
	return base
})
const fillMode = computed(() => current.value.settings.formLocked === true)
const formFields = computed(() => formFieldState(current.value.containers))
const templateReadonly = computed(() => readonly.value || fillMode.value || encryptionBusy.value || protectionChanged.value)
function setSheetLocked(locked) {
	if (readonly.value || fillMode.value === locked) return
	commitActiveTitleEdits()
	current.value.settings.formLocked = locked
	changed()
	showSuccess(locked ? t('cocalculator', 'Sheet locked.') : t('cocalculator', 'Sheet unlocked.'))
}
const readonly = computed(() => Boolean(lockedEnvelope.value || meta.value && !meta.value.writable && !conflict.value))
const containerActionOpen = computed({
	get: () => Boolean(containerAction.value),
	set: open => { if (!open) closeContainerAction() },
})
const containerActionTarget = computed(() => current.value.containers.find(container => container.id === containerAction.value?.containerId))
const containerActionLabel = computed(() => containerAction.value?.type === 'delete' ? t('cocalculator', 'Delete calculation area') : t('cocalculator', 'Clear calculation area'))
const containerActionMessage = computed(() => {
	const container = containerActionTarget.value
	if (!container) return ''
	const removedIds = new Set(container.lineIds)
	const uses = referenceUses.value.forRows(removedIds).filter(use => use.containerId !== container.id)
	const warning = uses.length ? ' ' + n('cocalculator', 'One reference in another area will lose its source.', '%n references in other areas will lose their source.', uses.length) : ''
	return (containerAction.value.type === 'delete'
		? t('cocalculator', 'This removes the entire calculation area. References to {area} will stop working.', { area: container.alias })
		: t('cocalculator', 'This removes all calculations and notes from this area. The area itself remains.')) + warning
})
const activeSheetInlineTags = computed(previous => {
	if (!meta.value?.fileId || lockedEnvelope.value) return null
	const names = sheetTags(current.value.containers).slice(0, 30).map(tag => tag.name)
	return previous?.length === names.length && names.every((name, i) => previous[i] === name) ? previous : names
})
const sheetsWithLiveTags = computed(() => {
	const scoped = sheets.value.filter(sheet => inAppFolder(sheet.path, appFolder.value))
	return (!meta.value?.fileId || activeSheetInlineTags.value === null)
		? scoped
		: scoped.map(sheet => sheet.fileId === meta.value.fileId ? { ...sheet, tags: activeSheetInlineTags.value } : sheet)
})
const allFolders = computed(() => [...(rootFolder.value ? [rootFolder.value] : []), ...folders.value])
const showFolderTree = computed(() => preferences.value.folderView === 'folders' || preferences.value.folderView === 'auto' && folders.value.length > 0)
function toggleNavigationSection(sectionId) {
	const next = toggleCollapsedNavigationSection(collapsedNavigationSections.value, sectionId)
	collapsedNavigationSections.value = next
	writeCollapsedNavigationSections(localStorage, preferences.value.accountId, next)
}

function inlineTagsForSheet(sheet) {
	if (!sheet?.fileId) return []
	if (sheet.fileId === meta.value?.fileId && activeSheetInlineTags.value !== null) return activeSheetInlineTags.value
	return Array.isArray(sheet.tags) ? sheet.tags : []
}

function tagDialogReturnFocus() {
	return tagDialogReturnElement?.isConnected ? tagDialogReturnElement : false
}

function openSheetTagsDialog(sheet) {
	if (!sheet?.fileId) return
	commitActiveTitleEdits()
	tagDialogReturnElement = actionDialogReturnFocus()
	tagDialogSheet.value = { ...sheet }
}

function onSheetTagsUpdated({ fileId, fileTags }) {
	const id = String(fileId || '')
	if (!id || !Array.isArray(fileTags)) return
	sheets.value = sheets.value.map(sheet => sheet.fileId === id ? { ...sheet, fileTags } : sheet)
	if (meta.value?.fileId === id) meta.value = { ...meta.value, fileTags }
	if (tagDialogSheet.value?.fileId === id) tagDialogSheet.value = { ...tagDialogSheet.value, fileTags }
}

function closeSheetTagsDialog() {
	tagDialogSheet.value = null
}
const sheetNavigationActions = {
	open: openSheet,
	'open-note': openNavigationAreaNote,
	'variable-overview': openVariableOverview,
	details: openSheetSidebar,
	'open-in-files': openSheetInFiles,
	download: downloadSheet,
	'reminder-preset': applySheetReminderPreset,
	'reminder-custom': openSheetReminderDialog,
	'reminder-clear': clearSheetReminder,
	delete: requestSheetDelete,
	share: shareSheet,
	duplicate: duplicateSheet,
	rename: renameSheetFromNav,
	icon: changeSheetIconFromNav,
	color: changeSheetColorFromNav,
	move: moveSheetFromNav,
	pin: toggleSheetPin,
	tags: openSheetTagsDialog,
	lock: toggleSheetLockFromNav,
	encrypt: sheet => encryptionFromNav(sheet, 'encrypt'),
	password: sheet => encryptionFromNav(sheet, 'password'),
	decrypt: sheet => encryptionFromNav(sheet, 'decrypt'),
}
const sheetNavigationProps = computed(() => ({
	appFolder: appFolder.value,
	hasFolders: Boolean(allFolders.value.length),
	folderBusy: folderBusy.value,
	encryptionBusy: encryptionBusy.value,
	pinningFileId: pinningFileId.value,
	reminderIndex: reminderIndex.value,
	fillMode: fillMode.value,
	readonly: readonly.value,
	conflict: conflict.value,
	protectionChanged: protectionChanged.value,
	templateReadonly: templateReadonly.value,
}))
const selectedFolder = computed(() => allFolders.value.find(folder => folder.folderId === selectedFolderId.value) || rootFolder.value)
const newSheetDisabled = computed(() => folderBusy.value || loading.value || !ready.value || encryptionBusy.value
	|| (showFolderTree.value && selectedFolder.value?.creatable === false))
const newSheetFolderId = computed(() => showFolderTree.value ? selectedFolder.value?.folderId || '' : '')
const titleFolders = computed(() => {
	const source = meta.value
	const currentPath = source ? parentPath(source.path) : null
	const choices = allFolders.value.filter(folder => folder.path === currentPath || folder.creatable && (!source || source.movable && canTargetFolder(source, folder, appFolder.value)))
		.map(folder => ({ ...folder, folderId: folder.path === appFolder.value ? '' : folder.folderId }))
	if (!rootFolder.value && !source) choices.unshift({ folderId: '', path: appFolder.value })
	if (source && !allFolders.value.some(folder => folder.path === currentPath)) choices.unshift({ folderId: 'current', path: currentPath })
	if (!choices.some(folder => folder.folderId === titleFolderId.value)) choices.push({ folderId: titleFolderId.value, unavailable: true })
	return choices
})

function currentTitleFolderId() {
	if (!meta.value) return creationFolderId.value === rootFolder.value?.folderId ? '' : creationFolderId.value
	const path = parentPath(meta.value.path)
	return path === appFolder.value ? '' : allFolders.value.find(folder => folder.path === path)?.folderId || 'current'
}
const folderTargets = computed(() => {
	const request = folderRequest.value
	if (!request) return []
	const targets = allFolders.value.filter(folder => folder.creatable && (!['moveSheet', 'moveFolder'].includes(request.type) || canTargetFolder(request.source, folder, appFolder.value) && (request.type !== 'moveSheet' || folder.path !== parentPath(request.source.path))))
	if (!rootFolder.value && request.type === 'create') targets.unshift({ folderId: '', path: appFolder.value, creatable: true })
	return targets.sort((a, b) => a.path.localeCompare(b.path, 'de', { numeric: true }))
})

const sheetPresentations = new WeakMap()
function navigationPresentation(sheet) {
	const active = meta.value?.fileId === sheet.fileId
	const icon = active ? current.value.icon : sheet.icon
	const color = active && !lockedEnvelope.value ? current.value.color : sheet.color
	const encrypted = sheet.encrypted || active && Boolean(encryptionContext.value)
	const note = navigationAreaNote(sheet)
	const previous = sheetPresentations.get(sheet)
	if (previous && previous.icon === icon && previous.color === color && previous.encrypted === encrypted && previous.note === note) return previous
	const presentation = { icon, color, encrypted, note }
	sheetPresentations.set(sheet, presentation)
	return presentation
}
function revealFolder(path) {
	openedFolders.value = [...new Set([...openedFolders.value, ...folderAncestors(path, folders.value)])]
}
function selectOpenSheetFolder(sheet) {
	const path = parentPath(sheet.path)
	selectedFolderId.value = folderForSheet(sheet, allFolders.value)
	creationFolderId.value = selectedFolderId.value
	revealFolder(path)
	if (selectedFolderId.value && path !== appFolder.value && showFolderTree.value && collapsedNavigationSections.value.folders) {
		toggleNavigationSection('folders')
	}
}
function selectFolder(folder) {
	selectedFolderId.value = folder.folderId
	if (folder.path === appFolder.value) return
	openedFolders.value = openedFolders.value.includes(folder.folderId) ? openedFolders.value.filter(id => id !== folder.folderId) : [...openedFolders.value, folder.folderId]
}
async function creationPath(folderId = creationFolderId.value) {
	if (!folderId) return appFolder.value
	let folder
	try { folder = await getFolder(folderId) } catch (error) {
		if (statusOf(error) === 404) throw new Error(t('cocalculator', 'The destination folder is no longer available. Choose another folder with “Change sheet folder”. Your edits are kept as a draft.'))
		throw error
	}
	if (!folder?.creatable) throw new Error(t('cocalculator', 'You can no longer write to the destination folder. Your edits are kept as a draft.'))
	return folder.path
}
async function requestFolderAction(type, folder = showFolderTree.value ? selectedFolder.value : rootFolder.value) {
	if (folderBusy.value || encryptionBusy.value || type === 'delete') return
	commitActiveTitleEdits()
	if (titleSaving.value) await whenTitleSaveSettles()
	if (folderBusy.value || encryptionBusy.value || titleSaving.value) return
	folderError.value = ''
	try {
		if (type === 'moveSheet' && !meta.value) type = 'moveDraft'
		await refreshFolders()
		const source = type === 'moveSheet' ? await getSheetMetadata(meta.value.fileId) : type === 'moveDraft' ? null : folder?.folderId ? await getFolder(folder.folderId) : null
		folderRequest.value = { type, source, sheetId: current.value.id, name: type === 'create' ? '' : source?.name || '', parentId: type === 'create' ? source?.folderId || rootFolder.value?.folderId || '' : type === 'moveDraft' ? creationFolderId.value || rootFolder.value?.folderId || '' : source?.parentId || rootFolder.value?.folderId || '' }
	} catch (error) { showError(error?.response?.data?.error || error.message || t('cocalculator', 'Could not load the folders.')) }
}
function closeFolderDialog() { if (!folderBusy.value) folderRequest.value = null }
async function submitFolderAction({ name, targetId }) {
	const request = folderRequest.value
	if (!request || folderBusy.value) return
	folderBusy.value = true
	folderError.value = ''
	try {
		let result
		if (['moveDraft', 'moveSheet'].includes(request.type) && request.sheetId !== current.value.id) throw new Error(t('cocalculator', 'Select the sheet again to move it.'))
		if (request.type === 'moveDraft') {
			await waitForActiveSave()
			const target = await getFolder(targetId)
			if (!target?.creatable) throw new Error(t('cocalculator', 'You cannot write to the destination folder.'))
			// A first autosave can finish while the destination picker is open.
			if (meta.value?.fileId) {
				if (!await flushPendingChanges()) throw new Error(problem.value || t('cocalculator', 'Save your changes first.'))
				result = await coordinateMove(async base => moveEntry({ ...await getSheetMetadata(base.fileId), etag: base.etag }, target, undefined, appFolder.value))
			} else {
				creationFolderId.value = target.folderId
				selectedFolderId.value = target.folderId
				revealFolder(target.path)
				changed()
			}
		} else if (request.type === 'create') {
			result = await createFolder(name, targetId)

		} else {
			if (!await flushPendingChanges()) throw new Error(problem.value || t('cocalculator', 'Save your changes to the sheet first.'))
			result = await coordinateMove(async base => {
				const source = request.type === 'moveSheet' ? await getSheetMetadata(request.source.fileId) : await getFolder(request.source.folderId)
				if (source.fileId && base?.fileId === source.fileId) source.etag = base.etag
				const target = await getFolder(request.type === 'rename' ? source.parentId : targetId)
				return moveEntry(source, target, request.type === 'rename' ? name : source.name, appFolder.value)
			})
		}
		await refreshSheets()
		if (result?.folderId) { selectedFolderId.value = result.folderId; revealFolder(result.path) }
		if (request.type === 'moveSheet' || request.type === 'moveDraft' && meta.value) { selectedFolderId.value = folderForSheet(meta.value, allFolders.value); revealFolder(parentPath(meta.value.path)) }
		folderRequest.value = null
		showSuccess(request.type === 'create' ? t('cocalculator', 'Folder created.') : request.type === 'rename' ? t('cocalculator', 'Folder renamed.') : t('cocalculator', 'Moved.'))
	} catch (error) {
		folderError.value = error?.response?.data?.error || (statusOf(error) === 412 ? t('cocalculator', 'The item changed or the destination name is already in use. Select it again.') : error.message || t('cocalculator', 'Could not complete the folder action.'))
	} finally { folderBusy.value = false }
}

const overviewHref = sheetUrl(window.location.href, null)
const settingsOrigin = ref('')
const activeRoute = computed(() => {
	const view = panel.value === 'settings' ? settingsOrigin.value : panel.value
	return view === 'overview' ? null : failedDirectId.value || meta.value?.fileId || ''
})
let navigatingHistory = false
let pendingRoute
function restoreOverview() {
	overview.value = overviewState(window.history.state, preferences.value.accountId, appFolder.value)
}
function updateOverview(next, position = null) {
	overview.value = { ...next, position }
	if (navigatingHistory || pendingRoute !== undefined || sheetRoute(window.location.href) !== null) return
	// Replace only this entry. Changing filters must not add Back steps or expose searches in URLs.
	const state = { ...window.history.state, cocalculatorOverview: {
		...overview.value, accountId: preferences.value.accountId, folder: appFolder.value,
	} }
	window.history.replaceState(state, '')
}
function writeRoute(push = false) {
	const href = sheetUrl(window.location.href, activeRoute.value)
	if (href === window.location.href) return
	const state = { ...window.history.state }
	if (push || activeRoute.value !== null) delete state.cocalculatorOverview
	if (push) window.history.pushState(state, '', href)
	else window.history.replaceState(state, '', href)
}
watch(activeRoute, (route, previous) => {
	if (!ready.value || navigatingHistory || pendingRoute !== undefined) return
	// A new sheet receives its ID on first save, without a second history entry.
	writeRoute(previous !== '' || route === null)
})

async function restoreHistory() {
	if (!ready.value || loading.value || navigatingHistory || pendingRoute === undefined) return
	navigatingHistory = true
	try {
		while (pendingRoute !== undefined) {
			const target = pendingRoute
			pendingRoute = undefined
			if (target === null) await showPanel('overview')
			else if (target) await openSheet({ fileId: target })
			else await newSheet()
			await nextTick()
		}
	} finally {
		navigatingHistory = false
		// A blocked save or failed load must leave the visible sheet addressable.
		writeRoute()
	}
}
function onHistoryChange() {
	pendingRoute = sheetRoute(window.location.href)
	void restoreHistory()
}
watch([ready, loading], restoreHistory)

const draftIdentity = () => meta.value?.fileId ? `file:${meta.value.fileId}` : `new:${current.value.id}`
const refreshRecoverableDrafts = () => {
	if (!preferences.value.accountId) { recoverableDrafts.value = []; return }
	try {
		recoverableDrafts.value = listDrafts(localStorage, preferences.value.accountId, new Set([currentDraftKey, restoredDraft?.key]))
	} catch {
		recoverableDrafts.value = []
	}
}
function flushDraft() {
	if (draftTimer === null) return
	return writeDraft()
}

const writeDraft = async (overrides = {}) => {
	clearTimeout(draftTimer)
	draftTimer = null
	if (!preferences.value.accountId) {
		problem.value = t('cocalculator', 'Your account could not be verified. Download the current version to keep your edits.')
		return null
	}
	try {
		const accountId = preferences.value.accountId
		const context = encryptionContext.value
		const document = snapshotDocument(current.value)
		const metadata = {
			sessionId,
			identity: recoveryTarget?.identity || draftIdentity(),
			baseEtag: conflict.value ? null : meta.value?.etag || null,
			baseContentHash: conflict.value ? null : meta.value?.contentHash || null,
			baseDocument: dirty.value && !conflict.value && !context ? baseDocument : null,
			fileId: recoveryTarget?.fileId || meta.value?.fileId || null,
			path: recoveryTarget?.path || meta.value?.path || null,
			unverifiedDestination: recoveryTarget?.unverifiedDestination,
			pendingPath: recoveryTarget?.pendingPath || (meta.value?.etag ? null : meta.value?.path || null),
			creationFolderId: creationFolderId.value,
			revision: changeNumber,
			...overrides,
		}
		if (!context && (meta.value?.encrypted || isLocallyProtected(localStorage, accountId, metadata.fileId))) throw new Error(t('cocalculator', 'This sheet has been encrypted. Open it with the password before saving more drafts.'))
		const protectedSalt = metadata.fileId && localStorage.getItem(protectionKey(accountId, metadata.fileId))
		if (context && protectedSalt && context.salt !== protectedSalt) throw new Error(t('cocalculator', 'The password changed in another tab. Reopen the sheet with the new password.'))
		return await draftWriter.write(() => context ? prepareEncryptedDraft(document, metadata, context) : { document, metadata }, payload => {
		// A different tab may have enabled protection while encryption was pending.
		if (!context && isLocallyProtected(localStorage, accountId, metadata.fileId)) return null
		const latestSalt = metadata.fileId && localStorage.getItem(protectionKey(accountId, metadata.fileId))
		if (context && latestSalt && latestSalt !== context.salt) return null
		const previousKey = currentDraftKey
		const storedKey = storeDraft(localStorage, accountId, payload.document, payload.metadata, true)
		// First-save confirmation changes the identity from new:… to file:….
		// Retain both drafts until the latest revision is confirmed on the server.
		if (previousKey && previousKey !== storedKey) pendingDraftRemovals.add(previousKey)
		currentDraftKey = storedKey
		// This tab's own draft is hidden. Re-reading every other full document
		// on each keystroke cannot change that list; cross-tab storage events do.
		if (previousKey !== storedKey) refreshRecoverableDrafts()
		return currentDraftKey
		})
	} catch (error) {
		problem.value = error?.message || t('cocalculator', 'Could not save a local recovery draft. Download the current version to keep your edits.')
		return null
	}
}
const removeDraft = key => {
	if (!key) return
	try {
		removeStoredDraft(localStorage, preferences.value.accountId, key)
		if (currentDraftKey === key) currentDraftKey = null
		refreshRecoverableDrafts()
	} catch {}
}

function scheduleSave(delay = 700) {
	clearTimeout(saveTimer)
	if (!readonly.value && !conflict.value) saveTimer = setTimeout(() => saveNow(), delay)
}

function changed() {
	if (readonly.value) return
	rememberChartColors()
	current.value.updatedAt = new Date().toISOString()
	dirty.value = true
	problem.value = ''
	changeNumber++
	clearTimeout(draftTimer)
	if (encryptionContext.value) void writeDraft()
	else draftTimer = setTimeout(writeDraft, 300)
	if (remoteUpdate.value) {
		remoteUpdate.value = null
		if (baseDocument && !encryptionContext.value) { scheduleSave(); return }
		conflict.value = true
		problem.value = t('cocalculator', 'The sheet changed elsewhere. Your version was not saved automatically.')
		return
	}
	scheduleSave()
}

let lastEditorChange = -Infinity
function edit(container, text, lineIds, lineNotes, inlineNotes, lineColors, timers, tableColors, tableBorders, tableWidths, collapsedSections = {}) {
	if (encryptionBusy.value || protectionChanged.value) return
	lastEditorChange = performance.now()
	// The editor already filters metadata against the committed source lines.
	Object.assign(container, { text, lineIds, lineNotes, inlineNotes, lineColors, timers, tableColors, tableBorders, tableWidths, collapsedSections })
	changed()
}

function insertLiveReference(id) {
	if (templateReadonly.value) return
	editors.get(activeContainer.value)?.insertReference(referenceToken(id), id)
}

function jumpToReference(id, { highlight = false } = {}) {
	const [ownerId, entryId] = id.split(':')
	const target = referenceTargetMap.value.get(ownerId)
	if (entryId) highlight = true
	if (!target) { showInfo(t('cocalculator', 'The source row for this reference is no longer available.')); return }
	if (highlight) for (const editor of editors.values()) editor.clearSourceHighlight?.()
	panel.value = ''
	activeContainer.value = target.containerId
	if (isAreaCollapsed(target.containerId)) {
		if (highlight) sourceExpandedAreas.value.add(target.containerId)
		else toggleAreaCollapse(target.containerId)
	}
	nextTick(() => {
		editors.get(target.containerId)?.jump(target.line, { highlight, ...(entryId && { entryId }), column: parseReferenceId(ownerId).column })
	})
}

function requestVariableRename(lineId) {
	if (templateReadonly.value) return
	const area = calculated.value.find(area => calculationRows(area.rows).some(row => row.id === lineId && row.name))
	const row = area && calculationRows(area.rows).find(row => row.id === lineId)
	if (!row) return
	renameSubmitted = false
	variableName.value = row.name
	variableRename.value = { sheetId: current.value.id, containerId: area.id, lineId, name: row.name, line: row.index + 1, alias: area.alias, fingerprint: structureFingerprint(current.value), settingsFingerprint: JSON.stringify(current.value.settings), now: new Date() }
}
function assertVariableRenameCurrent(request) {
	if (templateReadonly.value) throw new Error(t('cocalculator', 'This sheet cannot be edited right now.'))
	if (request.sheetId !== current.value.id || request.fingerprint !== structureFingerprint(current.value) || request.settingsFingerprint !== JSON.stringify(current.value.settings)) throw new Error(t('cocalculator', 'The sheet changed. Reopen the rename dialog.'))
}
const variableRenamePreview = computed(() => {
	const request = variableRename.value
	if (!request) return null
	try {
		assertVariableRenameCurrent(request)
		if (variableName.value.trim() === request.name) return null
		return planVariableRename(current.value, { ...request, name: variableName.value }, { now: request.now })
	} catch (error) { return { error: error.message } }
})
function closeVariableRename() {
	const request = variableRename.value
	variableRename.value = null
	if (request) {
		activeContainer.value = request.containerId
		focusAfterMoveDialog(request.containerId, request)
	}
}
function confirmVariableRename() {
	const request = variableRename.value
	if (!request) return
	let plan
	try {
		assertVariableRenameCurrent(request)
		plan = planVariableRename(current.value, { ...request, name: variableName.value }, { now: request.now })
	} catch (error) { showInfo(error.message); return }
	const before = captureStructure(current.value), beforeStates = captureEditorStates()
	applyMovedContents(plan.containers)
	variableRename.value = null
	activeContainer.value = request.containerId
	editors.get(request.containerId)?.jump(request.line)
	moveHistory.record({ kind: 'rename', before, after: captureStructure(current.value), beforeStates, afterStates: captureEditorStates(), sourceId: request.containerId, targetId: request.containerId, label: t('cocalculator', 'Renamed variable “{before}” to “{after}”.', { before: plan.fromName, after: plan.name }, { escape: false, sanitize: false }) })
	moveHistoryRevision.value++
	showMoveFeedback()
	changed()
	focusAfterMoveDialog(request.containerId, request)
}

function requestLineDeletion(request) {
	lineDeletionAction = null
	lineDeletion.value = { ...request, sheetId: current.value.id, fingerprint: contentsFingerprint(current.value.containers), settingsFingerprint: JSON.stringify(current.value.settings) }
}
const lineDeletionPreview = computed(() => {
	if (!lineDeletion.value) return null
	try {
		assertLineDeletionCurrent(lineDeletion.value)
		return planReferenceDeletion(current.value, lineDeletion.value.next)
	} catch (error) { return { error: error.message } }
})
const lineDeletionButtons = computed(() => [
	{ label: lineDeletion.value?.action === 'cut' ? t('cocalculator', 'Cut only') : t('cocalculator', 'Delete only'),
		variant: 'error', class: 'cocalculator-dialog-destructive', callback: () => 'delete' },
	{ label: t('cocalculator', 'Cancel'), variant: 'tertiary', 'data-deletion-cancel': '', callback: () => 'cancel' },
	{ label: t('cocalculator', 'Keep values'), variant: 'primary', 'data-deletion-freeze': '',
		disabled: Boolean(lineDeletionPreview.value?.error), callback: () => 'freeze' },
])
const variableRenameButtons = computed(() => [
	{ label: t('cocalculator', 'Cancel'), variant: 'tertiary', 'data-rename-cancel': '' },
	{ label: t('cocalculator', 'Rename'), variant: 'primary', 'data-rename-submit': '',
		disabled: !variableRenamePreview.value || Boolean(variableRenamePreview.value.error), callback: () => true },
])
watch(lineDeletion, async request => {
	if (!request) return
	await nextTick()
	setTimeout(() => {
		if (lineDeletion.value === request) document.querySelector(lineDeletionPreview.value?.error ? '[data-deletion-cancel]' : '[data-deletion-freeze]')?.focus({ preventScroll: true })
	}, 0)
})
function activateDialogAction(selector) {
	document.querySelector(selector)?.click()
}
function assertLineDeletionCurrent(request) {
	if (readonly.value) throw new Error(t('cocalculator', 'You can no longer edit this sheet.'))
	if (request.sheetId !== current.value.id || request.fingerprint !== contentsFingerprint(current.value.containers) || request.settingsFingerprint !== JSON.stringify(current.value.settings)) throw new Error(t('cocalculator', 'The sheet changed. Close the dialog and select the rows again.'))
}
async function finishLineDeletion(action = 'cancel') {
	const request = lineDeletion.value
	if (!request) return
	let preview
	try {
		if (action !== 'cancel') assertLineDeletionCurrent(request)
		if (action === 'freeze') preview = planReferenceDeletion(current.value, request.next)
	} catch (error) { showInfo(error.message); return }
	lineDeletion.value = null
	// Let the dialog release its focus trap before returning to the source editor.
	await nextTick()
	setTimeout(() => {
		if (action === 'cancel') { request.cancel(); return }
		try { assertLineDeletionCurrent(request) } catch (error) { request.cancel(); showInfo(error.message); return }
		if (action === 'delete') { request.apply(); return }
		request.cancel()
		const before = captureStructure(current.value), beforeStates = captureEditorStates()
		applyMovedContents(preview.containers)
		activeContainer.value = request.containerId
		editors.get(request.containerId)?.jump(request.line)
		const label = request.action === 'cut'
			? n('cocalculator', 'Cut the sources and kept one reference as a fixed value.', 'Cut the sources and kept %n references as fixed values.', preview.replaced)
			: n('cocalculator', 'Deleted the sources and kept one reference as a fixed value.', 'Deleted the sources and kept %n references as fixed values.', preview.replaced)
		moveHistory.record({ kind: 'references', before, after: captureStructure(current.value), beforeStates, afterStates: captureEditorStates(), sourceId: request.containerId, targetId: request.containerId, label })
		moveHistoryRevision.value++
		showMoveFeedback()
		changed()
	}, 0)
}

const moveTargetRows = computed(() => {
	const target = current.value.containers.find(area => area.id === moveTargetId.value)
	return target?.text ? target.text.split('\n').length : 0
})
const movePreview = computed(() => {
	if (!rowMove.value) return null
	try {
		if (rowMove.value.sheetId !== current.value.id || rowMove.value.fingerprint !== contentsFingerprint(current.value.containers)) throw new Error(t('cocalculator', 'The sheet changed. Close the dialog and select the rows again.'))
		return planRowMove(current.value, { ...rowMove.value, targetId: moveTargetId.value, beforeLine: Number(moveBeforeLine.value) })
	} catch (error) { return { error: error.message, issues: [], changes: [] } }
})
const lastMove = computed(() => {
	moveHistoryRevision.value
	return moveHistory.peek('undo', current.value)
})
const visibleMoveFeedback = computed(() => moveFeedback.value === lastMove.value ? moveFeedback.value : null)
function dismissMoveFeedback() {
	const returnFocus = moveFeedbackElement.value?.contains(document.activeElement)
	clearTimeout(moveFeedbackTimer)
	moveFeedback.value = null
	if (returnFocus) void focusEditor()
}
function showMoveFeedback() {
	clearTimeout(moveFeedbackTimer)
	moveFeedback.value = lastMove.value
	moveFeedbackTimer = setTimeout(dismissMoveFeedback, 10_000)
}
watch(moveTargetId, () => { moveBeforeLine.value = String(moveTargetRows.value + 1) })
watch([current, () => current.value.id], () => {
	sheetIconDialog.value = false
	surfaceColorTarget.value = null
	dismissMoveFeedback()
	moveHistory.clear()
	moveHistoryRevision.value++
	rowMove.value = null
	variableRename.value = null
	areaArrangement.value = null
})

function requestRowMove(container, explicitIds = null) {
	if (templateReadonly.value || current.value.containers.length < 2) return
	const rowIds = explicitIds || editors.get(container.id)?.selectedRows() || []
	if (!rowIds.length) { showInfo(t('cocalculator', 'Place the cursor on a row or select the rows you want to move.')); return }
	rememberChartColors()
	moveTargetId.value = current.value.containers.find(area => area.id !== container.id).id
	moveBeforeLine.value = String(moveTargetRows.value + 1)
	rowMove.value = { sheetId: current.value.id, sourceId: container.id, rowIds, fingerprint: contentsFingerprint(current.value.containers) }
}

function closeRowMove() {
	const sourceId = rowMove.value?.sourceId
	rowMove.value = null
	if (sourceId) { activeContainer.value = sourceId; focusAfterMoveDialog(sourceId) }
}

function focusAfterMoveDialog(id, rename = null) {
	const sheetId = current.value.id
	void focusEditor(id)
	// NcDialog returns focus to its trigger after the closing transition.
	setTimeout(() => {
		if (current.value.id !== sheetId || activeContainer.value !== id || rowMove.value || variableRename.value || areaArrangement.value || panel.value) return
		if (rename?.lineId.includes(':')) jumpToReference(rename.lineId, { highlight: true })
		else editors.get(id)?.focus()
	}, 320)
}

const captureEditorStates = () => new Map([...editors].map(([id, editor]) => [id, editor.captureState()]))
function applyMovedContents(contents, states = null) {
	const unchanged = new Set(current.value.containers.filter(area => {
		const next = contents.find(item => item.id === area.id)
		return next && area.text === next.text && JSON.stringify(area.lineIds) === JSON.stringify(next.lineIds) && JSON.stringify(area.lineNotes) === JSON.stringify(next.lineNotes) && JSON.stringify(area.inlineNotes) === JSON.stringify(next.inlineNotes) && JSON.stringify(area.lineColors) === JSON.stringify(next.lineColors) && JSON.stringify(area.tableColors || {}) === JSON.stringify(next.tableColors || {}) && JSON.stringify(area.tableBorders || {}) === JSON.stringify(next.tableBorders || {}) && JSON.stringify(area.tableWidths || {}) === JSON.stringify(next.tableWidths || {}) && JSON.stringify(area.timers || {}) === JSON.stringify(next.timers || {}) && JSON.stringify(area.collapsedSections || {}) === JSON.stringify(next.collapsedSections || {})
	}).map(area => area.id))
	for (const area of current.value.containers) {
		const next = contents.find(item => item.id === area.id)
		setContainerText(area, next.text, [...next.lineIds], next.lineNotes, next.inlineNotes, next.lineColors, next.timers || {}, next.tableColors || {}, next.tableBorders || {}, next.tableWidths || {}, next.collapsedSections || {})
	}
	for (const area of current.value.containers) {
		const rows = calculated.value.find(item => item.id === area.id).rows
		if (states) editors.get(area.id)?.restoreState(states.get(area.id), rows)
		else if (unchanged.has(area.id)) editors.get(area.id)?.resetStructureHistory()
		else editors.get(area.id)?.replaceForMove(area, rows)
	}
}

function confirmRowMove() {
	const preview = movePreview.value
	if (templateReadonly.value || !rowMove.value || !preview || preview.error || preview.issues.length) return
	const source = current.value.containers.find(area => area.id === rowMove.value.sourceId)
	const target = current.value.containers.find(area => area.id === moveTargetId.value)
	const before = captureStructure(current.value), beforeStates = captureEditorStates()
	const sourceId = source.id, targetId = target.id
	const label = n('cocalculator', 'Moved one row to {target}.', 'Moved %n rows to {target}.', preview.movedIds.length, { target: target.title || target.alias })
	applyMovedContents(preview.containers)
	rowMove.value = null
	activeContainer.value = targetId
	editors.get(targetId)?.jump(target.lineIds.indexOf(preview.movedIds[0]) + 1)
	moveHistory.record({ kind: 'rows', before, after: captureStructure(current.value), beforeStates, afterStates: captureEditorStates(), sourceId, targetId, label })
	moveHistoryRevision.value++
	showMoveFeedback()
	changed()
	focusAfterMoveDialog(targetId)
}

function applyCutContents(containers, sourceId, targetId, label, line = 1) {
	const before = captureStructure(current.value), beforeStates = captureEditorStates()
	applyMovedContents(containers)
	activeContainer.value = targetId
	editors.get(targetId)?.jump(line)
	moveHistory.record({ kind: 'rows', before, after: captureStructure(current.value), beforeStates, afterStates: captureEditorStates(), sourceId, targetId, label })
	moveHistoryRevision.value++
	changed()
}

function cutRows(container, ids, writeClipboard = null) {
	if (templateReadonly.value || lineDeletion.value) return false
	try {
		rememberChartColors()
		const plan = planRowCut(current.value, container.id, ids)
		const ticket = { ...plan.ticket, token: crypto.randomUUID(), allowPlain: !writeClipboard }
		writeClipboard?.(ticket.text, ticket.token)
		rowCut = ticket
		const row = ticket.rows[0]
		copiedLine.value = ticket.rows.length === 1 ? { text: row.text, id: row.id, sheetId: clipboardSheetId.value, cutToken: ticket.token, lineNote: row.note, inlineNotes: row.inline, color: row.color, tableColor: row.tableColor, tableBorder: row.tableBorder, tableWidth: row.tableWidth, timer: row.timer, currencyRates: current.value.currencyRates?.[row.id] || {}, chartColors: current.value.chartColors?.[row.id] } : null
		applyCutContents(plan.containers, container.id, container.id, t('cocalculator', 'Cut rows.'), Math.min(ticket.beforeLine, plan.containers.find(area => area.id === container.id).lineIds.length))
		return true
	} catch (error) { showError(error.message); return false }
}

function pasteCutRows(container, text, beforeLine, token) {
	if (templateReadonly.value || lineDeletion.value || !matchesRowCut(rowCut, text, token)) return false
	try {
		const plan = planRowCutPaste(current.value, rowCut, container.id, beforeLine)
		if (!plan) return false // Already pasted, undone cut or another sheet: normal copy.
		if (plan.issues.length) { showError(plan.issues.join('\n')); return true }
		applyCutContents(plan.containers, container.id, container.id, t('cocalculator', 'Pasted the cut rows.'), beforeLine)
		return true
	} catch (error) { showError(error.message); return true }
}

function clearForm(container) {
	if (readonly.value || !formFields.value.hasValues) return
	const before = captureStructure(current.value), beforeStates = captureEditorStates()
	applyMovedContents(clearedFormContents(current.value.containers))
	activeContainer.value = container.id
	moveHistory.record({ kind: 'form', before, after: captureStructure(current.value), beforeStates, afterStates: captureEditorStates(), sourceId: container.id, targetId: container.id, label: 'Formular geleert.' })
	moveHistoryRevision.value++
	showMoveFeedback()
	changed()
	focusAfterMoveDialog(container.id)
}

function tryMoveHistory(direction) {
	if (readonly.value || rowMove.value || variableRename.value || areaArrangement.value || lineDeletion.value) return false
	const entry = moveHistory.peek(direction, current.value)
	if (!entry || fillMode.value && entry.kind !== 'form') return false
	moveHistory.step(direction, current.value)
	if (direction === 'undo') entry.afterStates = captureEditorStates()
	else entry.beforeStates = captureEditorStates()
	const structure = direction === 'undo' ? entry.before : entry.after
	current.value.layout = JSON.parse(JSON.stringify(structure.layout))
	current.value.currencyRates = copyCurrencyRates(structure.currencyRates)
	applyMovedContents(structure.containers, direction === 'undo' ? entry.beforeStates : entry.afterStates)
	moveHistoryRevision.value++
	if (direction === 'redo' && entry.kind !== 'layout') showMoveFeedback()
	else dismissMoveFeedback()
	activeContainer.value = direction === 'undo' ? entry.sourceId : entry.targetId
	changed()
	void focusEditor()
	return true
}

function discardMoveRedo() {
	// A new editor edit starts a new branch in both histories. Otherwise a
	// later local Undo can make an obsolete row-cut Redo eligible again.
	if (moveHistory.discardRedo()) moveHistoryRevision.value++
}

const arrangementPreview = computed(() => {
	if (!areaArrangement.value) return null
	try {
		if (areaArrangement.value.sheetId !== current.value.id || areaArrangement.value.fingerprint !== structureFingerprint(current.value)) throw new Error(t('cocalculator', 'The sheet has changed. Open the layout again.'))
		const ids = current.value.containers.map(area => area.id)
		const layout = arrangementMode.value === 'place'
			? placeLayoutArea(current.value.layout, ids, areaArrangement.value.sourceId, arrangementTargetId.value, arrangementPosition.value, arrangementSize.value)
			: presetLayout(ids, arrangementMode.value)
		const grid = layoutGrid(layout)
		return { layout, ...grid, changed: JSON.stringify(layout) !== JSON.stringify(current.value.layout) }
	} catch (error) { return { error: error.message } }
})
const areaName = id => {
	const area = current.value.containers.find(area => area.id === id)
	if (!area) return ''
	const isFirst = area.id === current.value.containers[0]?.id
	const title = isFirst ? (area.title?.trim() || current.value.title?.trim() || '') : area.title?.trim()
	return title ? `${title} (${area.alias})` : area.alias || ''
}
const previewActiveTabId = ref('')
function previewTabSample(id) {
	const area = current.value?.containers?.find(c => c.id === id)
	if (area?.text?.trim()) {
		const firstNonEmpty = area.text.split('\n').map(s => s.trim()).find(Boolean)
		if (firstNonEmpty) return firstNonEmpty
	}
	return t('cocalculator', 'Calculations and notes in this area')
}
function isCurrentLayoutPreset(preset) {
	if (!current.value?.layout || !current.value?.containers?.length) return false
	if (preset === 'tabs') return isTabs.value
	if (isTabs.value) return false
	const ids = current.value.containers.map(a => a.id)
	if (ids.length <= 2 && preset === 'grid') return false
	try {
		const expected = presetLayout(ids, preset)
		return JSON.stringify(current.value.layout) === JSON.stringify(expected)
	} catch {
		return false
	}
}

const currentLayoutPreset = computed(() => ['grid', 'tabs', 'row', 'column'].find(isCurrentLayoutPreset) || null)

function applyLayoutPreset(preset, container) {
	if (templateReadonly.value || current.value.containers.length < 2) return
	const ids = current.value.containers.map(area => area.id)
	let newLayout
	try {
		newLayout = presetLayout(ids, preset)
	} catch {
		return
	}
	if (JSON.stringify(newLayout) === JSON.stringify(current.value.layout)) return
	const sourceId = container?.id || activeContainer.value || current.value.containers[0]?.id
	const before = captureStructure(current.value), beforeStates = captureEditorStates()
	current.value.layout = newLayout
	if (newLayout.mode === 'tabs') {
		for (const c of current.value.containers) c.collapsed = false
		activeContainer.value = sourceId
	}
	applyMovedContents(before.containers)
	moveHistory.record({
		kind: 'layout',
		before,
		after: captureStructure(current.value),
		beforeStates,
		afterStates: captureEditorStates(),
		sourceId,
		targetId: sourceId,
		label: t('cocalculator', 'Changed the calculation area layout.')
	})
	moveHistoryRevision.value++
	dismissMoveFeedback()
	activeContainer.value = sourceId
	changed()
	focusAfterMoveDialog(sourceId)
}

function requestAreaArrangement(container, mode = 'place') {
	if (templateReadonly.value || current.value.containers.length < 2) return
	arrangementMode.value = mode === 'tabs' ? 'tabs' : 'place'
	arrangementTargetId.value = current.value.containers.find(area => area.id !== container.id).id
	arrangementPosition.value = 'right'
	arrangementSize.value = 'equal'
	previewActiveTabId.value = container.id || current.value.containers[0]?.id || ''
	areaArrangement.value = { sheetId: current.value.id, sourceId: container.id, fingerprint: structureFingerprint(current.value) }
}
function closeAreaArrangement() {
	const sourceId = areaArrangement.value?.sourceId
	areaArrangement.value = null
	if (sourceId) { activeContainer.value = sourceId; focusAfterMoveDialog(sourceId) }
}
function confirmAreaArrangement() {
	const preview = arrangementPreview.value
	if (templateReadonly.value || !preview || preview.error || !preview.changed) return
	const sourceId = areaArrangement.value.sourceId
	const before = captureStructure(current.value), beforeStates = captureEditorStates()
	current.value.layout = preview.layout
	if (preview.layout.mode === 'tabs') {
		for (const container of current.value.containers) container.collapsed = false
	}
	applyMovedContents(before.containers)
	moveHistory.record({ kind: 'layout', before, after: captureStructure(current.value), beforeStates, afterStates: captureEditorStates(), sourceId, targetId: sourceId, label: t('cocalculator', 'Changed the calculation area layout.') })
	moveHistoryRevision.value++
	dismissMoveFeedback()
	areaArrangement.value = null
	activeContainer.value = sourceId
	changed()
	focusAfterMoveDialog(sourceId)
}

let navigationGeneration = 0
// Enriching hundreds of sidebar entries can wait for a pause in typing.
async function waitForNavigationIdle() {
	let remaining
	while ((remaining = lastEditorChange + 160 - performance.now()) > 0) {
		await new Promise(resolve => setTimeout(resolve, remaining))
	}
}
let appearanceController
let appearanceQueue = Promise.resolve()
const appearanceBatches = ref(0)
let listedFolder
function hydrateNavigationRows(rows, signal) {
	appearanceBatches.value++
	appearanceQueue = appearanceQueue.then(() => hydrateSheetAppearances(rows, {
		load: loadSheetAppearances, whenIdle: waitForNavigationIdle, signal,
		apply: incoming => {
			const target = navigationSheetsById.value.get(incoming.fileId)
			// Never overwrite a concurrent save, move, permission change or removal.
			if (target && target.etag === incoming.etag && target.path === incoming.path) {
				for (const key of ['icon', 'color', 'encrypted', 'formLocked', 'elements', 'firstAreaNote', 'tags', 'fileTags']) {
					if (incoming[key] === undefined || target[key] === incoming[key]) continue
					if (Array.isArray(incoming[key]) && !incoming[key].length && !target[key]?.length) continue
					target[key] = incoming[key]
				}
				target.appearancePending = false
			}
		},
	})).catch(() => {}).finally(() => { appearanceBatches.value-- })
}

// Only re-read locally edited revisions for the overview, never on every keystroke.
watch(() => panel.value === 'overview' && sheets.value, rows => {
	if (!rows || !appearanceController) return
	const changed = rows.filter(sheet => sheet.refreshElements)
	if (!changed.length) return
	for (const sheet of changed) {
		delete sheet.refreshElements
		sheet.appearancePending = true
	}
	hydrateNavigationRows(changed, appearanceController.signal)
}, { immediate: true })

const filterLibrary = ref(false)
const reloadingOverview = ref(false)
async function reloadOverview() {
	if (reloadingOverview.value) return
	reloadingOverview.value = true
	filterLibrary.value = false
	try {
		await refreshSheets()
	} catch {
		showError(t('cocalculator', 'Could not load the sheet list.'))
	} finally {
		reloadingOverview.value = false
	}
}
watch(panel, name => { if (name !== 'overview') filterLibrary.value = false })

// Both views use the same library, but each search has its own cursor and cancellation.
const libraryPages = createSheetPages()
const favoritesComplete = ref(false)
const sidebarPages = createSheetPages()
const overviewPages = createSheetPages()
const sidebarList = computed(() => sidebarQuery.value ? sidebarPages : libraryPages)
const overviewQuery = computed(() => panel.value === 'overview' && !filterLibrary.value && !overview.value.favoritesOnly
	? overview.value.search.trim() : '')
const overviewList = computed(() => overviewQuery.value ? overviewPages : libraryPages)
// The library cursor is the first omitted modification time and its tie offset.
const nextPageMtime = computed(() => Number(libraryPages.cursor?.split(':')[0] || 0))
const overviewHasMore = computed(() => !(overview.value.favoritesOnly && favoritesComplete.value)
	&& Boolean(overviewList.value.cursor || overviewList.value.failed))

function createSheetPages() {
	let controller, delay
	const page = reactive({ cursor: null, busy: false, failed: false, query: '', load, reset })
	function reset(query = '') {
		clearTimeout(delay)
		controller?.abort()
		controller = null
		page.cursor = null
		page.failed = false
		page.query = query
		page.busy = Boolean(query && libraryPages.cursor)
		if (page.busy) delay = setTimeout(load, 220)
	}
	async function load() {
		const { query } = page
		if (controller || (!query && !page.cursor)) return
		const request = new AbortController()
		controller = request
		page.busy = true
		page.failed = false
		try {
			do {
				const result = await listSheets({ query, cursor: page.cursor || '', limit: 100 }, request.signal)
				if (request.signal.aborted) return
				const known = navigationSheetsById.value
				const added = result.sheets.filter(sheet => !known.has(sheet.fileId))
				sheets.value = [...sheets.value, ...added]
				pinnedFileIds.value = normalizePinnedFileIds([...pinnedFileIds.value, ...result.favoriteFileIds])
				hydrateNavigationRows(added, appearanceController.signal)
				page.cursor = result.nextCursor ?? null
				if (added.length) break
			} while (page.cursor)
		} catch {
			if (!request.signal.aborted) {
				page.failed = true
				showError(t('cocalculator', 'Could not load the sheet list.'))
			}
		} finally {
			if (controller === request) {
				controller = null
				page.busy = false
			}
		}
	}
	return page
}
function resetSheetPages() {
	libraryPages.reset()
	sidebarPages.reset()
	overviewPages.reset()
}
function scheduleSheetSearch() {
	sidebarPages.reset(sidebarQuery.value)
	overviewPages.reset(overviewQuery.value)
}
watch(sidebarQuery, query => sidebarPages.reset(query), { flush: 'sync' })
watch(overviewQuery, query => overviewPages.reset(query), { flush: 'sync' })

async function refreshSheets() {
	const generation = ++navigationGeneration
	reminderIndex.value?.dispose()
	reminderIndex.value = filesRemindersEnabled.value ? createReminderIndex(listFolderReminders, getFileReminder) : null
	const previousCursor = listedFolder === appFolder.value ? libraryPages.cursor : null
	resetSheetPages()
	// On Back after a reload the open sheet can be the only known row.
	// Wait for the first page and its cursor before restoring the list position.
	libraryPages.busy = true
	appearanceController?.abort()
	const baseline = sheets.value.map(sheet => ({ ...sheet }))
	const observed = observeRevision()
	const folderRefresh = refreshFolders().catch(() => showError(t('cocalculator', 'Could not load the folder list.')))
	let result
	try {
		result = await listSheets({ limit: 100 })
	} catch (error) {
		if (generation === navigationGeneration) {
			libraryPages.cursor = previousCursor
			appearanceController = new AbortController()
			scheduleSheetSearch()
		}
		throw error
	} finally {
		if (generation === navigationGeneration) libraryPages.busy = false
	}
	if (generation !== navigationGeneration) return sheets.value
	if (Array.isArray(result.favoriteFileIds)) pinnedFileIds.value = normalizePinnedFileIds(result.favoriteFileIds)
	sheets.value = reconcileSheetListing(baseline, sheets.value, result.sheets)
	listedFolder = appFolder.value
	libraryPages.cursor = result.nextCursor ?? null
	favoritesComplete.value = result.favoritesComplete === true
	appearanceQueue = Promise.resolve()
	appearanceController = new AbortController()
	hydrateNavigationRows(result.sheets, appearanceController.signal)
	scheduleSheetSearch()
	const fresh = sheets.value.find(sheet => sheet.fileId === observed?.fileId)
	if (fresh) await checkRemoteRevision(fresh, observed).catch(() => {})
	await folderRefresh
	return sheets.value
}

let folderListGeneration = 0
async function refreshFolders() {
	const generation = ++folderListGeneration
	const result = await listFolders()
	if (generation !== folderListGeneration) return
	// Startup opens the sheet before the first folder listing supplies its IDs.
	const restoreSelection = !rootFolder.value && !selectedFolderId.value
	folders.value = result.folders
	rootFolder.value = result.root
	if (restoreSelection && meta.value && inAppFolder(meta.value.path, appFolder.value)) selectOpenSheetFolder(meta.value)
	if (result.truncated) showInfo(t('cocalculator', 'The folder list was shortened because of its size.'))
	if (selectedFolderId.value && !allFolders.value.some(folder => folder.folderId === selectedFolderId.value)) selectedFolderId.value = ''
}

function addSheetToNavigation(sheet) {
	if (!inAppFolder(sheet?.path, appFolder.value)) return
	sheets.value = [{ ...sheet }, ...sheets.value.filter(item => item.fileId !== sheet.fileId && item.path !== sheet.path)]
}

function syncSheetInNavigation(sheet) {
	if (!inAppFolder(sheet?.path, appFolder.value)) return
	sheets.value = syncSheetMetadataInList(sheets.value, sheet)
}

let lastFavoriteSyncAt = 0
let favoriteSyncInFlight = false
async function refreshFavorites() {
	if (!ready.value || pinningFileId.value || favoriteSyncInFlight || document.hidden) return
	const now = Date.now()
	if (now - lastFavoriteSyncAt < 2000) return
	favoriteSyncInFlight = true
	lastFavoriteSyncAt = now
	try {
		const settingsResult = await getSettings()
		if (!pinningFileId.value) pinnedFileIds.value = normalizePinnedFileIds(settingsResult.pinned_file_ids)
	} catch {
	} finally {
		favoriteSyncInFlight = false
	}
}
function onWindowFocus() {
	refreshCalculationClock()
	void refreshFavorites()
}

async function toggleSheetPin(sheet) {
	const fileId = String(sheet.fileId || '')
	if (!fileId || pinningFileId.value) return
	pinningFileId.value = fileId
	try {
		const pinned = !pinnedFileIds.value.includes(fileId)
		const result = await setSheetPinned(fileId, pinned)
		pinnedFileIds.value = normalizePinnedFileIds(result.pinned_file_ids)
		showSuccess(pinned ? t('cocalculator', 'Added to favorites.') : t('cocalculator', 'Removed from favorites.'))
		lastFavoriteSyncAt = Date.now()
	} catch (error) {
		showError(error?.response?.data?.error || t('cocalculator', 'Could not change the favorite status of the sheet.'))
	} finally {
		pinningFileId.value = ''
	}
}

function statusOf(error) {
	return Number(error?.status || error?.response?.status)
}

async function ensureCurrentMetadata(snapshot = null) {
	if (!meta.value) return null
	const needsVerification = !meta.value.etag
	let resolved = meta.value
	if (!resolved.path && resolved.fileId) resolved = mergeSheetMetadata(resolved, await getSheetMetadata(resolved.fileId))

	if (needsVerification && resolved.path && snapshot) {
		try {
			resolved = { ...resolved, ...await verifyDocument(resolved, snapshot, encryptionContext.value) }
		} catch (error) {
			if (statusOf(error) !== 404 || !resolved.fileId) throw error
			resolved = await getSheetMetadata(resolved.fileId)
			resolved = { ...resolved, ...await verifyDocument(resolved, snapshot, encryptionContext.value) }
		}
	}

	if (!resolved.path || !resolved.etag) {
		if (!resolved.fileId) throw new Error(t('cocalculator', 'Could not find the saved file. Your edits are kept as a draft.'))
		throw new Error(t('cocalculator', 'Could not confirm the stored file version. Reopen the sheet. Your edits are kept as a draft.'))
	}
	meta.value = resolved
	return resolved
}

async function writeCurrentDocument(snapshot, context = encryptionContext.value, options = {}) {
	const document = current.value
	const generation = securityGeneration
	const stillCurrent = () => document === current.value && generation === securityGeneration && !sessionDisposed
	let target = await ensureCurrentMetadata(snapshot)
	if (!context && !options.removeEncryption && isLocallyProtected(localStorage, preferences.value.accountId, target.fileId)) throw new Error(t('cocalculator', 'The sheet is encrypted. Enter its password to save it.'))
	const protectedSalt = localStorage.getItem(protectionKey(preferences.value.accountId, target.fileId))
	if (context && protectedSalt && context.salt !== protectedSalt) throw new Error(t('cocalculator', 'The password changed in another tab. Open the sheet again.'))
	let loaded
	// Keep the verified body alongside its ETag only for this save attempt.
	const readLatest = async candidate => {
		loaded = await loadSheet(candidate, { getMetadata: getSheetMetadata, read: readDocument })
		return { ...loaded.sheet, etag: loaded.result.etag, contentHash: loaded.result.contentHash, encrypted: loaded.result.encrypted }
	}
	let checked
	let merged = false
	try {
		checked = await writeCheckedRevision(target, candidate => writeExisting(candidate, snapshot, context, options), readLatest)
	} catch (error) {
		if (!stillCurrent() || !options.allowMerge || context || target.encrypted || !error.changedContent || !baseDocument || !loaded?.result.document || !loaded.sheet.writable || protectionChanged.value) throw error
		const result = mergeSheetRevisions(baseDocument, snapshotDocument(current.value), loaded.result.document)
		if (!result.merged) throw error
		const metadata = { ...loaded.sheet, etag: loaded.result.etag, contentHash: loaded.result.contentHash, encrypted: false }
		// Expose the merged draft before the conditional retry. Edits made while
		// that PUT is in flight remain dirty and flow through the coordinator.
		for (const key of Object.keys(current.value)) if (!Object.hasOwn(result.document, key)) delete current.value[key]
		Object.assign(current.value, structuredClone(result.document))
		baseDocument = loaded.result.document
		meta.value = metadata
		snapshot = result.document
		await writeDraft()
		checked = { metadata, written: await writeExisting(metadata, snapshot) }
		merged = true
	}
	target = checked.metadata
	const written = checked.written
	if (!stillCurrent()) throw new Error(t('cocalculator', 'The sheet was closed.'))
	meta.value = { ...meta.value, ...target }
	meta.value = { ...meta.value, ...written, fileId: written.fileId || target.fileId || meta.value?.fileId }
	meta.value = { ...meta.value, mtime: Math.floor(Date.now() / 1000) }
	baseDocument = context ? null : snapshot
	if (merged) showInfo(t('cocalculator', 'Changes from another version were merged automatically.'))
	return snapshot
}

function removeConfirmedDrafts() {
	clearTimeout(draftTimer)
	draftTimer = null
	draftWriter.invalidate()
	removeDraft(currentDraftKey)
	for (const key of pendingDraftRemovals) removeDraft(key)
	pendingDraftRemovals.clear()
	if (restoredDraft) {
		try { removeStoredDraftIfUnchanged(localStorage, preferences.value.accountId, restoredDraft.key, restoredDraft.source) } catch {}
		restoredDraft = null
		refreshRecoverableDrafts()
	}
	recoveryTarget = null
}

async function writeRevision(writeVersion) {
	const document = current.value
	const generation = securityGeneration
	const stillCurrent = () => current.value === document && generation === securityGeneration && !sessionDisposed
	try {
		let snapshot = snapshotDocument(current.value)
		problem.value = ''
		if (encryptionContext.value) await protectMatchingDrafts(localStorage, preferences.value.accountId, snapshot.id, meta.value?.fileId, encryptionContext.value)
		if (meta.value) {
			snapshot = await writeCurrentDocument(snapshot, encryptionContext.value, { allowMerge: true })
		} else {
			try {
				const created = await writeNew(snapshot, sheets.value.map(sheet => sheet.path), encryptionContext.value, await creationPath(), appFolder.value)
				if (!stillCurrent()) return false
				meta.value = { ...created, title: sheetTitle(snapshot), icon: snapshot.icon, color: snapshot.color ?? null, mtime: Math.floor(Date.now() / 1000), owner: preferences.value.accountId, shared: false, writable: true, deletable: true, shareable: true }
			} catch (error) {
				if (!stillCurrent()) return false
				if (error?.pendingMeta) {
					meta.value = {
						...error.pendingMeta,
						title: sheetTitle(snapshot),
						icon: snapshot.icon,
						color: snapshot.color ?? null,
						mtime: Math.floor(Date.now() / 1000),
						owner: preferences.value.accountId,
						shared: false,
						writable: true,
						deletable: true,
						shareable: true,
					}
				}
				throw error
			}
			baseDocument = encryptionContext.value ? null : snapshot
			addSheetToNavigation(meta.value)
			// File permissions/storage are confirmed by the authenticated metadata API.
			try { meta.value = mergeSheetMetadata(meta.value, await getSheetMetadata(meta.value.fileId)) } catch {}
			void refreshFolders().catch(() => {})
		}
		meta.value = {
			...meta.value,
			icon: snapshot.icon,
			color: snapshot.color ?? null,
			firstAreaNote: encryptionContext.value ? '' : snapshot.containers[0]?.note || '',
			tags: encryptionContext.value ? [] : sheetTags(snapshot.containers).slice(0, 30).map(tag => tag.name),
		}
		markProtection(meta.value.fileId, encryptionContext.value?.salt)
		revisionChannel?.publish(meta.value)
		if (encryptionContext.value) await protectMatchingDrafts(localStorage, preferences.value.accountId, snapshot.id, meta.value.fileId, encryptionContext.value)
		const navigationSheet = sheets.value.find(sheet => sheet.fileId === meta.value.fileId)
		addSheetToNavigation({ ...(navigationSheet || {}), ...meta.value, encrypted: Boolean(encryptionContext.value),
			formLocked: !encryptionContext.value && snapshot.settings.formLocked === true,
			elements: [], refreshElements: !encryptionContext.value })
		if (meta.value?.fileId && preferences.value.lastFileId !== meta.value.fileId) {
			await persistLastFileId(meta.value.fileId)
		}
		if (writeVersion === changeNumber) {
			dirty.value = false
			remoteUpdate.value = null
			removeConfirmedDrafts()
		} else {
			writeDraft()
		}
		return true
	} catch (error) {
		if (!stillCurrent()) return false
		if (statusOf(error) === 423 && !error.pendingMeta) throw error
		if (isConflict(error)) {
			conflict.value = true
			problem.value = t('cocalculator', 'This sheet was changed elsewhere. Your version is kept here.')
		} else {
			problem.value = error?.message || t('cocalculator', 'Could not save the sheet.')
		}
		writeDraft({ pendingPath: error?.pendingMeta?.path || (!meta.value?.etag ? meta.value?.path : null) })
		return false
	}
}

const saveCoordinator = createSaveCoordinator({
	isDirty: () => dirty.value,
	isBlocked: () => sessionDisposed || Boolean(lockedEnvelope.value) || readonly.value || conflict.value || protectionChanged.value,
	isEphemeral: () => !meta.value && !hasContent(current.value),
	getRevision: () => changeNumber,
	getIdentity: () => current.value,
	onLocked: () => {
		clearTimeout(saveTimer)
		problem.value = t('cocalculator', 'The sheet is temporarily locked on the server. Your edits are kept as a local draft.')
		void writeDraft()
	},
	clearEphemeral: () => {
		dirty.value = false
		problem.value = ''
		removeConfirmedDrafts()
	},
	writeRevision,
	onSaving: value => { saving.value = value },
	onInvariant: () => {
		problem.value = t('cocalculator', 'Could not finish saving the sheet. Your edits are kept as a draft.')
		writeDraft()
	},
})

async function saveNow() {
	flushDraft()
	clearTimeout(saveTimer)
	return saveCoordinator.save()
}

function waitForActiveSave() {
	return saveCoordinator.wait()
}

async function flushPendingChanges() {
	flushDraft()
	clearTimeout(saveTimer)
	return saveCoordinator.flush()
}

function onUnfocusedChartHistoryKey(event) {
	if (loading.value) return
	if (event.defaultPrevented || event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return
	if (event.target !== document.body && event.target !== document.documentElement) return
	if (document.querySelector('[role="dialog"], [role="menu"]')) return
	const key = event.key?.toLowerCase()
	if (key !== 'z' && key !== 'y') return
	const direction = event.shiftKey || key === 'y' ? 'redo' : 'undo'
	// Inserting/deleting a chart deliberately leaves no field focused. Route only
	// that editor's pending chart history, never shortcuts inside another field.
	if (!editors.get(activeContainer.value)?.runUnfocusedChartHistory(direction)) return
	event.preventDefault()
	event.stopPropagation()
}

function onManualSaveKey(event) {
	if (event.repeat || event.altKey || event.shiftKey) return
	if (!(event.metaKey || event.ctrlKey) || event.key?.toLowerCase() !== 's') return
	event.preventDefault()
	event.stopPropagation()
	void confirmSheetSave()
}

function whenTitleSaveSettles() {
	if (!titleSaving.value) return Promise.resolve()
	return new Promise(resolve => {
		const stop = watch(titleSaving, value => {
			if (!value) { stop(); resolve() }
		})
		if (!titleSaving.value) { stop(); resolve() }
	})
}

async function confirmSheetSave() {
	const generation = ++manualSaveGeneration
	const stillCurrent = () => generation === manualSaveGeneration
	if (!ready.value || loading.value) return
	if (readonly.value || conflict.value || protectionChanged.value || encryptionBusy.value) {
		if (stillCurrent() && !problem.value) showInfo(t('cocalculator', 'This sheet cannot be saved right now.'))
		return
	}
	if (editingAreaTitleId.value || titleSaving.value) {
		if (editingAreaTitleId.value && !titleSaving.value) {
			const container = current.value.containers.find(item => item.id === editingAreaTitleId.value)
			if (container) await finishAreaRename(container, true)
		}
		if (titleSaving.value) await whenTitleSaveSettles()
	}
	const titleWillWrite = editingTitle.value && (
		titleDraft.value !== current.value.title
		|| (titleFolderId.value !== 'current' && titleFolderId.value !== currentTitleFolderId())
	)
	const expectedWrite = dirty.value || saving.value || titleWillWrite
	if (editingTitle.value || titleSaving.value) {
		if (!titleSaving.value) await finishRename(true)
		if (titleSaving.value) await whenTitleSaveSettles()
	}
	if (!stillCurrent() || editingTitle.value || editingAreaTitleId.value || problem.value || conflict.value || readonly.value || protectionChanged.value || encryptionBusy.value) return
	if (!meta.value && !hasContent(current.value)) {
		if (dirty.value || saving.value) {
			const settled = await flushPendingChanges()
			if (!stillCurrent() || !settled || problem.value) return
		}
		showInfo(t('cocalculator', 'Nothing to save yet.'))
		return
	}
	if (!expectedWrite && !dirty.value && !saving.value) {
		if (!stillCurrent()) return
		if (meta.value?.fileId) showSuccess(t('cocalculator', 'Sheet saved.'))
		else showInfo(t('cocalculator', 'Nothing to save yet.'))
		return
	}
	const saved = await flushPendingChanges()
	if (!stillCurrent() || !saved || problem.value || conflict.value) return
	if (!meta.value && !hasContent(current.value)) {
		showInfo(t('cocalculator', 'Nothing to save yet.'))
		return
	}
	showSuccess(t('cocalculator', 'Sheet saved.'))
}

let pendingEditorFocus = null
function registerEditor(id, editor) {
	if (!editor) { editors.delete(id); return }
	editors.set(id, editor)
	if (pendingEditorFocus?.id !== id) return
	const { previous } = pendingEditorFocus
	pendingEditorFocus = null
	if (id === activeContainer.value && !panel.value && !editingTitle.value && !editingAreaTitleId.value
		&& (document.activeElement === previous || document.activeElement === document.body)) editor.focus()
}
async function focusEditor(id = activeContainer.value) {
	await nextTick()
	const editor = editors.get(id)
	pendingEditorFocus = editor ? null : { id, previous: document.activeElement }
	editor?.focus()
}

function draftTimestamp(value) {
	if (!value) return t('cocalculator', 'Time unknown')
	try {
		return new Intl.DateTimeFormat(getCanonicalLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
	} catch {
		return value
	}
}

function openRecoveryDialog() {
	refreshRecoverableDrafts()
	recoveryDialog.value = true
}

async function openDraft(draft, unlocked = null) {
	if (draft.invalid || recoveringDraft.value) return
	if ((dirty.value || saving.value) && !await flushPendingChanges()) return
	recoveringDraft.value = true
	let source
	let selected
	try {
		source = localStorage.getItem(draft.key)
		if (!source) {
			refreshRecoverableDrafts()
			showInfo(t('cocalculator', 'This draft is no longer available.'))
			recoveringDraft.value = false
			return
		}
		selected = decodeDraft(source)
		if (selected.encrypted) {
			if (!unlocked) {
				encryptedDraftRequest.value = { draft, source }
				recoveringDraft.value = false
				recoveryDialog.value = false
				openEncryptionDialog('unlock')
				return
			}
			if (source !== unlocked.source) throw new Error(t('cocalculator', 'The draft has changed. Open it again.'))
			selected.document = unlocked.document
			if (selected.sealedPath) selected.pendingPath = await decryptDraftPath(selected.sealedPath, selected.envelope, unlocked.context)
		}
	} catch (error) {
		showError(error?.message || t('cocalculator', 'Could not read the local draft.'))
		recoveringDraft.value = false
		return
	}
	let serverMeta = null
	let verifiedBase = null
	let draftConflict = false
	let recoveredMerge = false
	try {
		if (selected.fileId) {
			const loaded = await loadSheet({ fileId: selected.fileId }, { getMetadata: getSheetMetadata, read: readDocument })
			serverMeta = { ...loaded.sheet, etag: loaded.result.etag, contentHash: loaded.result.contentHash, encrypted: loaded.result.encrypted }
			verifiedBase = loaded.result.document
		} else if (selected.pendingPath || selected.path) {
			const pending = { fileId: '', path: selected.pendingPath || selected.path, etag: '' }
			serverMeta = { ...await verifyDocument(pending, selected.document, unlocked?.context), writable: true }
		}
		draftConflict = recoveryRequiresManualCopy(selected, serverMeta)
		if (Boolean(serverMeta?.encrypted) !== selected.encrypted) draftConflict = true
		if (draftConflict && selected.fileId === serverMeta?.fileId && serverMeta?.writable && !serverMeta.encrypted
			&& !selected.encrypted && selected.baseDocument && selected.baseEtag && selected.baseContentHash && verifiedBase) {
			const merge = mergeSheetRevisions(selected.baseDocument, selected.document, verifiedBase)
			if (merge.merged) {
				selected.document = merge.document
				draftConflict = false
				recoveredMerge = true
			}
		}
		if (serverMeta?.encrypted && !selected.encrypted) throw new Error(t('cocalculator', 'This older draft is unencrypted. Open the encrypted sheet first. Your draft will be kept.'))
	} catch (error) {
		if (![404, 412].includes(statusOf(error))) {
			showError(error?.message || t('cocalculator', 'Could not check the server version of the draft.'))
			recoveringDraft.value = false
			return
		}
		// A missing original file must never turn a recovered file draft into an automatic new write.
		draftConflict = recoveryRequiresManualCopy(selected, null, statusOf(error))
	}

	forgetSheetSecrets()
	if (!draftConflict && !selected.encrypted) baseDocument = verifiedBase
	encryptionContext.value = unlocked?.context || null
	current.value = structuredClone(selected.document)
	meta.value = serverMeta ? { ...serverMeta, title: serverMeta.title || sheetTitle(selected.document) } : null
	creationFolderId.value = selected.creationFolderId
	selectedFolderId.value = serverMeta ? folderForSheet(serverMeta, allFolders.value) : creationFolderId.value
	revealFolder(parentPath(serverMeta?.path || allFolders.value.find(folder => folder.folderId === creationFolderId.value)?.path + '/new'))
	restoredDraft = { key: draft.key, source }
	recoveryTarget = draftConflict && !serverMeta ? {
		identity: selected.identity,
		fileId: selected.fileId,
		path: selected.path,
		pendingPath: selected.pendingPath,
		unverifiedDestination: selected.unverifiedDestination,
	} : null
	currentDraftKey = null
	activeContainer.value = current.value.containers[0].id
	dirty.value = true
	changeNumber = Math.max(changeNumber + 1, Number(selected.revision || 0) + 1)
	conflict.value = draftConflict
	remoteUpdate.value = null
	problem.value = draftConflict ? (serverMeta?.writable === false
		? t('cocalculator', 'This sheet can no longer be edited. Your version is kept as a local draft.')
		: serverMeta ? t('cocalculator', 'The server version has changed since this draft was saved. Your version is kept.')
			: t('cocalculator', 'The original file is unavailable or contains a different version. Your version is kept as a local draft.')) : ''
	recoveryDialog.value = false
	panel.value = ''
	writeDraft()
	refreshRecoverableDrafts()
	if (!draftConflict) scheduleSave()
	if (recoveredMerge) showInfo(t('cocalculator', 'Changes from another version were merged automatically.'))
	focusEditor()
	recoveringDraft.value = false
}

async function downloadDraft(draft) {
	if (draft.invalid) return
	try {
		const source = localStorage.getItem(draft.key)
		if (!source) { refreshRecoverableDrafts(); showInfo(t('cocalculator', 'This draft is no longer available.')); return }
		const decoded = decodeDraft(source)
		if (decoded.encrypted) downloadSource(JSON.stringify(decoded.envelope) + '\n', t('cocalculator', '{title} – draft.cocalc', { title: decoded.title }, { escape: false, sanitize: false }))
		else await downloadDocument(decoded.document, t('cocalculator', '{title} – draft.cocalc', { title: sheetTitle(decoded.document, emptySheetTitle) }, { escape: false, sanitize: false }), null)
	} catch { showError(t('cocalculator', 'Could not download the local draft.')) }
}

function requestDiscard(draft) {
	discardCandidate.value = draft
	nextTick(() => discardCancel.value?.$el?.focus())
}

function cancelDiscard() {
	const key = discardCandidate.value?.key
	discardCandidate.value = null
	nextTick(() => [...document.querySelectorAll('[data-discard-key]')].find(button => button.dataset.discardKey === key)?.focus())
}

function discardDraft() {
	const draft = discardCandidate.value
	if (!draft) return
	discardCandidate.value = null
	try {
		if (!removeStoredDraftIfUnchanged(localStorage, preferences.value.accountId, draft.key, draft.source)) {
			showInfo(t('cocalculator', 'The draft changed in another tab. The list is being updated.'))
		}
	} catch { showError(t('cocalculator', 'Could not discard the draft.')) }
	refreshRecoverableDrafts()
	if (!recoverableDrafts.value.length) recoveryDialog.value = false
	else nextTick(() => document.querySelector('.cocalculator-recovery-item button')?.focus())
}

function markProtection(fileId, salt = null) {
	if (!fileId) return
	const key = protectionKey(preferences.value.accountId, fileId)
	if (salt) localStorage.setItem(key, salt)
	else localStorage.removeItem(key)
}

function forgetSheetSecrets() {
	parseCache.clear()
	baseDocument = null
	flushDraft()
	currencyGeneration++; clearTimeout(currencyTimer); currencyDialog.value = null; transientCurrencyRates.value = {}
	securityGeneration++
	rowCut = null
	if (encryptionContext.value || lockedEnvelope.value || protectionChanged.value) copiedLine.value = null
	draftWriter.invalidate()
	encryptionContext.value = null
	lockedEnvelope.value = null
	protectionChanged.value = false
	encryptionMode.value = ''
	encryptionError.value = ''
	encryptedDraftRequest.value = null
	lineDeletion.value = null
	containerAction.value = null
	closeAreaNote()
	areaNoteReturnElement = null
	editingTitle.value = false
	titleDraft.value = ''; titleOriginal.value = ''; titleFolderId.value = ''; areaTitleDraft.value = ''
	moveHistory.clear()
}

function closeEncryptionDialog() {
	if (encryptionBusy.value) return
	if (lockedEnvelope.value) variableOverviewFor.value = null
	const target = encryptionReturnFocus.value
	encryptionReturnFocus.value = null
	if (encryptedDraftRequest.value) recoveryDialog.value = true
	else nextTick(() => {
		const trigger = target?.isConnected ? target : target?.id && document.getElementById(target.id)
		if (trigger instanceof HTMLElement && !encryptionMode.value) trigger.focus({ preventScroll: true })
	})
	encryptionMode.value = ''
	encryptionError.value = ''
	encryptedDraftRequest.value = null
}

function openEncryptionDialog(mode) {
	commitActiveTitleEdits()
	if (encryptionBusy.value || mode !== 'unlock' && (readonly.value || conflict.value)) return
	encryptionReturnFocus.value = actionDialogReturnFocus()
	encryptionError.value = ''
	encryptionMode.value = mode
}

async function latestEncryptedFile() {
	const fresh = await getSheetMetadata(meta.value.fileId)
	const stored = await readDocument(fresh)
	if (!stored.encrypted) throw new Error(t('cocalculator', 'The sheet is no longer encrypted. Open it again.'))
	return { fresh: { ...fresh, etag: stored.etag, contentHash: stored.contentHash, encrypted: true }, envelope: stored.envelope }
}

async function submitEncryption(password) {
	if (encryptionBusy.value) return
	const mode = encryptionMode.value
	const generation = securityGeneration
	const assertActive = () => { if (generation !== securityGeneration) throw new Error(t('cocalculator', 'The operation was canceled.')) }
	encryptionBusy.value = true
	encryptionError.value = ''
	clearTimeout(saveTimer)
	try {
		if (titleSaving.value) await whenTitleSaveSettles()
		await waitForActiveSave()
		assertActive()
		if (mode === 'unlock') {
			const request = encryptedDraftRequest.value
			if (request) {
				const unlocked = await unlockDocument(decodeDraft(request.source).envelope, password)
				assertActive()
				await openDraft(request.draft, { ...unlocked, source: request.source })
			} else {
				const { fresh, envelope } = await latestEncryptedFile()
				const unlocked = await unlockDocument(envelope, password)
				assertActive()
				if (protectionChanged.value) {
					// Preserve the older tab's unsaved source as an encrypted conflict copy.
					const previousContext = encryptionContext.value
					encryptionContext.value = unlocked.context
					protectionChanged.value = false
					await protectMatchingDrafts(localStorage, preferences.value.accountId, current.value.id, meta.value.fileId, unlocked.context, previousContext)
					await writeDraft()
				} else {
					forgetSheetSecrets()
					meta.value = fresh
					current.value = unlocked.document
					encryptionContext.value = unlocked.context
					activeContainer.value = current.value.containers[0].id
				}
				markProtection(fresh.fileId, unlocked.context.salt)
			}
		} else if (mode === 'decrypt') {
			if (readonly.value || conflict.value) throw new Error(t('cocalculator', 'This sheet cannot be changed right now.'))
			const { fresh, envelope } = await latestEncryptedFile()
			await unlockDocument(envelope, password)
			assertActive()
			if (!fresh.writable || fresh.etag !== meta.value.etag) throw new Error(t('cocalculator', 'The sheet has changed. Open the latest version first.'))
			await writeCurrentDocument(snapshotDocument(current.value), null, { removeEncryption: true })
			encryptionContext.value = null
			markProtection(meta.value.fileId)
			dirty.value = false
			removeConfirmedDrafts()
			await refreshSheets()
			showSuccess(t('cocalculator', 'Encryption removed.'))
		} else if (mode === 'encrypt' || mode === 'password') {
			if (readonly.value || conflict.value || protectionChanged.value) throw new Error(t('cocalculator', 'This sheet cannot be encrypted right now.'))
			const context = await createEncryptionContext(password)
			assertActive()
			const previousContext = encryptionContext.value
			draftWriter.invalidate()
			encryptionContext.value = context
			markProtection(meta.value?.fileId, context.salt)
			await protectMatchingDrafts(localStorage, preferences.value.accountId, current.value.id, meta.value?.fileId, context, previousContext)
			assertActive()
			current.value.updatedAt = new Date().toISOString()
			dirty.value = true
			changeNumber++
			await writeDraft()
			if (!await saveNow()) throw new Error(problem.value || t('cocalculator', 'Could not save encryption yet.'))
			showSuccess(mode === 'password' ? t('cocalculator', 'Password changed.') : t('cocalculator', 'Sheet encrypted.'))
		}
		encryptionMode.value = ''
		encryptedDraftRequest.value = null
	} catch (error) {
		if (generation !== securityGeneration) return
		encryptionError.value = error?.message || t('cocalculator', 'Could not complete encryption.')
		if (['encrypt', 'password'].includes(mode) && encryptionContext.value) {
			dirty.value = true
			changeNumber++
			problem.value = t('cocalculator', 'Encryption has not finished saving. {error}', { error: encryptionError.value }, { escape: false })
			await writeDraft()
		}
	} finally {
		password = ''
		encryptionBusy.value = false
		if (!encryptionMode.value && !lockedEnvelope.value) focusEditor()
	}
}

async function closeEncryptedSheet() {
	variableOverviewFor.value = null
	if (!encryptionContext.value || encryptionBusy.value) return false
	commitActiveTitleEdits()
	if (titleSaving.value) await whenTitleSaveSettles()
	if (!encryptionContext.value || encryptionBusy.value || titleSaving.value) return false
	if (!await flushPendingChanges()) return false
	if (!meta.value?.fileId) return newSheet({ skipSave: true })
	return openSheet(meta.value, { skipSave: true, prompt: false })
}

const isMobileNavigation = useIsMobile()

async function openSheet(sheet, { skipSave = false, prompt = true, fromNavigation = false } = {}) {
	if (loading.value || encryptionBusy.value) return false
	function finishOpen() {
		const closeNavigation = fromNavigation && isMobileNavigation.value
		if (closeNavigation) emit('toggle-navigation', { open: false })
		if (lockedEnvelope.value) {
			if (prompt) openEncryptionDialog('unlock')
		} else if (!closeNavigation) {
			focusEditor()
		}
		return true
	}
	if (!skipSave && sheet.fileId && sheet.fileId === meta.value?.fileId && !lockedEnvelope.value && !encryptionContext.value && !remoteUpdate.value) {
		panel.value = ''
		return finishOpen()
	}
	commitActiveTitleEdits()
	loading.value = true
	try {
		if (titleSaving.value) await whenTitleSaveSettles()
		if (encryptionBusy.value || titleSaving.value) return false
		if (!skipSave && (conflict.value || (dirty.value || saving.value) && !await flushPendingChanges())) return false
		const loaded = await loadSheet(sheet, { getMetadata: getSheetMetadata, read: readDocument })
		sheet = loaded.sheet
		const result = loaded.result
		failedDirectId.value = null
		editingAreaTitleId.value = null
		panel.value = ''
		forgetSheetSecrets()
		meta.value = { ...sheet, etag: result.etag, contentHash: result.contentHash, encrypted: result.encrypted, icon: result.document?.icon || 'page', color: result.document?.color ?? null, firstAreaNote: result.encrypted ? '' : result.document?.containers[0]?.note || '' }
		syncSheetInNavigation(meta.value)
		current.value = result.document || createDocument()
		baseDocument = result.document ? snapshotDocument(result.document) : null
		selectOpenSheetFolder(sheet)
		lockedEnvelope.value = result.envelope
		markProtection(sheet.fileId, result.envelope?.salt)
		conflict.value = false
		remoteUpdate.value = null
		problem.value = ''
		activeContainer.value = current.value.containers[0].id
		dirty.value = false
		currentDraftKey = null
		pendingDraftRemovals.clear()
		restoredDraft = null
		recoveryTarget = null
		refreshRecoverableDrafts()
		void pruneConfirmedDrafts(localStorage, preferences.value.accountId, recoverableDrafts.value, meta.value, result.document?.id)
			.then(refreshRecoverableDrafts).catch(() => {})
		if (inAppFolder(sheet.path, appFolder.value) && preferences.value.lastFileId !== sheet.fileId) {
			void persistLastFileId(sheet.fileId)
		}
		loading.value = false
		return finishOpen()
	} catch (error) {
		problem.value = error?.message || t('cocalculator', 'Could not open the sheet.')
		return false
	} finally {
		loading.value = false
	}
}

async function openByFileId(fileId, { allowExternal = true } = {}) {
	const id = String(fileId)
	let sheet = sheets.value.find(item => item.fileId === id)
	if (!sheet) {
		if (allowExternal) {
			sheet = { fileId: id }
		} else {
			try {
				sheet = await getSheetMetadata(id, { details: false })
			} catch {
				return false
			}
			if (!inAppFolder(sheet?.path, appFolder.value)) return false
		}
	}
	return openSheet(sheet, { skipSave: true })
}

async function newSheet({ skipSave = false, folderId = newSheetFolderId.value } = {}) {
	if (loading.value || encryptionBusy.value) return false
	commitActiveTitleEdits()
	if (titleSaving.value) await whenTitleSaveSettles()
	if (encryptionBusy.value || titleSaving.value) return false
	if (!skipSave && (conflict.value || (dirty.value || saving.value) && !await flushPendingChanges())) return false
	forgetSheetSecrets()
	current.value = createDocument()
	failedDirectId.value = null
	editingAreaTitleId.value = null
	meta.value = null
	creationFolderId.value = folderId
	selectedFolderId.value = folderId
	revealFolder(allFolders.value.find(folder => folder.folderId === folderId)?.path || appFolder.value)
	activeContainer.value = current.value.containers[0].id
	dirty.value = false
	problem.value = ''
	conflict.value = false
	remoteUpdate.value = null
	panel.value = ''
	currentDraftKey = null
	pendingDraftRemovals.clear()
	restoredDraft = null
	recoveryTarget = null
	refreshRecoverableDrafts()
	const closingMobileNavigation = isMobileNavigation.value
	if (closingMobileNavigation) {
		suppressTitleFocusOut = true
		emit('toggle-navigation', { open: false })
	}
	await beginRename()
	if (closingMobileNavigation) {
		clearTimeout(titleRefocusTimer)
		titleRefocusTimer = setTimeout(() => {
			titleRefocusTimer = null
			suppressTitleFocusOut = false
			if (editingTitle.value) focusRenameInput(titleInput.value)
		}, 0)
	}
	return true
}

function addContainer() {
	if (templateReadonly.value || current.value.containers.length >= MAX_CONTAINERS) return
	const next = Math.max(...current.value.containers.map(container => Number(container.alias.slice(1)))) + 1
	const container = { id: crypto.randomUUID(), alias: `c${next}`, title: '', note: '', color: null, showTotal: false, collapsed: false, text: '', lineIds: createLineIds(''), lineNotes: {}, inlineNotes: {}, lineColors: {}, tableColors: {}, tableBorders: {}, tableWidths: {}, timers: {} }
	current.value.layout = appendLayoutArea(current.value.layout, current.value.containers.map(area => area.id), container.id)
	current.value.containers.push(container)
	activeContainer.value = container.id
	changed()
	if (isTabs.value) {
		void beginAreaRename(container)
		nextTick(() => {
			scrollActiveTabIntoView(container.id)
		})
	} else {
		focusEditor()
	}
}

function dialogButtonElement(button) {
	const element = button?.$el ?? button
	return element instanceof HTMLElement ? element : null
}

function actionDialogReturnFocus() {
	const focused = document.activeElement
	// NcActions closes after dispatching the action. Return to its visible
	// trigger instead of letting the dialog remember a disappearing menu item.
	const triggerId = focused?.closest('[role="menu"]')?.getAttribute('aria-labelledby')
	return (triggerId && document.getElementById(triggerId)) || focused
}

function focusContainerAction(type = containerAction.value?.type) {
	const target = type === 'clear' ? containerActionConfirm.value : containerActionCancel.value
	dialogButtonElement(target)?.focus({ preventScroll: true })
}

function closeContainerAction() {
	clearTimeout(containerActionFocusTimer)
	containerActionFocusTimer = null
	containerAction.value = null
}

function moveContainerActionFocus(event) {
	if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
	const buttons = [containerActionCancel.value, containerActionConfirm.value].map(dialogButtonElement).filter(Boolean)
	if (!buttons.length) return
	event.preventDefault()
	const currentIndex = Math.max(0, buttons.indexOf(document.activeElement))
	const direction = event.key === 'ArrowRight' ? 1 : -1
	buttons[(currentIndex + direction + buttons.length) % buttons.length].focus({ preventScroll: true })
}

function areaMenuState(container, index) {
	if (templateReadonly.value || fillMode.value) return null
	const preset = currentLayoutPreset.value
	return {
		canAdd: current.value.containers.length < MAX_CONTAINERS,
		canArrange: multiple.value && current.value.containers.length > 1,
		canCollapse: multiple.value && !isTabs.value,
		collapsed: isAreaCollapsed(container.id),
		color: container.color ?? null,
		hasNote: Boolean(container.note?.trim()),
		showTotal: container.showTotal === true,
		canCopyResults: Boolean(container.text?.trim()),
		canClear: Boolean(container.text?.trim()),
		canDelete: multiple.value && index > 0,
		layoutPreset: preset,
	}
}

function handleAreaMenuAction(container, { action, value } = {}) {
	if (action === 'copy-results') {
		const index = current.value.containers.indexOf(container)
		if (index >= 0) return copyAreaWithResults(container, index)
		return
	}
	if (templateReadonly.value || !current.value.containers.includes(container)) return
	activeContainer.value = container.id
	switch (action) {
		case 'rename': return requestRename(container)
		case 'add': return addContainer()
		case 'collapse': return toggleAreaCollapse(container.id)
		case 'arrange': return value === 'place' ? requestAreaArrangement(container, 'place') : applyLayoutPreset(value, container)
		case 'color': return chooseSurfaceColor(value, container)
		case 'note': return openAreaNote(container)
		case 'total': return toggleAreaTotal(container)
		case 'clear': return requestContainerAction(container, 'clear')
		case 'delete': return requestContainerAction(container, 'delete')
	}
}

async function requestContainerAction(container, type) {
	const index = current.value.containers.findIndex(item => item.id === container.id)
	if (templateReadonly.value || index < 0 || (type === 'delete' && index === 0)) return
	containerActionReturnFocus.value = actionDialogReturnFocus()
	containerAction.value = { containerId: container.id, type }
	await nextTick()
	focusContainerAction(type)
	clearTimeout(containerActionFocusTimer)
	containerActionFocusTimer = window.setTimeout(() => focusContainerAction(type), 320)
}

function confirmContainerAction() {
	const action = containerAction.value
	const index = current.value.containers.findIndex(container => container.id === action?.containerId)
	if (templateReadonly.value || index < 0) { closeContainerAction(); return }
	const container = current.value.containers[index]
	if (action.type === 'delete') {
		if (index === 0) { closeContainerAction(); return }
		if (editingAreaTitleId.value === container.id) editingAreaTitleId.value = null
		current.value.containers.splice(index, 1)
		current.value.layout = removeLayoutArea(current.value.layout, container.id)
		if (current.value.containers.length === 1) current.value.containers[0].collapsed = false
		activeContainer.value = current.value.containers[Math.min(index, current.value.containers.length - 1)].id
	} else {
		setContainerText(container, '')
		activeContainer.value = container.id
	}
	closeContainerAction()
	changed()
	focusEditor()
}

function focusRenameInput(input) {
	if (!input) return
	input.focus({ preventScroll: true })
	input.select()
	input.$el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

async function beginRename() {
	if (templateReadonly.value) return
	if (isTabs.value) {
		const first = current.value.containers[0]
		if (first) return beginAreaRename(first)
	}
	if (multiple.value && isAreaCollapsed(current.value.containers[0]?.id)) return
	titleDraft.value = current.value.title
	titleOriginal.value = current.value.title
	titleFolderId.value = currentTitleFolderId()
	editingTitle.value = true
	await nextTick()
	focusRenameInput(titleInput.value)
}

function commitActiveTitleEdits() {
	if (editingTitle.value) void finishRename(true)
	if (editingAreaTitleId.value) {
		const container = current.value.containers.find(item => item.id === editingAreaTitleId.value)
		if (container) finishAreaRename(container, true)
		else editingAreaTitleId.value = null
	}
}

function openSheetIconPicker() {
	if (templateReadonly.value) return
	sheetIconReturnFocus.value = actionDialogReturnFocus()
	commitActiveTitleEdits()
	sheetIconDialog.value = true
}

function chooseSheetIcon(icon) {
	if (templateReadonly.value || !isSheetIcon(icon)) return
	sheetIconDialog.value = false
	if (sheetIcon(current.value.icon) === icon) return
	current.value.icon = icon
	changed()
}

function moveSheetIconChoice(event) {
	if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	const currentBtn = event.target?.closest?.('button')
	const group = currentBtn?.closest?.('.sheet-icon-choices')
	if (!group || !currentBtn) return
	const buttons = [...group.querySelectorAll('button:not(:disabled)')].filter(btn => btn.getClientRects().length)
	const index = buttons.indexOf(currentBtn)
	if (index < 0) return
	const next = choiceInDirection(buttons.map(btn => btn.getBoundingClientRect()), index, event.key)
	event.preventDefault()
	event.stopPropagation()
	buttons[next]?.focus()
}

function toggleAreaTotal(container) {
	if (templateReadonly.value || !current.value.containers.includes(container)) return
	container.showTotal = container.showTotal !== true
	changed()
}

async function copyAreaTotal(container, event) {
	const area = calculated.value.find(item => item.id === container.id)
	if (!area?.total || area.error || event.detail > 1) return
	const element = event.currentTarget
	try {
		await copyText(area.totalSource)
		flashResult(element)
	} catch (error) { showError(error?.message || t('cocalculator', 'Could not copy the grand total.')) }
}

const hasAnySheetText = computed(() => current.value.containers.some(area => Boolean(area.text?.trim())))

const hasSummableRows = area => area?.rows?.some(row => (row.kind === 'calculation' || row.kind === 'timer') && isSummableValue(row.value) && !row.error)
function showAreaTotal(container, area) {
	return container?.showTotal && hasSummableRows(area)
}
function visibleAreaTotalText(container, area) {
	if (!showAreaTotal(container, area)) return ''
	return area.total ? area.totalText : ''
}

async function copyAreaWithResults(container, index) {
	const area = calculated.value[index]
	const output = formatAreaWithResults(container, area, {
		referenceTargets: referenceTargets.value,
		totalText: visibleAreaTotalText(container, area),
		includeTitle: false,
	})
	if (!output) { showInfo(t('cocalculator', 'Nothing to copy.')); return }
	try {
		await copyText(output)
		showSuccess(multiple.value ? t('cocalculator', 'Area copied with results.') : t('cocalculator', 'Sheet copied with results.'))
	} catch (error) { showError(error?.message || t('cocalculator', 'Could not copy to the clipboard.')) }
}

async function copySheetWithResults() {
	const output = formatSheetWithResults(current.value.containers, calculated.value, {
		sheetTitle: sheetTitle(current.value),
		referenceTargets: referenceTargets.value,
		areaTotalText: (container, area) => visibleAreaTotalText(container, area),
	})
	if (!output) { showInfo(t('cocalculator', 'Nothing to copy.')); return }
	try {
		await copyText(output)
		showSuccess(t('cocalculator', 'Sheet copied with results.'))
	} catch (error) { showError(error?.message || t('cocalculator', 'Could not copy to the clipboard.')) }
}

function openAreaNote(container, event) {
	if (lockedEnvelope.value || encryptionBusy.value || !current.value.containers.includes(container) || templateReadonly.value && !container.note?.trim()) return
	commitActiveTitleEdits()
	activeContainer.value = container.id
	areaNoteReturnElement = event?.currentTarget || null
	areaNote.value = { sheetId: current.value.id, containerId: container.id, text: container.note || '' }
}
function closeAreaNote() { areaNote.value = null }
function areaNoteReturnFocus() { return areaNoteReturnElement?.isConnected ? areaNoteReturnElement : false }
function saveAreaNote(text) {
	const container = areaNoteContainer.value
	if (!container || templateReadonly.value) return
	try {
		const note = updatedNote({}, container.id, text)[container.id] || ''
		if (note !== (container.note || '')) { container.note = note; changed() }
		closeAreaNote()
	} catch (error) { showError(error.message) }
}
function navigationAreaNote(sheet) {
	if (meta.value?.fileId === sheet.fileId && !lockedEnvelope.value && !protectionChanged.value) return current.value.containers[0]?.note || ''
	return !sheet.firstAreaNote || sheet.encrypted || isLocallyProtected(localStorage, preferences.value.accountId, sheet.fileId) ? '' : sheet.firstAreaNote
}
async function openNavigationAreaNote(sheet, event) {
	const returnElement = event?.currentTarget
	if (meta.value?.fileId !== sheet.fileId && !await openSheet(sheet)) return
	if (lockedEnvelope.value || protectionChanged.value) return
	panel.value = ''
	openAreaNote(current.value.containers[0], { currentTarget: returnElement })
}

function openSurfaceColorPicker(container = null) {
	if (templateReadonly.value) return
	commitActiveTitleEdits()
	surfaceColorTarget.value = { sheetId: current.value.id, containerId: container?.id ?? null }
}

function chooseSurfaceColor(color, container = null) {
	if (templateReadonly.value) return
	const targetContainer = container ?? (surfaceColorTarget.value?.containerId
		? current.value.containers.find(area => area.id === surfaceColorTarget.value.containerId)
		: null)
	const isArea = Boolean(targetContainer)
	if (!isSurfaceColor(color, isArea)) return
	const owner = targetContainer ?? current.value
	surfaceColorTarget.value = null
	if (!owner || (owner.color ?? null) === color) return
	owner.color = color
	changed()
}

async function finishRename(commit = true, { moveFocus = false } = {}) {
	if (!editingTitle.value) return
	if (!commit) { editingTitle.value = false; return }
	const nextTitle = titleDraft.value
	const originalTitle = titleOriginal.value
	const nextFolderId = titleFolderId.value
	const folderChangedInitially = nextFolderId !== 'current' && nextFolderId !== currentTitleFolderId()
	const renameNeededInitially = nextTitle !== originalTitle
	editingTitle.value = false
	titleOriginal.value = nextTitle
	if (!renameNeededInitially && !folderChangedInitially) {
		if (moveFocus) focusEditor()
		return
	}
	if (nextTitle !== current.value.title) {
		current.value.title = nextTitle
		if (current.value.containers[0]) current.value.containers[0].title = nextTitle
		changed()
	}
	if (moveFocus) focusEditor()
	if (titleSaving.value) await whenTitleSaveSettles()
	titleSaving.value = true
	let titleSaved = false
	try {
		// A first autosave may finish while the title/folder editor is open.
		await waitForActiveSave()
		const folderChanged = nextFolderId !== 'current' && nextFolderId !== currentTitleFolderId()
		const renameNeeded = nextTitle !== originalTitle
		if (!meta.value && folderChanged) {
			await creationPath(nextFolderId)
			creationFolderId.value = nextFolderId
			changed()
		}
		if (!await flushPendingChanges()) return
		titleSaved = renameNeeded
		if (meta.value?.fileId && (renameNeeded || folderChanged)) {
			await renameCurrentSheet(folderChanged ? nextFolderId : null)
		}
		selectedFolderId.value = meta.value ? folderForSheet(meta.value, allFolders.value) : creationFolderId.value
		revealFolder(meta.value ? parentPath(meta.value.path) : await creationPath())
	} catch (error) {
		const message = error?.response?.data?.error || error?.message || t('cocalculator', 'Could not save the sheet name and folder.')
		if (isConflict(error)) { conflict.value = true; problem.value = message }
		showError(titleSaved ? t('cocalculator', 'The title was saved. Could not change the file name or folder: {message}', { message }) : message)
	} finally { titleSaving.value = false }
}

async function coordinateMove(move) {
	const result = await saveCoordinator.afterSave(async () => {
		const base = meta.value && { ...meta.value }
		const moved = await move(base)
		if (base?.fileId) {
			// A folder MOVE can change the active sheet's path too. Resolve by ID.
			const fresh = await getSheetMetadata(base.fileId)
			const checked = await compareSheetRevision(base, fresh, loadRemoteRevision)
			if (checked.changed) {
				const error = new Error(t('cocalculator', 'The sheet changed elsewhere. Open it again.'))
				error.status = 412
				conflict.value = true
				problem.value = error.message
				throw error
			}
			meta.value = { ...meta.value, ...checked.metadata }
			syncSheetInNavigation(meta.value)
			revisionChannel?.publish(meta.value)
		}
		return moved
	})
	if (!result) throw new Error(problem.value || t('cocalculator', 'Save your changes to the sheet first.'))
	return result
}

async function renameCurrentSheet(folderId = null) {
	await coordinateMove(async base => {
		const source = await getSheetMetadata(base.fileId)
		const target = folderId === null ? null : await getFolder(folderId)
		return renameDocument({ ...source, etag: base.etag }, sheetTitle(current.value), sheets.value.map(sheet => sheet.path), target, appFolder.value)
	})
	await refreshSheets()
}

async function syncSheetFileName() {
	if (!meta.value?.fileId) return
	try {
		await renameCurrentSheet()
	} catch (error) {
		showError(error?.message || t('cocalculator', 'Could not rename the file.'))
	}
}

async function beginAreaRename(container) {
	if (templateReadonly.value) return
	if (multiple.value && isAreaCollapsed(container.id)) return
	if (isTabs.value && activeContainer.value !== container.id) {
		activeContainer.value = container.id
	}
	editingAreaTitleId.value = container.id
	titleFolderId.value = currentTitleFolderId()
	const isFirst = container.id === current.value.containers[0]?.id
	if (isFirst) {
		areaTitleDraft.value = container.title || sheetTitle(current.value, '')
	} else {
		areaTitleDraft.value = container.title
	}
	await nextTick()
	focusRenameInput(areaTitleInput.value)
}

async function persistAreaFolderChange(nextFolderId = titleFolderId.value) {
	const folderChanged = nextFolderId !== 'current' && nextFolderId !== currentTitleFolderId()
	editingAreaTitleId.value = null
	if (!folderChanged) {
		return
	}
	if (titleSaving.value) await whenTitleSaveSettles()
	titleSaving.value = true
	try {
		await waitForActiveSave()
		if (!meta.value) {
			await creationPath(nextFolderId)
			creationFolderId.value = nextFolderId
			changed()
		}
		if (!await flushPendingChanges()) return
		if (meta.value?.fileId) {
			await renameCurrentSheet(nextFolderId)
		}
		selectedFolderId.value = meta.value ? folderForSheet(meta.value, allFolders.value) : creationFolderId.value
		revealFolder(meta.value ? parentPath(meta.value.path) : await creationPath())
	} catch (error) {
		const message = error?.response?.data?.error || error?.message || t('cocalculator', 'Could not change the folder.')
		if (isConflict(error)) { conflict.value = true; problem.value = message }
		showError(t('cocalculator', 'Could not change the file name or folder: {message}', { message }))
	} finally {
		titleSaving.value = false
	}
}

function finishAreaRename(container, commit = true) {
	if (editingAreaTitleId.value !== container.id) return
	if (commit) {
		const title = areaTitleDraft.value.trim()
		const previousTitle = container.title
		container.title = title
		const isFirst = container.id === current.value.containers[0]?.id
		const folderChanged = titleFolderId.value !== 'current' && titleFolderId.value !== currentTitleFolderId()
		if (isFirst) {
			const previousSheetTitle = current.value.title
			current.value.title = title
			if (title !== previousSheetTitle && !folderChanged) void syncSheetFileName()
		}
		if (title !== previousTitle) changed()
		if (folderChanged) {
			void persistAreaFolderChange(titleFolderId.value)
		} else {
			editingAreaTitleId.value = null
		}
	} else {
		editingAreaTitleId.value = null
	}
}

function requestRename(container) {
	if (templateReadonly.value) return
	if (multiple.value && isAreaCollapsed(container.id)) {
		toggleAreaCollapse(container.id)
	}
	if (isTabs.value) {
		beginAreaRename(container)
	} else if (container.id === current.value.containers[0]?.id) {
		beginRename()
	} else {
		beginAreaRename(container)
	}
}

function cancelTitleEditOnOutsidePointer(event) {
	if (event.target.closest('.inline-title-editor, .surface-color-popover, .nc-popover, [role="dialog"]')) return
	if (editingTitle.value && !titleEditor.value?.contains(event.target)) void finishRename(true)
	if (editingAreaTitleId.value && !areaTitleEditor.value?.contains(event.target)) {
		const container = current.value.containers.find(item => item.id === editingAreaTitleId.value)
		if (container) finishAreaRename(container, true)
	}
}

function cancelTitleEditOnFocusOut(event, finish) {
	if (suppressTitleFocusOut) return
	// The color picker is teleported outside the title editor. Its focus trap
	// must not finish the title edit and unmount its own trigger on opening.
	if (event.relatedTarget?.closest('.surface-color-popover, .surface-color-choices.cocalculator-mobile-sheet')) return
	// Native select menus and window changes can temporarily report no next target.
	if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) finish()
}

async function duplicateSheet(target = null) {
	const sheet = (target && target.fileId) ? target : meta.value
	if (sheet && sheet.fileId && sheet.fileId !== meta.value?.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	if (encryptionBusy.value || lockedEnvelope.value || protectionChanged.value) return
	commitActiveTitleEdits()
	if (titleSaving.value) await whenTitleSaveSettles()
	if (encryptionBusy.value || titleSaving.value || lockedEnvelope.value || protectionChanged.value) return
	if (!await flushPendingChanges()) return
	const copy = cloneDocument(current.value)
	try {
		const createdMeta = await writeNew(copy, sheets.value.map(item => item.path), encryptionContext.value, await creationPath(folderForSheet(meta.value, allFolders.value)), appFolder.value)
		await refreshSheets()
		const created = sheets.value.find(item => (createdMeta.fileId && item.fileId === createdMeta.fileId) || item.path === createdMeta.path)
			|| { ...createdMeta, title: sheetTitle(copy), writable: true, deletable: true, shareable: true }
		if (created) await openSheet(created, { skipSave: true })
		showSuccess(t('cocalculator', 'Sheet duplicated.'))
	} catch (error) {
		showError(error?.message || t('cocalculator', 'Could not duplicate the sheet.'))
	}
}

function requestSheetDelete(target = null) {
	const sheet = (target && target.fileId) ? target : meta.value
	if (!sheet || sheet.deletable === false) return
	commitActiveTitleEdits()
	sheetToDelete.value = sheet
	deleteDialog.value = true
}

async function confirmDelete() {
	deleteDialog.value = false
	const targetSheet = sheetToDelete.value || meta.value
	sheetToDelete.value = null
	if (!targetSheet || targetSheet.deletable === false) return
	const isCurrent = !targetSheet.fileId || targetSheet.fileId === meta.value?.fileId
	if (isCurrent) {
		if (titleSaving.value) await whenTitleSaveSettles()
		if (!meta.value?.deletable) return
		try {
			let target = await ensureCurrentMetadata()
			try {
				await deleteDocument(target)
			} catch (error) {
				if (statusOf(error) !== 404 || !target.fileId) throw error
				const moved = await getSheetMetadata(target.fileId)
				if (moved.etag !== target.etag) {
					const conflictError = new Error(t('cocalculator', 'The sheet changed after it was moved.'))
					conflictError.status = 412
					throw conflictError
				}
				meta.value = moved
				target = moved
				await deleteDocument(target)
			}
			removeConfirmedDrafts()
			await refreshSheets()
			showSuccess(t('cocalculator', 'The sheet was moved to the Nextcloud trash.'))
			await newSheet({ skipSave: true })
		} catch (error) {
			showError(isConflict(error) ? t('cocalculator', 'The sheet has changed. Deletion was canceled.') : error?.message || t('cocalculator', 'Could not delete the sheet.'))
		}
	} else {
		try {
			let target = targetSheet
			try {
				await deleteDocument(target)
			} catch (error) {
				if (statusOf(error) !== 404 || !target.fileId) throw error
				const moved = await getSheetMetadata(target.fileId)
				if (moved.etag !== target.etag) {
					const conflictError = new Error(t('cocalculator', 'The sheet changed after it was moved.'))
					conflictError.status = 412
					throw conflictError
				}
				target = moved
				await deleteDocument(target)
			}
			if (target.fileId) {
				try {
					const matchingDrafts = listDrafts(localStorage, preferences.value.accountId)
						.filter(d => d.fileId === target.fileId)
					for (const draft of matchingDrafts) {
						removeStoredDraftIfUnchanged(localStorage, preferences.value.accountId, draft.key, draft.source)
					}
					refreshRecoverableDrafts()
				} catch {}
			}
			await refreshSheets()
			showSuccess(t('cocalculator', 'The sheet was moved to the Nextcloud trash.'))
		} catch (error) {
			showError(isConflict(error) ? t('cocalculator', 'The sheet has changed. Deletion was canceled.') : error?.message || t('cocalculator', 'Could not delete the sheet.'))
		}
	}
}

async function renameSheetFromNav(sheet) {
	commitActiveTitleEdits()
	if (panel.value || meta.value?.fileId !== sheet.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	nextTick(() => {
		beginRename()
	})
}

async function changeSheetIconFromNav(sheet) {
	if (meta.value?.fileId !== sheet.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	openSheetIconPicker()
}

async function changeSheetColorFromNav(sheet, color) {
	if (meta.value?.fileId !== sheet.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	chooseSurfaceColor(color)
}

async function moveSheetFromNav(sheet) {
	if (meta.value?.fileId !== sheet.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	requestFolderAction('moveSheet')
}

async function toggleSheetLockFromNav(sheet) {
	if (meta.value?.fileId !== sheet.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	setSheetLocked(!fillMode.value)
}

async function encryptionFromNav(sheet, action) {
	if (meta.value?.fileId !== sheet.fileId) {
		const opened = await openSheet(sheet)
		if (!opened) return
	}
	openEncryptionDialog(action)
}

function downloadSource(source, filename) {
	const url = URL.createObjectURL(new Blob([source], { type: 'application/json' }))
	const anchor = window.document.createElement('a')
	anchor.href = url
	anchor.download = filename
	anchor.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function downloadDocument(sheetDocument = current.value, filename = `${sheetTitle(sheetDocument)}.cocalc`, context = encryptionContext.value) {
	try {
		if (sheetDocument === current.value && (lockedEnvelope.value || protectionChanged.value)) throw new Error(t('cocalculator', 'Open the sheet with its password first.'))
		downloadSource(await serializeStoredDocument(snapshotDocument(sheetDocument), context), filename)
		return true
	} catch (error) { showError(error.message); return false }
}

async function keepConflictAsCopy() {
	if (encryptionBusy.value || lockedEnvelope.value || protectionChanged.value) return
	const sourceRevision = changeNumber
	const copy = cloneDocument(current.value)
	const copiedLineIds = new Map(current.value.containers.flatMap((container, index) => container.lineIds.map((id, line) => [id, copy.containers[index].lineIds[line]])))
	const oldDraftKey = currentDraftKey
	try {
		const createdMeta = await writeNew(copy, sheets.value.map(sheet => sheet.path), encryptionContext.value, await creationPath(), appFolder.value)
		meta.value = {
			...createdMeta,
			title: sheetTitle(copy),
			mtime: Math.floor(Date.now() / 1000),
			owner: preferences.value.accountId,
			shared: false,
			writable: true,
			deletable: true,
			shareable: true,
		}
		addSheetToNavigation(meta.value)
		current.value.id = copy.id
		current.value.title = copy.title
		const copiedAreaIds = new Map()
		for (const container of current.value.containers) {
			const snapshotContainer = copy.containers.find(item => item.alias === container.alias)
			if (snapshotContainer) { copiedAreaIds.set(container.id, snapshotContainer.id); container.id = snapshotContainer.id }
		}
		current.value.layout = remapLayoutAreas(current.value.layout, copiedAreaIds)
		remapDocumentLineIds(current.value, copiedLineIds)
		conflict.value = false
		recoveryTarget = null
		problem.value = ''
		remoteUpdate.value = null
		void persistLastFileId(meta.value.fileId)

		if (changeNumber === sourceRevision) {
			current.value = copy
			dirty.value = false
			removeConfirmedDrafts()
			currentDraftKey = null
		} else {
			dirty.value = true
			if (oldDraftKey) pendingDraftRemovals.add(oldDraftKey)
			writeDraft()
			if (!await flushPendingChanges()) return
		}
		showSuccess(t('cocalculator', 'Your version was saved as a new sheet.'))
	} catch (error) {
		dirty.value = true
		writeDraft()
		showError(error?.message || t('cocalculator', 'Could not save the copy.'))
	}
}

async function loadServerVersion() {
	if (!meta.value) return
	const draftKeyToRemove = currentDraftKey
	const restoredToRemove = restoredDraft
	if (!await downloadDocument(current.value, t('cocalculator', '{title} – my version.cocalc', { title: calculationTitle.value }, { escape: false, sanitize: false }))) return
	if (await openSheet(meta.value, { skipSave: true })) {
		removeDraft(draftKeyToRemove)
		if (restoredToRemove) {
			try { removeStoredDraftIfUnchanged(localStorage, preferences.value.accountId, restoredToRemove.key, restoredToRemove.source) } catch {}
			refreshRecoverableDrafts()
		}
	}
}

async function openRemoteUpdate() {
	if (!remoteUpdate.value) return
	await openSheet(remoteUpdate.value, { skipSave: true })
}

function loadRemoteRevision(sheet) {
	return readSheetRevision(sheet, { getMetadata: getSheetMetadata, read: readDocument })
}

function receiveBroadcast(hint) {
	if (hint.fileId !== meta.value?.fileId || hint.etag === meta.value.etag && hint.path === meta.value.path && hint.contentHash && hint.contentHash === meta.value.contentHash) return
	pendingBroadcast = { hint, attempt: 0 }
	void applyBroadcast()
}

function editingDuringBroadcast() {
	return loading.value || saving.value || titleSaving.value || editingTitle.value || editingAreaTitleId.value || encryptionMode.value || encryptionBusy.value
		|| [...editors.values()].some(editor => editor.isComposing?.())
}

async function applyBroadcast() {
	clearTimeout(broadcastRetry)
	if (sessionDisposed || broadcastInFlight || !pendingBroadcast) return
	const { hint, attempt } = pendingBroadcast
	if (hint.fileId !== meta.value?.fileId) { pendingBroadcast = null; return }
	if (editingDuringBroadcast()) {
		broadcastRetry = setTimeout(applyBroadcast, 100)
		return
	}
	pendingBroadcast = null
	broadcastInFlight = true
	const observed = observeRevision()
	try {
		const loaded = await loadSheet(meta.value, { getMetadata: getSheetMetadata, read: readDocument })
		if (!revisionStillCurrent(observed) || editingDuringBroadcast()) {
			if (!pendingBroadcast && hint.fileId === meta.value?.fileId) pendingBroadcast = { hint, attempt }
			return
		}
		// If we read our old base immediately after the peer confirmed a
		// different hash, wait for that write to become visible in storage.
		if (hint.contentHash && hint.contentHash !== observed.contentHash && loaded.result.contentHash === observed.contentHash) {
			if (!pendingBroadcast && attempt < 3) pendingBroadcast = { hint, attempt: attempt + 1 }
			return
		}
		if (dirty.value || conflict.value || lockedEnvelope.value || encryptionContext.value || loaded.result.encrypted) {
			await checkRemoteRevision({ ...loaded.sheet, etag: loaded.result.etag, contentHash: loaded.result.contentHash }, observed)
			return
		}
		if (!loaded.result.document) return
		current.value = loaded.result.document
		baseDocument = snapshotDocument(loaded.result.document)
		meta.value = { ...meta.value, ...loaded.sheet, etag: loaded.result.etag, contentHash: loaded.result.contentHash }
		if (!current.value.containers.some(container => container.id === activeContainer.value)) activeContainer.value = current.value.containers[0].id
		remoteUpdate.value = null
		syncSheetInNavigation(meta.value)
	} catch { /* The regular poll retries transient server failures. */ }
	finally {
		broadcastInFlight = false
		if (!sessionDisposed && pendingBroadcast) broadcastRetry = setTimeout(applyBroadcast, pendingBroadcast.attempt ? 100 * pendingBroadcast.attempt : 0)
	}
}

function observeRevision() {
	return meta.value?.fileId ? { ...meta.value, document: current.value, revision: changeNumber } : null
}

function revisionStillCurrent(observed) {
	return Boolean(observed && !loading.value && !saving.value && !titleSaving.value && !encryptionBusy.value
		&& current.value === observed.document && meta.value?.fileId === observed.fileId
		&& meta.value?.etag === observed.etag && changeNumber === observed.revision)
}

async function checkRemoteRevision(fresh, observed) {
	if (!revisionStillCurrent(observed)) return
	const { document: observedDocument, revision: observedRevision, ...base } = observed
	const checked = await compareSheetRevision(base, fresh, loadRemoteRevision)
	// The content comparison can outlive an edit, save, unlock or sheet switch.
	if (!revisionStillCurrent(observed)) return
	if (checked.changed) {
		if (dirty.value && !conflict.value && baseDocument && !encryptionContext.value && base.etag !== checked.metadata.etag && checked.metadata.writable) {
			await saveNow()
			return
		}
		if (dirty.value) {
			conflict.value = true
			problem.value = t('cocalculator', 'The sheet changed elsewhere. Your version is kept as a local draft.')
			void writeDraft()
		} else remoteUpdate.value = checked.metadata
		meta.value = mergeSheetMetadata(meta.value, fresh)
		return
	}
	const lostWriteAccess = meta.value.writable && !checked.metadata.writable
	meta.value = { ...meta.value, ...checked.metadata }
	if (!conflict.value) remoteUpdate.value = null
	if (dirty.value && (lostWriteAccess || meta.value.etag !== observed.etag)) void writeDraft()
	if (lostWriteAccess && dirty.value) problem.value = t('cocalculator', 'Your editing permission was revoked. Your edits are kept as a local draft.')
}

async function pollForChanges() {
	if (!ready.value || loading.value || saving.value || titleSaving.value || encryptionBusy.value || !meta.value?.fileId || !meta.value?.etag || document.hidden || pollInFlight) return
	const observed = observeRevision()
	pollInFlight = true
	try {
		const fresh = await getSheetMetadata(observed.fileId, { details: false })
		await checkRemoteRevision(fresh, observed)
	} catch (error) {
		if (revisionStillCurrent(observed) && statusOf(error) === 404 && dirty.value) {
			writeDraft()
			problem.value = t('cocalculator', 'The sheet is no longer available. Your edits are kept as a local draft.')
		}
	} finally {
		pollInFlight = false
	}
}

async function openOverview(event) {
	await showPanel('overview')
	// Only keyboard activation should move focus into the search field.
	if (panel.value === 'overview' && event.detail === 0) {
		informationPanel.value?.querySelector('input[type="search"]')?.focus({ preventScroll: true })
	}
}

async function showPanel(name) {
	if (loading.value) return
	if (name === 'settings') {
		currencyCacheStatus().then(info => { currencyCacheInfo.value = info }).catch(() => {})
		if (!templatesLoaded.value && !templatesLoading.value) void loadTemplates()
		if (!examplesAdding.value) examplesAddMessage.value = ''
		if (!settingsSaving.value) settingsSaveError.value = ''
	}
	if (name === 'overview') {
		commitActiveTitleEdits()
		if (titleSaving.value) await whenTitleSaveSettles()
	}
	if (encryptionBusy.value || titleSaving.value) return
	if (name === 'settings' && panel.value !== 'settings') settingsOrigin.value = panel.value
	const nextPanel = name === 'settings' && panel.value === name ? settingsOrigin.value : name
	if (nextPanel && encryptionContext.value && !await closeEncryptedSheet()) return
	if (nextPanel === 'overview' && panel.value !== 'overview' && !navigatingHistory) {
		if (!meta.value?.fileId && (dirty.value || saving.value) && !await flushPendingChanges()) return
	}
	if (nextPanel === 'overview' && (navigatingHistory || activeRoute.value !== null)) restoreOverview()
	panel.value = nextPanel
	const closeNavigation = isMobileNavigation.value
	if (closeNavigation) emit('toggle-navigation', { open: false })
	if (panel.value) {
		await nextTick()
		if (panel.value !== 'overview' || !overview.value.position) informationPanel.value?.scrollIntoView({ block: 'start' })
	} else if (!closeNavigation) {
		focusEditor()
	}
}

const allowedUserPreferenceKeys = new Set([
	'start',
	'fixedFileId',
	'themeMode',
	'showNextcloudHeaderDesktop',
	'showNextcloudHeaderMobile',
	'showLineNumbers',
	'folderView',
	'sheetSort',
	'storageFolder',
])

const preferenceSaver = createPreferenceSaver({
	save: saveSettings,
	onSaved(saved, { isLatest, pendingCount }) {
		if (isLatest) {
			const nextConfirmedFolder = normalizeStorageFolder(saved.storageFolder)
			const storageFolderChanged = nextConfirmedFolder !== activeStorageFolder.value
			preferences.value = saved
			applyTheme(saved.themeMode)
			applyHeaderVisibility(saved)
			if (storageFolderChanged) {
				activeStorageFolder.value = nextConfirmedFolder
				selectedFolderId.value = ''
				creationFolderId.value = ''
				openedFolders.value = []
				rootFolder.value = null
				folders.value = []
				sheets.value = []
				pinnedFileIds.value = []
				examplesAddMessage.value = ''
				void refreshSheets().catch(() => showError(t('cocalculator', 'Could not load the sheet list.')))
				if (!templatesSaving.value) {
					templatesLoaded.value = false
					templateEtag.value = null
					templatesConflict.value = false
					void loadTemplates()
				}
			}
		}
		if (pendingCount === 0) settingsSaving.value = false
	},
	onError(error, { isLatest, confirmed, userInitiated, pendingCount }) {
		const message = error?.response?.data?.error || t('cocalculator', 'Could not save settings.')
		if (pendingCount === 0) settingsSaving.value = false
		if (userInitiated && isLatest) {
			preferences.value = { ...confirmed }
			applyTheme(preferences.value.themeMode)
			applyHeaderVisibility(preferences.value)
			settingsSaveError.value = message
			if (panel.value !== 'settings') showError(message)
		} else if (!userInitiated) {
			showError(message)
		}
	},
})

function updatePreference({ key, value } = {}) {
	if (!allowedUserPreferenceKeys.has(key)) return
	if (key === 'storageFolder' && !isValidStorageFolder(value)) return
	const nextValue = key === 'storageFolder' ? normalizeStorageFolder(value) : value
	if (preferences.value[key] === nextValue && !settingsSaveError.value) return
	preferences.value = { ...preferences.value, [key]: nextValue }
	applyTheme(preferences.value.themeMode)
	applyHeaderVisibility(preferences.value)
	settingsSaveError.value = ''
	settingsSaving.value = true
	void preferenceSaver.enqueue(preferences.value, { userInitiated: true })
}

function persistLastFileId(fileId) {
	preferences.value = { ...preferences.value, lastFileId: String(fileId || '') }
	return preferenceSaver.enqueue(preferences.value, { userInitiated: false })
}

function persistExamplesInitialized() {
	if (preferences.value.examplesInitialized) return Promise.resolve()
	preferences.value = { ...preferences.value, examplesInitialized: true }
	return preferenceSaver.enqueue(preferences.value, { userInitiated: false })
}

async function initializeExampleSheetsForEmptyAccount() {
	try {
		const [sheetListing, folderListing] = await Promise.all([
			listSheets({ limit: 1 }),
			listFolders(),
		])
		const hasExistingSheets = (sheetListing?.sheets?.length || 0) > 0
		const hasExistingFolders = (folderListing?.folders?.length || 0) > 0
		const hasKnownHistory = Boolean(preferences.value.lastFileId || preferences.value.fixedFileId)
		if (hasExistingSheets || hasExistingFolders || hasKnownHistory) {
			void persistExamplesInitialized()
			return false
		}
		const { createExampleSheets } = await import('./services/example-sheets.js')
		const result = await createExampleSheets(appFolder.value, {
			timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
			locale: getLanguage(),
		})
		if (result.created.length > 0 || result.skipped.length > 0) {
			void persistExamplesInitialized()
		}
		let welcomeFileId = result.welcomeFileId
		if (!welcomeFileId && result.skipped.length > 0 && result.welcomeFilename) {
			const refreshed = await listSheets({ limit: 20 })
			const compareLocale = getCanonicalLocale()
			const welcomePath = `${appFolder.value}/${result.welcomeFilename}`.toLocaleLowerCase(compareLocale)
			welcomeFileId = refreshed?.sheets?.find(sheet => String(sheet.path || '').toLocaleLowerCase(compareLocale) === welcomePath)?.fileId || ''
		}
		if (welcomeFileId && preferences.value.start !== 'new') {
			return await openByFileId(welcomeFileId, { allowExternal: false })
		}
		return false
	} catch {
		return false
	}
}

async function addExampleSheets() {
	if (examplesAdding.value) return
	examplesAdding.value = true
	examplesAddMessage.value = ''
	try {
		const { createExampleSheets } = await import('./services/example-sheets.js')
		const result = await createExampleSheets(appFolder.value, {
			timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
			locale: getLanguage(),
		})
		if (!preferences.value.examplesInitialized && (result.created.length > 0 || result.skipped.length > 0)) {
			void persistExamplesInitialized()
		}
		if (result.created.length > 0) {
			await refreshSheets()
		}
		let message
		if (result.created.length === result.total) {
			message = t('cocalculator', 'Added {count} example sheets.', { count: result.created.length })
			showSuccess(message)
		} else if (result.created.length > 0) {
			message = n('cocalculator', 'Added one missing example sheet.', 'Added %n missing example sheets.', result.created.length)
			showSuccess(message)
		} else {
			message = t('cocalculator', 'All example sheets already exist in the current storage folder.')
			showInfo(message)
		}
		examplesAddMessage.value = message
	} catch (error) {
		const message = error?.response?.data?.error || error?.message || t('cocalculator', 'Could not add example sheets.')
		examplesAddMessage.value = message
		showError(message)
	} finally {
		examplesAdding.value = false
	}
}

async function openSheetSidebar(target = null, tab = undefined) {
	let sheet = (target && target.fileId) ? target : meta.value
	const targetsActive = !sheet?.fileId || sheet.fileId === meta.value?.fileId
	if (targetsActive) {
		if (!meta.value && !hasContent(current.value)) return
		if (!meta.value?.fileId || dirty.value || saving.value) {
			if (!await flushPendingChanges()) return
			sheet = meta.value
		}
	}
	if (!sheet?.fileId || !sheet?.path) {
		showError(t('cocalculator', 'Could not create the sheet in Nextcloud yet.'))
		return
	}
	const container = document.querySelector('#cocalculator-app > .cocalculator-content')
	if (container) mountFilesSidebarIn(container)
	if (isFilesSidebarAvailable()) {
		try {
			const node = await loadSidebarNode(sheet.path)
			if (openFilesSidebarNode(node, tab, container)) return
		} catch (error) {
			showError(error?.message || t('cocalculator', 'Could not load the Nextcloud file details.'))
			return
		}
	}
	const fallbackUrl = filesDetailsUrl(sheet.fileId, sheet.path)
	if (fallbackUrl) window.location.href = fallbackUrl
}

async function openSheetInFiles(target = null) {
	let sheet = (target && target.fileId) ? target : meta.value
	const targetsActive = !sheet?.fileId || sheet.fileId === meta.value?.fileId
	if (targetsActive) {
		if (!meta.value && !hasContent(current.value)) return
		if (!meta.value?.fileId || dirty.value || saving.value) {
			if (!await flushPendingChanges()) return
			sheet = meta.value
		}
	}
	if (!sheet?.fileId || !sheet?.path) {
		showError(t('cocalculator', 'Could not create the sheet in Nextcloud yet.'))
		return
	}
	const targetUrl = filesFolderUrl(sheet.fileId, sheet.path)
	if (targetUrl) window.location.href = targetUrl
}

async function openInFiles() {
	await openSheetInFiles(meta.value)
}

async function shareSheet(target = null) {
	await openSheetSidebar(target, 'sharing')
}

async function downloadSheet(target = null) {
	const sheet = (target && target.fileId) ? target : meta.value
	const targetsActive = !sheet?.fileId || sheet.fileId === meta.value?.fileId
	if (targetsActive && !lockedEnvelope.value && !protectionChanged.value) {
		await downloadDocument(current.value, meta.value?.name || `${sheetTitle(current.value)}.cocalc`, encryptionContext.value)
		return
	}
	if (!sheet?.path) {
		showError(t('cocalculator', 'Could not download the sheet yet.'))
		return
	}
	try {
		const { source } = await readRawDocument(sheet.path)
		downloadSource(source, sheet.name || `${sheet.title || t('cocalculator', 'Sheet')}.cocalc`)
	} catch (error) {
		showError(error?.message || t('cocalculator', 'Could not download the sheet.'))
	}
}

watch([reminderIndex, () => meta.value?.fileId], ([index, id]) => index?.requestFile(id))
const activeReminder = computed(() => reminderIndex.value?.dates.get(meta.value?.fileId))
function updateSheetReminder({ fileId, dueDate }) {
	reminderIndex.value?.set(fileId, dueDate)
}

async function applySheetReminderPreset(sheet, preset) {
	if (!sheet?.fileId || !preset?.date) return
	try {
		const dueDate = preset.date.toISOString()
		await setFileReminder(sheet.fileId, dueDate)
		updateSheetReminder({ fileId: sheet.fileId, dueDate })
		showSuccess(t('cocalculator', 'Reminder for “{title}” set for {date}.', { title: sheet.title || t('cocalculator', 'Sheet'), date: preset.fullTime || formatReminderDateTime(preset.date, getCanonicalLocale()) }))
	} catch (error) {
		showError(error?.response?.data?.ocs?.meta?.message || t('cocalculator', 'Could not save the reminder.'))
	}
}

async function clearSheetReminder(sheet) {
	if (!sheet?.fileId) return
	try {
		await clearFileReminder(sheet.fileId)
		updateSheetReminder({ fileId: sheet.fileId, dueDate: '' })
		showSuccess(t('cocalculator', 'Removed the reminder for “{title}”.', { title: sheet.title || t('cocalculator', 'Sheet') }))
	} catch (error) {
		showError(error?.response?.data?.ocs?.meta?.message || t('cocalculator', 'Could not remove the reminder.'))
	}
}

function reminderDialogReturnFocus() {
	return reminderDialogReturnElement?.isConnected ? reminderDialogReturnElement : false
}

function openSheetReminderDialog(sheet) {
	if (!sheet?.fileId) return
	commitActiveTitleEdits()
	reminderDialogReturnElement = actionDialogReturnFocus()
	reminderDialogSheet.value = { ...sheet, title: sheet.title || sheetTitle(current.value) }
}

function closeSheetReminderDialog() {
	reminderDialogSheet.value = null
}

async function openHeaderReminderMenu() {
	const token = ++headerReminderToken
	headerReminderPresets.value = localizedReminderPresets()
	headerExistingReminder.value = ''
	sheetReminderMenuOpen.value = true
	if (!meta.value?.fileId) return
	try {
		const dueDate = await getFileReminder(meta.value.fileId)
		if (token === headerReminderToken && sheetReminderMenuOpen.value && dueDate) {
			headerExistingReminder.value = dueDate
		}
	} catch {
	}
}

function preventDataLoss(event) {
	flushDraft()
	if (dirty.value || saving.value || encryptionBusy.value || titleSaving.value || templatesSaving.value || settingsSaving.value || examplesAdding.value) { event.preventDefault(); event.returnValue = '' }
}

useDialogEscape(
	() => {
		if (lineDeletion.value) activateDialogAction('[data-deletion-cancel]')
		else if (variableRename.value) activateDialogAction('[data-rename-cancel]')
		else if (rowMove.value) closeRowMove()
		else if (areaArrangement.value) closeAreaArrangement()
		else if (containerAction.value) closeContainerAction()
		else if (deleteDialog.value) deleteDialog.value = false
		else if (sheetIconDialog.value) sheetIconDialog.value = false
		else if (discardCandidate.value) cancelDiscard()
		else if (recoveryDialog.value) recoveryDialog.value = false
	},
	{
		isOpen: () => Boolean(
			lineDeletion.value
			|| variableRename.value
			|| rowMove.value
			|| areaArrangement.value
			|| containerAction.value
			|| deleteDialog.value
			|| sheetIconDialog.value
			|| recoveryDialog.value,
		),
	},
)

function onDraftStorage(event) {
	if (event.storageArea === localStorage && (!event.key || event.key.startsWith('cocalculator.draft'))) refreshRecoverableDrafts()
	if (event.storageArea === localStorage && (!event.key || event.key === navigationSectionsKey(preferences.value.accountId))) {
		collapsedNavigationSections.value = readCollapsedNavigationSections(localStorage, preferences.value.accountId)
	}
	if (event.storageArea === localStorage && meta.value?.fileId && event.key === protectionKey(preferences.value.accountId, meta.value.fileId)
		&& event.newValue && event.newValue !== encryptionContext.value?.salt && !lockedEnvelope.value) {
		clearTimeout(saveTimer)
		draftWriter.invalidate()
		if (!dirty.value && !saving.value) {
			forgetSheetSecrets()
			current.value = createDocument()
			lockedEnvelope.value = {}
			conflict.value = false
			remoteUpdate.value = null
			problem.value = ''
			openEncryptionDialog('unlock')
			return
		}
		protectionChanged.value = true
		conflict.value = true
		problem.value = t('cocalculator', 'Encryption changed in another tab. Enter the password to save your edits here as an encrypted version.')
		openEncryptionDialog('unlock')
	}
}

function flushOnHide() {
	if (!dirty.value || encryptionBusy.value || lockedEnvelope.value || protectionChanged.value) return
	flushDraft()
	void flushPendingChanges()
}

function onVisibilityChange() {
	if (document.hidden) flushOnHide()
}

function forgetOnPageHide() {
	if (!encryptionContext.value) flushOnHide()
	if (!encryptionContext.value && !lockedEnvelope.value && !encryptionBusy.value) return
	// A browser may keep the complete page in its back/forward cache.
	document.getElementById('cocalculator-app')?.setAttribute('data-private-page-hidden', 'true')
	forgetSheetSecrets()
	current.value = createDocument()
	lockedEnvelope.value = {}
}
function restorePrivatePage(event) {
	if (event.persisted && document.getElementById('cocalculator-app')?.hasAttribute('data-private-page-hidden')) window.location.reload()
}

async function initialise() {
	try {
		const settingsResult = await getSettings()
		preferences.value = fromApi(settingsResult)
		revisionChannel = createRevisionChannel(preferences.value.accountId, sessionId, receiveBroadcast)
		activeStorageFolder.value = normalizeStorageFolder(preferences.value.storageFolder)
		preferenceSaver.sync(preferences.value)
		pinnedFileIds.value = normalizePinnedFileIds(settingsResult.pinned_file_ids)
		collapsedNavigationSections.value = readCollapsedNavigationSections(localStorage, preferences.value.accountId)
		applyTheme(preferences.value.themeMode)
		applyHeaderVisibility(preferences.value)
		const direct = sheetRoute(window.location.href)
		if (direct === null || (!direct && preferences.value.start === 'overview')) {
			restoreOverview()
			panel.value = 'overview'
			if (isMobileNavigation.value) emit('toggle-navigation', { open: false })
			return
		}
		if (direct) {
			const openedDirect = await openByFileId(direct, { allowExternal: true })
			if (!openedDirect) failedDirectId.value = direct
			else if (!preferences.value.examplesInitialized) void persistExamplesInitialized()
			return
		}
		const preferredId = preferences.value.start === 'fixed' ? preferences.value.fixedFileId : preferences.value.lastFileId
		if (preferences.value.start !== 'new' && preferredId && await openByFileId(preferredId, { allowExternal: false })) {
			if (!preferences.value.examplesInitialized) void persistExamplesInitialized()
			return
		}
		if (!preferences.value.examplesInitialized && await initializeExampleSheetsForEmptyAccount()) return
		await newSheet()
	} catch (error) {
		problem.value = error?.response?.data?.error || error?.message || t('cocalculator', 'Could not start CoCalculator.')
	} finally {
		refreshRecoverableDrafts()
		ready.value = true
		if (pendingRoute === undefined && (activeRoute.value === null || meta.value?.fileId)) writeRoute()
		if (editingTitle.value) nextTick(() => {
			if (editingTitle.value && document.activeElement === document.body) {
				titleInput.value?.focus({ preventScroll: true })
				titleInput.value?.select()
			}
		})
		// Start background work only after the editor is usable, including cold caches.
		void refreshSheets().catch(() => showError(t('cocalculator', 'Could not load the sheet list. The open sheet remains available.')))
		loadTemplates()
	}
}

function containModalWheelScroll(event) {
	if (event.ctrlKey) return
	const mask = event.target instanceof Element ? event.target.closest('.modal-mask') : null
	if (!mask) return
	let el = event.target
	const useVertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX)
	while (el && el !== mask) {
		const style = window.getComputedStyle(el)
		if (useVertical) {
			if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
				if ((event.deltaY < 0 && el.scrollTop > 0) || (event.deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1)) {
					return
				}
			}
		} else if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) {
			if ((event.deltaX < 0 && el.scrollLeft > 0) || (event.deltaX > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1)) {
				return
			}
		}
		el = el.parentElement
	}
	event.preventDefault()
}

// Mobile keyboards may shrink only the visual viewport. Keep the editor's
// scroll container above the keyboard so its last row is reachable, too.
function fitVisibleContent() {
	const viewport = window.visualViewport
	const content = document.querySelector('#cocalculator-app .cocalculator-app-content')
	const rootStyle = document.documentElement.style
	if (!viewport) return
	if (keyboardReducesViewport(window)) {
		if (content) {
			const bottom = viewport.offsetTop + viewport.height
			content.style.maxHeight = Math.max(0, bottom - content.getBoundingClientRect().top) + 'px'
		}
		rootStyle.setProperty('--cocalculator-visual-viewport-top', `${Math.max(0, Math.round(viewport.offsetTop))}px`)
		rootStyle.setProperty('--cocalculator-visual-viewport-height', `${Math.max(0, Math.round(viewport.height))}px`)
	} else {
		content?.style.removeProperty('max-height')
		rootStyle.removeProperty('--cocalculator-visual-viewport-top')
		rootStyle.removeProperty('--cocalculator-visual-viewport-height')
	}
}

let disposeFilesSidebarEvents = null
onMounted(() => {
	document.body.classList.add('cocalculator-page')
	window.visualViewport?.addEventListener('resize', fitVisibleContent)
	window.visualViewport?.addEventListener('scroll', fitVisibleContent)
	fitVisibleContent()
	filesRemindersEnabled.value = isFilesRemindersEnabled()
	mountFilesSidebarIn(document.querySelector('#cocalculator-app > .cocalculator-content'))
	disposeFilesSidebarEvents = subscribeFilesSidebarEvents({
		onClosed() {
			void pollForChanges()
			void refreshFavorites()
		},
		onNodeUpdated() {
			void pollForChanges()
			void refreshFavorites()
		},
	})
	refreshCalculationClock()
	window.addEventListener('focus', onWindowFocus)
	window.addEventListener('keydown', onManualSaveKey, true)
	window.addEventListener('keydown', onUnfocusedChartHistoryKey, true)
	window.addEventListener('beforeunload', preventDataLoss)
	window.addEventListener('storage', onDraftStorage)
	document.addEventListener('visibilitychange', onVisibilityChange)
	window.addEventListener('pagehide', forgetOnPageHide)
	window.addEventListener('pageshow', restorePrivatePage)
	window.addEventListener('popstate', onHistoryChange)
	document.addEventListener('pointerdown', cancelTitleEditOnOutsidePointer, true)
	document.addEventListener('wheel', containModalWheelScroll, { passive: false })
	initialise().then(() => { changePoll = window.setInterval(pollForChanges, 15_000) })
})
onBeforeUnmount(() => {
	document.body.classList.remove('cocalculator-page')
	sessionDisposed = true
	window.visualViewport?.removeEventListener('resize', fitVisibleContent)
	window.visualViewport?.removeEventListener('scroll', fitVisibleContent)
	document.documentElement.style.removeProperty('--cocalculator-visual-viewport-top')
	document.documentElement.style.removeProperty('--cocalculator-visual-viewport-height')
	revisionChannel?.close()
	clearTimeout(broadcastRetry)
	disposeFilesSidebarEvents?.()
	disposeFilesSidebarEvents = null
	navigationGeneration++; folderListGeneration++; appearanceController?.abort(); resetSheetPages()
	reminderIndex.value?.dispose()
	currencyGeneration++; clearTimeout(currencyTimer)
	clearTimeout(calculationClockTimer)
	clearTimeout(titleRefocusTimer)
	suppressTitleFocusOut = false
	window.removeEventListener('focus', onWindowFocus)
	window.removeEventListener('keydown', onManualSaveKey, true)
	window.removeEventListener('keydown', onUnfocusedChartHistoryKey, true)
	forgetSheetSecrets()
	gridObserver?.disconnect()
	tabsHeadingObserver?.disconnect()
	clearTimeout(moveFeedbackTimer)
	clearTimeout(saveTimer)
	clearTimeout(containerActionFocusTimer)
	clearInterval(changePoll)
	window.removeEventListener('beforeunload', preventDataLoss)
	window.removeEventListener('popstate', onHistoryChange)
	window.removeEventListener('storage', onDraftStorage)
	document.removeEventListener('visibilitychange', onVisibilityChange)
	window.removeEventListener('pagehide', forgetOnPageHide)
	window.removeEventListener('pageshow', restorePrivatePage)
	document.removeEventListener('pointerdown', cancelTitleEditOnOutsidePointer, true)
	document.removeEventListener('wheel', containModalWheelScroll)
})
</script>

<template>
	<NcContent app-name="cocalculator" class="cocalculator-content" :class="{ 'navigation-toggle-surface-dark': navigationToggleOnDarkSurface, 'sheet-workspace-open': ready && !panel && !lockedEnvelope }">
		<CurrencyDialog v-if="currentCurrencyConversion" :conversion="currentCurrencyConversion" :readonly="templateReadonly || conflict" :number-format="current.settings.numberFormat" :reload="reloadDialogRate" :return-focus="currencyReturnFocus" @save="saveCurrencyRate" @close="currencyDialog = null" />
		<SheetNavigationSidebar :sheets="sheetsWithLiveTags" :folders="folders" :opened-folders="openedFolders"
			:pinned-file-ids="pinnedFileIds" :collapsed-navigation-sections="collapsedNavigationSections"
			:app-folder="appFolder" :sheet-sort="preferences.sheetSort" :active-file-id="meta?.fileId"
			:panel="panel" :ready="ready" :loading="loading" :folder-busy="folderBusy"
			:more-sheets="Boolean(sidebarList.cursor || sidebarList.failed)" :page-busy="sidebarList.busy" @search="sidebarQuery = $event" @more="sidebarList.load"
			:account-id="preferences.accountId"
			:show-folder-tree="showFolderTree" :overview-href="overviewHref" :new-sheet-disabled="newSheetDisabled"
			:draft-count="recoverableDrafts.length" :sheet-navigation-props="sheetNavigationProps"
			:navigation-presentation="navigationPresentation" :sheet-actions="sheetNavigationActions"
			@new-sheet="newSheet" @folder-action="requestFolderAction" @select-folder="selectFolder"
			@toggle-section="toggleNavigationSection" @recover="openRecoveryDialog" @overview="openOverview" @settings="showPanel('settings')" />

		<NcAppContent class="cocalculator-app-content" :class="!panel && !lockedEnvelope ? surfaceColorClass(current.color) : ''">
			<div v-if="!ready" class="loading-state" role="status">{{ t('cocalculator', 'Loading calculation sheet…') }}</div>
			<div v-else class="workspace" data-grid-area="workspace" :inert="loading" :aria-busy="loading" :class="[{ 'full-height-single': !panel && !lockedEnvelope && (current.containers.length === 1 || isTabs), 'multiple-areas': !panel && !lockedEnvelope && multiple && !isTabs, 'full-height-pair': !panel && !lockedEnvelope && multiple && !isStacked && !isTabs && !hasManyGridRows, 'many-grid-rows': !panel && !lockedEnvelope && multiple && !isStacked && !isTabs && hasManyGridRows, 'tabs-layout': isTabs, 'without-line-numbers': preferences.showLineNumbers === false }, !panel && !lockedEnvelope ? surfaceColorClass(current.color) : '']">
				<SheetStatusBanners :draft-count="recoverableDrafts.length" :remote-update="Boolean(remoteUpdate)" :problem="problem"
					:protection-changed="protectionChanged" :conflict="conflict" :dirty="Boolean(problem) && dirty" :readonly="readonly"
					:can-load-server="Boolean(meta?.fileId && meta?.path && meta?.etag)"
					@recover="openRecoveryDialog" @load-update="openRemoteUpdate" @unlock="openEncryptionDialog('unlock')"
					@keep-copy="keepConflictAsCopy" @load-server="loadServerVersion" @retry="saveNow" @download="downloadDocument()" />

				<section v-if="panel === 'overview'" ref="informationPanel" class="sheet-overview">
					<SheetOverview :model-value="overview" @update:model-value="updateOverview" :sheets="sheetsWithLiveTags"
						:new-sheet-disabled="newSheetDisabled" :reloading="reloadingOverview"
						@new-sheet="newSheet" @new-folder="requestFolderAction('create')" @reload="reloadOverview"
						@remember-position="updateOverview(overview, $event)"
						:metadata-busy="appearanceBatches > 0" @browse="filterLibrary = true"
						:pinned-file-ids="pinnedFileIds" :sheet-sort="preferences.sheetSort"
						:next-page-mtime="nextPageMtime"
						:active-file-id="meta?.fileId" :more-sheets="overviewHasMore" :page-busy="libraryPages.busy || overviewList.busy" :page-failed="overviewList.failed"
						:sheet-navigation-props="sheetNavigationProps" :navigation-presentation="navigationPresentation"
						:sheet-actions="sheetNavigationActions" @more="overviewList.load" />
				</section>
				<section v-if="panel === 'settings'" ref="informationPanel" class="information-panel settings-panel" data-grid-area="settings" data-grid-probe="settings" data-grid-edge="settings">
					<SettingsPanel
						:preferences="preferences"
						:sheets="sheetsWithLiveTags"
						:save-error="settingsSaveError"
						:currency-fetched-at="currencyFetchedAt"
						:currency-reloading="currencyReloading"
						:currency-reload-message="currencyReloadMessage"
						:templates="templates"
						:templates-loading="templatesLoading"
						:templates-saving="templatesSaving"
						:templates-loaded="templatesLoaded"
						:templates-error="templatesError"
						:templates-conflict="templatesConflict"
						:save-templates="saveTemplates"
						:examples-adding="examplesAdding"
						:examples-add-message="examplesAddMessage"
						@update-preference="updatePreference"
						@refresh-currency="refreshCurrencyCache"
						@reload-templates="loadTemplates"
						@add-examples="addExampleSheets"
					/>
				</section>

				<NcEmptyContent v-if="lockedEnvelope && !panel" class="encrypted-sheet-locked"
					:name="meta?.title || t('cocalculator', 'Encrypted sheet')" :description="t('cocalculator', 'Enter the password to open this sheet.')">
					<template #icon><LockOutlineIcon aria-hidden="true" /></template>
					<template #action><NcButton variant="primary" @click="openEncryptionDialog('unlock')">{{ t('cocalculator', 'Enter password') }}</NcButton></template>
				</NcEmptyContent>
				<NcEmptyContent v-if="failedDirectId && !panel" :name="t('cocalculator', 'Could not open this sheet')">
					<template #action><NcButton variant="primary" :disabled="loading" @click="openByFileId(failedDirectId)">{{ t('cocalculator', 'Try opening again') }}</NcButton></template>
				</NcEmptyContent>
				<div v-if="(!panel || sheetViewStarted) && !lockedEnvelope && !failedDirectId" v-show="!panel" class="sheet-view"
					:class="[{ 'is-tabs': isTabs, 'is-editable': !templateReadonly }, surfaceColorClass(current.color)]"
					:style="{ '--cocalculator-line-number-width': sheetLineNumberWidth }" @vue:mounted="sheetViewStarted = true">
					<p v-if="readonly" class="readonly-note">{{ t('cocalculator', 'This sheet is shared with you for reading.') }}</p>
					<div v-if="visibleMoveFeedback && !readonly && (!fillMode || visibleMoveFeedback.kind === 'form')" ref="moveFeedbackElement" class="move-feedback">
						<span role="status">{{ visibleMoveFeedback.label }}</span>
						<NcButton variant="tertiary" @click="tryMoveHistory('undo')">{{ t('cocalculator', 'Undo') }}</NcButton>
						<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Dismiss undo notice')" :title="t('cocalculator', 'Dismiss notice')" @click="dismissMoveFeedback"><template #icon><CloseIcon :size="20" /></template></NcButton>
					</div>
					<div ref="containerGridElement" class="containers" :class="{ multiple, stacked: isStacked }" :style="containersGridStyle">
						<section v-for="{ container, index, style, calculation } in arrangedAreas" :key="`${current.id}-${container.id}`" v-show="!isTabs || container.id === currentActiveContainerId" class="calculation-container" :class="{ 'is-collapsed': isAreaCollapsed(container.id), 'collapsed-border-top': collapsedBorderTop(container.id), 'collapsed-border-bottom': collapsedBorderBottom(container.id), 'area-divider-left': areaDividerLeft(container.id), 'area-divider-top': areaDividerTop(container.id), 'area-adjacent-right': areaAdjacentRight(container.id), 'area-adjacent-bottom': areaAdjacentBottom(container.id), 'area-adjacent-top': areaAdjacentTop(container.id) }" :style="style">
							<CalculationSurface :area-id="container.id" :calculation="calculation" :color-class="surfaceColorClass(effectiveAreaColor(current.color, container.color))"
								:note-open="areaNoteContainer?.id === container.id" :collapsed="isAreaCollapsed(container.id)" :show-total="container.showTotal" :has-summable-rows="hasSummableRows" v-slot="{ area, hasTotal }">
								<header class="area-heading" :data-grid-probe="container.id + '-header'">
									<div class="area-heading-title" :ref="el => { if (isTabs && container.id === currentActiveContainerId) setTabsHeadingRef(el) }" :class="{ 'is-title-clickable': !templateReadonly && !isTabs && !editingTitle && editingAreaTitleId !== container.id && (!multiple || !isAreaCollapsed(container.id)) }" @click="handleHeaderClick(container.id, $event)">
										<template v-if="index === 0 && !isTabs">
										<div class="sheet-title-row">
										<div v-if="editingTitle" :ref="element => titleEditor = element" class="inline-title-editor sheet-title-editor" @focusout="cancelTitleEditOnFocusOut($event, () => finishRename(true))" @keydown.escape.prevent="finishRename(true)">
											<NcTextField class="rename-field" :ref="element => titleInput = element" v-model="titleDraft" :disabled="titleSaving" :label="t('cocalculator', 'File name')" :maxlength="120" :placeholder="t('cocalculator', 'Name sheet')" @keydown.enter.prevent="finishRename(true, { moveFocus: true })" />
											<label class="sheet-folder-field">
												<span>{{ t('cocalculator', 'Folder') }}</span>
												<select v-model="titleFolderId" :disabled="titleSaving" @keydown.enter.prevent="finishRename(true, { moveFocus: true })">
													<option v-for="folder in titleFolders" :key="folder.folderId" :value="folder.folderId" :disabled="folder.unavailable">{{ folder.unavailable ? t('cocalculator', 'Folder no longer available') : folderLabel(folder.path, appFolder) }}</option>
												</select>
											</label>
											<div class="sheet-title-actions" role="group" :aria-label="t('cocalculator', 'Sheet actions')">
												<SurfaceColorPopover :area="false" :color="current.color" :disabled="templateReadonly" placement="bottom-start" @choose="chooseSurfaceColor">
													<template #trigger>
														<button type="button" class="sheet-title-action-btn" :disabled="templateReadonly" :title="t('cocalculator', 'Change sheet color')" :aria-label="t('cocalculator', 'Change sheet color')" @mousedown.prevent><PaletteOutlineIcon :size="18" aria-hidden="true" /></button>
													</template>
												</SurfaceColorPopover>
												<button type="button" class="sheet-title-action-btn" :disabled="readonly" :title="fillMode ? t('cocalculator', 'Unlock sheet') : t('cocalculator', 'Lock sheet')" :aria-label="fillMode ? t('cocalculator', 'Unlock sheet') : t('cocalculator', 'Lock sheet')" @mousedown.prevent @click.stop="setSheetLocked(!fillMode)"><LockOpenOutlineIcon v-if="fillMode" :size="18" aria-hidden="true" /><LockOutlineIcon v-else :size="18" aria-hidden="true" /></button>
												<button type="button" class="sheet-title-action-btn" :disabled="readonly || conflict || protectionChanged" :title="encryptionContext ? t('cocalculator', 'Change password') : t('cocalculator', 'Encrypt sheet')" :aria-label="encryptionContext ? t('cocalculator', 'Change password') : t('cocalculator', 'Encrypt sheet')" @mousedown.prevent @click.stop="openEncryptionDialog(encryptionContext ? 'password' : 'encrypt')"><ShieldLockOutlineIcon :size="18" aria-hidden="true" /></button>
												<button type="button" class="sheet-title-action-btn" :disabled="!meta?.deletable" :title="t('cocalculator', 'Delete sheet')" :aria-label="t('cocalculator', 'Delete sheet')" @mousedown.prevent @click.stop="requestSheetDelete"><DeleteOutlineIcon :size="18" aria-hidden="true" /></button>
											</div>
										</div>
										<h1 v-else :class="[{ 'area-title-editable': !templateReadonly && (!multiple || !isAreaCollapsed(container.id)), 'is-empty': !current.title?.trim() }]" :title="!templateReadonly && (!multiple || !isAreaCollapsed(container.id)) ? (current.title?.trim() ? t('cocalculator', 'Click to rename') : t('cocalculator', 'Name the sheet')) : undefined" @click="(!multiple || !isAreaCollapsed(container.id)) ? beginRename() : handleHeaderClick(container.id, $event)" @dblclick="beginRename">
											<span v-if="current.title?.trim()">{{ current.title }}</span>
											<span v-else-if="!templateReadonly" class="area-title-placeholder">{{ t('cocalculator', 'Name sheet') }}</span>
											<span v-else>{{ calculationTitle }}</span>
										</h1>
										</div>
										</template>
										<template v-if="isTabs && container.id === currentActiveContainerId">
											<nav ref="areaTabsNav" class="area-tabs-nav" role="tablist" :aria-label="t('cocalculator', 'Calculation areas')" @wheel.passive="handleTabsWheel">
												<template v-for="areaItem in visibleTabs" :key="areaItem.id">
													<div v-if="editingAreaTitleId === areaItem.id" :ref="element => { areaTitleEditor = element; setTabRef(areaItem.id, element) }" class="inline-title-editor area-tab-editor" @click.stop @dblclick.stop @focusout="cancelTitleEditOnFocusOut($event, () => finishAreaRename(areaItem, true))" @keydown.escape.prevent="finishAreaRename(areaItem, true)">
														<span
															v-if="areaItem.id === current.containers[0]?.id"
															class="area-tab-icon"
															:class="{ 'is-clickable': !templateReadonly }"
															:title="!templateReadonly ? t('cocalculator', 'Change sheet icon') : undefined"
															@click.stop="openSheetIconPicker">
															<SheetIcon :icon="current.icon" :size="18" />
														</span>
														<NcTextField class="rename-field" :ref="element => areaTitleInput = element" v-model="areaTitleDraft" :disabled="titleSaving" :label="areaItem.id === current.containers[0]?.id ? t('cocalculator', 'File name') : t('cocalculator', 'Title of {area}', { area: areaItem.alias })" :maxlength="120" :placeholder="areaItem.id === current.containers[0]?.id ? t('cocalculator', 'Name the sheet') : t('cocalculator', 'Name the area')" @click.stop @keydown.enter.prevent="finishAreaRename(areaItem, true); focusEditor(areaItem.id)" />
														<label v-if="areaItem.id === current.containers[0]?.id" class="sheet-folder-field">
															<span>{{ t('cocalculator', 'Folder') }}</span>
															<select v-model="titleFolderId" :disabled="titleSaving" @click.stop @keydown.enter.prevent="finishAreaRename(areaItem, true); focusEditor(areaItem.id)">
																<option v-for="folder in titleFolders" :key="folder.folderId" :value="folder.folderId" :disabled="folder.unavailable">{{ folder.unavailable ? t('cocalculator', 'Folder no longer available') : folderLabel(folder.path, appFolder) }}</option>
															</select>
														</label>
														<div v-if="areaItem.id === current.containers[0]?.id" class="sheet-title-actions" role="group" :aria-label="t('cocalculator', 'Sheet actions')" @click.stop>
															<SurfaceColorPopover :area="false" :color="current.color" :disabled="templateReadonly" placement="bottom-start" @choose="chooseSurfaceColor">
																<template #trigger>
																	<button type="button" class="sheet-title-action-btn" :disabled="templateReadonly" :title="t('cocalculator', 'Change sheet color')" :aria-label="t('cocalculator', 'Change sheet color')" @mousedown.prevent><PaletteOutlineIcon :size="18" aria-hidden="true" /></button>
																</template>
															</SurfaceColorPopover>
															<button type="button" class="sheet-title-action-btn" :disabled="readonly" :title="fillMode ? t('cocalculator', 'Unlock sheet') : t('cocalculator', 'Lock sheet')" :aria-label="fillMode ? t('cocalculator', 'Unlock sheet') : t('cocalculator', 'Lock sheet')" @mousedown.prevent @click.stop="setSheetLocked(!fillMode)"><LockOpenOutlineIcon v-if="fillMode" :size="18" aria-hidden="true" /><LockOutlineIcon v-else :size="18" aria-hidden="true" /></button>
															<button type="button" class="sheet-title-action-btn" :disabled="readonly || conflict || protectionChanged" :title="encryptionContext ? t('cocalculator', 'Change password') : t('cocalculator', 'Encrypt sheet')" :aria-label="encryptionContext ? t('cocalculator', 'Change password') : t('cocalculator', 'Encrypt sheet')" @mousedown.prevent @click.stop="openEncryptionDialog(encryptionContext ? 'password' : 'encrypt')"><ShieldLockOutlineIcon :size="18" aria-hidden="true" /></button>
															<button type="button" class="sheet-title-action-btn" :disabled="!meta?.deletable" :title="t('cocalculator', 'Delete sheet')" :aria-label="t('cocalculator', 'Delete sheet')" @mousedown.prevent @click.stop="requestSheetDelete"><DeleteOutlineIcon :size="18" aria-hidden="true" /></button>
														</div>
														<div v-else class="sheet-title-actions area-title-actions" role="group" :aria-label="t('cocalculator', 'Area actions')" @click.stop>
															<SurfaceColorPopover :area="true" :color="areaItem.color" :disabled="templateReadonly" placement="bottom-start" @choose="color => chooseSurfaceColor(color, areaItem)">
																<template #trigger>
																	<button type="button" class="sheet-title-action-btn" :disabled="templateReadonly" :title="t('cocalculator', 'Change area color')" :aria-label="t('cocalculator', 'Change area color')" @mousedown.prevent><PaletteOutlineIcon :size="18" aria-hidden="true" /></button>
																</template>
															</SurfaceColorPopover>
															<button type="button" class="sheet-title-action-btn" :disabled="templateReadonly || areaItem.id === current.containers[0]?.id || current.containers.length <= 1" :title="t('cocalculator', 'Delete area')" :aria-label="t('cocalculator', 'Delete area')" @mousedown.prevent @click.stop="commitActiveTitleEdits(); requestContainerAction(areaItem, 'delete')"><DeleteOutlineIcon :size="18" aria-hidden="true" /></button>
														</div>
													</div>
													<button
														v-else
														:ref="el => setTabRef(areaItem.id, el)"
														role="tab"
														:aria-selected="areaItem.id === container.id"
														:aria-label="areaTabLabel(areaItem, current.containers.findIndex(c => c.id === areaItem.id)) || t('cocalculator', 'Area {area}', { area: areaItem.alias })"
														:class="['area-tab-item', { 'is-active-tab': areaItem.id === container.id }]"
														type="button"
														:title="areaTabTitle(areaItem, current.containers.findIndex(c => c.id === areaItem.id))"
														@click.stop="selectTab(areaItem.id)"
														@dblclick.stop="beginAreaRename(areaItem)">
														<span
															v-if="areaItem.id === current.containers[0]?.id"
															class="area-tab-icon"
															:class="{ 'is-clickable': !templateReadonly }"
															:title="!templateReadonly ? t('cocalculator', 'Change sheet icon') : undefined"
															@click.stop="openSheetIconPicker">
															<SheetIcon :icon="current.icon" :size="18" />
														</span>
														<span v-else-if="effectiveAreaColor(current.color, areaItem.color)" class="area-tab-color-dot" :class="surfaceColorClass(effectiveAreaColor(current.color, areaItem.color))" />
														<span class="area-tab-label" :class="{ 'can-rename': !templateReadonly }">{{ areaTabLabel(areaItem, current.containers.findIndex(c => c.id === areaItem.id)) }}</span>
													</button>
												</template>
												<NcButton
													v-if="current.containers.length < MAX_CONTAINERS && !templateReadonly"
													class="area-tab-add"
													variant="tertiary"
													type="button"
													:title="t('cocalculator', 'Add area')"
													:aria-label="t('cocalculator', 'Add area')"
													@click.stop="addContainer">
													<template #icon>
														<PlusIcon :size="20" />
													</template>
												</NcButton>
												<NcActions
													v-if="overflowTabs.length"
													class="area-tabs-overflow"
													force-menu
													:aria-label="n('cocalculator', 'Show one more area', 'Show %n more areas', overflowTabs.length)"
													:title="n('cocalculator', 'Show one more area', 'Show %n more areas', overflowTabs.length)"
													variant="tertiary"
													placement="bottom-start">
													<template #icon>
														<ChevronDownIcon :size="20" />
													</template>
													<NcActionButton
														v-for="overflowItem in overflowTabs"
														:key="overflowItem.id"
														:close-after-click="true"
														@click="selectTab(overflowItem.id)">
														<template #icon>
															<span v-if="overflowItem.id === current.containers[0]?.id" class="area-tab-icon">
																<SheetIcon :icon="current.icon" :size="18" />
															</span>
															<span v-else-if="effectiveAreaColor(current.color, overflowItem.color)" class="area-tab-color-dot" :class="surfaceColorClass(effectiveAreaColor(current.color, overflowItem.color))" />
															<TabIcon v-else :size="18" />
														</template>
														{{ areaTabLabel(overflowItem, current.containers.findIndex(c => c.id === overflowItem.id)) }}
													</NcActionButton>
												</NcActions>
											</nav>
										</template>
										<template v-if="!isTabs">
											<div v-if="editingAreaTitleId === container.id" :ref="element => areaTitleEditor = element" class="inline-title-editor" @focusout="cancelTitleEditOnFocusOut($event, () => finishAreaRename(container, true))" @keydown.escape.prevent="finishAreaRename(container, true)">
												<NcTextField class="rename-field" :ref="element => areaTitleInput = element" v-model="areaTitleDraft" :label="t('cocalculator', 'Title of {area}', { area: container.alias }, { escape: false, sanitize: false })" :maxlength="120" :placeholder="t('cocalculator', 'Name area')" @keydown.enter.prevent="finishAreaRename(container, true); focusEditor(container.id)" />
												<div v-if="index > 0" class="sheet-title-actions area-title-actions" role="group" :aria-label="t('cocalculator', 'Area actions')">
													<SurfaceColorPopover :area="true" :color="container.color" :disabled="templateReadonly" placement="bottom-start" @choose="color => chooseSurfaceColor(color, container)">
														<template #trigger>
															<button type="button" class="sheet-title-action-btn" :disabled="templateReadonly" :title="t('cocalculator', 'Change area color')" :aria-label="t('cocalculator', 'Change area color')" @mousedown.prevent><PaletteOutlineIcon :size="18" aria-hidden="true" /></button>
														</template>
													</SurfaceColorPopover>
													<button type="button" class="sheet-title-action-btn" :disabled="templateReadonly || index === 0 || current.containers.length <= 1" :title="t('cocalculator', 'Delete area')" :aria-label="t('cocalculator', 'Delete area')" @mousedown.prevent @click.stop="commitActiveTitleEdits(); requestContainerAction(container, 'delete')"><DeleteOutlineIcon :size="18" aria-hidden="true" /></button>
												</div>
											</div>
											<span v-else-if="index === 0 && container.title && container.title !== current.title" class="area-subtitle" :class="{ 'area-title-editable': !templateReadonly && (!multiple || !isAreaCollapsed(container.id)) }" :title="!templateReadonly && (!multiple || !isAreaCollapsed(container.id)) ? t('cocalculator', 'Click to rename') : undefined" @click.stop="(!multiple || !isAreaCollapsed(container.id)) ? beginAreaRename(container) : handleHeaderClick(container.id, $event)" @dblclick.stop="(!multiple || !isAreaCollapsed(container.id)) && beginAreaRename(container)">{{ container.title }}</span>
											<h2 v-else-if="index > 0" :class="[{ 'area-title-editable': !templateReadonly && (!multiple || !isAreaCollapsed(container.id)), 'is-empty': !container.title?.trim() }]" :title="!templateReadonly && (!multiple || !isAreaCollapsed(container.id)) ? (container.title?.trim() ? t('cocalculator', 'Click to rename') : t('cocalculator', 'Name the area')) : undefined" @click.stop="(!multiple || !isAreaCollapsed(container.id)) ? beginAreaRename(container) : handleHeaderClick(container.id, $event)" @dblclick.stop="(!multiple || !isAreaCollapsed(container.id)) && beginAreaRename(container)">
												<span v-if="container.title?.trim()">{{ container.title }}</span>
											</h2>
										</template>
									</div>
									<div v-if="isAreaCollapsed(container.id) && container.showTotal && area?.totalText" class="area-collapsed-total" :title="t('cocalculator', 'Grand total: {value}', { value: area.totalText }, { escape: false, sanitize: false })" @click.stop="handleHeaderClick(container.id, $event)">{{ area.totalText }}</div>
									<div class="area-heading-actions" :data-area-actions="container.id">
										<NcButton v-if="multiple" variant="tertiary" class="area-collapse-button" v-show="!isTabs" :aria-label="isAreaCollapsed(container.id) ? t('cocalculator', 'Expand area {area}', { area: container.alias }, { escape: false, sanitize: false }) : t('cocalculator', 'Collapse area {area}', { area: container.alias }, { escape: false, sanitize: false })" :title="isAreaCollapsed(container.id) ? t('cocalculator', 'Expand area') : t('cocalculator', 'Collapse area')" @click.stop="toggleAreaCollapse(container.id)"><template #icon><WindowRestoreIcon v-if="isAreaCollapsed(container.id)" :size="20" /><WindowMinimizeIcon v-else :size="20" /></template></NcButton>
										<NcButton v-if="filesRemindersEnabled && activeReminder && (index === 0 || isTabs)" variant="tertiary" :aria-label="t('cocalculator', 'Reminder: {date}', { date: formatReminderDateTime(activeReminder, getCanonicalLocale()) })" :title="t('cocalculator', 'Reminder: {date}', { date: formatReminderDateTime(activeReminder, getCanonicalLocale()) })" @click="openSheetReminderDialog(meta)"><template #icon><AlarmIcon :size="20" /></template></NcButton>
										<NcButton v-if="encryptionContext" variant="tertiary" :disabled="encryptionBusy" :aria-label="t('cocalculator', 'Close encrypted sheet')" :title="t('cocalculator', 'Lock sheet now')" @click="closeEncryptedSheet"><template #icon><ShieldLockOutlineIcon :size="20" /></template></NcButton>
										<NoteTrigger v-if="container.note?.trim()" class="area-note-trigger" :text="container.note" :label="templateReadonly ? t('cocalculator', 'View area note') : t('cocalculator', 'Edit area note')" :icon-size="16" :tooltip-id="`${container.id}-area-note-preview`" @open="openAreaNote(container, $event)">{{ t('cocalculator', 'Note') }}</NoteTrigger>
										<NcButton v-if="!fillMode && container.text?.trim() && (!multiple || !isAreaCollapsed(container.id))" variant="tertiary" :disabled="templateReadonly" class="area-clear-button" :aria-label="t('cocalculator', 'Clear {area}', { area: container.alias }, { escape: false, sanitize: false })" :title="t('cocalculator', 'Clear calculation area')" @click="requestContainerAction(container, 'clear')"><template #icon><EraserIcon :size="20" /></template></NcButton>
										<NcButton v-if="fillMode" variant="tertiary" :disabled="readonly" :aria-label="t('cocalculator', 'Unlock sheet')" :title="t('cocalculator', 'Unlock sheet')" @click="setSheetLocked(false)"><template #icon><LockOutlineIcon :size="20" /></template></NcButton>
										<NcActions force-menu :aria-label="t('cocalculator', 'Actions for {area}', { area: container.alias })" variant="tertiary" placement="bottom-end" @open="resetAreaActionsMenu(container.id)">
											<template v-if="!sheetSettingsMenuOpen && !areaColorMenuOpen && !sheetColorMenuOpen && !areaArrangementMenuOpen && !sheetReminderMenuOpen">
												<NcActionButton key="sheet-settings-toggle" data-area-menu-open="settings" class="sheet-settings-submenu-toggle" :close-after-click="false" :is-menu="true" @click="sheetSettingsMenuOpen = true"><template #icon><TuneVariantIcon :size="20" /></template>{{ t('cocalculator', 'Sheet settings') }}</NcActionButton>
												<NcActionButton key="variable-overview" :close-after-click="true" @click="openVariableOverview()"><template #icon><VariableIcon :size="20" /></template>{{ t('cocalculator', 'Variables & results') }}</NcActionButton>
												<NcActionButton v-if="multiple" key="arrange-area" data-area-menu-open="arrangement" class="sheet-settings-submenu-toggle" :close-after-click="false" :is-menu="true" :disabled="templateReadonly || current.containers.length < 2" @click="areaArrangementMenuOpen = true"><template #icon><ViewDashboardOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Arrange area') }}</NcActionButton>
												<NcActionButton key="add-area" :close-after-click="true" :disabled="templateReadonly || current.containers.length >= MAX_CONTAINERS" @click="addContainer"><template #icon><PlusIcon :size="20" /></template>{{ t('cocalculator', 'Add area') }}</NcActionButton>
												<NcActionButton v-if="multiple && !isTabs" key="collapse-area" :close-after-click="true" @click="toggleAreaCollapse(container.id)"><template #icon><WindowRestoreIcon v-if="isAreaCollapsed(container.id)" :size="20" /><WindowMinimizeIcon v-else :size="20" /></template>{{ isAreaCollapsed(container.id) ? t('cocalculator', 'Expand area') : t('cocalculator', 'Collapse area') }}</NcActionButton>
												<NcActionButton key="area-color" data-area-menu-open="area-color" :close-after-click="false" :is-menu="true" :disabled="templateReadonly" @click="areaColorMenuOpen = true"><template #icon><PaletteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Change area color') }}</NcActionButton>
												<NcActionButton key="area-note" :close-after-click="true" :disabled="templateReadonly" @click="openAreaNote(container, $event)"><template #icon><NoteTextOutlineIcon :size="20" /></template>{{ container.note?.trim() ? t('cocalculator', 'Edit area note') : t('cocalculator', 'Add area note') }}</NcActionButton>
												<NcActionButton key="area-total" :close-after-click="true" :disabled="templateReadonly" @click="toggleAreaTotal(container)"><template #icon><SigmaIcon :size="20" /></template>{{ container.showTotal ? t('cocalculator', 'Hide grand total') : t('cocalculator', 'Show grand total') }}</NcActionButton>
												<NcActionButton key="copy-area-results" :close-after-click="true" :disabled="!container.text?.trim()" @click="copyAreaWithResults(container, index)"><template #icon><CopyWithResultsIcon :size="20" /></template>{{ multiple ? t('cocalculator', 'Copy area with results') : t('cocalculator', 'Copy with results') }}</NcActionButton>
												<NcActionButton v-if="!fillMode && container.text?.trim()" key="clear-area" :close-after-click="true" :disabled="templateReadonly" @click="requestContainerAction(container, 'clear')"><template #icon><EraserIcon :size="20" /></template>{{ t('cocalculator', 'Clear area') }}</NcActionButton>
												<NcActionButton v-if="multiple && index > 0" key="delete-area" :close-after-click="true" :disabled="templateReadonly" @click="requestContainerAction(container, 'delete')"><template #icon><DeleteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Delete area') }}</NcActionButton>
												<NcActionSeparator key="area-sheet-separator" />
												<NcActionButton key="sheet-details" :close-after-click="true" :disabled="!meta?.fileId && !hasContent(current)" @click="openSheetSidebar(meta)"><template #icon><InformationOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Details') }}</NcActionButton>
												<NcActionButton key="share-sheet" :close-after-click="true" :disabled="!meta?.fileId && !hasContent(current)" @click="shareSheet(meta)"><template #icon><ShareVariantOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Share') }}</NcActionButton>
												<NcActionButton v-if="formFields.hasFields" key="clear-form" :close-after-click="true" :disabled="readonly || !formFields.hasValues" @click="clearForm(container)"><template #icon><EraserIcon :size="20" /></template>{{ t('cocalculator', 'Clear form') }}</NcActionButton>
												<NcActionButton v-if="multiple" key="copy-sheet-results" :close-after-click="true" :disabled="!hasAnySheetText" @click="copySheetWithResults"><template #icon><CopyWithResultsIcon :size="20" /></template>{{ t('cocalculator', 'Copy sheet with results') }}</NcActionButton>
												<NcActionButton key="duplicate-sheet" :close-after-click="true" @click="duplicateSheet"><template #icon><ContentCopyIcon :size="20" /></template>{{ t('cocalculator', 'Duplicate') }}</NcActionButton>
												<NcActionSeparator key="area-delete-separator" />
												<NcActionButton key="delete-sheet" :close-after-click="true" :disabled="!meta?.deletable" @click="requestSheetDelete"><template #icon><DeleteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Delete sheet') }}</NcActionButton>
											</template>
											<template v-else-if="areaArrangementMenuOpen">
												<NcActionButton key="area-arrange-back" data-area-menu-back="arrangement" class="sheet-settings-submenu-back" :close-after-click="false" :aria-label="t('cocalculator', 'Back to main menu')" @click="areaArrangementMenuOpen = false"><template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Arrange area') }}</NcActionButton>
												<NcActionSeparator key="area-arrange-separator" />
												<NcActionButton
													key="arrange-grid"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="applyLayoutPreset('grid', container)">
													<template #icon>
														<CheckIcon v-if="isCurrentLayoutPreset('grid')" :size="18" />
														<ViewGridOutlineIcon v-else :size="20" />
													</template>
													{{ t('cocalculator', 'Two columns') }}
												</NcActionButton>
												<NcActionButton
													key="arrange-tabs"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="applyLayoutPreset('tabs', container)">
													<template #icon>
														<CheckIcon v-if="isCurrentLayoutPreset('tabs')" :size="18" />
														<TabIcon v-else :size="20" />
													</template>
													{{ t('cocalculator', 'Tabs') }}
												</NcActionButton>
												<NcActionButton
													key="arrange-row"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="applyLayoutPreset('row', container)">
													<template #icon>
														<CheckIcon v-if="isCurrentLayoutPreset('row')" :size="18" />
														<ViewColumnOutlineIcon v-else :size="20" />
													</template>
													{{ t('cocalculator', 'Side by side') }}
												</NcActionButton>
												<NcActionButton
													key="arrange-column"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="applyLayoutPreset('column', container)">
													<template #icon>
														<CheckIcon v-if="isCurrentLayoutPreset('column')" :size="18" />
														<ViewAgendaOutlineIcon v-else :size="20" />
													</template>
													{{ t('cocalculator', 'Stacked') }}
												</NcActionButton>
												<NcActionSeparator key="area-arrange-custom-separator" />
												<NcActionButton
													key="arrange-custom"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="requestAreaArrangement(container, 'place')">
													<template #icon><ViewDashboardOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Arrange freely') }}</NcActionButton>
											</template>
											<template v-else-if="areaColorMenuOpen">
												<NcActionButton key="area-color-back" data-area-menu-back="area-color" class="sheet-settings-submenu-back" :close-after-click="false" :aria-label="t('cocalculator', 'Back to main menu')" @click="areaColorMenuOpen = false"><template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Area color') }}</NcActionButton>
												<NcActionSeparator key="area-color-separator" />
												<NcActionButton
													v-for="choice in MENU_SURFACE_COLORS"
													:key="`area-color-${choice.id}`"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="chooseSurfaceColor(choice.id, container)">
													<template #icon>
														<span class="line-color-swatch surface-color-swatch" :class="`surface-color-${choice.id}`">
															<CheckIcon v-if="container.color === choice.id" :size="16" />
														</span>
													</template>
													{{ choice.label }}
												</NcActionButton>
												<NcActionSeparator key="area-color-reset-separator" />
												<NcActionButton
													key="area-color-inherit"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="chooseSurfaceColor(null, container)">
													<template #icon>
														<CheckIcon v-if="container.color == null" :size="18" />
														<span v-else class="action-button__icon-placeholder" aria-hidden="true" />
													</template>{{ t('cocalculator', 'Use sheet color') }}</NcActionButton>
												<NcActionButton
													key="area-color-none"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="chooseSurfaceColor('none', container)">
													<template #icon>
														<CheckIcon v-if="container.color === 'none'" :size="18" />
														<span v-else class="action-button__icon-placeholder" aria-hidden="true" />
													</template>{{ t('cocalculator', 'No color') }}</NcActionButton>
											</template>
											<template v-else-if="sheetColorMenuOpen">
												<NcActionButton key="sheet-color-back" data-area-menu-back="sheet-color" class="sheet-settings-submenu-back" :close-after-click="false" :aria-label="t('cocalculator', 'Back to sheet settings')" @click="sheetColorMenuOpen = false"><template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Sheet color') }}</NcActionButton>
												<NcActionSeparator key="sheet-color-separator" />
												<NcActionButton
													v-for="choice in MENU_SURFACE_COLORS"
													:key="`sheet-color-${choice.id}`"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="chooseSurfaceColor(choice.id)">
													<template #icon>
														<span class="line-color-swatch surface-color-swatch" :class="`surface-color-${choice.id}`">
															<CheckIcon v-if="current.color === choice.id" :size="16" />
														</span>
													</template>
													{{ choice.label }}
												</NcActionButton>
												<NcActionSeparator key="sheet-color-reset-separator" />
												<NcActionButton
													key="sheet-color-none"
													:close-after-click="true"
													:disabled="templateReadonly"
													@click="chooseSurfaceColor(null)">
													<template #icon>
														<CheckIcon v-if="current.color == null" :size="18" />
														<span v-else class="action-button__icon-placeholder" aria-hidden="true" />
													</template>{{ t('cocalculator', 'No color') }}</NcActionButton>
											</template>
											<template v-else-if="sheetReminderMenuOpen">
												<NcActionButton key="sheet-reminder-back" data-area-menu-back="reminder" class="sheet-settings-submenu-back" :close-after-click="false" :aria-label="t('cocalculator', 'Back to sheet settings')" @click="sheetReminderMenuOpen = false"><template #icon><ArrowLeftIcon :size="20" /></template>{{ activeReminder ? t('cocalculator', 'Edit reminder') : t('cocalculator', 'Create reminder') }}</NcActionButton>
												<NcActionSeparator key="sheet-reminder-separator" />
												<NcActionButton v-for="preset in headerReminderPresets" :key="`sheet-reminder-${preset.id}`" class="sheet-settings-submenu-item" :close-after-click="true" :title="`${preset.label} – ${preset.fullTime}`" @click="applySheetReminderPreset(meta, preset)"><template #icon><AlarmIcon :size="20" /></template>{{ preset.label }} – {{ preset.shortTime }}</NcActionButton>
												<NcActionButton key="sheet-reminder-custom" class="sheet-settings-submenu-item" :close-after-click="true" @click="openSheetReminderDialog(meta)"><template #icon><AlarmIcon :size="20" /></template>{{ t('cocalculator', 'Custom date and time') }}</NcActionButton>
												<template v-if="headerExistingReminder">
													<NcActionSeparator key="sheet-reminder-clear-separator" />
													<NcActionButton key="sheet-reminder-clear" class="sheet-settings-submenu-item" :close-after-click="true" :title="t('cocalculator', 'Remove reminder – {date}', { date: formatReminderDateTime(headerExistingReminder, getCanonicalLocale()) })" @click="clearSheetReminder(meta)"><template #icon><AlarmOffIcon :size="20" /></template>{{ t('cocalculator', 'Remove reminder') }}</NcActionButton>
												</template>
											</template>
											<template v-else>
												<NcActionButton key="sheet-settings-back" data-area-menu-back="settings" class="sheet-settings-submenu-back" :close-after-click="false" :aria-label="t('cocalculator', 'Back to main menu')" @click="sheetSettingsMenuOpen = false"><template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Sheet settings') }}</NcActionButton>
												<NcActionSeparator key="sheet-settings-separator" />
												<NcActionButton key="pin-sheet" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="!meta?.fileId || Boolean(pinningFileId)" @click="toggleSheetPin(meta)"><template #icon><StarIcon v-if="pinnedFileIds.includes(meta?.fileId)" :size="20" /><StarOutlineIcon v-else :size="20" /></template>{{ pinnedFileIds.includes(meta?.fileId) ? t('cocalculator', 'Remove from favorites') : t('cocalculator', 'Pin to favorites') }}</NcActionButton>
												<NcActionButton key="manage-tags" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="!meta?.fileId" @click="openSheetTagsDialog(meta)"><template #icon><TagMultipleOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Manage tags') }}</NcActionButton>
												<NcActionButton key="rename-area" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="templateReadonly" @click="requestRename(container)"><template #icon><PencilOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Rename') }}</NcActionButton>
												<NcActionButton key="move-sheet" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="!allFolders.length || folderBusy || encryptionBusy || conflict || meta && !meta.movable" @click="requestFolderAction('moveSheet')"><template #icon><FolderMoveOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Move') }}</NcActionButton>
												<NcActionButton key="open-sheet-in-files" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="!meta?.fileId && !hasContent(current)" @click="openSheetInFiles(meta)"><template #icon><FolderEyeOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Show in Files') }}</NcActionButton>
												<NcActionButton v-if="filesRemindersEnabled" key="sheet-reminder-toggle" data-area-menu-open="reminder" class="sheet-settings-submenu-item" :close-after-click="false" :is-menu="true" :disabled="!meta?.fileId" @click="openHeaderReminderMenu"><template #icon><AlarmIcon :size="20" /></template>{{ activeReminder ? t('cocalculator', 'Edit reminder') : t('cocalculator', 'Create reminder') }}</NcActionButton>
												<NcActionButton key="download-sheet" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="(!meta?.fileId && !hasContent(current)) || encryptionBusy" @click="downloadSheet(meta)"><template #icon><DownloadIcon :size="20" /></template>{{ t('cocalculator', 'Download') }}</NcActionButton>
												<NcActionSeparator key="sheet-settings-appearance-separator" />
												<NcActionButton key="sheet-icon" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="templateReadonly" @click="openSheetIconPicker"><template #icon><SheetIcon :icon="current.icon" :size="20" /></template>{{ t('cocalculator', 'Change sheet icon') }}</NcActionButton>
												<NcActionButton key="sheet-color" data-area-menu-open="sheet-color" class="sheet-settings-submenu-item" :close-after-click="false" :is-menu="true" :disabled="templateReadonly" @click="sheetColorMenuOpen = true"><template #icon><PaletteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Change sheet color') }}</NcActionButton>
												<NcActionButton key="sheet-lock" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="readonly" @click="setSheetLocked(!fillMode)"><template #icon><LockOpenOutlineIcon v-if="fillMode" :size="20" /><LockOutlineIcon v-else :size="20" /></template>{{ fillMode ? t('cocalculator', 'Unlock sheet') : t('cocalculator', 'Lock sheet') }}</NcActionButton>
												<NcActionButton v-if="!encryptionContext" key="sheet-encrypt" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="readonly || conflict || protectionChanged" @click="openEncryptionDialog('encrypt')"><template #icon><ShieldLockOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Encrypt sheet') }}</NcActionButton>
												<NcActionButton v-if="encryptionContext" key="sheet-password" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="readonly || conflict" @click="openEncryptionDialog('password')"><template #icon><ShieldLockOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Change password') }}</NcActionButton>
												<NcActionButton v-if="encryptionContext" key="sheet-decrypt" class="sheet-settings-submenu-item" :close-after-click="true" :disabled="readonly || conflict || !meta?.fileId" @click="openEncryptionDialog('decrypt')"><template #icon><LockOpenOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Remove encryption') }}</NcActionButton>
											</template>
										</NcActions>
									</div>
								</header>
								<CalcEditor
									v-show="!isAreaCollapsed(container.id)"
									:ref="element => registerEditor(container.id, element)"
									:editor-id="container.id"
									:collapsed="isAreaCollapsed(container.id)"
									:readonly="readonly || encryptionBusy || protectionChanged"
									:fill-mode="fillMode"
									:number-format="current.settings.numberFormat"
									:show-line-numbers="preferences.showLineNumbers"
									:text="container.text"
									:line-ids="container.lineIds"
									:line-notes="container.lineNotes"
									:line-colors="container.lineColors"
									:table-colors="container.tableColors"
									:table-borders="container.tableBorders"
									:table-widths="container.tableWidths"
									:timers="container.timers"
									:collapsed-sections="container.collapsedSections || {}"
									:inline-notes="container.inlineNotes"
									:copied-line="copiedLine"
									:sheet-id="clipboardSheetId"
									:currency-rates="current.currencyRates"
									@currency-rate="openCurrencyRate"
									@paste-currency-rates="pasteCurrencyRates"
									@copy-line="copiedLine = $event"
									@clear-cut="rowCut = null"
									:cut-rows-handler="(ids, write) => cutRows(container, ids, write)"
									:paste-cut-rows-handler="(text, line, token) => pasteCutRows(container, text, line, token)"
									:move-history-handler="tryMoveHistory"
									:rows="area.rows"
									:area-total-text="visibleAreaTotalText(container, area)"
									:indexes="editorIndexes"
									:chart-settings="current.settings"
									:chart-colors="current.chartColors || {}"
									@chart-colors="saveChartColors"
									@move-row="id => requestRowMove(container, [id])"
									:row-preview="previewRow"
									:templates="templates"
									:area-alias="container.alias"
									:area-count="current.containers.length"
									:sheet-title="calculationTitle"
									:timezone="current.settings?.timezone"
									:user-name="currentUserDisplayName"
									:label="t('cocalculator', 'Calculations and notes in {area}', { area: container.alias }, { escape: false, sanitize: false })"
									@edit-branch="discardMoveRedo"
									@change="(text, ids, notes, inline, colors, timers, tableColors, tableBorders, tableWidths, collapsedSections) => edit(container, text, ids, notes, inline, colors, timers, tableColors, tableBorders, tableWidths, collapsedSections)"
									@insert-reference="insertLiveReference"
									@jump-reference="jumpToReference"
									@rename-variable="requestVariableRename"
									@delete-request="requestLineDeletion"
									:area-actions="areaMenuState(container, index)"
									@area-action="handleAreaMenuAction(container, $event)"
									@focus="activeContainer = container.id" />
								<footer v-if="hasTotal" v-show="!isAreaCollapsed(container.id)" class="area-total" :aria-label="t('cocalculator', 'Grand total for {area}', { area: container.alias })">
									<span class="area-total-label">{{ t('cocalculator', 'Grand total') }}</span>
									<button v-if="area.total" type="button" class="area-total-result result-action" :aria-label="t('cocalculator', 'Copy grand total {value}', { value: area.totalText }, { escape: false, sanitize: false })" :title="t('cocalculator', '{value} – click to copy', { value: area.totalText }, { escape: false, sanitize: false })" @click="copyAreaTotal(container, $event)">
										<ContentCopyIcon class="result-copy-icon" :size="16" aria-hidden="true" />
										<span class="area-total-value">{{ area.totalText }}</span>
									</button>
									<span v-else class="area-total-result"><span class="area-total-value" :title="area.error || undefined">{{ area.totalText }}</span></span>
								</footer>
							</CalculationSurface>
						</section>
					</div>
				</div>
			</div>
			<div v-if="ready && loading" class="sheet-loading-status" role="status">{{ t('cocalculator', 'Loading calculation sheet…') }}</div>
		</NcAppContent>

		<EncryptionDialog v-if="encryptionMode" :mode="encryptionMode" :busy="encryptionBusy" :error="encryptionError" :set-return-focus="false" @submit="submitEncryption" @close="closeEncryptionDialog" />
		<NoteDialog v-if="areaNote && areaNoteContainer && !lockedEnvelope" :text="areaNote.text" :title="templateReadonly ? t('cocalculator', 'Area note') : areaNote.text ? t('cocalculator', 'Edit area note') : t('cocalculator', 'Add area note')" :readonly="templateReadonly" :return-focus="areaNoteReturnFocus" @save="saveAreaNote" @close="closeAreaNote" />
		<SheetTagsDialog v-if="tagDialogSheet" :sheet="tagDialogSheet" :inline-tags="inlineTagsForSheet(tagDialogSheet)" :return-focus="tagDialogReturnFocus" @updated="onSheetTagsUpdated" @close="closeSheetTagsDialog" />
		<SheetReminderDialog v-if="reminderDialogSheet" :sheet="reminderDialogSheet" :return-focus="reminderDialogReturnFocus" @updated="updateSheetReminder" @close="closeSheetReminderDialog" />
		<NcDialog v-if="sheetIconDialog" v-model:open="sheetIconDialog" :name="t('cocalculator', 'Select sheet icon')" size="normal" dialog-classes="sheet-icon-dialog" :close-on-click-outside="true" :set-return-focus="sheetIconReturnFocus">
			<div class="sheet-icon-choices" role="group" :aria-label="t('cocalculator', 'Sheet icons')" @keydown="moveSheetIconChoice">
				<NcButton v-for="choice in SHEET_ICONS" :key="choice.id" variant="secondary" :pressed="sheetIcon(current.icon) === choice.id" :disabled="templateReadonly" @click="chooseSheetIcon(choice.id)">
					<template #icon><SheetIcon :icon="choice.id" :size="24" /></template>{{ choice.label }}
				</NcButton>
			</div>
			<template #actions><NcButton variant="tertiary" @click="sheetIconDialog = false">{{ t('cocalculator', 'Cancel') }}</NcButton></template>
		</NcDialog>
		<NcDialog v-if="recoveryDialog" :open="true" @update:open="open => { if (!open) { if (discardCandidate) cancelDiscard(); else recoveryDialog = false } }" :name="discardCandidate ? t('cocalculator', 'Discard draft') : t('cocalculator', 'Local drafts')" size="normal" :close-on-click-outside="true">
			<p v-if="discardCandidate">{{ t('cocalculator', 'Permanently discard the draft “{title}”?', { title: discardCandidate.title }, { escape: false }) }}</p>
			<template v-else>
			<p class="cocalculator-recovery-intro">{{ t('cocalculator', 'These versions are stored in this browser. CoCalculator checks the current server version before restoring a draft.') }}</p>
			<ul class="cocalculator-recovery-list">
				<li v-for="draft in recoverableDrafts" :key="draft.key" class="cocalculator-recovery-item">
					<div class="cocalculator-recovery-details">
						<strong>{{ draft.title }}</strong>
						<span>{{ draft.invalid ? t('cocalculator', 'Unreadable') : draft.fileId ? t('cocalculator', 'Changes to a sheet') : (draft.pendingPath || draft.sealedPath || draft.unverifiedDestination) ? t('cocalculator', 'Save interrupted') : t('cocalculator', 'Not yet saved in Files') }} · {{ draftTimestamp(draft.updatedAt) }}</span>
					</div>
					<div class="cocalculator-recovery-actions">
						<NcButton variant="primary" :disabled="draft.invalid || recoveringDraft" @click="openDraft(draft)">{{ t('cocalculator', 'Restore') }}</NcButton>
						<NcButton :disabled="draft.invalid || recoveringDraft" @click="downloadDraft(draft)">{{ t('cocalculator', 'Download') }}</NcButton>
						<NcButton variant="tertiary" :disabled="recoveringDraft" :data-discard-key="draft.key" @click="requestDiscard(draft)">{{ t('cocalculator', 'Discard') }}</NcButton>
					</div>
				</li>
			</ul>
			</template>
			<template #actions>
				<template v-if="discardCandidate">
					<NcButton ref="discardCancel" variant="tertiary" @click="cancelDiscard">{{ t('cocalculator', 'Cancel') }}</NcButton>
					<NcButton variant="error" @click="discardDraft">{{ t('cocalculator', 'Discard draft') }}</NcButton>
				</template>
				<NcButton v-else variant="primary" @click="recoveryDialog = false">{{ t('cocalculator', 'Close') }}</NcButton>
			</template>
		</NcDialog>
		<NcDialog v-if="deleteDialog" v-model:open="deleteDialog" :name="t('cocalculator', 'Delete sheet')" size="small" :message="deleteDialogMessage" :close-on-click-outside="true">
			<template #actions><NcButton variant="tertiary" @click="deleteDialog = false">{{ t('cocalculator', 'Cancel') }}</NcButton><NcButton variant="error" @click="confirmDelete">{{ t('cocalculator', 'Delete') }}</NcButton></template>
		</NcDialog>
		<NcDialog v-if="containerAction" v-model:open="containerActionOpen" :name="containerActionLabel" size="small" :message="containerActionMessage" :close-on-click-outside="true" :set-return-focus="containerActionReturnFocus">
			<template #actions><NcButton ref="containerActionCancel" :autofocus="containerAction?.type === 'delete'" variant="tertiary" @keydown="moveContainerActionFocus" @click="closeContainerAction">{{ t('cocalculator', 'Cancel') }}</NcButton><NcButton ref="containerActionConfirm" :autofocus="containerAction?.type === 'clear'" variant="error" @keydown="moveContainerActionFocus" @click="confirmContainerAction">{{ containerAction?.type === 'delete' ? t('cocalculator', 'Delete') : t('cocalculator', 'Clear') }}</NcButton></template>
		</NcDialog>
		<FolderDialog v-if="folderRequest" :key="`${folderRequest.type}-${folderRequest.source?.folderId || folderRequest.source?.fileId || 'new'}`" :request="folderRequest" :targets="folderTargets" :app-folder="appFolder" :busy="folderBusy" :error="folderError" @close="closeFolderDialog" @submit="submitFolderAction" />
		<NcDialog v-if="lineDeletion" :name="lineDeletion.action === 'cut' ? t('cocalculator', 'Cut row?') : t('cocalculator', 'Delete row?')" size="normal" dialog-classes="reference-deletion-dialog" :buttons="lineDeletionButtons" @closing="action => { lineDeletionAction = action }" :open="true" :close-on-click-outside="true" @update:open="open => { if (!open) finishLineDeletion(lineDeletionAction) }">
			<p>{{ t('cocalculator', 'Affected calculations:') }}</p>
			<ul class="reference-deletion-uses"><li v-for="use in lineDeletion.uses" :key="`${use.id}-${use.targetId}`">{{ t('cocalculator', '{area} · line {line}: {source}', { area: use.alias, line: use.line, source: use.source }, { escape: false }) }}</li></ul>
			<p><strong>{{ t('cocalculator', 'Keep values:') }}</strong> {{ t('cocalculator', 'Current results become fixed values.') }}<br><strong>{{ lineDeletion.action === 'cut' ? t('cocalculator', 'Cut only:') : t('cocalculator', 'Delete only:') }}</strong> {{ t('cocalculator', 'References will show “Missing source”.') }}</p>
			<p v-if="lineDeletionPreview?.error">{{ lineDeletionPreview.error }}</p>
		</NcDialog>
		<NcDialog v-if="variableRename" :name="t('cocalculator', 'Rename variable')" :buttons="variableRenameButtons" @closing="result => { renameSubmitted = result }" :open="true" :close-on-click-outside="true" @update:open="open => { if (!open) { if (renameSubmitted) confirmVariableRename(); else closeVariableRename() } }">
			<form class="variable-rename-content cocalculator-settings-form" @submit.prevent="activateDialogAction('[data-rename-submit]:not([disabled])')">
				<p><strong>{{ variableRename.name }}</strong> · {{ t('cocalculator', 'Line {line}', { line: variableRename.line }) }}<template v-if="current.containers.length > 1"> {{ t('cocalculator', '(Area {alias})', { alias: variableRename.alias }) }}</template></p>
				<SettingsFormField :label="t('cocalculator', 'New name')" :description="t('cocalculator', 'All uses of this variable will be renamed.')" v-slot="{ id, label }">
					<NcTextField :id="id" :label="label" label-outside class="cocalculator-native-field" v-model="variableName"
						:autofocus="true" :error="Boolean(variableRenamePreview?.error)" @focus="$event.target.select()" />
				</SettingsFormField>
				<p v-if="variableRenamePreview?.error" class="save-warning" role="alert">{{ variableRenamePreview.error }}</p>
				<p v-else-if="variableRenamePreview">{{ n('cocalculator', 'One use will be updated', '%n uses will be updated', variableRenamePreview.referenceCount) }}<template v-if="variableRenamePreview.changedAreas.length > 1"> · {{ n('cocalculator', 'One area', '%n areas', variableRenamePreview.changedAreas.length) }}</template>.</p>
			</form>
		</NcDialog>
		<NcDialog v-if="rowMove" :name="t('cocalculator', 'Move rows')" size="normal" :open="true" :close-on-click-outside="true" :set-return-focus="false" @update:open="open => { if (!open) closeRowMove() }">
			<p>{{ n('cocalculator', 'The current row will be moved in full.', '%n selected rows will be moved in full.', rowMove.rowIds.length) }} {{ t('cocalculator', 'Line references are preserved. Variable references are adjusted if needed.') }}</p>
			<div class="cocalculator-settings-form cocalculator-inline-form">
				<SettingsFormField class="row-move-target" :label="t('cocalculator', 'Target area')" v-slot="{ id }">
					<select :id="id" v-model="moveTargetId"><option v-for="area in current.containers.filter(area => area.id !== rowMove.sourceId)" :key="area.id" :value="area.id">{{ area.title ? `${area.title} (${area.alias})` : area.alias }}</option></select>
				</SettingsFormField>
				<SettingsFormField :label="t('cocalculator', 'Insert before line')" :description="t('cocalculator', '1 = start · {last} = end', { last: moveTargetRows + 1 })" v-slot="{ id, label }">
					<NcTextField :id="id" :label="label" label-outside class="cocalculator-native-field" v-model="moveBeforeLine" type="number" min="1" :max="moveTargetRows + 1" />
				</SettingsFormField>
			</div>
			<p v-if="movePreview?.error" class="row-move-error" role="alert">{{ movePreview.error }}</p>
			<template v-else-if="movePreview">
				<p v-if="movePreview.adjustedReferences">{{ n('cocalculator', 'One variable reference will be updated to keep its original source.', '%n variable references will be updated to keep their original sources.', movePreview.adjustedReferences) }}</p>
				<p>{{ t('cocalculator', 'Subtotals and totals are calculated using the new order.') }}</p>
				<div v-if="movePreview.issues.length" class="row-move-error" role="alert"><p>{{ t('cocalculator', 'This order would introduce calculation errors. Choose a different position or move the required rows together.') }}</p><ul><li v-for="issue in movePreview.issues.slice(0, 6)" :key="issue">{{ issue }}</li></ul></div>
				<div v-if="movePreview.changes.length" class="row-move-preview"><strong>{{ t('cocalculator', 'Changed results') }}</strong><ul><li v-for="change in movePreview.changes.slice(0, 8)" :key="change.id"><span>{{ t('cocalculator', '{area} · line {line}: {source}', { area: change.area, line: change.line, source: change.source }, { escape: false }) }}</span><span>{{ change.before }} → {{ change.after }}</span></li></ul><p v-if="movePreview.changes.length > 8">{{ n('cocalculator', 'One more result will change.', '%n more results will change.', movePreview.changes.length - 8) }}</p></div>
			</template>
			<template #actions><NcButton variant="tertiary" autofocus @click="closeRowMove">{{ t('cocalculator', 'Cancel') }}</NcButton><NcButton variant="primary" :disabled="templateReadonly || !movePreview || Boolean(movePreview.error) || Boolean(movePreview.issues.length)" @click="confirmRowMove">{{ t('cocalculator', 'Move') }}</NcButton></template>
		</NcDialog>
		<NcDialog v-if="areaArrangement" :open="true" :name="t('cocalculator', 'Arrange calculation areas')" :close-on-click-outside="true" @update:open="open => { if (!open) closeAreaArrangement() }">
			<p>{{ t('cocalculator', 'Place {area}. Calculations and references are preserved.', { area: areaName(areaArrangement.sourceId) }, { escape: false }) }}</p>
			<label class="arrangement-field">{{ t('cocalculator', 'Arrangement') }}
				<select v-model="arrangementMode"><option value="place">{{ t('cocalculator', 'Place an area') }}</option><option value="tabs">{{ t('cocalculator', 'As tabs') }}</option><option value="row">{{ t('cocalculator', 'All side by side') }}</option><option value="column">{{ t('cocalculator', 'All stacked') }}</option><option value="grid">{{ t('cocalculator', 'Two-column grid') }}</option></select>
			</label>
			<template v-if="arrangementMode === 'place'">
				<label class="arrangement-field">{{ t('cocalculator', 'Position') }}
					<select v-model="arrangementPosition"><option value="left">{{ t('cocalculator', 'Left of') }}</option><option value="right">{{ t('cocalculator', 'Right of') }}</option><option value="above">{{ t('cocalculator', 'Above') }}</option><option value="below">{{ t('cocalculator', 'Below') }}</option></select>
				</label>
				<label class="arrangement-field">{{ t('cocalculator', 'Other area') }}
					<select v-model="arrangementTargetId"><option v-for="area in current.containers.filter(area => area.id !== areaArrangement.sourceId)" :key="area.id" :value="area.id">{{ areaName(area.id) }}</option></select>
				</label>
				<label class="arrangement-field">{{ t('cocalculator', 'Size in the new pair') }}
					<select v-model="arrangementSize"><option value="equal">{{ t('cocalculator', 'Equal size (1:1)') }}</option><option value="larger">{{ t('cocalculator', 'Make this area larger (2:1)') }}</option><option value="smaller">{{ t('cocalculator', 'Make this area smaller (1:2)') }}</option></select>
				</label>
			</template>
			<p v-if="arrangementPreview?.error" class="row-move-error" role="alert">{{ arrangementPreview.error }}</p>
			<template v-else-if="arrangementPreview">
				<p class="arrangement-preview-label">{{ t('cocalculator', 'Preview') }}</p>
				<div v-if="arrangementMode === 'tabs'" class="arrangement-preview-tabs" :aria-label="t('cocalculator', 'Preview of tabbed area layout')">
					<div class="preview-tabs-header">
						<div class="preview-tabs-nav" role="tablist">
							<button
								v-for="(area, areaIdx) in current.containers"
								:key="area.id"
								type="button"
								class="preview-tab-item"
								:class="{ 'preview-tab-active': area.id === previewActiveTabId }"
								:title="areaTabTitle(area, areaIdx)"
								@click="previewActiveTabId = area.id">
								<SheetIcon v-if="areaIdx === 0" :icon="current.icon" :size="16" class="preview-tab-sheet-icon" />
								<span v-else-if="effectiveAreaColor(current.color, area.color)" class="area-tab-color-dot" :class="surfaceColorClass(effectiveAreaColor(current.color, area.color))" />
								<span class="preview-tab-label">{{ areaTabLabel(area, areaIdx) }}</span>
							</button>
							<span v-if="current.containers.length < MAX_CONTAINERS" class="preview-tab-add" :title="t('cocalculator', 'Add area')">
								<PlusIcon :size="16" />
							</span>
						</div>
					</div>
					<div class="preview-tab-surface">
						<div class="preview-tab-calc-line">
							<span class="preview-tab-line-num">1</span>
							<span class="preview-tab-line-text">{{ previewTabSample(previewActiveTabId) }}</span>
						</div>
						<div class="preview-tab-calc-line preview-tab-line-muted">
							<span class="preview-tab-line-num">2</span>
							<span class="preview-tab-line-text">...</span>
						</div>
					</div>
				</div>
				<div v-else class="arrangement-preview" :style="arrangementPreview.style" :aria-label="t('cocalculator', 'Preview of area layout')">
					<div v-for="area in arrangementPreview.areas" :key="area.id" :style="area.style" :class="{ 'arrangement-source': area.id === areaArrangement.sourceId }">{{ areaName(area.id) }}</div>
				</div>
				<p class="arrangement-hint">{{ arrangementMode === 'tabs' ? t('cocalculator', 'Only the active area is visible in tab view. Use the tab bar to switch areas.') : t('cocalculator', 'When space is limited, areas are stacked in this order.') }}</p>
			</template>
			<template #actions><NcButton variant="tertiary" autofocus @click="closeAreaArrangement">{{ t('cocalculator', 'Cancel') }}</NcButton><NcButton variant="primary" :disabled="templateReadonly || !arrangementPreview || Boolean(arrangementPreview.error) || !arrangementPreview.changed" @click="confirmAreaArrangement">{{ t('cocalculator', 'Apply') }}</NcButton></template>
		</NcDialog>

		<VariableInspectorDialog
			v-if="variableOverviewFor === overviewSheetKey && !lockedEnvelope && !protectionChanged && !encryptionMode && !panel"
			:multiple-areas="multiple"
			:variables="overviewVariables"
			:results="overviewResults"
			:return-focus="() => overviewTrigger?.isConnected ? overviewTrigger : false"
			@jump="jumpFromOverview"
			@close="variableOverviewFor = null" />

	</NcContent>
</template>
