<script setup>
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, watch } from 'vue'
import TimerOutlineIcon from 'vue-material-design-icons/TimerOutline.vue'
import PlayIcon from 'vue-material-design-icons/Play.vue'
import StopIcon from 'vue-material-design-icons/Stop.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import { focusLineEdge } from './services/line-focus.js'

const props = defineProps({
	lineId: { type: String, required: true },
	title: { type: String, default: '' },
	exact: { type: String, default: '0:00:00' },
	running: { type: Boolean, default: false },
	readonly: { type: Boolean, default: false },
})
const emit = defineEmits(['title', 'toggle', 'add-below', 'paragraph', 'remove', 'leave', 'history'])
const input = ref(null)
const label = () => props.title.trim() ? `: ${props.title.trim()}` : ''
const actionLabel = computed(() => `${props.running ? t('cocalculator', 'Stop timer') : t('cocalculator', 'Start timer')}${label()}`)
const placeholder = computed(() => props.readonly ? '' : t('cocalculator', 'Label'))
const measure = computed(() => props.title || placeholder.value || '\u00a0')
const exactLabel = computed(() => t('cocalculator', 'Total time: {time}', { time: props.exact }, { escape: false }))
const hasExactTotal = computed(() => props.exact && props.exact !== '0:00:00')
watch(() => props.title, value => {
	if (input.value && document.activeElement !== input.value && input.value.value !== value) input.value.value = value
})
function focusControl(control, caret) {
	if (!(control instanceof HTMLElement) || control.disabled) return false
	control.focus()
	if (control instanceof HTMLInputElement) {
		const pos = caret === 'end' ? control.value.length : 0
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}
function focusTitle(caret) {
	return focusControl(input.value, caret)
}
function openTitle() {
	if (props.readonly || document.activeElement === input.value) return
	focusTitle('end')
}
function controlKind(control) {
	if (control?.classList.contains('timer-delete-btn')) return 'delete'
	if (control?.classList.contains('timer-paragraph-btn')) return 'paragraph'
	if (control?.classList.contains('timer-add-btn')) return 'plus'
	if (control?.classList.contains('timer-toggle')) return 'start'
	return 'title'
}
// Right at the end of the title reaches plus, the paragraph button, delete,
// and the start button. Left returns along the same path. Up and Down
// from the title and the start button move to the neighboring row. The three
// actions stay on the same control when the neighbor is a timer.
function focusNeighbor(from, direction) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	return focusLineEdge(sibling, direction < 0 ? 'end' : 'start')
}
function focusAdjacentTimer(from, direction, kind) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	const row = sibling?.querySelector?.('.timer-row')
	if (!row) return false
	const selector = kind === 'delete' ? '.timer-delete-btn' : kind === 'paragraph' ? '.timer-paragraph-btn' : kind === 'plus' ? '.timer-add-btn' : ''
	return selector ? focusControl(row.querySelector(selector)) : false
}
function moveWithArrows(event) {
	if (props.readonly || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return false
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const title = event.target instanceof HTMLInputElement && event.target.classList.contains('timer-title') ? event.target : null
	const button = event.target instanceof Element ? event.target.closest('.timer-toggle, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn') : null
	if (!title && !button) return false
	if (horizontal && title) {
		const collapsed = title.selectionStart != null && title.selectionStart === title.selectionEnd
		const atStart = collapsed && title.selectionStart === 0
		const atEnd = collapsed && title.selectionStart === title.value.length
		if (forward ? !atEnd : !atStart) return false
	}
	const current = title || button
	if (horizontal) {
		const row = event.currentTarget
		const controls = [input.value, row.querySelector('.timer-add-btn'), row.querySelector('.timer-paragraph-btn'), row.querySelector('.timer-delete-btn'), row.querySelector('.timer-toggle')].filter(control => control instanceof HTMLElement && !control.disabled)
		const index = controls.indexOf(current)
		if (index < 0) return false
		const neighbor = controls[index + direction]
		event.preventDefault()
		if (neighbor instanceof HTMLInputElement) {
			focusControl(neighbor, forward ? 'start' : 'end')
		} else if (neighbor instanceof HTMLElement) {
			neighbor.focus()
		} else if (!focusNeighbor(row, direction)) {
			emit('leave', direction)
		}
		return true
	}
	event.preventDefault()
	const kind = controlKind(current)
	const continues = kind === 'plus' || kind === 'paragraph' || kind === 'delete'
	if (continues && focusAdjacentTimer(event.currentTarget, direction, kind)) return true
	if (!focusNeighbor(event.currentTarget, direction)) emit('leave', direction)
	return true
}
function keydown(event) {
	if (moveWithArrows(event)) return
	const button = event.target instanceof Element ? event.target.closest('.timer-toggle, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-icon-btn, .timer-total') : null
	if (button && (event.key === 'Enter' || event.key === ' ') && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault()
		button.click()
		return
	}
	if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
	} else if (event.key === 'Enter') {
		event.preventDefault()
		emit('leave')
	} else if (event.key === 'Escape') {
		event.preventDefault()
		const focused = event.target instanceof HTMLElement ? event.target.closest('.timer-title, .timer-toggle, .timer-add-btn, .timer-paragraph-btn, .timer-delete-btn, .timer-icon-btn, .timer-total') : null
		;(focused || input.value)?.blur()
	}
}
defineExpose({ focus: () => { input.value?.focus(); input.value?.select() } })
</script>

