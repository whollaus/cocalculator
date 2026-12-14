<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { translate as t } from '@nextcloud/l10n'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronUpIcon from 'vue-material-design-icons/ChevronUp.vue'
import FileRestoreOutlineIcon from 'vue-material-design-icons/FileRestoreOutline.vue'
import FolderMoveOutlineIcon from 'vue-material-design-icons/FolderMoveOutline.vue'
import FolderOutlineIcon from 'vue-material-design-icons/FolderOutline.vue'
import FolderPlusOutlineIcon from 'vue-material-design-icons/FolderPlusOutline.vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcAppNavigation from '@nextcloud/vue/components/NcAppNavigation'
import NcAppNavigationItem from '@nextcloud/vue/components/NcAppNavigationItem'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import PencilOutlineIcon from 'vue-material-design-icons/PencilOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import ViewListOutlineIcon from 'vue-material-design-icons/ViewListOutline.vue'
import MagnifyIcon from 'vue-material-design-icons/Magnify.vue'
import SheetNavigationItem from './SheetNavigationItem.vue'
import TagOutlineIcon from 'vue-material-design-icons/TagOutline.vue'
import TuneVariantIcon from 'vue-material-design-icons/TuneVariant.vue'
import { buildNavigationTagGroups, navigationRows, navigationSectionMarkers, splitNavigationRows } from './services/folders.js'
import { filterAndOrderSheets } from './services/sheet-list.js'
import { readSidebarSearch, rememberSidebarSearch } from './services/preferences.js'

const props = defineProps({
	sheets: { type: Array, required: true },
	folders: { type: Array, required: true },
	openedFolders: { type: Array, required: true },
	pinnedFileIds: { type: Array, required: true },
	collapsedNavigationSections: { type: Object, required: true },
	appFolder: { type: String, required: true },
	sheetSort: { type: String, required: true },
	activeFileId: String,
	panel: String,
	ready: Boolean,
	loading: Boolean,
	folderBusy: Boolean,
	showFolderTree: Boolean,
	accountId: String,
	overviewHref: { type: String, required: true },
	moreSheets: Boolean,
	pageBusy: Boolean,
	newSheetDisabled: Boolean,
	draftCount: Number,
	sheetNavigationProps: { type: Object, required: true },
	navigationPresentation: { type: Function, required: true },
	sheetActions: { type: Object, required: true },
})
const emit = defineEmits(['new-sheet', 'folder-action', 'select-folder', 'toggle-section', 'recover', 'overview', 'settings', 'search', 'more'])
const search = ref('')
const searchInput = ref(null)
const searchToggle = ref(null)
const searchOpen = ref(false)
watch(() => props.accountId, account => {
	search.value = ''
	searchOpen.value = readSidebarSearch(account)
}, { immediate: true })
function toggleSearch() {
	searchOpen.value = !searchOpen.value
	rememberSidebarSearch(props.accountId, searchOpen.value)
	if (!searchOpen.value) search.value = ''
	nextTick(() => {
		if (searchOpen.value) searchInput.value?.focus()
		else searchToggle.value?.$el?.focus()
	})
}
watch(search, value => emit('search', value.trim()), { flush: 'sync' })
const openedTags = ref([])
watch(() => props.appFolder, () => { openedTags.value = [] })
const visibleSheets = computed(() => filterAndOrderSheets(props.sheets, props.pinnedFileIds, search.value, props.sheetSort))
const searchingSheets = computed(() => Boolean(search.value.trim()))
const pinnedSheets = computed(() => visibleSheets.value.filter(sheet => props.pinnedFileIds.includes(sheet.fileId)))
const folderNavigation = computed(() => navigationRows(props.folders, visibleSheets.value, props.openedFolders, props.pinnedFileIds, props.appFolder))
const navigationRowGroups = computed(() => splitNavigationRows(folderNavigation.value.rows))
const navigationFolderRows = computed(() => navigationRowGroups.value.folderRows)
const navigationRootSheets = computed(() => navigationRowGroups.value.rootSheets)
const navigationTags = computed(() => buildNavigationTagGroups(props.sheets, props.sheetSort))
const navigationSections = computed(() => navigationSectionMarkers(folderNavigation.value, pinnedSheets.value.length, navigationTags.value.length))
const hasNavigationFolders = computed(() => navigationSections.value.hasFolders)
const hasRootSheetsHeading = computed(() => Boolean(navigationSections.value.firstRootSheetHeadingKey))

