<script setup>
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import PaletteOutlineIcon from 'vue-material-design-icons/PaletteOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import { isQuoteType } from './services/callout-rows.js'
import { MENU_COLORS } from './services/palette-labels.js'
import { focusLineEdge } from './services/line-focus.js'

const props = defineProps({
	lineId: { type: String, required: true },
	type: { type: String, default: 'info' },
	color: { type: String, default: 'blue' },
	title: { type: String, default: '' },
	text: { type: String, default: '' },
	collapsed: { type: Boolean, default: false },
	hasText: { type: Boolean, default: false },
	readonly: { type: Boolean, default: false },
})

const emit = defineEmits([
	'title',
	'text',
	'color',
	'toggle-fold',
	'add-below',
	'paragraph',
	'remove',
	'leave',
	'history',
	'resize',
])

const titleInput = ref(null)
const textArea = ref(null)
const foldButton = ref(null)
const isFocused = ref(false)
const userWantsText = ref(false)
const colorsOpen = ref(false)

const placeholder = computed(() => props.readonly ? '' : t('cocalculator', 'Label (optional)'))
const measure = computed(() => props.title || placeholder.value || '\u00a0')
const hasTitle = computed(() => Boolean(props.title.trim()))
const effectiveHasText = computed(() => props.hasText || Boolean(props.text.trim()))
const readOnlyCollapsed = ref(null)
watch(() => [props.lineId, props.readonly, props.collapsed], () => { readOnlyCollapsed.value = null })
const effectiveCollapsed = computed(() => hasTitle.value && (readOnlyCollapsed.value ?? props.collapsed))
const canFold = computed(() => hasTitle.value && (effectiveHasText.value || props.collapsed))
const showHeader = computed(() => hasTitle.value || !effectiveHasText.value || isFocused.value)
const showBody = computed(() => !effectiveCollapsed.value && (effectiveHasText.value || userWantsText.value))

watch(() => props.title, value => {
	if (titleInput.value && document.activeElement !== titleInput.value && titleInput.value.value !== value) {
		titleInput.value.value = value
	}
})

watch(() => props.text, value => {
	if (textArea.value && document.activeElement !== textArea.value && textArea.value.value !== value) {
		textArea.value.value = value
	}
	if (!value.trim() && document.activeElement !== textArea.value) {
		userWantsText.value = false
	}
	adjustTextareaHeight()
})

watch(effectiveCollapsed, collapsed => {
	if (!collapsed) adjustTextareaHeight()
	nextTick(() => {
		emit('resize')
		requestAnimationFrame(() => emit('resize'))
	})
})

watch([showBody, showHeader], () => {
	nextTick(() => {
		emit('resize')
		requestAnimationFrame(() => emit('resize'))
	})
})

watch(textArea, el => {
	if (el) adjustTextareaHeight()
})

watch(isFocused, focused => {
	if (focused) adjustTextareaHeight()
	else colorsOpen.value = false
	nextTick(() => {
		emit('resize')
		requestAnimationFrame(() => emit('resize'))
	})
})

function adjustTextareaHeight() {
	const resize = () => {
		if (textArea.value) {
			textArea.value.style.height = 'auto'
			textArea.value.style.height = `${Math.max(28, textArea.value.scrollHeight)}px`
		}
		emit('resize')
	}
	nextTick(() => {
		resize()
		requestAnimationFrame(resize)
	})
}

onMounted(() => {
	adjustTextareaHeight()
	window.addEventListener('resize', adjustTextareaHeight)
	nextTick(() => emit('resize'))
})

onUnmounted(() => {
	window.removeEventListener('resize', adjustTextareaHeight)
})

function focusControl(control, caret) {
	if (!(control instanceof HTMLElement)) return false
	control.focus()
	if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
		const pos = caret === 'end' ? control.value.length : caret === 'start' ? 0 : Math.max(0, Math.min(caret ?? 0, control.value.length))
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}

