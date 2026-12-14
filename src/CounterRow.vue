<script setup>
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { translate as t } from '@nextcloud/l10n'
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import CounterIcon from 'vue-material-design-icons/Counter.vue'
import CogIcon from 'vue-material-design-icons/CogOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import ParagraphIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteIcon from 'vue-material-design-icons/DeleteOutline.vue'
import { counterErrorMessage } from './services/counter-messages.js'
import { counterDisplay, counterInput } from './services/counter-rows.js'
import { focusLineEdge } from './services/line-focus.js'
const CounterDialog = defineAsyncComponent(() => import('./CounterDialog.vue'))
const props = defineProps({ lineId: String, title: String, value: String, step: String, readonly: Boolean, numberFormat: { type: String, default: 'de-AT' } })
const emit = defineEmits(['change', 'increment', 'add-below', 'paragraph', 'remove', 'leave', 'history'])
const root = ref(null), editing = ref(false), draft = ref(''), error = ref(''), settings = ref(null)
const showActions = ref(false)
function focusin(event) {
	if (event.target.closest('.counter-title, .counter-actions')) showActions.value = true
}
function focusout(event) {
	if (root.value?.contains(event.relatedTarget)) return
	nextTick(() => { if (!settings.value && !root.value?.contains(document.activeElement)) showActions.value = false })
}
function focusClickedAction(event) {
	// Blurring the label on mousedown moves the buttons before mouseup.
	// Once the click has a target, focus it so dialogs can return to it.
	event.target.closest('button')?.focus({ preventScroll: true })
}
let originalValue = ''
watch(() => props.readonly, value => { if (value) { editing.value = false; settings.value = null; error.value = '' } })
const display = computed(() => counterDisplay(props.value, props.numberFormat))
const stepLabel = computed(() => (props.step.startsWith('-') ? '' : '+') + counterDisplay(props.step, props.numberFormat))
function editValue() {
	if (props.readonly) return
	originalValue = props.value; draft.value = display.value; error.value = ''; editing.value = true
	nextTick(() => { const field = root.value?.querySelector('.counter-input'); field?.focus(); field?.select() })
}
function finishValue(save, returnFocus = false) {
	if (!editing.value) return
	if (save) {
		try { emit('change', { value: counterInput(draft.value) }, { value: originalValue }) }
		catch (failure) { error.value = counterErrorMessage(failure); return }
	}
	editing.value = false; error.value = ''
	if (returnFocus) nextTick(() => root.value?.querySelector('.counter-value')?.focus())
}
function openSettings() {
	if (!props.readonly) settings.value = { title: props.title, value: props.value, step: props.step }
}
function saveSettings(config) { emit('change', config, settings.value); settings.value = null }
function keydown(event) {
	if (event.isComposing) return
	const field = event.target instanceof HTMLInputElement ? event.target : null
	if (field?.classList.contains('counter-input')) {
		if (event.key === 'Escape' || event.key === 'Enter') { event.preventDefault(); finishValue(event.key === 'Enter', true) }
		return // Keep native text editing and draft undo intact.
	}
	if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault(); emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo'); return
	}
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	if (event.key === 'Escape') { event.preventDefault(); event.target.blur(); return }
	if (event.key === 'Enter' && field) { event.preventDefault(); root.value?.querySelector('.counter-settings')?.focus(); return }
	const direction = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : 0
	if (!direction) return
	const horizontal = ['ArrowLeft', 'ArrowRight'].includes(event.key)
	if (field && horizontal && (field.selectionStart !== field.selectionEnd || field.selectionStart !== (direction < 0 ? 0 : field.value.length))) return
	event.preventDefault()
	const controls = [...root.value.querySelectorAll('input, button')].filter(el => !el.disabled && el.tabIndex >= 0)
	const next = horizontal ? controls[controls.indexOf(event.target) + direction] : null
	if (next) { next.focus(); return }
	const line = root.value.closest('.cm-line')
	if (!focusLineEdge(direction < 0 ? line?.previousElementSibling : line?.nextElementSibling, direction < 0 ? 'end' : 'start')) emit('leave', direction)
}
</script>
<template>
	<span ref="root" class="counter-row" :class="{ 'counter-show-actions': showActions }" :data-counter-line="lineId" @focusin="focusin" @focusout="focusout" @keydown.stop="keydown" @copy.stop @cut.stop @paste.stop @beforeinput.stop>
		<span class="counter-heading">
			<CounterIcon :size="20" aria-hidden="true" />
			<span class="counter-title-field element-title-field">
				<span class="counter-title-measure" aria-hidden="true">{{ title || t('cocalculator', 'Counter') }}</span>
				<NcTextField
					class="element-title-editor"
					input-class="counter-title"
					:label="t('cocalculator', 'Label')"
					:model-value="title"
					:readonly="readonly"
					:aria-label="t('cocalculator', 'Counter label')"
					:placeholder="t('cocalculator', 'Counter')"
					maxlength="180"
					size="1"
					@input="emit('change', { title: $event.target.value })" />
			</span>
			<span v-if="!readonly" class="counter-actions" @mousedown.left.prevent @click.capture="focusClickedAction">
				<NcButton class="counter-settings" variant="tertiary" :aria-label="t('cocalculator', 'Edit counter')" :title="t('cocalculator', 'Edit counter')" @click="openSettings"><template #icon><CogIcon :size="18" /></template></NcButton>
				<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Add counter below')" :title="t('cocalculator', 'Add counter below')" @click="emit('add-below')"><template #icon><PlusIcon :size="18" /></template></NcButton>
				<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Insert paragraph below')" :title="t('cocalculator', 'Insert paragraph below')" @click="emit('paragraph')"><template #icon><ParagraphIcon :size="18" /></template></NcButton>
				<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Delete counter')" :title="t('cocalculator', 'Delete counter')" @click="emit('remove')"><template #icon><DeleteIcon :size="18" /></template></NcButton>
			</span>
		</span>
		<span class="counter-controls">
			<template v-if="editing && !readonly">
				<input v-model="draft" class="counter-input" :aria-label="t('cocalculator', 'Edit counter value')" inputmode="decimal" maxlength="85" :aria-invalid="Boolean(error)" @blur="finishValue(true)">
			</template>
			<NcButton v-else class="counter-value" variant="tertiary" :disabled="readonly" :aria-label="t('cocalculator', 'Change counter value {value}', { value: display }, { escape: false })" @click="editValue">{{ display }}</NcButton>
			<NcButton class="counter-increment" variant="tertiary" :disabled="readonly" :title="t('cocalculator', 'Step: {step}', { step: stepLabel }, { escape: false })" :aria-label="t('cocalculator', 'Change counter by {step}', { step: counterDisplay(step, numberFormat) }, { escape: false })" @click="emit('increment')"><template #icon><PlusIcon :size="20" aria-hidden="true" /></template></NcButton>
		</span>
		<span v-if="error" class="counter-error" role="alert">{{ error }}</span>
		<CounterDialog v-if="settings && !readonly" :config="settings" :number-format="numberFormat" :return-focus="() => root?.querySelector('.counter-settings') || false" @save="saveSettings" @delete="settings = null; emit('remove', { focusEditor: true })" @close="settings = null" />
	</span>
</template>
