<script setup>
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { computed, onMounted, ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import TagOutlineIcon from 'vue-material-design-icons/TagOutline.vue'
import { useDialogEscape } from './services/modal-escape.js'
import { assignSheetTag, getSheetTags, unassignSheetTag } from './services/api.js'

const props = defineProps({
	sheet: { type: Object, required: true },
	inlineTags: { type: Array, default: () => [] },
	returnFocus: { type: Function, required: true },
})
const emit = defineEmits(['updated', 'close'])

const loading = ref(true)
const error = ref('')
const query = ref('')
const writable = ref(false)
const canCreate = ref(false)
const availableTags = ref([])
const assignedTagIds = ref([])
const pending = ref([])
const saving = ref(false)
const choices = computed(() => [...availableTags.value, ...pending.value.filter(change => change.create).map(change => change.tag)])
const selectedIds = computed(() => {
	const ids = new Set(assignedTagIds.value)
	for (const { tag, checked } of pending.value) {
		if (checked) ids.add(tag.id)
		else ids.delete(tag.id)
	}
	return ids
})

useDialogEscape(() => emit('close'), { canClose: () => !saving.value })

const trimmedQuery = computed(() => query.value.trim())
const normalizedQuery = computed(() => trimmedQuery.value.toLocaleLowerCase(getCanonicalLocale()))

const exactExistingTag = computed(() =>
	normalizedQuery.value
		? choices.value.find(tag => tag.name.trim().toLocaleLowerCase(getCanonicalLocale()) === normalizedQuery.value) || null
		: null,
)

const canCreateFromQuery = computed(() =>
	Boolean(
		!loading.value
		&& writable.value
		&& canCreate.value
		&& trimmedQuery.value
		&& trimmedQuery.value.length <= 64
		&& !exactExistingTag.value,
	),
)

const filteredTags = computed(() => {
	const needle = normalizedQuery.value
	const items = needle
		? choices.value.filter(tag => tag.name.toLocaleLowerCase(getCanonicalLocale()).includes(needle))
		: choices.value
	const assigned = selectedIds.value
	return [...items].sort((left, right) => {
		const leftAssigned = assigned.has(left.id) ? 0 : 1
		const rightAssigned = assigned.has(right.id) ? 0 : 1
		if (leftAssigned !== rightAssigned) return leftAssigned - rightAssigned
		return left.name.localeCompare(right.name, getCanonicalLocale(), { numeric: true })
	})
})

function applyResponse(data) {
	if (!data) return
	writable.value = Boolean(data.writable)
	canCreate.value = Boolean(data.canCreate)
	availableTags.value = Array.isArray(data.availableTags) ? data.availableTags : []
	assignedTagIds.value = Array.isArray(data.assignedTagIds) ? data.assignedTagIds : []
	emit('updated', {
		fileId: String(data.fileId || props.sheet.fileId),
		fileTags: Array.isArray(data.fileTags) ? data.fileTags : [],
	})
}

async function load() {
	loading.value = true
	error.value = ''
	try {
		const data = await getSheetTags(props.sheet.fileId)
		applyResponse(data)
	} catch (err) {
		error.value = err?.response?.data?.error || t('cocalculator', 'The tags could not be loaded.')
	} finally {
		loading.value = false
	}
}

function toggleTag(tag, checked) {
	if (!writable.value || !tag.assignable || saving.value) return
	pending.value = pending.value.filter(change => change.tag.id !== tag.id)
	if (checked !== assignedTagIds.value.includes(tag.id)) pending.value.push({ tag, checked })
}

function createAndAssign() {
	if (!canCreateFromQuery.value || saving.value) return
	const name = trimmedQuery.value
	pending.value.push({ tag: { id: 'new:' + name, name, assignable: true }, checked: true, create: true })
	query.value = ''
}

async function save() {
	if (saving.value || !writable.value || !pending.value.length) return
	saving.value = true
	error.value = ''
	try {
		while (pending.value.length) {
			const { tag, checked, create } = pending.value[0]
			const data = checked
				? await assignSheetTag(props.sheet.fileId, create ? { name: tag.name } : { tagId: tag.id })
				: await unassignSheetTag(props.sheet.fileId, tag.id)
			pending.value.shift()
			applyResponse(data)
		}
		emit('close')
	} catch (err) {
		error.value = err?.response?.data?.error || t('cocalculator', 'The tag could not be changed.')
	} finally {
		saving.value = false
	}
}

function onSearchEnter(event) {
	event.preventDefault()
	if (event.isComposing || event.keyCode === 229) return
	if (canCreateFromQuery.value) {
		createAndAssign()
		return
	}
	if (filteredTags.value.length === 1 && writable.value && filteredTags.value[0].assignable) {
		const target = filteredTags.value[0]
		toggleTag(target, !selectedIds.value.has(target.id))
	}
}

onMounted(() => {
	void load()
})
</script>

<template>
	<NcDialog
		class="cocalculator-tags-modal"
		:open="true"
		:name="t('cocalculator', 'Tags for {sheet}', { sheet: sheet.title }, { escape: false })"
		size="normal"
		dialog-classes="cocalculator-tags-dialog"
		:close-on-click-outside="!saving"
		:no-close="saving"
		:set-return-focus="returnFocus"
		@update:open="open => { if (!open && !saving) emit('close') }"
	>
		<div class="cocalculator-tags-body">
			<NcNoteCard v-if="!loading && !writable" type="info">
				{{ t('cocalculator', 'You can view file tags on this read-only sheet.') }}
			</NcNoteCard>

			<NcNoteCard v-if="error" type="error" :show-alert="true">
				<p>{{ error }}</p>
			</NcNoteCard>

			<div class="cocalculator-tags-search">
				<NcTextField
					v-model="query"
					:label="t('cocalculator', 'Find or create a tag')"
					:maxlength="64"
					:autofocus="true"
					:disabled="loading || saving"
					trailing-button-icon="close"
					@trailing-button-click="query = ''"
					@keydown.enter="onSearchEnter"
				/>
			</div>

			<div v-if="canCreateFromQuery" class="cocalculator-tags-create">
				<NcButton variant="secondary" :disabled="saving" @click="createAndAssign">
					<template #icon><PlusIcon :size="20" /></template>
					{{ t('cocalculator', 'Create and assign “{tag}”', { tag: trimmedQuery }, { escape: false }) }}
				</NcButton>
			</div>

			<p v-if="loading" class="cocalculator-tags-status" role="status">
				<NcLoadingIcon :size="18" />
				<span>{{ t('cocalculator', 'Loading tags…') }}</span>
			</p>

			<ul v-else-if="filteredTags.length" class="cocalculator-tags-list">
				<li v-for="tag in filteredTags" :key="tag.id" class="cocalculator-tag-row">
					<NcCheckboxRadioSwitch
						type="checkbox"
						:model-value="selectedIds.has(tag.id)"
						:disabled="!writable || !tag.assignable || saving"
						:loading="saving && pending[0]?.tag.id === tag.id"
						@update:model-value="checked => toggleTag(tag, Boolean(checked))"
					>
						<span class="cocalculator-tag-label">
							<span v-if="tag.color" class="cocalculator-tag-dot" :style="{ backgroundColor: tag.color }" aria-hidden="true" />
							<TagOutlineIcon v-else class="cocalculator-tag-outline" :size="16" aria-hidden="true" />
							<span>{{ tag.name }}</span>
							<span v-if="!tag.assignable" class="cocalculator-tag-hint">{{ t('cocalculator', '(Restricted)') }}</span>
						</span>
					</NcCheckboxRadioSwitch>
				</li>
			</ul>

			<p v-else class="cocalculator-tags-empty">
				{{ normalizedQuery ? t('cocalculator', 'No matching file tags.') : t('cocalculator', 'No Nextcloud file tags yet.') }}
			</p>

			<div v-if="inlineTags.length" class="cocalculator-tags-inline-section">
				<p class="cocalculator-tags-inline-title">{{ t('cocalculator', 'Inline #tags in this sheet (stored in the sheet text)') }}</p>
				<div class="cocalculator-inline-tag-chips">
					<span v-for="tag in inlineTags" :key="tag" class="cocalculator-inline-tag-chip">#{{ tag }}</span>
				</div>
			</div>
		</div>

		<template #actions>
			<NcButton variant="tertiary" :disabled="saving" @click="emit('close')">{{ t('cocalculator', 'Cancel') }}</NcButton>
			<NcButton v-if="writable" variant="primary" :disabled="!pending.length || saving" @click="save">{{ t('cocalculator', 'Save') }}</NcButton>
		</template>
	</NcDialog>
</template>