function onTitleFocus() {
	if (props.readonly) return
	isFocused.value = true
}

function onTextFocus() {
	if (props.readonly) return
	isFocused.value = true
	userWantsText.value = true
}

function onBlur(event) {
	// If focus is still within this callout row, remain focused
	const row = event.currentTarget
	const target = event.relatedTarget
	if (target instanceof Node && row?.contains(target)) {
		return
	}
	setTimeout(() => {
		if (!row?.contains(document.activeElement)) {
			isFocused.value = false
			colorsOpen.value = false
			if (!effectiveHasText.value) {
				userWantsText.value = false
			}
		}
	}, 10)
}

function onTitleInput(event) {
	emit('title', event.target.value)
}

function onTextInput(event) {
	emit('text', event.target.value)
	adjustTextareaHeight()
}

function toggleFold() {
	if (!canFold.value) return
	if (props.readonly) readOnlyCollapsed.value = !effectiveCollapsed.value
	else emit('toggle-fold')
}

function onRowClick(event) {
	if (props.readonly) return
	if (event.target.closest('input, textarea, button, .callout-color-picker')) {
		return
	}
	if (!showHeader.value) {
		textArea.value?.focus()
	}
}

function chooseColor(colorId) {
	emit('color', colorId)
	colorsOpen.value = false
	if (titleInput.value && hasTitle.value) {
		titleInput.value.focus()
	} else if (textArea.value) {
		textArea.value.focus()
	} else {
		titleInput.value?.focus()
	}
}

function focusAdjacentNeighbor(from, direction) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	return focusLineEdge(sibling, direction < 0 ? 'end' : 'start')
}

