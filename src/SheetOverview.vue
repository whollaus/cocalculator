<script setup>
import { computed, onMounted, ref, watch, watchPostEffect } from 'vue'
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import MenuUp from 'vue-material-design-icons/MenuUp.vue'
import MenuDown from 'vue-material-design-icons/MenuDown.vue'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import Plus from 'vue-material-design-icons/Plus.vue'
import FilePlusOutline from 'vue-material-design-icons/FilePlusOutline.vue'
import FolderPlusOutline from 'vue-material-design-icons/FolderPlusOutline.vue'
import Refresh from 'vue-material-design-icons/Refresh.vue'
import SheetNavigationItem from './SheetNavigationItem.vue'
import SheetOverviewFilters from './SheetOverviewFilters.vue'
import { emptySheetFilters, filterOverviewSheets } from './services/sheet-filters.js'
import SheetOverviewRow from './SheetOverviewRow.vue'
import RecentSheetLink from './RecentSheetLink.vue'
import { orderOverviewSheets, recentOverviewSheets } from './services/sheet-list.js'
import { folderLabel, parentPath } from './services/folders.js'

const props = defineProps({
	sheets: { type: Array, required: true },
	pinnedFileIds: { type: Array, required: true },
	sheetSort: { type: String, required: true },
	activeFileId: String,
	moreSheets: Boolean,
	nextPageMtime: Number,
	pageBusy: Boolean,
	metadataBusy: Boolean,
	pageFailed: Boolean,
	newSheetDisabled: Boolean,
	reloading: Boolean,
	sheetNavigationProps: { type: Object, required: true },
	navigationPresentation: { type: Function, required: true },
	sheetActions: { type: Object, required: true },
})
const view = defineModel({ type: Object, required: true })
const emit = defineEmits(['more', 'browse', 'remember-position', 'new-sheet', 'new-folder', 'reload'])
const newFolderDisabled = computed(() => props.sheetNavigationProps.folderBusy || props.sheetNavigationProps.encryptionBusy)
const filters = computed(() => view.value.filters)
const filtering = computed(() => Object.values(filters.value).some(value => value.length))
const showRecent = computed(() => !view.value.search.trim() && !view.value.favoritesOnly && !filtering.value)
const recent = computed(() => showRecent.value ? recentOverviewSheets(props.sheets) : [])
// Older favorites can displace recent files from the first page.
const needsRecentPage = computed(() => showRecent.value && props.nextPageMtime > (recent.value[3]?.mtime ?? 0))
const needsMetadata = computed(() => filters.value.elements.length || filters.value.colors.length || filters.value.tags.length || filters.value.status.some(id => id !== 'shared'))
const waiting = computed(() => needsMetadata.value && props.metadataBusy)
const folder = sheet => folderLabel(parentPath(sheet.path), props.sheetNavigationProps.appFolder)
const list = ref(null)
const pageEnd = ref(null)
const favorites = computed(() => new Set(props.pinnedFileIds))
const columns = [
	{ id: 'name', label: t('cocalculator', 'Name') },
	{ id: 'folder', label: t('cocalculator', 'Folder') },
	{ id: 'date', label: t('cocalculator', 'Last modified') },
]
const sortBy = computed(() => view.value.sortBy || props.sheetSort)
const direction = computed(() => view.value.sortBy ? view.value.direction : sortBy.value === 'date' ? -1 : 1)
const completeList = ref(Boolean(view.value.sortBy))
const restoring = ref(null)
const needsPages = computed(() => props.sheets.length < (restoring.value?.count ?? 0))
const loadingRemaining = computed(() => props.moreSheets && !props.pageFailed
	&& (view.value.favoritesOnly || completeList.value || needsPages.value || needsRecentPage.value))
