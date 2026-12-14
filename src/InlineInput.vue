<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref } from 'vue'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import InlineNote from './InlineNote.vue'
import { numericInputError } from './engine.js'
import { inputFieldTitle, MAX_INPUT_VALUE } from './services/inline-annotations.js'

const props = defineProps({ note: { type: Object, required: true }, readonly: Boolean, fillMode: Boolean, numberFormat: { type: String, default: 'de-AT' }, tooltipId: { type: String, required: true } })
const emit = defineEmits(['value', 'open', 'focus', 'history', 'next'])
const input = ref(null)
const error = computed(() => numericInputError(props.note.value, { numberFormat: props.numberFormat }))
const title = computed(() => inputFieldTitle(props.note.title))
function open() { if (props.fillMode && !props.readonly) input.value?.focus(); else emit('open') }
function keydown(event) {
	// Keep field values and formula edits in the same editor history.
	if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
	} else if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.isComposing) { event.preventDefault(); emit('next', event.target) }
}
</script>

<template>
	<span class="inline-input-content" :class="{ 'inline-input-untitled': !note.title.trim() }" @keydown.stop="keydown" @copy.stop @cut.stop @paste.stop @beforeinput.stop>
		<span class="inline-input-measure" aria-hidden="true">{{ note.value || t('cocalculator', 'Number') }}</span>
		<InlineNote :title="title" :description="note.description" :tooltip-id="tooltipId" :readonly="readonly" :kind="t('cocalculator', 'Input field')" @open="open" />
		<NcTextField ref="input" class="cocalculator-native-field" input-class="inline-input-value" label-outside
			:aria-label="note.title.trim() || t('cocalculator', 'Number')" inputmode="decimal"
			:model-value="note.value" :maxlength="MAX_INPUT_VALUE" :readonly="readonly"
			:aria-invalid="Boolean(error)" :title="error || note.description || note.title.trim() || t('cocalculator', 'Number')"
			:placeholder="t('cocalculator', 'Number')" autocomplete="off" spellcheck="false"
			@update:model-value="emit('value', $event)" @focus="emit('focus')" />
	</span>
</template>