function moveWithArrows(event) {
	if (props.readonly || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return false
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const isTitle = event.target === titleInput.value
	const isText = event.target === textArea.value
	const button = event.target instanceof Element ? event.target.closest('.callout-fold-btn, .callout-color-btn, .callout-add-btn, .callout-paragraph-btn, .callout-delete-btn') : null
	if (!isTitle && !isText && !button) return false

	if (horizontal && isTitle) {
		const collapsed = titleInput.value.selectionStart != null && titleInput.value.selectionStart === titleInput.value.selectionEnd
		const atStart = collapsed && titleInput.value.selectionStart === 0
		const atEnd = collapsed && titleInput.value.selectionStart === titleInput.value.value.length
		if (forward ? !atEnd : !atStart) return false
	}

	if (horizontal && isText) {
		const collapsed = textArea.value.selectionStart != null && textArea.value.selectionStart === textArea.value.selectionEnd
		const atStart = collapsed && textArea.value.selectionStart === 0
		const atEnd = collapsed && textArea.value.selectionStart === textArea.value.value.length
		if (forward ? !atEnd : !atStart) return false
	}

	if (vertical && isText) {
		const selStart = textArea.value.selectionStart ?? 0
		const val = textArea.value.value
		const firstLineEnd = val.indexOf('\n')
		const isFirstLine = firstLineEnd === -1 || selStart <= firstLineEnd
		const lastLineStart = val.lastIndexOf('\n')
		const isLastLine = lastLineStart === -1 || selStart > lastLineStart
		if (direction < 0 && isFirstLine) {
			event.preventDefault()
			if (showHeader.value && titleInput.value) {
				focusControl(titleInput.value, 'end')
			} else {
				if (!focusAdjacentNeighbor(event.currentTarget, direction)) emit('leave', direction)
			}
			return true
		}
		if (direction > 0 && isLastLine) {
			event.preventDefault()
			if (!focusAdjacentNeighbor(event.currentTarget, direction)) emit('leave', direction)
			return true
		}
		return false
	}

	if (vertical && isTitle) {
		event.preventDefault()
		if (direction > 0 && showBody.value && textArea.value) {
			focusControl(textArea.value, 'start')
			return true
		}
		if (!focusAdjacentNeighbor(event.currentTarget, direction)) emit('leave', direction)
		return true
	}

	if (horizontal) {
		const row = event.currentTarget
		const controls = [
			showHeader.value ? titleInput.value : null,
			showHeader.value ? row.querySelector('.callout-color-btn') : null,
			showHeader.value ? row.querySelector('.callout-add-btn') : null,
			showHeader.value ? row.querySelector('.callout-paragraph-btn') : null,
			showHeader.value ? row.querySelector('.callout-delete-btn') : null,
			canFold.value ? foldButton.value : null,
			showBody.value ? textArea.value : null,
		].filter(control => control instanceof HTMLElement && !control.disabled)

		const current = event.target instanceof HTMLElement ? (event.target.closest('button, input, textarea') || event.target) : null
		const index = controls.indexOf(current)
		if (index < 0) return false
		const neighbor = controls[index + direction]
		event.preventDefault()
		if (neighbor instanceof HTMLInputElement || neighbor instanceof HTMLTextAreaElement) {
			focusControl(neighbor, forward ? 'start' : 'end')
		} else if (neighbor instanceof HTMLElement) {
			neighbor.focus()
		} else if (!focusAdjacentNeighbor(row, direction)) {
			emit('leave', direction)
		}
		return true
	}

	if (vertical && button) {
		event.preventDefault()
		if (direction > 0 && showBody.value && textArea.value) {
			focusControl(textArea.value, 'start')
			return true
		}
		if (!focusAdjacentNeighbor(event.currentTarget, direction)) emit('leave', direction)
		return true
	}

	return false
}

function keydown(event) {
	if (moveWithArrows(event)) return
	const button = event.target instanceof Element ? event.target.closest('.callout-fold-btn, .callout-color-btn, .callout-add-btn, .callout-paragraph-btn, .callout-delete-btn') : null
	if (button && (event.key === 'Enter' || event.key === ' ') && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault()
		button.click()
		return
	}
	if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
	} else if (event.key === 'Enter' && event.target === titleInput.value && !event.shiftKey) {
		event.preventDefault()
		if (!effectiveCollapsed.value) {
			userWantsText.value = true
			nextTick(() => {
				if (textArea.value) {
					focusControl(textArea.value, 'start')
				} else {
					emit('leave', 1)
				}
			})
		} else {
			emit('leave', 1)
		}
	} else if (event.key === 'Escape') {
		event.preventDefault()
		colorsOpen.value = false
		if (!effectiveHasText.value) {
			userWantsText.value = false
		}
		const focused = event.target instanceof HTMLElement ? event.target.closest('.callout-title, .callout-text, button') : null
		;(focused || titleInput.value)?.blur()
	}
}

defineExpose({
	focus: (field = 'title') => {
		if (field === 'text') {
			userWantsText.value = true
			nextTick(() => {
				if (textArea.value) {
					textArea.value.focus()
					textArea.value.select()
				}
			})
		} else if (titleInput.value) {
			titleInput.value.focus()
			titleInput.value.select()
		} else if (textArea.value) {
			userWantsText.value = true
			nextTick(() => {
				if (textArea.value) {
					textArea.value.focus()
					textArea.value.select()
				}
			})
		}
	},
})
</script>

