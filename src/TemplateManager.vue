<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, ref, shallowRef } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import NcInputField from '@nextcloud/vue/components/NcInputField'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcTextArea from '@nextcloud/vue/components/NcTextArea'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import FileDocumentOutlineIcon from 'vue-material-design-icons/FileDocumentOutline.vue'
import PencilIcon from 'vue-material-design-icons/Pencil.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import { templateForDisplay, templateDraftForStorage } from './services/template-labels.js'
import { useDialogEscape } from './services/modal-escape.js'
import {
	MAX_TEMPLATES,
	MAX_TEMPLATE_DESCRIPTION,
	MAX_TEMPLATE_SOURCE,
	planTemplateDelete,
	planTemplateSave,
} from './services/calculation-templates.js'

const props = defineProps({
	templates: { type: Array, required: true },
	loading: { type: Boolean, default: false },
	saving: { type: Boolean, default: false },
	loaded: { type: Boolean, default: false },
	error: { type: String, default: '' },
	conflict: { type: Boolean, default: false },
	saveTemplates: { type: Function, required: true },
})

const emit = defineEmits(['reload'])

const displayedTemplates = computed(() => props.templates.map(templateForDisplay))
const editor = ref(null)
const confirmDelete = ref(false)
const titleError = ref('')
const sourceError = ref('')
const modalError = ref('')
const titleInput = ref(null)
const sourceInput = ref(null)
const returnFocus = shallowRef(undefined)
const deleteReturnFocus = shallowRef(undefined)

const editorBusy = computed(() => props.saving || confirmDelete.value)
const hasChanges = computed(() => {
	if (!editor.value) return false
	const current = JSON.stringify([editor.value.title, editor.value.description, editor.value.source])
	return current !== editor.value.baseline
})

function nextUniqueTitle() {
	let suffix = 1
	const base = t('cocalculator', 'My template')
	let title = base
	while (props.templates.some(template => template.title.toLocaleLowerCase('de') === title.toLocaleLowerCase('de'))) {
		title = `${base} ${++suffix}`
	}
	return title
}

function resetModalErrors() {
	titleError.value = ''
	sourceError.value = ''
	modalError.value = ''
}

function focusEditorField(selectTitle = false) {
	void nextTick(() => {
		titleInput.value?.focus?.({ preventScroll: true })
		if (selectTitle) titleInput.value?.select?.()
	})
}

function openCreate(event) {
	if (props.loading || props.saving || !props.loaded || props.conflict || props.templates.length >= MAX_TEMPLATES) return
	returnFocus.value = event?.currentTarget instanceof HTMLElement ? event.currentTarget : undefined
	confirmDelete.value = false
	resetModalErrors()
	const title = nextUniqueTitle()
	editor.value = {
		isNew: true,
		id: '',
		originalTitle: title,
		title,
		description: '',
		source: '',
		baseline: JSON.stringify([title, '', '']),
	}
	focusEditorField(true)
}

function openEdit(template, event) {
	if (!template || props.loading || props.saving) return
	const original = props.templates.find(item => item.id === template.id)
	if (!original) return
	const rowButton = event?.currentTarget?.closest?.('tr')?.querySelector?.('button')
	const target = event?.currentTarget instanceof HTMLButtonElement ? event.currentTarget : rowButton
	returnFocus.value = target instanceof HTMLElement ? target : undefined
	confirmDelete.value = false
	resetModalErrors()
	const title = template.title || ''
	const description = template.description || ''
	const source = template.source || ''
	editor.value = {
		isNew: false,
		original,
		id: template.id,
		originalTitle: title,
		title,
		description,
		source,
		baseline: JSON.stringify([title, description, source]),
	}
	focusEditorField(false)
}

function closeEditor() {
	if (props.saving) return
	confirmDelete.value = false
	editor.value = null
	resetModalErrors()
}