function reload() {
	restoring.value = null
	completeList.value = Boolean(view.value.sortBy)
	view.value = { ...view.value, search: '', favoritesOnly: false, filters: emptySheetFilters(), position: null }
	list.value.scrollTop = 0
	emit('reload')
}
function browse() {
	emit('browse')
	completeList.value = true
}
watch(filtering, active => { if (active) browse() }, { immediate: true })
function sort(column) {
	const nextDirection = sortBy.value === column ? -direction.value : column === 'date' ? -1 : 1
	view.value = { ...view.value, sortBy: column, direction: nextDirection }
	completeList.value = true
}
// Stop on failure so a retry stays under user control.
watch(() => loadingRemaining.value && !props.pageBusy, load => {
	if (load) emit('more')
}, { immediate: true })
// Prefetch about six rows before the end. Re-observe after each page so a
// short batch that still fits in the viewport also triggers the next page.
watchPostEffect(onCleanup => {
	const target = pageEnd.value
	if (!target || !list.value || restoring.value) return
	const observer = new IntersectionObserver(entries => {
		if (entries.some(entry => entry.isIntersecting) && pageEnd.value === target
			&& props.moreSheets && !props.pageBusy && !props.pageFailed) emit('more')
	}, { root: list.value, rootMargin: '0px 0px 264px 0px' })
	observer.observe(target)
	onCleanup(() => observer.disconnect())
})
const rows = computed(() => orderOverviewSheets(filtering.value ? filterOverviewSheets(props.sheets, filters.value, folder) : props.sheets, {
	favorites: favorites.value, favoritesOnly: view.value.favoritesOnly, search: view.value.search,
	column: sortBy.value, direction: direction.value, locale: getCanonicalLocale(),
	folder,
}))
// Leave clicks on the link itself to the browser. A forwarded click() would
// lose the modifier keys, so open the same URL directly for a new tab.
function openRow(event) {
	if (event.defaultPrevented || event.altKey || event.shiftKey || event.target.closest('a, button, .sheet-overview-menu')) return
	const link = event.target.closest('tr')?.querySelector('.sheet-overview-link')
	if (!link) return
	if (event.metaKey || event.ctrlKey) window.open(link.href, '_blank', 'noopener,noreferrer')
	else link.click()
}
function openRecent(sheet) {
	emit('remember-position', { recentFileId: sheet.fileId })
	props.sheetActions.open(sheet)
}
// Capture the activated row before the editor replaces the list. This also
// covers keyboard activation without writing history on every scroll event.
function rememberPosition(event) {
	const link = event.target.closest('.sheet-overview-link')
	if (!link) return
	const scroller = list.value
	emit('remember-position', {
		fileId: link.dataset.fileId, count: props.sheets.length, top: scroller.scrollTop,
		offset: link.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
	})
}
watchPostEffect(onCleanup => {
	const position = restoring.value
	const scroller = list.value
	if (!position || !scroller) return
	// A cold start may still be fetching the first page, additional pages
	// or the metadata used to decide which rows match the active filters.
	if (!props.sheets.length || props.pageBusy || waiting.value || loadingRemaining.value) {
		const cancel = () => { restoring.value = null }
		const events = ['wheel', 'pointerdown', 'keydown']
		const overview = scroller.closest('.sheet-overview')
		for (const type of events) overview.addEventListener(type, cancel, { passive: true })
		onCleanup(() => { for (const type of events) overview.removeEventListener(type, cancel) })
		return
	}
	if (position.recentFileId) {
		// The pane may have narrowed while the editor was open.
		const link = scroller.querySelector('.recent-sheet-link[data-file-id="' + position.recentFileId + '"]')
		const target = link?.getClientRects().length ? link : scroller.querySelector('.recent-sheet-link')
		target?.focus({ preventScroll: true })
		restoring.value = null
		return
	}
	const link = scroller.querySelector('.sheet-overview-link[data-file-id="' + position.fileId + '"]')
	scroller.scrollTop = link
		? scroller.scrollTop + link.getBoundingClientRect().top - scroller.getBoundingClientRect().top - position.offset
		: position.top
	link?.focus({ preventScroll: true })
	restoring.value = null
})
onMounted(() => {
	restoring.value = view.value.position
})
</script>

