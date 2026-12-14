<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref } from 'vue'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import ElementEditDialog from './ElementEditDialog.vue'
import NoteEditor from './NoteEditor.vue'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({ text: { type: String, default: '' }, number: { type: Number, default: null }, title: { type: String, default: '' }, readonly: { type: Boolean, default: false }, returnFocus: { type: Function, required: true } })
const emit = defineEmits(['save', 'close'])
const draft = ref(props.text)
const label = computed(() => {
	if (props.title) return props.title
	const args = { number: props.number }
	if (props.readonly) return t('cocalculator', 'Annotation on line {number}', args)
	return props.text ? t('cocalculator', 'Edit annotation on line {number}', args) : t('cocalculator', 'Add annotation on line {number}', args)
})
function save() { if (!props.readonly) emit('save', draft.value) }
useDialogEscape(() => emit('close'))
</script>

<template>
	<ElementEditDialog class="cocalculator-note-modal" :existing="Boolean(text)" :readonly="readonly" :name="label" size="normal" dialog-classes="cocalculator-note-dialog" :set-return-focus="returnFocus" @save="save" @delete="emit('save', '')" @close="emit('close')">
		<div class="cocalculator-settings-form">
			<NcFormGroup class="cocalculator-form-group" :label="t('cocalculator', 'Note text')">
				<NoteEditor v-model="draft" :label="t('cocalculator', 'Note text')" :readonly="readonly" @save="save" @close="emit('close')" />
			</NcFormGroup>
		</div>
	</ElementEditDialog>
</template>