function onTitleInput(value) {
	if (!editor.value) return
	editor.value.title = String(value ?? '')
	titleError.value = ''
	modalError.value = ''
}

function onSourceInput(value) {
	if (!editor.value) return
	editor.value.source = String(value ?? '')
	sourceError.value = ''
	modalError.value = ''
}

async function submitEditor() {
	if (!editor.value || props.saving || props.conflict) return
	if (!editor.value.isNew && !hasChanges.value) {
		closeEditor()
		return
	}
	const draft = templateDraftForStorage(editor.value.original, editor.value)
	const planned = planTemplateSave(props.templates, draft, { isNew: editor.value.isNew })
	if (!planned.ok) {
		titleError.value = planned.titleError
		sourceError.value = planned.sourceError
		modalError.value = planned.error
		if (planned.titleError) {
			void nextTick(() => titleInput.value?.focus?.({ preventScroll: true }))
		} else if (planned.sourceError) {
			void nextTick(() => sourceInput.value?.focus?.({ preventScroll: true }))
		}
		return
	}
	resetModalErrors()
	const wasNew = editor.value.isNew
	const result = await props.saveTemplates(planned.nextTemplates, {
		successMessage: wasNew ? t('cocalculator', 'Template created.') : t('cocalculator', 'Template saved.'),
	})
	if (result?.ok) {
		closeEditor()
	} else {
		modalError.value = result?.error || props.error || t('cocalculator', 'Could not save the template.')
	}
}

function openDeleteConfirm(event) {
	if (!editor.value || editor.value.isNew || props.saving || props.conflict) return
	deleteReturnFocus.value = event?.currentTarget instanceof HTMLElement ? event.currentTarget : undefined
	confirmDelete.value = true
}

async function confirmDeleteTemplate() {
	if (!editor.value || editor.value.isNew || props.saving) return
	const planned = planTemplateDelete(props.templates, editor.value.id)
	if (!planned.ok) {
		confirmDelete.value = false
		modalError.value = planned.error
		return
	}
	modalError.value = ''
	const result = await props.saveTemplates(planned.nextTemplates, {
		successMessage: t('cocalculator', 'Template deleted.'),
	})
	if (result?.ok) {
		confirmDelete.value = false
		closeEditor()
	} else {
		confirmDelete.value = false
		modalError.value = result?.error || props.error || t('cocalculator', 'Could not delete the template.')
	}
}

function reloadAfterConflict() {
	closeEditor()
	emit('reload')
}

useDialogEscape(
	() => {
		if (confirmDelete.value) {
			if (!props.saving) confirmDelete.value = false
		} else if (editor.value && !props.saving) {
			closeEditor()
		}
	},
	{ isOpen: () => Boolean(confirmDelete.value || editor.value) },
)
</script>

