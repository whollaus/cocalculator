<script setup>
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, watch } from 'vue'
import CogOutlineIcon from 'vue-material-design-icons/CogOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import { focusLineEdge } from './services/line-focus.js'

const props = defineProps({
	lineId: { type: String, required: true },
	title: { type: String, default: '' },
	fill: { type: Number, default: 0 },
	color: { type: String, default: 'blue' },
	error: { type: String, default: '' },
	readonly: { type: Boolean, default: false },
})

const emit = defineEmits(['title', 'open-config', 'add-below', 'paragraph', 'remove', 'leave', 'history'])
const input = ref(null)

const placeholder = computed(() => props.readonly ? '' : t('cocalculator', 'Bar'))
const measure = computed(() => props.title || placeholder.value || '\u00a0')

watch(() => props.title, value => {
	if (input.value && document.activeElement !== input.value && input.value.value !== value) {
		input.value.value = value
	}
})

function focusControl(control, caret) {
	if (!(control instanceof HTMLElement)) return false
	control.focus()
	if (control instanceof HTMLInputElement) {
		const pos = caret === 'end' ? control.value.length : caret === 'start' ? 0 : Math.max(0, Math.min(caret ?? 0, control.value.length))
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}

function controlKind(control) {
	if (control?.classList.contains('bar-delete-btn')) return 'delete'
	if (control?.classList.contains('bar-paragraph-btn')) return 'paragraph'
	if (control?.classList.contains('bar-add-btn')) return 'plus'
	if (control?.classList.contains('bar-settings-btn')) return 'settings'
	return 'title'
}

// Stacked bars continue the same path: delete button, then the next title, and back.
// Up and down stay on the same control. A plain row keeps the normal caret.
function focusAdjacentBar(from, direction, kind, caret) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	const row = sibling?.querySelector?.('.bar-row')
	if (!row) return false
	const selector = kind === 'delete' ? '.bar-delete-btn' : kind === 'paragraph' ? '.bar-paragraph-btn' : kind === 'plus' ? '.bar-add-btn' : kind === 'settings' ? '.bar-settings-btn' : '.bar-title'
	return focusControl(row.querySelector(selector) || row.querySelector('.bar-title'), kind === 'title' ? caret : 'start')
}

// Forward enters the first field of a timer or, from the plus, paragraph and delete buttons, a table.
// Backward enters the timer start button or the last table control.
function focusAdjacentEdge(from, direction, allowTable) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	if (!sibling || sibling.querySelector('.bar-row')) return false
	if (sibling.classList.contains('line-table')) return allowTable && focusLineEdge(sibling, direction < 0 ? 'end' : 'start')
	if (!sibling.querySelector('.timer-row, .counter-row, .cocalculator-habit-row')) return false
	return focusLineEdge(sibling, direction < 0 ? 'end' : 'start')
}

function moveWithArrows(event) {
	if (props.readonly || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return false
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const title = event.target instanceof HTMLInputElement && event.target.classList.contains('bar-title') ? event.target : null
	const button = event.target instanceof Element ? event.target.closest('.bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn') : null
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
		const controls = [input.value, row.querySelector('.bar-settings-btn'), row.querySelector('.bar-add-btn'), row.querySelector('.bar-paragraph-btn'), row.querySelector('.bar-delete-btn')].filter(control => control instanceof HTMLElement)
		const index = controls.indexOf(current)
		if (index < 0) return false
		const neighbor = controls[index + direction]
		event.preventDefault()
		if (neighbor instanceof HTMLInputElement) {
			focusControl(neighbor, forward ? 'start' : 'end')
		} else if (neighbor instanceof HTMLElement) {
			neighbor.focus()
		} else if (!(forward && focusAdjacentEdge(row, direction, true)) && !focusAdjacentBar(row, direction, forward ? 'title' : 'delete', forward ? 'start' : 'end') && !(!forward && focusAdjacentEdge(row, direction, true))) {
			emit('leave', direction)
		}
		return true
	}
	event.preventDefault()
	const caret = title ? title.selectionStart ?? 0 : 'start'
	const sameBar = focusAdjacentBar(event.currentTarget, direction, controlKind(current), caret)
	const continues = current.classList.contains('bar-add-btn') || current.classList.contains('bar-paragraph-btn') || current.classList.contains('bar-delete-btn')
	const enteredEdge = !sameBar && focusAdjacentEdge(event.currentTarget, direction, !forward || continues)
	if (!sameBar && !enteredEdge) emit('leave', direction)
	return true
}

