<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcFormBoxButton from '@nextcloud/vue/components/NcFormBoxButton'
import NcFormBoxSwitch from '@nextcloud/vue/components/NcFormBoxSwitch'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcRadioGroup from '@nextcloud/vue/components/NcRadioGroup'
import NcRadioGroupButton from '@nextcloud/vue/components/NcRadioGroupButton'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import FolderOpenOutlineIcon from 'vue-material-design-icons/FolderOpenOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import RefreshIcon from 'vue-material-design-icons/Refresh.vue'
import { Permission } from '@nextcloud/files'
const TemplateManager = defineAsyncComponent(() => import('./TemplateManager.vue'))
import { onRadioGroupKeydown, syncRadioGroup } from './services/choice-navigation.js'
import { pickFolder } from './services/folder-picker.js'
import { isValidStorageFolder, normalizeStorageFolder } from './services/folders.js'
import { filterAndOrderSheets } from './services/sheet-list.js'

const props = defineProps({
	preferences: { type: Object, required: true },
	sheets: { type: Array, required: true },
	saveError: { type: String, default: '' },
	currencyFetchedAt: { type: String, default: t('cocalculator', 'Never retrieved') },
	currencyReloading: { type: Boolean, default: false },
	currencyReloadMessage: { type: String, default: '' },
	templates: { type: Array, default: () => [] },
	templatesLoading: { type: Boolean, default: false },
	templatesSaving: { type: Boolean, default: false },
	templatesLoaded: { type: Boolean, default: false },
	templatesError: { type: String, default: '' },
	templatesConflict: { type: Boolean, default: false },
	saveTemplates: { type: Function, required: true },
	examplesAdding: { type: Boolean, default: false },
	examplesAddMessage: { type: String, default: '' },
})

const emit = defineEmits(['update-preference', 'refresh-currency', 'reload-templates', 'add-examples'])

const panelTitle = ref(null)
const storageFolderButton = ref(null)
const folderPickerOpen = ref(false)
const folderPickerError = ref('')
const themeRadioGroup = ref(null)
const folderViewRadioGroup = ref(null)
const sheetSortRadioGroup = ref(null)
const storageFolderDisplay = computed(() => normalizeStorageFolder(props.preferences.storageFolder))

const startModeChoices = [
	{ value: 'last', label: t('cocalculator', 'Continue with the last sheet') },
	{ value: 'overview', label: t('cocalculator', 'All sheets') },
	{ value: 'new', label: t('cocalculator', 'Start a new sheet') },
	{ value: 'fixed', label: t('cocalculator', 'Open a specific sheet') },
]

const themeChoices = [
	{ value: 'auto', label: t('cocalculator', 'Follow Nextcloud') },
	{ value: 'light', label: t('cocalculator', 'Light') },
	{ value: 'dark', label: t('cocalculator', 'Dark') },
]

const folderViewChoices = [
	{ value: 'auto', label: t('cocalculator', 'Automatic') },
	{ value: 'list', label: t('cocalculator', 'List') },
	{ value: 'folders', label: t('cocalculator', 'Folders') },
]

const sheetSortChoices = [
	{ value: 'date', label: t('cocalculator', 'Date') },
	{ value: 'name', label: t('cocalculator', 'A–Z') },
]

const selectedStartMode = computed(() =>
	startModeChoices.find(option => option.value === props.preferences.start) || startModeChoices[0],
)

const fixedSheetChoices = computed(() =>
	filterAndOrderSheets(props.sheets, [], '', props.preferences.sheetSort)
		.map(sheet => ({ value: String(sheet.fileId), label: sheet.title })),
)

const selectedFixedSheet = computed(() =>
	fixedSheetChoices.value.find(option => option.value === String(props.preferences.fixedFileId || '')) || null,
)

function emitPreference(key, value) {
	emit('update-preference', { key, value })
}

function onSelectStartMode(option) {
	if (!option?.value || option.value === props.preferences.start) return
	emitPreference('start', option.value)
}

function onSelectFixedSheet(option) {
	const value = option?.value || ''
	if (value === String(props.preferences.fixedFileId || '')) return
	emitPreference('fixedFileId', value)
}

function syncAllRadioGroups() {
	syncRadioGroup(themeRadioGroup, 'cocalculator-theme-mode')
	syncRadioGroup(folderViewRadioGroup, 'cocalculator-folder-view')
	syncRadioGroup(sheetSortRadioGroup, 'cocalculator-sheet-sort')
}

async function focusStorageFolderButton() {
	await nextTick()
	const active = document.activeElement
	if (!active || active === document.body || !active.isConnected) {
		const button = storageFolderButton.value?.$el?.querySelector?.('button') || document.getElementById('settings-storage-folder')
		button?.focus?.({ preventScroll: true })
	}
}