<template>
	<section class="cocalculator-settings-section cocalculator-templates-section" aria-labelledby="settings-templates-title" :aria-busy="loading || saving">
		<header class="cocalculator-templates-header">
			<div class="cocalculator-templates-heading">
				<h2 id="settings-templates-title">{{ t('cocalculator', 'Templates') }}</h2>
				<p class="cocalculator-templates-hint">{{ t('cocalculator', 'To insert a template in an area, type') }} <kbd>/</kbd>. {{ t('cocalculator', 'You can edit or delete the examples.') }}</p>
			</div>
			<NcButton
				variant="secondary"
				:disabled="loading || saving || !loaded || conflict || templates.length >= MAX_TEMPLATES"
				@click="openCreate($event)"
			>
				<template #icon><PlusIcon :size="20" /></template>
				{{ t('cocalculator', 'Add') }}
			</NcButton>
		</header>

		<p v-if="loading && !loaded" class="cocalculator-templates-loading" role="status">
			<NcLoadingIcon :size="20" />
			<span>{{ t('cocalculator', 'Loading templates…') }}</span>
		</p>

		<NcNoteCard v-if="error && !editor" class="cocalculator-templates-error" type="error" :show-alert="true">
			<p>{{ error }}</p>
			<NcButton :disabled="loading || saving" @click="emit('reload')">{{ t('cocalculator', 'Reload') }}</NcButton>
		</NcNoteCard>

		<div v-if="loaded" class="cocalculator-templates-table-wrap">
			<table class="cocalculator-data-table cocalculator-templates-table" aria-labelledby="settings-templates-title">
				<thead>
					<tr>
						<th scope="col" class="cocalculator-templates-title-col">{{ t('cocalculator', 'Template') }}</th>
						<th scope="col" class="cocalculator-templates-desc-col">{{ t('cocalculator', 'Description') }}</th>
						<th scope="col" class="cocalculator-templates-action-col"><span class="sr-only">{{ t('cocalculator', 'Edit') }}</span></th>
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="template in displayedTemplates"
						:key="template.id"
						class="cocalculator-template-row"
						@click="openEdit(template, $event)"
					>
						<th scope="row">
							<div class="cocalculator-template-name">
								<FileDocumentOutlineIcon :size="16" class="cocalculator-template-icon" aria-hidden="true" />
								<div class="cocalculator-template-text">
									<span class="cocalculator-template-title">{{ template.title }}</span>
									<span v-if="template.description" class="cocalculator-template-description-mobile">{{ template.description }}</span>
								</div>
							</div>
						</th>
						<td class="cocalculator-templates-desc-col">
							<span class="cocalculator-template-description">{{ template.description || '—' }}</span>
						</td>
						<td class="cocalculator-templates-action-col">
							<NcButton
								variant="tertiary"
								:aria-label="t('cocalculator', 'Edit template {title}', { title: template.title })"
								:title="t('cocalculator', 'Edit')"
								:disabled="saving || loading"
								@click.stop="openEdit(template, $event)"
							>
								<template #icon><PencilIcon :size="20" /></template>
							</NcButton>
						</td>
					</tr>
					<tr v-if="!templates.length">
						<td colspan="3" class="cocalculator-templates-empty">
							{{ t('cocalculator', 'Use “Add” to create your first template.') }}
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<NcDialog
			v-if="editor"
			:open="true"
			:name="editor.isNew ? t('cocalculator', 'New template') : t('cocalculator', 'Edit template')"
			size="large"
			class="cocalculator-template-modal"
			dialog-classes="cocalculator-template-dialog"
			:is-form="true"
			:close-on-click-outside="!editorBusy"
			:no-close="editorBusy"
			:set-return-focus="returnFocus"
			@submit="submitEditor"
			@update:open="open => { if (!open && !editorBusy) closeEditor() }"
		>
			<NcNoteCard v-if="modalError" class="cocalculator-template-modal-error" type="error" :show-alert="true">
				<p>{{ modalError }}</p>
				<NcButton v-if="conflict" :disabled="saving || loading" @click="reloadAfterConflict">{{ t('cocalculator', 'Reload') }}</NcButton>
			</NcNoteCard>

			<div class="cocalculator-template-modal-fields" data-grid-area="template-form">
				<NcFormGroup class="cocalculator-form-group" data-grid-probe="template-title">
					<template #label>
						<label class="cocalculator-form-label" for="template-editor-title">{{ t('cocalculator', 'Title in the slash menu') }}</label>
					</template>
					<NcInputField
						id="template-editor-title"
						ref="titleInput"
						class="cocalculator-native-field"
						:model-value="editor.title"
						label-outside
						:label="t('cocalculator', 'Title in the slash menu')"
						maxlength="120"
						required
						:disabled="saving"
						:aria-invalid="titleError ? 'true' : undefined"
						:error="Boolean(titleError)"
						:helper-text="titleError"
						@update:model-value="onTitleInput"
					/>
				</NcFormGroup>

				<NcFormGroup class="cocalculator-form-group">
					<template #label>
						<label class="cocalculator-form-label" for="template-editor-description">{{ t('cocalculator', 'Description or example') }}</label>
					</template>
					<NcTextArea
						id="template-editor-description"
						class="cocalculator-native-field"
						:model-value="editor.description"
						label-outside
						:label="t('cocalculator', 'Description or example')"
						:maxlength="MAX_TEMPLATE_DESCRIPTION"
						rows="2"
						resize="vertical"
						:disabled="saving"
						@update:model-value="editor.description = $event"
					/>
				</NcFormGroup>

				<NcFormGroup class="cocalculator-form-group">
					<template #label>
						<label class="cocalculator-form-label" for="template-editor-source">{{ t('cocalculator', 'Template') }}</label>
					</template>
					<NcTextArea
						id="template-editor-source"
						ref="sourceInput"
						class="cocalculator-native-field"
						input-class="template-source"
						:model-value="editor.source"
						label-outside
						:label="t('cocalculator', 'Template')"
						:maxlength="MAX_TEMPLATE_SOURCE"
						rows="10"
						resize="vertical"
						spellcheck="false"
						:disabled="saving"
						:aria-invalid="sourceError ? 'true' : undefined"
						:error="Boolean(sourceError)"
						:helper-text="sourceError"
						aria-describedby="template-editor-syntax"
						@update:model-value="onSourceInput"
					/>
					<p id="template-editor-syntax" class="setting-help">
						{{ t('cocalculator', 'Use text, Markdown and calculations as in a sheet.') }} <code>form()</code> {{ t('cocalculator', 'creates an unlabeled number field.') }} <code>form("Menge")</code> {{ t('cocalculator', 'labels the field.') }} <code>form("", 3)</code> {{ t('cocalculator', 'sets an initial value.') }} <code>//</code> {{ t('cocalculator', 'adds a comment after a calculation.') }}
					</p>
				</NcFormGroup>
			</div>

			<template #actions>
				<NcButton
					v-if="!editor.isNew"
					class="cocalculator-dialog-destructive"
					variant="error"
					:disabled="saving || conflict"
					@click="openDeleteConfirm($event)"
				>
					<template #icon><DeleteOutlineIcon :size="20" /></template>{{ t('cocalculator', 'Delete') }}</NcButton>
				<NcButton variant="tertiary" :disabled="saving" @click="closeEditor">{{ t('cocalculator', 'Cancel') }}</NcButton>
				<NcButton
					type="submit"
					variant="primary"
					:disabled="saving || conflict || (!editor.isNew && !hasChanges)"
				>
					<template v-if="saving">{{ t('cocalculator', 'Saving…') }}</template>
					<template v-else>{{ editor.isNew ? t('cocalculator', 'Add') : t('cocalculator', 'Save') }}</template>
				</NcButton>
			</template>
		</NcDialog>

		<NcDialog
			v-if="confirmDelete && editor && !editor.isNew"
			:open="true"
			:name="t('cocalculator', 'Delete template?')"
			size="small"
			class="cocalculator-template-delete-modal"
			dialog-classes="cocalculator-template-delete-dialog"
			:close-on-click-outside="!saving"
			:no-close="saving"
			:set-return-focus="deleteReturnFocus"
			@update:open="open => { if (!open && !saving) confirmDelete = false }"
		>
			<p class="cocalculator-template-delete-message">
				{{ t('cocalculator', 'The template “{title}” will be permanently removed from your library.', { title: editor.originalTitle }) }}
			</p>
			<template #actions>
				<NcButton :autofocus="true" variant="tertiary" :disabled="saving" @click="confirmDelete = false">{{ t('cocalculator', 'Cancel') }}</NcButton>
				<NcButton variant="error" :disabled="saving" @click="confirmDeleteTemplate">
					{{ saving ? t('cocalculator', 'Deleting…') : t('cocalculator', 'Delete') }}
				</NcButton>
			</template>
		</NcDialog>
	</section>
</template>
