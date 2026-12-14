<script setup>
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, watch } from 'vue'
import TableOfContents from 'vue-material-design-icons/TableOfContents.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import { focusLineEdge } from './services/line-focus.js'

const props = defineProps({
	lineId: { type: String, required: true },
	title: { type: String, default: '' },
	collapsed: { type: Boolean, default: false },
	headings: { type: Array, default: () => [] },
	readonly: { type: Boolean, default: false },
})

const emit = defineEmits(['title', 'toggle-fold', 'jump', 'paragraph', 'remove', 'leave', 'history'])

const titleInput = ref(null)
const title = computed(() => props.title ?? '')
const displayTitle = computed(() => title.value || '')
const placeholder = computed(() => t('cocalculator', 'Table of contents'))
const measure = computed(() => displayTitle.value || placeholder.value || '\u00a0')
const hasHeadings = computed(() => props.headings.length > 0)

watch(() => props.title, value => {
	if (titleInput.value && document.activeElement !== titleInput.value && titleInput.value.value !== (value || '')) {
		titleInput.value.value = value || ''
	}
})

function focusControl(control, caret = 'end') {
	if ((!(control instanceof HTMLElement) && !(control instanceof SVGElement)) || control.disabled) return false
	control.focus()
	if (control instanceof HTMLInputElement) {
		const pos = caret === 'start' ? 0 : control.value.length
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}

function openTitle() {
	if (props.readonly || document.activeElement === titleInput.value) return
	focusControl(titleInput.value, 'end')
}

function moveWithArrows(event) {
	if (props.readonly || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return false
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const input = event.target === titleInput.value ? titleInput.value : null
	const item = event.target instanceof Element ? event.target.closest('.toc-item') : null
	const button = event.target instanceof Element ? event.target.closest('.toc-actions button, .toc-fold-btn') : null
	if (!input && !button && !item) return false

	if (horizontal && input) {
		const collapsed = input.selectionStart != null && input.selectionStart === input.selectionEnd
		if (!collapsed || input.selectionStart !== (forward ? input.value.length : 0)) return false
	}

	const row = event.currentTarget
	const line = row.closest('.cm-line')
	const sibling = forward ? line?.nextElementSibling : line?.previousElementSibling

	event.preventDefault()

	if (horizontal) {
		if (item) {
			if (!focusLineEdge(sibling, forward ? 'start' : 'end')) emit('leave', direction)
			return true
		}
		const actionSelectors = ['.toc-paragraph-btn', '.toc-delete-btn', '.toc-fold-btn']
		const controls = [titleInput.value, ...actionSelectors.map(selector => row.querySelector(selector))].filter(control => control instanceof HTMLElement && !control.disabled)
		const current = input || button
		const index = controls.indexOf(current)
		if (index >= 0) {
			const neighbor = controls[index + direction]
			if (focusControl(neighbor, forward ? 'start' : 'end')) return true
		}
	}

	if (vertical) {
		const items = [...row.querySelectorAll('.toc-item')].filter(el => el instanceof HTMLElement && !el.disabled)
		if (item) {
			const itemIndex = items.indexOf(item)
			if (direction < 0) {
				if (itemIndex > 0) {
					focusControl(items[itemIndex - 1])
					return true
				}
				if (focusControl(titleInput.value, 'end')) return true
			} else {
				if (itemIndex >= 0 && itemIndex < items.length - 1) {
					focusControl(items[itemIndex + 1])
					return true
				}
				if (!focusLineEdge(sibling, 'start')) emit('leave', 1)
				return true
			}
		} else if (input || button) {
			if (direction > 0 && !props.collapsed && items.length > 0) {
				if (focusControl(items[0])) return true
			}
		}
	}

	if (!focusLineEdge(sibling, forward ? 'start' : 'end')) emit('leave', direction)
	return true
}

function keydown(event) {
	if (moveWithArrows(event)) return
	if (event.isComposing) return
	const button = event.target instanceof Element ? event.target.closest('.toc-actions button, .toc-fold-btn, .toc-icon-btn') : null
	if (button && ['Enter', ' '].includes(event.key) && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault()
		button.click()
		return
	}
	if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
	} else if (event.key === 'Escape') {
		event.preventDefault()
		const focused = event.target instanceof HTMLElement ? event.target.closest('.toc-title, .toc-actions button, .toc-fold-btn, .toc-icon-btn') : null
		;(focused || titleInput.value)?.blur()
	} else if (event.key === 'Enter' && event.target === titleInput.value) {
		event.preventDefault()
		emit('leave', 1)
	}
}

function handleJump(lineNumber) {
	emit('jump', lineNumber)
}

defineExpose({ focus: () => { titleInput.value?.focus(); titleInput.value?.select() } })
</script>

<template>
	<div
		class="cocalculator-toc-card"
		:class="{ 'is-collapsed': collapsed }"
		role="region"
		:aria-label="displayTitle ? t('cocalculator', 'Table of contents: {title}', { title: displayTitle }, { escape: false }) : t('cocalculator', 'Table of contents')"
		:data-toc-line="lineId"
		tabindex="-1"
		@keydown.stop="keydown"
		@beforeinput.stop
		@paste.stop
		@cut.stop
		@copy.stop>
		<div class="toc-header">
			<button
				v-if="!readonly"
				type="button"
				class="toc-icon-btn"
				:title="t('cocalculator', 'Edit table of contents label')"
				:aria-label="t('cocalculator', 'Edit table of contents label')"
				tabindex="-1"
				@mousedown.prevent
				@click.stop="openTitle">
				<TableOfContents :size="20" aria-hidden="true" />
			</button>
			<TableOfContents v-else class="toc-icon" :size="20" aria-hidden="true" />

			<span class="toc-title-field element-title-field">
				<span class="toc-title-measure" aria-hidden="true">{{ measure }}</span>
				<NcTextField
					:ref="field => titleInput = field?.$el.querySelector('input')"
					class="element-title-editor"
					input-class="toc-title"
					:label="t('cocalculator', 'Label')"
					type="text"
					:model-value="displayTitle"
					:readonly="readonly"
					:placeholder="placeholder"
					:title="readonly ? (displayTitle || placeholder) : t('cocalculator', 'Edit table of contents label')"
					:aria-label="t('cocalculator', 'Table of contents label')"
					maxlength="180"
					autocomplete="off"
					spellcheck="false"
					@input="emit('title', $event.target.value)" />
			</span>

			<div v-if="!readonly" class="toc-actions">
				<button
					type="button"
					class="toc-action-btn toc-paragraph-btn"
					:title="t('cocalculator', 'Insert paragraph below')"
					:aria-label="t('cocalculator', 'Insert paragraph below')"
					tabindex="0"
					@mousedown.prevent
					@click.stop="emit('paragraph')">
					<KeyboardReturnIcon :size="18" aria-hidden="true" />
				</button>
				<button
					type="button"
					class="toc-action-btn toc-delete-btn"
					:title="t('cocalculator', 'Delete table of contents')"
					:aria-label="t('cocalculator', 'Delete table of contents')"
					tabindex="0"
					@mousedown.prevent
					@click.stop="emit('remove')">
					<DeleteOutlineIcon :size="18" aria-hidden="true" />
				</button>
			</div>

			<button
				type="button"
				class="toc-fold-btn"
				:title="collapsed ? t('cocalculator', 'Expand table of contents') : t('cocalculator', 'Collapse table of contents')"
				:aria-label="collapsed ? t('cocalculator', 'Expand table of contents') : t('cocalculator', 'Collapse table of contents')"
				tabindex="0"
				@mousedown.prevent
				@click.stop="emit('toggle-fold')">
				<ChevronRightIcon v-if="collapsed" :size="18" aria-hidden="true" />
				<ChevronDownIcon v-else :size="18" aria-hidden="true" />
			</button>
		</div>

		<div v-if="!collapsed" class="toc-content">
			<div v-if="!hasHeadings" class="toc-empty">
				{{ t('cocalculator', 'No headings yet. Use #, ## or ### to create a heading.') }}
			</div>
			<ul v-else class="toc-list">
				<li v-for="heading in headings" :key="`${heading.lineNumber}-${heading.id || heading.title}`">
					<button
						type="button"
						class="toc-item"
						:class="`toc-level-${heading.level}`"
						:style="{ '--toc-depth': heading.level - 1 }"
						:aria-label="t('cocalculator', 'Jump to section {title} (line {line})', { title: heading.title, line: heading.lineNumber }, { escape: false })"
						@click="handleJump(heading.lineNumber)">
						<span class="toc-item-marker" aria-hidden="true" />
						<span class="toc-item-title">{{ heading.title }}</span>
						<span class="toc-item-line" aria-hidden="true">{{ t('cocalculator', 'Line {line}', { line: heading.lineNumber }) }}</span>
					</button>
				</li>
			</ul>
		</div>
	</div>
</template>