async function chooseStorageFolder() {
	if (folderPickerOpen.value) return
	folderPickerOpen.value = true
	folderPickerError.value = ''
	try {
		const { getFilePickerBuilder } = await import('@nextcloud/dialogs')
		const canPick = node => node.type === 'folder' && node.path !== '/' && Boolean(node.permissions & Permission.CREATE)
		const folder = await pickFolder(
			getFilePickerBuilder(t('cocalculator', 'Storage folder'))
				.setMultiSelect(false)
				.allowDirectories(true)
				.setMimeTypeFilter(['httpd/unix-directory'])
				.startAt('/')
				.setCanPick(canPick)
				.setButtonFactory(nodes => [{
					label: t('cocalculator', 'Choose folder'),
					variant: 'primary',
					disabled: nodes.length !== 1 || !canPick(nodes[0]),
					callback() {},
				}]),
		)
		if (typeof folder !== 'string') return
		if (!isValidStorageFolder(folder)) {
			folderPickerError.value = t('cocalculator', 'Choose a valid subfolder.')
			return
		}
		const normalized = normalizeStorageFolder(folder)
		if (normalized !== storageFolderDisplay.value) {
			emitPreference('storageFolder', normalized)
		}
	} catch (error) {
		if (error?.name !== 'FilePickerClosed') {
			folderPickerError.value = error?.message || t('cocalculator', 'The folder could not be selected.')
		}
	} finally {
		folderPickerOpen.value = false
		await focusStorageFolderButton()
	}
}

watch(
	() => [props.preferences.themeMode, props.preferences.folderView, props.preferences.sheetSort],
	() => nextTick(syncAllRadioGroups),
)

onMounted(() => {
	panelTitle.value?.focus({ preventScroll: true })
	nextTick(syncAllRadioGroups)
})

</script>