<template>
	<span class="timer-row" :data-timer-line="lineId" @keydown.stop="keydown" @copy.stop @cut.stop @paste.stop @beforeinput.stop>
		<button v-if="!readonly" type="button" class="timer-icon-btn" :title="t('cocalculator', 'Edit timer label')" :aria-label="t('cocalculator', 'Edit timer label')" tabindex="-1" @mousedown.prevent @click.stop="openTitle">
			<TimerOutlineIcon :size="20" aria-hidden="true" />
		</button>
		<TimerOutlineIcon v-else class="timer-icon" :size="20" aria-hidden="true" />
		<span class="timer-title-field element-title-field">
			<span class="timer-title-measure" aria-hidden="true">{{ measure }}</span>
			<NcTextField
				:ref="field => input = field?.$el.querySelector('input')"
				class="element-title-editor"
				input-class="timer-title"
				:label="t('cocalculator', 'Label')"
				type="text"
				:model-value="title"
				:readonly="readonly"
				:placeholder="placeholder"
				:title="readonly ? (title || placeholder) : t('cocalculator', 'Edit timer label')"
				size="1"
				:aria-label="title.trim() ? t('cocalculator', 'Timer label: {title}', { title: title.trim() }, { escape: false }) : t('cocalculator', 'Timer label')"
				maxlength="180"
				autocomplete="off"
				spellcheck="false"
				@input="emit('title', $event.target.value)" />
		</span>
		<span v-if="!readonly" class="timer-actions">
			<button type="button" class="timer-add-btn" :title="t('cocalculator', 'Add timer below')" :aria-label="t('cocalculator', 'Add timer below')" tabindex="0" @mousedown.prevent @click.stop="emit('add-below')">
				<PlusIcon :size="18" aria-hidden="true" />
			</button>
			<button type="button" class="timer-paragraph-btn" :title="t('cocalculator', 'Insert paragraph below')" :aria-label="t('cocalculator', 'Insert paragraph below')" tabindex="0" @mousedown.prevent @click.stop="emit('paragraph')">
				<KeyboardReturnIcon :size="18" aria-hidden="true" />
			</button>
			<button type="button" class="timer-delete-btn" :title="t('cocalculator', 'Delete timer')" :aria-label="t('cocalculator', 'Delete timer')" tabindex="0" @mousedown.prevent @click.stop="emit('remove')">
				<DeleteOutlineIcon :size="18" aria-hidden="true" />
			</button>
		</span>
		<span class="timer-controls">
			<button
				v-if="hasExactTotal && !running"
				type="button"
				class="timer-total"
				:disabled="readonly"
				:title="exactLabel"
				:aria-label="exactLabel"
				tabindex="-1"
				@mousedown.prevent
				@click.stop="openTitle">
				{{ exact }}
			</button>
			<button type="button" class="timer-toggle" :class="{ 'is-running': running }" :disabled="readonly" :aria-label="actionLabel" :title="actionLabel" @mousedown.prevent @click="emit('toggle')">
				<span v-if="running" class="timer-clock" aria-hidden="true">{{ exact }}</span>
				<StopIcon v-if="running" :size="18" aria-hidden="true" />
				<PlayIcon v-else :size="28" aria-hidden="true" />
			</button>
		</span>
	</span>
</template>
