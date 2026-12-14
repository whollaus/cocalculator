<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ElementEditDialog from './ElementEditDialog.vue'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import NcRadioGroup from '@nextcloud/vue/components/NcRadioGroup'
import NcRadioGroupButton from '@nextcloud/vue/components/NcRadioGroupButton'
import { onRadioGroupKeydown, syncRadioGroup } from './services/choice-navigation.js'
import ElementColorGroup from './ElementColorGroup.vue'
import { numericInputValue } from './engine.js'
import { barSource } from './services/bar-rows.js'
import { inlineNoteColorStyle } from './services/inline-annotations.js'

const props = defineProps({ config: { type: Object, required: true }, existing: Boolean, preview: { type: Function, required: true }, returnFocus: { type: Function, required: true }, numberFormat: { type: String, default: 'de-AT' } })
const emit = defineEmits(['save', 'close', 'delete'])
const label = ref(props.config.label), expression = ref(props.config.expression), color = ref(props.config.color), value = ref(props.config.value || '')
function manualNumber(source) {
	try { return numericInputValue(source, { numberFormat: props.numberFormat }).n.toNumber() } catch { return null }
}
const mode = ref(manualNumber(expression.value) === null ? 'calculated' : 'manual')
const manual = ref(mode.value === 'manual' ? expression.value : '50')
const fillExpression = computed(() => mode.value === 'manual' ? manual.value : expression.value)
const source = computed(() => barSource({ label: label.value, expression: fillExpression.value, color: color.value, value: value.value }))
const preview = computed(() => props.preview(source.value))
const error = computed(() => !label.value.trim() ? t('cocalculator', 'Enter a label.') : source.value.length > 2000 ? t('cocalculator', 'The progress bar row exceeds 2,000 characters.') : mode.value === 'manual' && manualNumber(manual.value) === null ? t('cocalculator', 'Enter a number from 0 to 100.') : preview.value?.error || (!preview.value?.bar ? t('cocalculator', 'Enter a valid fill value.') : ''))
const sliderValue = computed(() => Math.max(0, Math.min(100, manualNumber(manual.value) ?? 0)))
const fillGroup = ref(null)
function syncFillMode() {
	syncRadioGroup(fillGroup, 'bar-fill-mode')
}
watch(mode, syncFillMode, { flush: 'post' })
function slide(event) { manual.value = event.target.value.replace('.', props.numberFormat === 'en-US' ? '.' : ',') }
function save() { if (!error.value) emit('save', source.value) }
// NcModal ignores Escape while a text field is focused, and the bar title can
// still hold focus under the dialog. Close from either place.
function closeOnEscape(event) {
	if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || event.altKey || event.shiftKey || event.metaKey || event.ctrlKey) return
	event.preventDefault()
	event.stopPropagation()
	emit('close', 'escape')
}
onMounted(() => {
	document.addEventListener('keydown', closeOnEscape, true)
	nextTick(syncFillMode)
})
onBeforeUnmount(() => document.removeEventListener('keydown', closeOnEscape, true))
</script>

<template>
	<ElementEditDialog class="cocalculator-note-modal" :existing="existing" :disable-save="Boolean(error)" :name="existing ? t('cocalculator', 'Edit progress bar') : t('cocalculator', 'Add progress bar')" size="normal" dialog-classes="cocalculator-note-dialog" :set-return-focus="returnFocus" @save="save" @delete="emit('delete')" @close="emit('close')">
		<div class="cocalculator-inline-form cocalculator-bar-form cocalculator-settings-form" data-grid-area="bar-form" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save">
			<NcFormGroup class="cocalculator-form-group" data-grid-probe="bar-fields"
				:description="t('cocalculator', 'For example, 522 cars. Use {example} cars to insert a variable.', { example: '{autos}' })">
				<template #label>
					<label class="cocalculator-form-label" for="bar-label">{{ t('cocalculator', 'Label') }}</label>
				</template>
				<NcTextField id="bar-label" v-model="label" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Label')" :maxlength="1000" required />
			</NcFormGroup>
			<NcFormGroup class="cocalculator-form-group"
				:description="t('cocalculator', 'Displayed in the results column. Examples include cars, 75 % or 522 cars.')">
				<template #label>
					<label class="cocalculator-form-label" for="bar-value">{{ t('cocalculator', 'Value (optional)') }}</label>
				</template>
				<NcTextField id="bar-value" v-model="value" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Value (optional)')" :maxlength="1000" />
			</NcFormGroup>
			<NcRadioGroup ref="fillGroup" v-model="mode" class="cocalculator-form-group cocalculator-radio-group"
				:label="t('cocalculator', 'Bar fill')" @keydown="onRadioGroupKeydown">
				<NcRadioGroupButton value="manual" :label="t('cocalculator', 'Manual')" />
				<NcRadioGroupButton value="calculated" :label="t('cocalculator', 'Calculated')" />
			</NcRadioGroup>
			<NcFormGroup v-if="mode === 'manual'" class="cocalculator-form-group"
				:description="t('cocalculator', 'From 0 to 100. This number is hidden in the row.')">
				<template #label>
					<label class="cocalculator-form-label" for="bar-manual">{{ t('cocalculator', 'Fill (%)') }}</label>
				</template>
				<NcTextField id="bar-manual" v-model="manual" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Fill (%)')" inputmode="decimal" :maxlength="120" />
				<input class="bar-fill-slider" type="range" min="0" max="100" step="0.1" :value="sliderValue"
					:aria-label="t('cocalculator', 'Bar fill percentage')" @input="slide">
			</NcFormGroup>
			<NcFormGroup v-else class="cocalculator-form-group"
				:description="t('cocalculator', 'For example, cars / capacity * 100. The result must be between 0 and 100.')">
				<template #label>
					<label class="cocalculator-form-label" for="bar-formula">{{ t('cocalculator', 'Fill formula') }}</label>
				</template>
				<NcTextField id="bar-formula" v-model="expression" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Fill formula')" :maxlength="1500" />
			</NcFormGroup>
			<ElementColorGroup v-model="color" />
			<div class="bar-preview-container">
				<div class="bar-preview" :style="`${inlineNoteColorStyle(color)}; --bar-fill: ${error ? 0 : preview.bar.fill}%`" :aria-label="t('cocalculator', 'Progress bar preview')">
					<span class="bar-preview-fill" :style="{ width: `${error ? 0 : preview.bar.fill}%` }" aria-hidden="true" />
					<span class="bar-preview-caption">{{ preview?.bar?.label || label }}</span>
					<span class="bar-caption-filled" aria-hidden="true">{{ preview?.bar?.label || label }}</span>
				</div>
				<span v-if="preview?.result" class="bar-preview-result" :title="preview.result">{{ preview.result }}</span>
			</div>
			<p v-if="error" class="bar-error" role="alert">{{ error }}</p>
		</div>
	</ElementEditDialog>
</template>
