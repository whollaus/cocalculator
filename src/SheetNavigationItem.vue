<script setup>
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { computed, nextTick, ref, useId, watch } from 'vue'
import NcAppNavigationItem from '@nextcloud/vue/components/NcAppNavigationItem'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActionSeparator from '@nextcloud/vue/components/NcActionSeparator'
import LockOutlineIcon from 'vue-material-design-icons/LockOutline.vue'
import LockOpenOutlineIcon from 'vue-material-design-icons/LockOpenOutline.vue'
import ShieldLockOutlineIcon from 'vue-material-design-icons/ShieldLockOutline.vue'
import VariableIcon from 'vue-material-design-icons/Variable.vue'
import TuneVariantIcon from 'vue-material-design-icons/TuneVariant.vue'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import ShareVariantOutlineIcon from 'vue-material-design-icons/ShareVariantOutline.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import ArrowLeftIcon from 'vue-material-design-icons/ArrowLeft.vue'
import PencilOutlineIcon from 'vue-material-design-icons/PencilOutline.vue'
import PaletteOutlineIcon from 'vue-material-design-icons/PaletteOutline.vue'
import FolderMoveOutlineIcon from 'vue-material-design-icons/FolderMoveOutline.vue'
import StarIcon from 'vue-material-design-icons/Star.vue'
import StarOutlineIcon from 'vue-material-design-icons/StarOutline.vue'
import TagMultipleOutlineIcon from 'vue-material-design-icons/TagMultipleOutline.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import InformationOutlineIcon from 'vue-material-design-icons/InformationOutline.vue'
import FolderEyeOutlineIcon from 'vue-material-design-icons/FolderEyeOutline.vue'
import AlarmIcon from 'vue-material-design-icons/Alarm.vue'
import AlarmOffIcon from 'vue-material-design-icons/AlarmOff.vue'
import DownloadIcon from 'vue-material-design-icons/Download.vue'
import { observeNavigationEntry } from './services/navigation-visibility.js'
import SheetIcon from './SheetIcon.vue'
import NoteTrigger from './NoteTrigger.vue'
import { surfaceColorClass } from './services/surface-colors.js'
import { APP_FOLDER, folderLabel, parentPath } from './services/folders.js'
import { MENU_SURFACE_COLORS } from './services/palette-labels.js'
import { getFileReminder } from './services/api.js'
import { formatReminderDateTime } from './services/reminders.js'
import { localizedReminderPresets } from './services/reminder-labels.js'

const props = defineProps({
	sheet: { type: Object, required: true },
	overviewRow: Object,
	appFolder: { type: String, default: APP_FOLDER },
	getPresentation: { type: Function, required: true },
	active: Boolean,
	pinned: Boolean,
	showPath: Boolean,
	depth: { type: Number, default: 0 },
	hasFolders: Boolean,
	folderBusy: Boolean,
	encryptionBusy: Boolean,
	pinningFileId: [String, Number],
	reminderIndex: Object,
	fillMode: Boolean,
	readonly: Boolean,
	conflict: Boolean,
	protectionChanged: Boolean,
	templateReadonly: Boolean,
})

const sheetFolder = computed(() => folderLabel(parentPath(props.sheet.path), props.appFolder))
const emit = defineEmits([
	'open',
	'open-note',
	'variable-overview',
	'details',
	'open-in-files',
	'download',
	'reminder-preset',
	'reminder-custom',
	'reminder-clear',
	'delete',
	'share',
	'duplicate',
	'rename',
	'icon',
	'color',
	'move',
	'pin',
	'tags',
	'lock',
	'encrypt',
	'password',
	'decrypt',
])

const presentation = computed(() => props.getPresentation(props.sheet))
const noteTooltipId = useId()
const entry = ref(null)
const nearViewport = ref(false)
const focused = ref(false)
const menuOpen = ref(false)
// Keep the sheet name and link in the navigation order at every scroll
// position. Only rows near the viewport need Nextcloud's full action tree.
const renderControls = computed(() => nearViewport.value || focused.value || menuOpen.value || props.active)
const reminderDueDate = computed(() => props.reminderIndex?.dates.get(props.sheet.fileId))
watch([() => props.reminderIndex, renderControls, () => parentPath(props.sheet.path)], ([index, visible, folder]) => {
	if (visible) index?.requestFolder(folder)
}, { immediate: true })
watch(entry, (node, _, onCleanup) => {
	if (node) onCleanup(observeNavigationEntry(node.$el || node, visible => { nearViewport.value = visible }))
}, { flush: 'post' })
function focusEntry(event) {
	// Pointer activation must finish on the clicked link. Keyboard focus can
	// move straight onto the corresponding native link and its action menu.
	if (!event.target.matches(':focus-visible')) return
	focused.value = true
	nextTick(() => entry.value?.$el?.querySelector('.app-navigation-entry-link')?.focus({ preventScroll: true }))
}