<template>
	<div class="cocalculator-settings-panel" aria-labelledby="settings-panel-title">
		<header class="cocalculator-settings-header">
			<h1 id="settings-panel-title" ref="panelTitle" tabindex="-1">{{ t('cocalculator', 'Settings') }}</h1>
		</header>

		<NcNoteCard v-if="saveError" class="cocalculator-settings-error" type="error" :show-alert="true" :text="saveError" />

		<div class="cocalculator-settings-grid">
			<div class="cocalculator-settings-column">
				<section class="cocalculator-settings-section" aria-labelledby="settings-general-title">
					<h2 id="settings-general-title">{{ t('cocalculator', 'General') }}</h2>
					<div class="cocalculator-settings-fields">
						<NcFormGroup class="cocalculator-form-group">
							<template #label>
								<label class="cocalculator-form-label" for="settings-start-mode">{{ t('cocalculator', 'On startup') }}</label>
							</template>
							<NcSelect
								input-id="settings-start-mode"
								class="cocalculator-native-select"
								label-outside
								:input-label="t('cocalculator', 'On startup')"
								:model-value="selectedStartMode"
								:options="startModeChoices"
								label="label"
								:clearable="false"
								:searchable="false"
								@update:model-value="onSelectStartMode"
							/>
						</NcFormGroup>

						<NcFormGroup v-if="preferences.start === 'fixed'" class="cocalculator-form-group">
							<template #label>
								<label class="cocalculator-form-label" for="settings-fixed-sheet">{{ t('cocalculator', 'Start sheet') }}</label>
							</template>
							<NcSelect
								input-id="settings-fixed-sheet"
								class="cocalculator-native-select"
								label-outside
								:input-label="t('cocalculator', 'Start sheet')"
								:placeholder="t('cocalculator', 'Choose a sheet')"
								:model-value="selectedFixedSheet"
								:options="fixedSheetChoices"
								label="label"
								:clearable="true"
								:searchable="true"
								@update:model-value="onSelectFixedSheet"
							>
								<template #no-options>{{ t('cocalculator', 'No matching sheets') }}</template>
							</NcSelect>
						</NcFormGroup>

						<NcRadioGroup
							ref="themeRadioGroup"
							class="cocalculator-form-group cocalculator-radio-group"
							:label="t('cocalculator', 'Appearance')"
							:model-value="preferences.themeMode"
							@update:model-value="emitPreference('themeMode', $event)"
							@keydown="onRadioGroupKeydown"
						>
							<NcRadioGroupButton
								v-for="option in themeChoices"
								:key="option.value"
								:value="option.value"
								:label="option.label"
							/>
						</NcRadioGroup>

						<NcRadioGroup
							ref="folderViewRadioGroup"
							class="cocalculator-form-group cocalculator-radio-group"
							:label="t('cocalculator', 'Sheets in the sidebar')"
							:description="t('cocalculator', 'Automatic shows folders once you have created one.')"
							:model-value="preferences.folderView"
							@update:model-value="emitPreference('folderView', $event)"
							@keydown="onRadioGroupKeydown"
						>
							<NcRadioGroupButton
								v-for="option in folderViewChoices"
								:key="option.value"
								:value="option.value"
								:label="option.label"
							/>
						</NcRadioGroup>

						<NcRadioGroup
							ref="sheetSortRadioGroup"
							class="cocalculator-form-group cocalculator-radio-group"
							:label="t('cocalculator', 'Sort by')"
							:model-value="preferences.sheetSort"
							@update:model-value="emitPreference('sheetSort', $event)"
							@keydown="onRadioGroupKeydown"
						>
							<NcRadioGroupButton
								v-for="option in sheetSortChoices"
								:key="option.value"
								:value="option.value"
								:label="option.label"
							/>
						</NcRadioGroup>
					</div>
				</section>

				<section class="cocalculator-settings-section" aria-labelledby="settings-header-title">
					<h2 id="settings-header-title">{{ t('cocalculator', 'Show Nextcloud header') }}</h2>
					<div class="cocalculator-settings-switches">
						<NcFormBoxSwitch
							:model-value="preferences.showNextcloudHeaderDesktop"
							:label="t('cocalculator', 'Desktop')"
							@update:model-value="emitPreference('showNextcloudHeaderDesktop', $event)"
						/>
						<NcFormBoxSwitch
							:model-value="preferences.showNextcloudHeaderMobile"
							:label="t('cocalculator', 'Mobile')"
							@update:model-value="emitPreference('showNextcloudHeaderMobile', $event)"
						/>
					</div>
				</section>
			</div>

			<div class="cocalculator-settings-column">
				<section class="cocalculator-settings-section" aria-labelledby="settings-storage-title">
					<h2 id="settings-storage-title">{{ t('cocalculator', 'Storage location') }}</h2>
					<NcFormGroup class="cocalculator-form-group">
						<template #label>
							<label class="cocalculator-form-label" for="settings-storage-folder">{{ t('cocalculator', 'Storage folder') }}</label>
						</template>
						<NcFormBoxButton
							id="settings-storage-folder"
							ref="storageFolderButton"
							:label="storageFolderDisplay"
							:disabled="folderPickerOpen"
							@click="chooseStorageFolder"
						>
							<template #icon><FolderOpenOutlineIcon :size="24" /></template>
						</NcFormBoxButton>
					</NcFormGroup>
					<p v-if="folderPickerError" class="setting-help cocalculator-storage-error" role="alert">{{ folderPickerError }}</p>
				</section>

				<section class="cocalculator-settings-section" aria-labelledby="settings-editor-title">
					<h2 id="settings-editor-title">{{ t('cocalculator', 'Editor') }}</h2>
					<div class="cocalculator-settings-switches">
						<NcFormBoxSwitch
							:model-value="preferences.showLineNumbers"
							:label="t('cocalculator', 'Show row numbers')"
							:description="t('cocalculator', 'Show row numbers and the row menu to the left of the calculation area.')"
							@update:model-value="emitPreference('showLineNumbers', $event)"
						/>
					</div>
				</section>

				<section class="cocalculator-settings-section currency-settings" aria-labelledby="currency-settings-title">
					<h2 id="currency-settings-title">{{ t('cocalculator', 'Currency conversion') }}</h2>
					<div class="cocalculator-currency-card">
						<p class="cocalculator-settings-desc">{{ t('cocalculator', 'Source') }}: <a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Frankfurter</a> · {{ t('cocalculator', 'Daily exchange rates') }}</p>
						<p class="cocalculator-settings-meta">{{ t('cocalculator', 'Last successful update') }}: <strong>{{ currencyFetchedAt }}</strong></p>
						<div class="cocalculator-currency-actions">
							<NcButton variant="secondary" :disabled="currencyReloading" @click="emit('refresh-currency')">
								<template #icon><RefreshIcon :size="20" /></template>
								{{ currencyReloading ? t('cocalculator', 'Loading exchange rates…') : t('cocalculator', 'Reload exchange rates') }}
							</NcButton>
						</div>
						<p v-if="currencyReloadMessage" class="setting-help cocalculator-currency-status" role="status">{{ currencyReloadMessage }}</p>
					</div>
				</section>

				<section class="cocalculator-settings-section examples-settings" aria-labelledby="examples-settings-title">
					<h2 id="examples-settings-title">{{ t('cocalculator', 'Example sheets') }}</h2>
					<div class="cocalculator-examples-card">
						<p class="cocalculator-settings-desc">{{ t('cocalculator', 'Add the supplied example sheets to your storage folder. Existing sheets will not be overwritten.') }}</p>
						<div class="cocalculator-examples-actions">
							<NcButton variant="secondary" :disabled="examplesAdding" @click="emit('add-examples')">
								<template #icon><PlusIcon :size="20" /></template>
								{{ examplesAdding ? t('cocalculator', 'Adding example sheets…') : t('cocalculator', 'Add example sheets') }}
							</NcButton>
						</div>
						<p v-if="examplesAddMessage" class="setting-help cocalculator-examples-status" role="status">{{ examplesAddMessage }}</p>
					</div>
				</section>
			</div>
		</div>

		<TemplateManager
			class="cocalculator-settings-templates"
			:templates="templates"
			:loading="templatesLoading"
			:saving="templatesSaving"
			:loaded="templatesLoaded"
			:error="templatesError"
			:conflict="templatesConflict"
			:save-templates="saveTemplates"
			@reload="emit('reload-templates')"
		/>
	</div>
</template>