function keydown(event) {
	if (moveWithArrows(event)) return
	// Enter in the title leaves the row. The same key must still activate the
	// settings, plus, paragraph and delete buttons reached with Tab; the row listener
	// would otherwise cancel the button's click.
	const button = event.target instanceof Element ? event.target.closest('.bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn') : null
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
		// The title and the four buttons share one edit session.
		// Escape leaves whichever of them currently holds focus.
		const focused = event.target instanceof HTMLElement ? event.target.closest('.bar-title, .bar-settings-btn, .bar-add-btn, .bar-paragraph-btn, .bar-delete-btn') : null
		;(focused || input.value)?.blur()
	}
}

defineExpose({
	focus: () => {
		input.value?.focus()
		input.value?.select()
	},
})
</script>

<template>
	<span
		class="bar-row"
		:class="{ 'is-readonly': readonly }"
		:data-bar-line="lineId"
		@keydown.stop="keydown"
		@copy.stop
		@cut.stop
		@paste.stop
		@beforeinput.stop>
		<span class="bar-row-label" :title="error || (readonly ? title : '')">
			<span v-if="!readonly" class="bar-fill-hit" aria-hidden="true"></span>
			<span class="bar-caption">
				<span class="bar-title-field element-title-field">
					<span class="bar-title-measure" aria-hidden="true">{{ measure }}</span>
					<NcTextField
						:ref="field => input = field?.$el.querySelector('input')"
						class="element-title-editor"
						input-class="bar-title"
						:label="t('cocalculator', 'Label')"
						type="text"
						:model-value="title"
						:readonly="readonly"
						:placeholder="placeholder"
						size="1"
						:aria-label="title.trim() ? t('cocalculator', 'Bar label: {title}', { title: title.trim() }, { escape: false }) : t('cocalculator', 'Bar label')"
						maxlength="180"
						autocomplete="off"
						spellcheck="false"
						@input.stop="emit('title', $event.target.value)" />
					<button
						v-if="!readonly"
						type="button"
						class="bar-settings-btn"
						:title="t('cocalculator', 'Edit progress bar')"
						:aria-label="t('cocalculator', 'Edit progress bar')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('open-config')">
						<CogOutlineIcon :size="18" aria-hidden="true" />
					</button>
					<button
						v-if="!readonly"
						type="button"
						class="bar-add-btn"
						:title="t('cocalculator', 'Add bar below')"
						:aria-label="t('cocalculator', 'Add bar below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('add-below')">
						<PlusIcon :size="18" aria-hidden="true" />
					</button>
					<button
						v-if="!readonly"
						type="button"
						class="bar-paragraph-btn"
						:title="t('cocalculator', 'Insert paragraph below')"
						:aria-label="t('cocalculator', 'Insert paragraph below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('paragraph')">
						<KeyboardReturnIcon :size="18" aria-hidden="true" />
					</button>
					<button
						v-if="!readonly"
						type="button"
						class="bar-delete-btn"
						:title="t('cocalculator', 'Delete bar')"
						:aria-label="t('cocalculator', 'Delete bar')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('remove')">
						<DeleteOutlineIcon :size="18" aria-hidden="true" />
					</button>
				</span>
			</span>
			<span class="bar-caption-track" aria-hidden="true">
				<span class="bar-title-field">
					<span class="bar-title-measure" aria-hidden="true">{{ measure }}</span>
					<span class="bar-title-track-text" :class="{ 'is-placeholder': !title }">{{ title || placeholder }}</span>
				</span>
			</span>
			<span class="bar-caption-filled" aria-hidden="true">
				<span class="bar-title-field">
					<span class="bar-title-measure" aria-hidden="true">{{ measure }}</span>
					<span class="bar-title-filled-text" :class="{ 'is-placeholder': !title }">{{ title || placeholder }}</span>
				</span>
			</span>
		</span>
	</span>
</template>