<template>
	<div
		class="callout-row"
		:class="[
			'row-color-' + color,
			{
				'is-readonly': readonly,
				'is-quote': isQuoteType(type),
				'is-collapsed': effectiveCollapsed,
				'is-focused': isFocused,
				'has-text': effectiveHasText,
			},
		]"
		:data-callout-line="lineId"
		@click="onRowClick"
		@focusout="onBlur"
		@keydown.stop="keydown"
		@copy.stop
		@cut.stop
		@paste.stop
		@beforeinput.stop>
		<div v-if="showHeader" class="callout-header">
			<span class="callout-tools">
				<span class="callout-title-field element-title-field">
					<span class="callout-title-measure" aria-hidden="true">{{ measure }}</span>
					<NcTextField
						:ref="field => titleInput = field?.$el.querySelector('input')"
						class="element-title-editor"
						input-class="callout-title"
						:label="t('cocalculator', 'Label')"
						type="text"
						:model-value="title"
						:readonly="readonly"
						:placeholder="placeholder"
						maxlength="180"
						autocomplete="off"
						spellcheck="false"
						:aria-label="title.trim() ? t('cocalculator', 'Callout label: {title}', { title: title.trim() }, { escape: false }) : t('cocalculator', 'Callout label')"
						@input="onTitleInput"
						@focus="onTitleFocus" />
				</span>
				<span v-if="!readonly" class="callout-actions" role="toolbar" :aria-label="t('cocalculator', 'Callout actions')">
					<span class="callout-color-wrap">
						<button
							type="button"
							class="callout-color-btn"
							:title="t('cocalculator', 'Change color')"
							:aria-label="t('cocalculator', 'Change color')"
							:aria-expanded="colorsOpen"
							tabindex="0"
							@mousedown.prevent
							@click.stop="colorsOpen = !colorsOpen">
							<PaletteOutlineIcon :size="18" aria-hidden="true" />
						</button>
						<span v-if="colorsOpen" class="callout-color-picker" role="group" :aria-label="t('cocalculator', 'Choose color')">
							<button
								v-for="c in MENU_COLORS"
								:key="c.id"
								type="button"
								class="callout-color-swatch"
								:class="'row-color-' + c.id"
								:aria-pressed="color === c.id"
								:title="c.label"
								:aria-label="c.label"
								@mousedown.prevent
								@click.stop="chooseColor(c.id)">
								<CheckIcon v-if="color === c.id" :size="14" aria-hidden="true" />
							</button>
						</span>
					</span>
					<button
						type="button"
						class="callout-add-btn"
						:title="t('cocalculator', 'Add callout below')"
						:aria-label="t('cocalculator', 'Add callout below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('add-below')">
						<PlusIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="callout-paragraph-btn"
						:title="t('cocalculator', 'Insert paragraph below')"
						:aria-label="t('cocalculator', 'Insert paragraph below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('paragraph')">
						<KeyboardReturnIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="callout-delete-btn"
						:title="t('cocalculator', 'Delete callout')"
						:aria-label="t('cocalculator', 'Delete callout')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('remove')">
						<DeleteOutlineIcon :size="18" aria-hidden="true" />
					</button>
				</span>
			</span>
			<button
				v-if="canFold"
				ref="foldButton"
				type="button"
				class="callout-fold-btn"
				:aria-expanded="!effectiveCollapsed"
				:title="effectiveCollapsed ? t('cocalculator', 'Expand callout') : t('cocalculator', 'Collapse callout')"
				:aria-label="effectiveCollapsed ? t('cocalculator', 'Expand callout') : t('cocalculator', 'Collapse callout')"
				tabindex="0"
				@mousedown.prevent
				@click.stop="toggleFold">
				<ChevronRightIcon v-if="effectiveCollapsed" :size="18" aria-hidden="true" />
				<ChevronDownIcon v-else :size="18" aria-hidden="true" />
			</button>
		</div>
		<div
			v-if="showBody"
			class="callout-body">
			<textarea
				ref="textArea"
				class="callout-text"
				:value="text"
				:readonly="readonly"
				:placeholder="readonly ? '' : t('cocalculator', 'Text (optional)')"
				rows="1"
				spellcheck="false"
				autocomplete="off"
				:aria-label="title.trim() ? t('cocalculator', 'Callout content for {title}', { title: title.trim() }, { escape: false }) : t('cocalculator', 'Callout content')"
				@input="onTextInput"
				@focus="onTextFocus" />
		</div>
	</div>
</template>