const menuView = ref('main')
const currentReminderPresets = ref([])
const existingReminderDueDate = ref('')
let reminderLookupToken = 0

function onMenuToggle(open) {
	menuOpen.value = open
	if (!open) {
		reminderLookupToken++
		menuView.value = 'main'
		existingReminderDueDate.value = ''
	}
}

function openSettingsSubmenu() {
	menuView.value = 'settings'
}

async function openReminderSubmenu() {
	const token = ++reminderLookupToken
	currentReminderPresets.value = localizedReminderPresets()
	existingReminderDueDate.value = ''
	menuView.value = 'reminder'
	if (!props.sheet?.fileId) return
	try {
		const dueDate = await getFileReminder(props.sheet.fileId)
		if (token === reminderLookupToken && menuView.value === 'reminder' && dueDate) {
			existingReminderDueDate.value = dueDate
		}
	} catch {
	}
}

const reminderLabel = computed(() => t('cocalculator', 'Reminder: {date}', { date: formatReminderDateTime(reminderDueDate.value, getCanonicalLocale()) }))
const isPinned = computed(() => Boolean(props.pinned))
const isLocked = computed(() => props.active ? props.fillMode : false)
const isEncrypted = computed(() => Boolean(presentation.value.encrypted))
const isTemplateReadonly = computed(() => props.active ? props.templateReadonly : props.sheet.writable === false)
const isReadonly = computed(() => props.active ? props.readonly : props.sheet.writable === false)
const isConflict = computed(() => props.active && props.conflict)
const isProtectionChanged = computed(() => props.active && props.protectionChanged)
const isMoveDisabled = computed(() => !props.hasFolders || props.folderBusy || props.encryptionBusy || isConflict.value || (props.sheet.movable === false))
const isPinDisabled = computed(() => !props.sheet.fileId || Boolean(props.pinningFileId))
const isFileBackedDisabled = computed(() => !props.sheet.fileId && !props.active)
const isDownloadDisabled = computed(() => (!props.sheet.fileId && !props.active) || props.encryptionBusy)
const isDeleteDisabled = computed(() => props.sheet.deletable === false || (props.active && isReadonly.value))
</script>
<template>
	<li v-if="!overviewRow && !renderControls" ref="entry" class="sheet-navigation-item navigation-sheet-preview" :style="{ '--folder-depth': depth }">
		<a href="#" :title="showPath ? `${sheet.title} · ${sheetFolder}` : sheet.title"
			:aria-description="[pinned ? t('cocalculator', 'Favorite') : '', showPath ? sheetFolder : ''].filter(Boolean).join(' · ') || null"
			@focus="focusEntry" @click.prevent="$emit('open', sheet, { fromNavigation: true })"><span class="app-navigation-entry__name">{{ sheet.title }}</span></a>
	</li>
	<component
		:is="overviewRow || NcAppNavigationItem" v-else ref="entry"
		:class="surfaceColorClass(presentation.color)"
		@focusin="focused = true"
		@focusout="focused = $event.currentTarget.contains($event.relatedTarget)"
		v-bind="overviewRow ? { sheet, folder: sheetFolder, renderControls, pinned } : {
			class: 'sheet-navigation-item',
			style: { '--folder-depth': depth },
			name: sheet.title,
			active,
			forceMenu: true,
			title: showPath ? sheet.title + ' · ' + sheetFolder : sheet.title,
			'aria-description': [pinned ? t('cocalculator', 'Favorite') : '', showPath ? sheetFolder : ''].filter(Boolean).join(' · ') || null,
		}"
		@click.prevent="$emit('open', sheet, { fromNavigation: !overviewRow })"
		@update:menu-open="onMenuToggle">
		<template #icon>
			<span class="sheet-navigation-icon" aria-hidden="true">
				<LockOutlineIcon v-if="presentation.encrypted && !overviewRow" :size="20" />
				<SheetIcon v-else :icon="presentation.encrypted ? 'page' : presentation.icon" :size="20" />
				<StarIcon v-if="isPinned" class="favorite-indicator" :size="14" />
			</span>
		</template>
		<template #counter>
			<span class="sheet-navigation-indicators">
				<span v-if="reminderDueDate" role="img" :aria-label="reminderLabel" :title="reminderLabel"><AlarmIcon :size="16" aria-hidden="true" /></span>
				<span v-if="sheet.shared" class="shared-indicator" :title="t('cocalculator', 'Shared sheet')">{{ t('cocalculator', 'shared') }}</span>
				<NoteTrigger
					v-if="presentation.note"
					class="navigation-note-trigger"
					:text="presentation.note"
					:label="t('cocalculator', 'View area note for {title}', { title: sheet.title }, { escape: false })"
					:tooltip-id="noteTooltipId"
					@open="$emit('open-note', sheet, $event)" />
			</span>
		</template>
		<template #actions>
			<template v-if="menuView === 'main'">
				<NcActionButton
					key="nav-sheet-settings-toggle"
					class="sheet-settings-submenu-toggle"
					:close-after-click="false"
					:is-menu="true"
					@click="openSettingsSubmenu">
					<template #icon><TuneVariantIcon :size="20" /></template>{{ t('cocalculator', 'Sheet settings') }}</NcActionButton>
				<NcActionButton key="nav-variable-overview" :close-after-click="true" :disabled="encryptionBusy || isProtectionChanged" @click="$emit('variable-overview', sheet)">
					<template #icon><VariableIcon :size="20" /></template>{{ t('cocalculator', 'Variables & results') }}</NcActionButton>
				<NcActionSeparator key="nav-sheet-settings-section-separator" />
				<NcActionButton
					key="nav-sheet-pin"
					:close-after-click="true"
					:disabled="isPinDisabled"
					@click="$emit('pin', sheet)">
					<template #icon>
						<StarIcon v-if="isPinned" :size="20" />
						<StarOutlineIcon v-else :size="20" />
					</template>
					{{ isPinned ? t('cocalculator', 'Remove from favorites') : t('cocalculator', 'Pin to favorites') }}
				</NcActionButton>
				<NcActionButton
					key="nav-sheet-details"
					:close-after-click="true"
					:disabled="isFileBackedDisabled"
					@click="$emit('details', sheet)">
					<template #icon><InformationOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Details') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-share"
					:close-after-click="true"
					:disabled="isFileBackedDisabled"
					@click="$emit('share', sheet)">
					<template #icon><ShareVariantOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Share') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-tags"
					:close-after-click="true"
					:disabled="!sheet?.fileId"
					@click="$emit('tags', sheet)">
					<template #icon><TagMultipleOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Manage tags') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-rename"
					:close-after-click="true"
					:disabled="isTemplateReadonly"
					@click="$emit('rename', sheet)">
					<template #icon><PencilOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Rename') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-move"
					:close-after-click="true"
					:disabled="isMoveDisabled"
					@click="$emit('move', sheet)">
					<template #icon><FolderMoveOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Move') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-duplicate"
					:close-after-click="true"
					:disabled="encryptionBusy"
					@click="$emit('duplicate', sheet)">
					<template #icon><ContentCopyIcon :size="20" /></template>{{ t('cocalculator', 'Duplicate') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-open-in-files"
					:close-after-click="true"
					:disabled="isFileBackedDisabled"
					@click="$emit('open-in-files', sheet)">
					<template #icon><FolderEyeOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Show in Files') }}</NcActionButton>
				<NcActionButton
					v-if="reminderIndex"
					key="nav-sheet-reminder-toggle"
					:close-after-click="false"
					:is-menu="true"
					:disabled="!sheet?.fileId"
					@click="openReminderSubmenu">
					<template #icon><AlarmIcon :size="20" /></template>{{ reminderDueDate ? t('cocalculator', 'Edit reminder') : t('cocalculator', 'Create reminder') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-download"
					:close-after-click="true"
					:disabled="isDownloadDisabled"
					@click="$emit('download', sheet)">
					<template #icon><DownloadIcon :size="20" /></template>{{ t('cocalculator', 'Download') }}</NcActionButton>
				<NcActionSeparator key="nav-sheet-delete-separator" />
				<NcActionButton
					key="nav-sheet-delete"
					:close-after-click="true"
					:disabled="isDeleteDisabled"
					@click="$emit('delete', sheet)">
					<template #icon><DeleteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Delete sheet') }}</NcActionButton>
			</template>
			<template v-else-if="menuView === 'color'">
				<NcActionButton
					key="nav-sheet-color-back"
					class="sheet-settings-submenu-back"
					:close-after-click="false"
					:aria-label="t('cocalculator', 'Back to sheet settings')"
					@click="menuView = 'settings'">
					<template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Sheet color') }}</NcActionButton>
				<NcActionSeparator key="nav-sheet-color-separator" />
				<NcActionButton
					v-for="choice in MENU_SURFACE_COLORS"
					:key="`nav-sheet-color-${choice.id}`"
					:close-after-click="true"
					:disabled="isTemplateReadonly"
					@click="$emit('color', sheet, choice.id)">
					<template #icon>
						<span class="line-color-swatch surface-color-swatch" :class="`surface-color-${choice.id}`">
							<CheckIcon v-if="presentation.color === choice.id" :size="16" />
						</span>
					</template>
					{{ choice.label }}
				</NcActionButton>
				<NcActionSeparator key="nav-sheet-color-reset-separator" />
				<NcActionButton
					key="nav-sheet-color-none"
					:close-after-click="true"
					:disabled="isTemplateReadonly"
					@click="$emit('color', sheet, null)">
					<template #icon>
						<CheckIcon v-if="presentation.color == null" :size="18" />
						<span v-else class="action-button__icon-placeholder" aria-hidden="true" />
					</template>{{ t('cocalculator', 'No color') }}</NcActionButton>
			</template>
			<template v-else-if="menuView === 'reminder'">
				<NcActionButton
					key="nav-sheet-reminder-back"
					class="sheet-settings-submenu-back"
					:close-after-click="false"
					:aria-label="t('cocalculator', 'Back to main menu')"
					@click="menuView = 'main'">
					<template #icon><ArrowLeftIcon :size="20" /></template>{{ reminderDueDate ? t('cocalculator', 'Edit reminder') : t('cocalculator', 'Create reminder') }}</NcActionButton>
				<NcActionSeparator key="nav-sheet-reminder-separator" />
				<NcActionButton
					v-for="preset in currentReminderPresets"
					:key="`nav-sheet-reminder-${preset.id}`"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					:title="`${preset.label} – ${preset.fullTime}`"
					@click="$emit('reminder-preset', sheet, preset)">
					<template #icon><AlarmIcon :size="20" /></template>
					{{ preset.label }} – {{ preset.shortTime }}
				</NcActionButton>
				<NcActionButton
					key="nav-sheet-reminder-custom"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					@click="$emit('reminder-custom', sheet)">
					<template #icon><AlarmIcon :size="20" /></template>{{ t('cocalculator', 'Custom date and time') }}</NcActionButton>
				<template v-if="existingReminderDueDate">
					<NcActionSeparator key="nav-sheet-reminder-clear-separator" />
					<NcActionButton
						key="nav-sheet-reminder-clear"
						class="sheet-settings-submenu-item"
						:close-after-click="true"
						:title="t('cocalculator', 'Remove reminder – {date}', { date: formatReminderDateTime(existingReminderDueDate, getCanonicalLocale()) })"
						@click="$emit('reminder-clear', sheet)">
						<template #icon><AlarmOffIcon :size="20" /></template>{{ t('cocalculator', 'Remove reminder') }}</NcActionButton>
				</template>
			</template>
			<template v-else-if="menuView === 'settings'">
				<NcActionButton
					key="nav-sheet-settings-back"
					class="sheet-settings-submenu-back"
					:close-after-click="false"
					:aria-label="t('cocalculator', 'Back to main menu')"
					@click="menuView = 'main'">
					<template #icon><ArrowLeftIcon :size="20" /></template>{{ t('cocalculator', 'Sheet settings') }}</NcActionButton>
				<NcActionSeparator key="nav-sheet-settings-separator" />
				<NcActionButton
					key="nav-sheet-icon"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					:disabled="isTemplateReadonly"
					@click="$emit('icon', sheet)">
					<template #icon><SheetIcon :icon="presentation.icon" :size="20" /></template>{{ t('cocalculator', 'Change sheet icon') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-color-toggle"
					class="sheet-settings-submenu-item"
					:close-after-click="false"
					:is-menu="true"
					:disabled="isTemplateReadonly"
					@click="menuView = 'color'">
					<template #icon><PaletteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Change sheet color') }}</NcActionButton>
				<NcActionButton
					key="nav-sheet-lock"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					:disabled="isReadonly"
					@click="$emit('lock', sheet)">
					<template #icon>
						<LockOpenOutlineIcon v-if="isLocked" :size="20" />
						<LockOutlineIcon v-else :size="20" />
					</template>
					{{ isLocked ? t('cocalculator', 'Unlock sheet') : t('cocalculator', 'Lock sheet') }}
				</NcActionButton>
				<NcActionButton
					v-if="!isEncrypted"
					key="nav-sheet-encrypt"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					:disabled="isReadonly || isConflict || isProtectionChanged"
					@click="$emit('encrypt', sheet)">
					<template #icon><ShieldLockOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Encrypt sheet') }}</NcActionButton>
				<NcActionButton
					v-if="isEncrypted"
					key="nav-sheet-password"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					:disabled="isReadonly || isConflict"
					@click="$emit('password', sheet)">
					<template #icon><ShieldLockOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Change password') }}</NcActionButton>
				<NcActionButton
					v-if="isEncrypted"
					key="nav-sheet-decrypt"
					class="sheet-settings-submenu-item"
					:close-after-click="true"
					:disabled="isReadonly || isConflict || !sheet.fileId"
					@click="$emit('decrypt', sheet)">
					<template #icon><LockOpenOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Remove encryption') }}</NcActionButton>
			</template>
		</template>
		<template v-if="showPath" #extra>
			<span class="sheet-path">{{ sheetFolder }}</span>
		</template>
	</component>
</template>