function isNavigationSectionCollapsed(sectionId) {
	return props.collapsedNavigationSections[sectionId] === true
}

function toggleTagGroup(key) {
	openedTags.value = openedTags.value.includes(key)
		? openedTags.value.filter(item => item !== key)
		: [...openedTags.value, key]
}

</script>

<template>
	<NcAppNavigation :aria-label="t('cocalculator', 'Calculation sheets')" :inert="loading">
		<template #search>
			<div class="navigation-tools">
				<div class="creation-buttons">
					<NcButton variant="primary" class="new-sheet-button" :disabled="newSheetDisabled" :title="t('cocalculator', 'New sheet')" @click="emit('new-sheet')">{{ t('cocalculator', 'New sheet') }}</NcButton>
					<NcButton variant="primary" class="new-folder-button" :disabled="folderBusy || !ready" :aria-label="t('cocalculator', 'New folder')" :title="t('cocalculator', 'New folder')" @click="emit('folder-action', 'create')"><template #icon><FolderPlusOutlineIcon :size="20" /></template></NcButton>
				</div>
				<div class="all-sheets-navigation">
					<NcButton variant="tertiary" alignment="start" :href="overviewHref" :aria-current="panel === 'overview' ? 'page' : undefined"
						@click.exact.prevent="emit('overview', $event)">
						<template #icon><ViewListOutlineIcon :size="20" /></template>
						{{ t('cocalculator', 'All sheets') }}
					</NcButton>
					<NcButton ref="searchToggle" variant="tertiary" class="sheet-search-toggle"
						:aria-expanded="searchOpen" :aria-label="t('cocalculator', 'Search sheets')" :title="t('cocalculator', 'Search sheets')"
						@click="toggleSearch">
						<template #icon><MagnifyIcon :size="20" /></template>
					</NcButton>
				</div>
				<NcTextField v-if="searchOpen" ref="searchInput" v-model="search" type="search" label-outside
					:aria-label="t('cocalculator', 'Search sheets')" :placeholder="t('cocalculator', 'Search sheets…')"
					:show-trailing-button="Boolean(search)" :trailing-button-label="t('cocalculator', 'Clear search')"
					trailing-button-icon="close" @trailing-button-click="search = ''" @keydown.esc.stop.prevent="toggleSearch" />
			</div>
		</template>
		<template #list>
			<template v-if="showFolderTree && !searchingSheets">
				<template v-if="pinnedSheets.length">
					<li class="navigation-group"><button type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('pinned')" @click="emit('toggle-section', 'pinned')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('pinned') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Favorites') }}</span></button></li>
					<template v-if="!isNavigationSectionCollapsed('pinned')">
						<SheetNavigationItem v-for="sheet in pinnedSheets" v-memo="[sheet, activeFileId === sheet.fileId && !panel, sheetNavigationProps, navigationPresentation, sheetActions]" :key="`pin-${sheet.fileId}`" :sheet="sheet" :get-presentation="navigationPresentation" :active="activeFileId === sheet.fileId && !panel" pinned v-bind="sheetNavigationProps" v-on="sheetActions" />
					</template>
				</template>
				<template v-if="hasNavigationFolders">
					<li class="navigation-group"><button type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('folders')" @click="emit('toggle-section', 'folders')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('folders') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Folders') }}</span></button></li>
					<template v-if="!isNavigationSectionCollapsed('folders')">
						<template v-for="row in navigationFolderRows" :key="row.key">
							<NcAppNavigationItem v-if="row.kind === 'folder'" class="folder-navigation-item" :style="{ '--folder-depth': row.depth }" :name="row.folder.name" :aria-description="openedFolders.includes(row.folder.folderId) ? t('cocalculator', 'Folder expanded') : t('cocalculator', 'Folder collapsed')" @click.prevent="emit('select-folder', row.folder)">
								<template #icon><FolderOutlineIcon :size="20" /></template>
								<template #counter>
									<NcButton class="folder-collapse-button" variant="tertiary" :aria-label="openedFolders.includes(row.folder.folderId) ? t('cocalculator', 'Collapse {name}', { name: row.folder.name }) : t('cocalculator', 'Expand {name}', { name: row.folder.name })" :aria-expanded="openedFolders.includes(row.folder.folderId)" @click.stop="emit('select-folder', row.folder)"><template #icon><ChevronUpIcon v-if="openedFolders.includes(row.folder.folderId)" :size="20" /><ChevronDownIcon v-else :size="20" /></template></NcButton>
								</template>
								<template #actions>
									<NcActionButton :close-after-click="true" :disabled="!row.folder.creatable || folderBusy" @click="emit('new-sheet', { folderId: row.folder.folderId })"><template #icon><PlusIcon :size="20" /></template>{{ t('cocalculator', 'New sheet') }}</NcActionButton>
									<NcActionButton :close-after-click="true" :disabled="!row.folder.creatable || folderBusy" @click="emit('folder-action', 'create', row.folder)"><template #icon><FolderPlusOutlineIcon :size="20" /></template>{{ t('cocalculator', 'New subfolder') }}</NcActionButton>
									<NcActionButton :close-after-click="true" :disabled="!row.folder.movable || folderBusy" @click="emit('folder-action', 'rename', row.folder)"><template #icon><PencilOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Rename folder') }}</NcActionButton>
									<NcActionButton :close-after-click="true" :disabled="!row.folder.movable || folderBusy" @click="emit('folder-action', 'moveFolder', row.folder)"><template #icon><FolderMoveOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Move folder') }}</NcActionButton>
								</template>
							</NcAppNavigationItem>
							<SheetNavigationItem v-else :sheet="row.sheet" :pinned="pinnedFileIds.includes(row.sheet.fileId)" :get-presentation="navigationPresentation" :depth="row.depth" :active="activeFileId === row.sheet.fileId && !panel" v-bind="sheetNavigationProps" v-on="sheetActions" />
						</template>
					</template>
				</template>
				<template v-if="navigationRootSheets.length">
					<li v-if="hasRootSheetsHeading" class="navigation-group"><button type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('sheets')" @click="emit('toggle-section', 'sheets')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('sheets') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Sheets') }}</span></button></li>
					<template v-if="!hasRootSheetsHeading || !isNavigationSectionCollapsed('sheets')">
						<SheetNavigationItem v-for="row in navigationRootSheets" v-memo="[row.sheet, activeFileId === row.sheet.fileId && !panel, sheetNavigationProps, navigationPresentation, sheetActions, row.depth, pinnedFileIds.includes(row.sheet.fileId)]" :key="row.key" :sheet="row.sheet" :pinned="pinnedFileIds.includes(row.sheet.fileId)" :get-presentation="navigationPresentation" :depth="row.depth" :active="activeFileId === row.sheet.fileId && !panel" v-bind="sheetNavigationProps" v-on="sheetActions" />
					</template>
				</template>
				<template v-if="navigationTags.length">
					<li class="navigation-group"><button type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('tags')" @click="emit('toggle-section', 'tags')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('tags') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Tags') }}</span></button></li>
					<template v-if="!isNavigationSectionCollapsed('tags')">
						<template v-for="tag in navigationTags" :key="`tag:${tag.key}`">
							<NcAppNavigationItem class="folder-navigation-item tag-navigation-item" :name="tag.name" :aria-description="openedTags.includes(tag.key) ? t('cocalculator', 'Tag expanded') : t('cocalculator', 'Tag collapsed')" @click.prevent="toggleTagGroup(tag.key)">
								<template #icon><TagOutlineIcon :size="20" :style="tag.color ? { color: tag.color } : undefined" /></template>
								<template #counter>
									<NcButton class="folder-collapse-button" variant="tertiary" :aria-label="openedTags.includes(tag.key) ? t('cocalculator', 'Collapse {name}', { name: tag.name }) : t('cocalculator', 'Expand {name}', { name: tag.name })" :aria-expanded="openedTags.includes(tag.key)" @click.stop="toggleTagGroup(tag.key)"><template #icon><ChevronUpIcon v-if="openedTags.includes(tag.key)" :size="20" /><ChevronDownIcon v-else :size="20" /></template></NcButton>
								</template>
							</NcAppNavigationItem>
							<template v-if="openedTags.includes(tag.key)">
								<SheetNavigationItem v-for="sheet in tag.sheets" v-memo="[sheet, activeFileId === sheet.fileId && !panel, sheetNavigationProps, navigationPresentation, sheetActions, pinnedFileIds.includes(sheet.fileId)]" :key="`tag-${tag.key}-${sheet.fileId}`" :sheet="sheet" :get-presentation="navigationPresentation" :depth="1" :active="activeFileId === sheet.fileId && !panel" :pinned="pinnedFileIds.includes(sheet.fileId)" v-bind="sheetNavigationProps" v-on="sheetActions" />
							</template>
						</template>
					</template>
				</template>
			</template>
			<template v-else>
				<template v-if="pinnedSheets.length && !searchingSheets">
					<li class="navigation-group">
						<button v-if="!searchingSheets" type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('pinned')" @click="emit('toggle-section', 'pinned')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('pinned') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Favorites') }}</span></button>
						<span v-else class="navigation-group-label">{{ t('cocalculator', 'Favorites') }}</span>
					</li>
					<template v-if="searchingSheets || !isNavigationSectionCollapsed('pinned')">
						<SheetNavigationItem v-for="sheet in pinnedSheets" v-memo="[sheet, activeFileId === sheet.fileId && !panel, sheetNavigationProps, navigationPresentation, sheetActions]" :key="sheet.fileId" :sheet="sheet" :get-presentation="navigationPresentation" :active="activeFileId === sheet.fileId && !panel" pinned v-bind="sheetNavigationProps" v-on="sheetActions" />
					</template>
				</template>
				<template v-if="visibleSheets.length">
					<li v-if="pinnedSheets.length || (!searchingSheets && navigationTags.length)" class="navigation-group">
						<button v-if="!searchingSheets" type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('sheets')" @click="emit('toggle-section', 'sheets')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('sheets') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Sheets') }}</span></button>
						<span v-else class="navigation-group-label">{{ t('cocalculator', 'Sheets') }}</span>
					</li>
					<template v-if="searchingSheets || (!pinnedSheets.length && !navigationTags.length) || !isNavigationSectionCollapsed('sheets')">
						<SheetNavigationItem v-for="sheet in visibleSheets" v-memo="[sheet, activeFileId === sheet.fileId && !panel, sheetNavigationProps, navigationPresentation, sheetActions, searchingSheets || folders.length > 0, pinnedFileIds.includes(sheet.fileId)]" :key="sheet.fileId" :sheet="sheet" :get-presentation="navigationPresentation" :active="activeFileId === sheet.fileId && !panel" :pinned="pinnedFileIds.includes(sheet.fileId)" :show-path="searchingSheets || folders.length > 0" v-bind="sheetNavigationProps" v-on="sheetActions" />
					</template>
				</template>
				<template v-if="!searchingSheets && navigationTags.length">
					<li class="navigation-group"><button type="button" class="navigation-group-toggle" :aria-expanded="!isNavigationSectionCollapsed('tags')" @click="emit('toggle-section', 'tags')"><ChevronDownIcon class="navigation-group-chevron" :class="{ collapsed: isNavigationSectionCollapsed('tags') }" :size="16" aria-hidden="true" /><span>{{ t('cocalculator', 'Tags') }}</span></button></li>
					<template v-if="!isNavigationSectionCollapsed('tags')">
						<template v-for="tag in navigationTags" :key="`list-tag:${tag.key}`">
							<NcAppNavigationItem class="folder-navigation-item tag-navigation-item" :name="tag.name" :aria-description="openedTags.includes(tag.key) ? t('cocalculator', 'Tag expanded') : t('cocalculator', 'Tag collapsed')" @click.prevent="toggleTagGroup(tag.key)">
								<template #icon><TagOutlineIcon :size="20" :style="tag.color ? { color: tag.color } : undefined" /></template>
								<template #counter>
									<NcButton class="folder-collapse-button" variant="tertiary" :aria-label="openedTags.includes(tag.key) ? t('cocalculator', 'Collapse {name}', { name: tag.name }) : t('cocalculator', 'Expand {name}', { name: tag.name })" :aria-expanded="openedTags.includes(tag.key)" @click.stop="toggleTagGroup(tag.key)"><template #icon><ChevronUpIcon v-if="openedTags.includes(tag.key)" :size="20" /><ChevronDownIcon v-else :size="20" /></template></NcButton>
								</template>
							</NcAppNavigationItem>
							<template v-if="openedTags.includes(tag.key)">
								<SheetNavigationItem v-for="sheet in tag.sheets" v-memo="[sheet, activeFileId === sheet.fileId && !panel, sheetNavigationProps, navigationPresentation, sheetActions, pinnedFileIds.includes(sheet.fileId)]" :key="`list-tag-${tag.key}-${sheet.fileId}`" :sheet="sheet" :get-presentation="navigationPresentation" :depth="1" :active="activeFileId === sheet.fileId && !panel" :pinned="pinnedFileIds.includes(sheet.fileId)" v-bind="sheetNavigationProps" v-on="sheetActions" />
							</template>
						</template>
					</template>
				</template>
			</template>
			<li v-if="pageBusy || moreSheets" class="navigation-page-action">
				<NcButton :aria-disabled="pageBusy" @click="!pageBusy && emit('more')">{{ pageBusy ? t('cocalculator', 'Loading sheets…') : searchingSheets ? t('cocalculator', 'Load more matches') : t('cocalculator', 'Load more sheets') }}</NcButton>
			</li>
			<NcEmptyContent v-if="ready && !pageBusy && !moreSheets && !visibleSheets.length" class="empty-navigation" :name="searchingSheets ? t('cocalculator', 'No matching sheets.') : t('cocalculator', 'No calculation sheets')" :description="searchingSheets ? '' : folders.length ? t('cocalculator', 'Create a sheet in the selected folder.') : t('cocalculator', 'Start typing to create your first sheet.')" />
		</template>
		<template #footer>
			<ul class="app-navigation-entry__settings">
				<NcAppNavigationItem v-if="ready && draftCount" class="navigation-secondary-start" :name="t('cocalculator', 'Restore drafts')" @click.prevent="emit('recover')"><template #icon><FileRestoreOutlineIcon :size="20" /></template><template #counter>{{ draftCount }}</template></NcAppNavigationItem>
				<NcAppNavigationItem :class="{ 'navigation-secondary-start': !draftCount }" :name="t('cocalculator', 'Settings')" :active="panel === 'settings'" @click.prevent="emit('settings')"><template #icon><TuneVariantIcon :size="20" /></template></NcAppNavigationItem>
			</ul>
		</template>
	</NcAppNavigation>
</template>
