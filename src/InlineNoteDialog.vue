<script setup>
import SettingsFormField from './SettingsFormField.vue'
import { translate as t } from '@nextcloud/l10n'
import { ref, computed } from 'vue'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import ElementColorGroup from './ElementColorGroup.vue'
import ElementEditDialog from './ElementEditDialog.vue'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcTextArea from '@nextcloud/vue/components/NcTextArea'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { numericInputError } from './engine.js'
import { inputFieldTitle, MAX_INPUT_VALUE } from './services/inline-annotations.js'
import { MAX_INLINE_TITLE, MAX_INLINE_DESCRIPTION } from './services/inline-annotations.js'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({ note: { type: Object, required: true }, source: { type: String, required: true }, existing: { type: Boolean, default: false }, readonly: { type: Boolean, default: false }, returnFocus: { type: Function, required: true }, numberFormat: { type: String, default: 'de-AT' } })
const emit = defineEmits(['save', 'remove', 'close'])
const title = ref(props.note.type === 'input' ? props.note.title.trim() : props.note.title), description = ref(props.note.description)
const color = ref(props.note.color || 'gray'), type = ref(props.note.type || 'note')
const dialogTitle = computed(() => {
	if (props.readonly) return type.value === 'input' ? t('cocalculator', 'Input field') : t('cocalculator', 'Annotation')
	if (type.value === 'input') return props.existing ? t('cocalculator', 'Edit input field') : t('cocalculator', 'Add input field')
	return props.existing ? t('cocalculator', 'Edit annotation') : t('cocalculator', 'Add annotation')
})
const value = ref(props.note.value || (numericInputError(props.source, { numberFormat: props.numberFormat }) ? '' : props.source))
const conversionError = computed(() => props.note.type === 'input' && type.value === 'note' && numericInputError(value.value, { numberFormat: props.numberFormat }))
const valueError = computed(() => type.value === 'input' && value.value.trim() ? numericInputError(value.value, { numberFormat: props.numberFormat }) : '')
const canSave = computed(() => (type.value === 'input' || Boolean(title.value.trim())) && !conversionError.value && !valueError.value)
function save() {
	if (!props.readonly && canSave.value) emit('save', { ...props.note, title: type.value === 'input' ? inputFieldTitle(title.value) : title.value.trim(), description: description.value.trim(), color: color.value, type: type.value, ...(type.value === 'input' ? { value: value.value } : {}) })
}
useDialogEscape(() => emit('close'))
</script>

<template>
	<ElementEditDialog class="cocalculator-note-modal" :existing="existing" :readonly="readonly" :disable-save="!canSave" :name="dialogTitle" size="normal" dialog-classes="cocalculator-note-dialog" :set-return-focus="returnFocus" @save="save" @delete="emit('remove')" @close="emit('close')">
		<div class="cocalculator-inline-form cocalculator-settings-form" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save">
			<NcFormGroup class="cocalculator-form-group" :label="t('cocalculator', 'Type')">
				<div class="inline-note-type-options">
					<NcCheckboxRadioSwitch v-model="type" type="radio" :name="`inline-note-type-${note.id}`" value="note" :disabled="readonly">{{ t('cocalculator', 'Annotation') }}</NcCheckboxRadioSwitch>
					<NcCheckboxRadioSwitch v-model="type" type="radio" :name="`inline-note-type-${note.id}`" value="input" :disabled="readonly">{{ t('cocalculator', 'Input field (number)') }}</NcCheckboxRadioSwitch>
				</div>
			</NcFormGroup>
			<NcFormGroup v-if="note.type !== 'input'" class="cocalculator-form-group" :label="t('cocalculator', 'Selected content')">
				<div class="inline-note-source">{{ source }}</div>
			</NcFormGroup>
			<SettingsFormField :label="type === 'input' ? t('cocalculator', 'Label (optional)') : t('cocalculator', 'Label')"
				:description="type === 'input' ? t('cocalculator', 'Use a unique label such as price to refer to the field in a formula, for example price * 2.') : ''" v-slot="{ id, label }">
				<NcTextField :id="id" :label="label" label-outside class="cocalculator-native-field" v-model="title" :maxlength="MAX_INLINE_TITLE"
					:readonly="readonly" :required="type !== 'input'" @keydown.enter.prevent="save" />
			</SettingsFormField>
			<SettingsFormField v-if="type === 'input'" :label="t('cocalculator', 'Value (optional)')"
				:description="t('cocalculator', 'An empty field stays in the sheet. Calculation resumes when you enter a value.')" v-slot="{ id, label }">
				<NcTextField :id="id" :label="label" label-outside class="cocalculator-native-field" v-model="value" inputmode="decimal"
					:maxlength="MAX_INPUT_VALUE" :readonly="readonly" :error="Boolean(valueError)" :helper-text="valueError || ''" />
			</SettingsFormField>
			<p v-if="conversionError" role="alert">{{ t('cocalculator', 'Enter a valid number or remove the field first.') }}</p>
			<ElementColorGroup v-if="type === 'note'" v-model="color" :disabled="readonly" />
			<SettingsFormField :label="t('cocalculator', 'Description (optional)')" v-slot="{ id, label }">
				<NcTextArea :id="id" :label="label" label-outside class="cocalculator-native-field" v-model="description" :maxlength="MAX_INLINE_DESCRIPTION"
					:readonly="readonly" :rows="7" resize="vertical" />
			</SettingsFormField>
		</div>
	</ElementEditDialog>
</template>
