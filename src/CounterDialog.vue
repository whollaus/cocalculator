<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { counterErrorMessage } from './services/counter-messages.js'
import { counterDisplay, counterInput, MAX_COUNTER_TITLE } from './services/counter-rows.js'
import { useDialogEscape } from './services/modal-escape.js'
const props = defineProps({ creating: Boolean, config: { type: Object, required: true }, numberFormat: { type: String, default: 'de-AT' }, returnFocus: { type: Function, required: true } })
const emit = defineEmits(['save', 'delete', 'close'])
const title = ref(props.config.title)
const value = ref(counterDisplay(props.config.value, props.numberFormat))
const step = ref(counterDisplay(props.config.step, props.numberFormat))
const error = computed(() => {
	try { counterInput(value.value); counterInput(step.value); return '' } catch (error) { return counterErrorMessage(error) }
})
const form = ref(null)
let submitted = null
const buttons = computed(() => [
	...(!props.creating ? [{ label: t('cocalculator', 'Delete'), type: 'button', variant: 'error', class: 'cocalculator-dialog-destructive', callback: () => 'delete' }] : []),
	{ label: t('cocalculator', 'Cancel'), variant: 'tertiary', 'data-counter-cancel': '' },
	{
		label: props.creating ? t('cocalculator', 'Add') : t('cocalculator', 'Save'), variant: 'primary', type: 'submit', 'data-counter-save': '', disabled: Boolean(error.value),
		callback: () => ({ title: title.value, value: counterInput(value.value), step: counterInput(step.value) }),
	},
])
function activateAction(selector) {
	form.value?.closest('[role="dialog"]')?.querySelector(selector)?.click()
}
function finishDialog(open) {
	if (open) return
	if (submitted === 'delete') { emit('delete'); return }
	if (submitted) emit('save', submitted)
	else emit('close')
	if (document.activeElement === document.body) nextTick(() => props.returnFocus()?.focus?.())
}
useDialogEscape(() => activateAction('[data-counter-cancel]'))
</script>
<template>
	<NcDialog :open="true" :name="creating ? t('cocalculator', 'Add counter') : t('cocalculator', 'Edit counter')" size="normal" is-form :buttons="buttons" :close-on-click-outside="true" :set-return-focus="returnFocus" @closing="result => { submitted = result }" @update:open="finishDialog">
		<div ref="form" class="cocalculator-counter-form cocalculator-inline-form cocalculator-settings-form" data-grid-area="counter-form">
			<NcFormGroup class="cocalculator-form-group" data-grid-probe="counter-label">
				<template #label>
					<label class="cocalculator-form-label" for="counter-label">{{ t('cocalculator', 'Label') }}</label>
				</template>
				<NcTextField id="counter-label" v-model="title" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Label')" :maxlength="MAX_COUNTER_TITLE" />
			</NcFormGroup>
			<NcFormGroup class="cocalculator-form-group"
				:description="t('cocalculator', 'Current value. You can change it at any time.')">
				<template #label>
					<label class="cocalculator-form-label" for="counter-value">{{ t('cocalculator', 'Counter value') }}</label>
				</template>
				<NcTextField id="counter-value" v-model="value" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Counter value')" inputmode="decimal" :maxlength="85" />
			</NcFormGroup>
			<NcFormGroup class="cocalculator-form-group"
				:description="t('cocalculator', 'Amount per click, for example 1, 0.5 or −10. Negative steps count down.')">
				<template #label>
					<label class="cocalculator-form-label" for="counter-step">{{ t('cocalculator', 'Step') }}</label>
				</template>
				<NcTextField id="counter-step" v-model="step" class="cocalculator-native-field" label-outside
					:label="t('cocalculator', 'Step')" inputmode="decimal" :maxlength="85" />
			</NcFormGroup>
			<NcNoteCard v-if="error" type="error" :text="error" />
		</div>
	</NcDialog>
</template>