<template>
	<header class="sheet-overview-header">
		<div class="sheet-overview-actions">
			<NcActions force-menu variant="primary" placement="bottom-start" :menu-name="t('cocalculator', 'New')"
				:disabled="newSheetDisabled && newFolderDisabled">
				<template #icon><Plus :size="20" /></template>
				<NcActionButton close-after-click :disabled="newSheetDisabled" @click="emit('new-sheet')">
					<template #icon><FilePlusOutline :size="20" /></template>
					{{ t('cocalculator', 'New sheet') }}
				</NcActionButton>
				<NcActionButton close-after-click :disabled="newFolderDisabled" @click="emit('new-folder')">
					<template #icon><FolderPlusOutline :size="20" /></template>
					{{ t('cocalculator', 'New folder') }}
				</NcActionButton>
			</NcActions>
			<div role="heading" aria-level="1">
				<NcActions force-menu variant="tertiary" placement="bottom-start" :menu-name="t('cocalculator', 'All sheets')">
					<template #icon><ChevronDown :size="20" /></template>
					<NcActionButton close-after-click :disabled="reloading" @click="reload">
						<template #icon><Refresh :size="20" /></template>
						{{ t('cocalculator', 'Reload content') }}
					</NcActionButton>
				</NcActions>
			</div>
		</div>
		<SheetOverviewFilters :model-value="filters" :favorites-only="view.favoritesOnly"
			:sheets="sheets" :folder="folder" :pending="pageBusy || metadataBusy"
			@update:model-value="view = { ...view, filters: $event }"
			@toggle-favorites="view = { ...view, favoritesOnly: !view.favoritesOnly }"
			@reset="view = { ...view, favoritesOnly: false, filters: emptySheetFilters() }"
			@browse="browse">
			<template #search>
				<div class="sheet-overview-tools">
					<NcTextField :model-value="view.search" @update:model-value="view = { ...view, search: $event }" type="search" label-outside :maxlength="1024"
						:aria-label="t('cocalculator', 'Search sheets')" :placeholder="t('cocalculator', 'Search sheets…')"
						:show-trailing-button="Boolean(view.search)" :trailing-button-label="t('cocalculator', 'Clear search')"
						trailing-button-icon="close" @trailing-button-click="view = { ...view, search: '' }" />
				</div>
			</template>
		</SheetOverviewFilters>
	</header>
	<div ref="list" class="sheet-overview-list">
		<ul v-if="recent.length" class="recent-sheets" :aria-label="t('cocalculator', 'Recently modified sheets')">
			<li v-for="sheet in recent" :key="sheet.fileId + ':' + sheet.mtime">
				<RecentSheetLink :sheet="sheet" :presentation="navigationPresentation(sheet)" @open="openRecent(sheet)" />
			</li>
		</ul>
		<table v-if="rows.length" class="cocalculator-data-table sheet-overview-table" :aria-label="t('cocalculator', 'All sheets')" @click.capture.exact="rememberPosition">
			<thead>
				<tr>
					<th v-for="column in columns" :key="column.id" scope="col" :class="'sheet-overview-' + column.id"
						:aria-sort="sortBy === column.id ? (direction === 1 ? 'ascending' : 'descending') : undefined">
						<NcButton variant="tertiary" alignment="start-reverse" class="sheet-overview-sort" @click="sort(column.id)">
							<template #icon>
								<component :is="(sortBy === column.id ? direction < 0 : column.id === 'date') ? MenuDown : MenuUp"
									class="sheet-sort-arrow" :size="20" aria-hidden="true" />
							</template>
							<span class="sheet-sort-label">{{ column.label }}</span>
						</NcButton>
					</th>
				</tr>
			</thead>
			<tbody @click="openRow">
				<SheetNavigationItem v-for="sheet in rows" :key="sheet.fileId" :overview-row="SheetOverviewRow"
					:sheet="sheet" :get-presentation="navigationPresentation" :active="activeFileId === sheet.fileId"
					:pinned="favorites.has(sheet.fileId)" v-bind="sheetNavigationProps" v-on="sheetActions" />
			</tbody>
		</table>
		<NcEmptyContent v-else-if="!pageBusy && !moreSheets && !waiting"
			:name="view.search.trim() || filtering ? t('cocalculator', 'No matching sheets.') : view.favoritesOnly ? t('cocalculator', 'No favorite sheets') : t('cocalculator', 'No calculation sheets')" />
		<div v-if="pageFailed && !pageBusy" class="navigation-page-action">
			<NcButton @click="emit('more')">{{ t('cocalculator', 'Retry') }}</NcButton>
		</div>
		<p v-else-if="pageBusy || loadingRemaining || (waiting && !moreSheets)" class="navigation-page-action" role="status">{{ t('cocalculator', 'Loading sheets…') }}</p>
		<div v-else-if="moreSheets" ref="pageEnd" class="sheet-overview-page-end" aria-hidden="true" />
	</div>
</template>
