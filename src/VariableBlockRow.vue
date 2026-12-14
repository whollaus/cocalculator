<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { translate as t, translatePlural as n } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextArea from '@nextcloud/vue/components/NcTextArea'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import VariableIcon from 'vue-material-design-icons/Variable.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import { MAX_LINE_CHARS } from './document.js'
import { newVariableEntry, variableEntryId } from './services/variable-blocks.js'

const props = defineProps({
	lineId: { type: String, required: true },
	block: { type: Object, required: true },
	results: { type: Array, required: true },
	readonly: Boolean,
	save: { type: Function, required: true },
	complete: { type: Function, required: true },
})
const emit = defineEmits(['add-below', 'paragraph', 'remove', 'leave', 'rename', 'resize', 'history'])
const root = ref(null)
const temporaryFold = ref(null)
const folded = computed(() => temporaryFold.value ?? props.block.collapsed)
const foldLabel = computed(() => folded.value ? t('cocalculator', 'Expand variable block') : t('cocalculator', 'Collapse variable block'))
// The plus opens one empty row. The first input gives it a place in the sheet.
const emptyRow = ref(null)
const hasContent = entry => Boolean(entry.name.trim() || entry.expression.trim())
const suggestions = ref(null)
const choice = ref(0)
const titleLabel = t('cocalculator', 'Variables')
const editLabel = t('cocalculator', 'Edit variable block label')
const addBlockLabel = t('cocalculator', 'Add variable block below')
const paragraphLabel = t('cocalculator', 'Insert paragraph below')
const deleteBlockLabel = t('cocalculator', 'Delete variable block')
const valueLabel = t('cocalculator', 'Value or formula')
const editing = ref(null)
// Keep old empty placeholders out of the list without changing the saved source.
// A field being cleared stays mounted until the user leaves that entry.
const rows = computed(() => {
	const saved = props.block.entries.flatMap((entry, index) => hasContent(entry) || editing.value === entry.id
		? [{ entry, result: props.results[index] || {} }] : [])
	if (emptyRow.value && !saved.some(({ entry }) => entry.id === emptyRow.value.id)) saved.push({ entry: emptyRow.value, result: {} })
	return saved
})
const feedback = computed(() => rows.value.map(({ entry, result }) => {
	if (suggestions.value?.entryId === entry.id) return { nameError: result.nameError }
	if (!props.readonly && !entry.expression.trim() && (!hasContent(entry) || editing.value === entry.id) && !result.nameError) {
		return { hint: t('cocalculator', 'Try a number like 85, a formula like 2 * 85 or text like "Hello".') }
	}
	return result
}))
const errors = computed(() => feedback.value.filter(entry => entry.nameError || entry.valueError).length)

watch([() => props.lineId, () => props.readonly, () => props.block.collapsed], () => { temporaryFold.value = null })
watch([() => props.lineId, () => props.readonly, folded], () => { emptyRow.value = null })
watch(() => emptyRow.value?.id, (id, _, onCleanup) => {
	if (!id) return
	const outside = ({ target }) => {
		if (root.value?.contains(target) && (target.closest('.variable-add') || target.closest('[data-entry-id]')?.dataset.entryId === id)) return
		emptyRow.value = null
	}
	// Wait for the click so collapsing the row cannot move the target between press and release.
	document.addEventListener('click', outside, true)
	onCleanup(() => document.removeEventListener('click', outside, true))
})

let observer
onMounted(() => {
	observer = new ResizeObserver(() => emit('resize'))
	observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

function setFold(closed) {
	if (props.readonly) temporaryFold.value = closed
	else if (props.save({ collapsed: closed })) temporaryFold.value = null
}
function openTitle() {
	const input = root.value.querySelector('.variable-title')
	if (props.readonly || document.activeElement === input) return
	input.focus()
	input.setSelectionRange(input.value.length, input.value.length)
}
function focusEntry(id, field = 'name') {
	nextTick(() => {
		const input = root.value?.querySelector('[data-entry-id="' + CSS.escape(id) + '"] .variable-' + field)
		if (input) { input.focus(); input.select() }
		else root.value?.querySelector('.variable-add')?.focus()
	})
}
function reveal(id) {
	// Jumping to a source must not change the saved preference.
	if (folded.value) temporaryFold.value = false
	focusEntry(id, 'expression')
}
function focusAdd() {
	nextTick(() => root.value?.querySelector('.variable-add')?.focus())
}
function add() {
	if (props.readonly || folded.value) return
	emptyRow.value ??= newVariableEntry()
	focusEntry(emptyRow.value.id)
}
function remove(id) {
	const entries = props.block.entries.filter(entry => entry.id !== id)
	const index = rows.value.findIndex(row => row.entry.id === id)
	const next = rows.value[index + 1] || rows.value[index - 1]
	if (props.save({ entries })) focusEntry(next?.entry.id || '')
}
function edit(event, entry, field) {
	const input = event.target
	const value = input.value.replace(/[\r\n\u2028\u2029]+/g, ' ')
	if (value !== input.value) input.value = value
	if (entry && entry === emptyRow.value) {
		const next = { ...entry, [field]: value }
		if (!hasContent(next)) emptyRow.value = next
		else if (props.save({ entries: [...props.block.entries.filter(hasContent), next] })) emptyRow.value = null
		else input.value = entry[field]
	} else {
		const patch = entry ? { entries: props.block.entries.map(item => item.id === entry.id ? { ...item, [field]: value } : item) } : { title: value }
		if (!props.save(patch, true)) input.value = entry ? entry[field] : props.block.title
	}
	suggestions.value = null
	if (field !== 'expression' || event.isComposing) return
	const match = props.complete(value, input.selectionStart)
	if (match && match.options.some(item => item.label !== match.prefix)) {
		suggestions.value = { ...match, entryId: entry.id }
		choice.value = 0
	}
}
function accept(index) {
	const { from, to, options, entryId } = suggestions.value
	const entry = rows.value.find(row => row.entry.id === entryId)?.entry
	const input = root.value.querySelector('.variable-expression:focus')
	if (!input || !entry) return
	input.setRangeText(options[index].label, from, to, 'end')
	edit({ target: input }, entry, 'expression')
	suggestions.value = null
}
function focusOut(event) {
	editing.value = event.relatedTarget?.closest?.('[data-entry-id]')?.dataset.entryId ?? null
	suggestions.value = null
}
function keydown(event) {
	if (event.isComposing || event.altKey || event.defaultPrevented) return
	const { key, target } = event
	if (event.ctrlKey || event.metaKey) {
		if (!props.readonly && ['z', 'y'].includes(key.toLowerCase())) {
			event.preventDefault()
			emit('history', event.shiftKey || key.toLowerCase() === 'y' ? 'redo' : 'undo')
		}
		return
	}
	if (event.shiftKey) return
	if (event.key === 'Escape' && dismiss()) { event.preventDefault(); return }
	const match = suggestions.value
	if (match) {
		if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(key)) {
			event.preventDefault()
			if (key === 'Enter') accept(choice.value)
			else if (key === 'Escape') suggestions.value = null
			else choice.value = (choice.value + (key === 'ArrowDown' ? 1 : -1) + match.options.length) % match.options.length
			return
		}
		if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) suggestions.value = null
	}
	const id = target.closest('[data-entry-id]')?.dataset.entryId
	const entries = rows.value.map(row => row.entry)
	const row = entries.findIndex(entry => entry.id === id)
	const field = target.classList.contains('variable-name') ? 'name' : 'expression'
	if (key === 'ArrowLeft' || key === 'ArrowRight') {
		const next = key === 'ArrowRight'
		if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
			if (target.selectionStart !== target.selectionEnd || target.selectionStart !== (next ? target.value.length : 0)) return
		}
		event.preventDefault()
		const controls = [...root.value.querySelectorAll('.variable-title, textarea, button:not([tabindex="-1"])')]
		const adjacent = controls[controls.indexOf(target) + (next ? 1 : -1)]
		if (!adjacent) { emit('leave', next ? 1 : -1); return }
		adjacent.focus()
		if (adjacent.setSelectionRange) {
			const position = next ? 0 : adjacent.value.length
			adjacent.setSelectionRange(position, position)
		}
	} else if (key === 'F2' && id && id !== emptyRow.value?.id && !props.readonly) {
		event.preventDefault()
		emit('rename', variableEntryId(props.lineId, id))
	} else if (key === 'Enter' && !target.closest('button')) {
		event.preventDefault()
		if (props.readonly) return
		if (!id && folded.value) setFold(false)
		if (id && field === 'name') focusEntry(id, 'expression')
		else if (entries[row + 1]) focusEntry(entries[row + 1].id)
		else focusAdd()
	} else if (key === 'ArrowUp' || key === 'ArrowDown') {
		const step = key === 'ArrowDown' ? 1 : -1
		if (target instanceof HTMLTextAreaElement && (target.selectionStart !== target.selectionEnd
			|| (step < 0 ? target.selectionStart > 0 : target.selectionEnd < target.value.length))) return
		event.preventDefault()
		const index = target.closest('.variable-add') ? entries.length : row
		if (!folded.value && entries[index + step]) focusEntry(entries[index + step].id, id ? field : 'name')
		else if (step < 0 && index === 0) root.value.querySelector('.variable-title')?.focus()
		else if (step > 0 && !folded.value && !props.readonly && index < entries.length) focusAdd()
		else emit('leave', step)
	}
}
function dismiss() {
	if (suggestions.value) suggestions.value = null
	else if (emptyRow.value && document.activeElement?.closest('[data-entry-id]')?.dataset.entryId === emptyRow.value.id) {
		emptyRow.value = null
		focusAdd()
	} else return false
	return true
}
defineExpose({ reveal, dismiss })
</script>

<template>
	<div ref="root" class="variable-block"
		@keydown.stop="keydown" @focusout="focusOut" @copy.stop @cut.stop @paste.stop @beforeinput.stop>
		<div class="variable-header">
			<button v-if="!readonly" type="button" class="variable-icon-btn" :title="editLabel" :aria-label="editLabel"
				tabindex="-1" @mousedown.prevent @click.stop="openTitle">
				<VariableIcon :size="18" aria-hidden="true" />
			</button>
			<VariableIcon v-else class="variable-block-icon" :size="18" aria-hidden="true" />
			<span class="variable-title-field element-title-field">
				<span class="variable-title-measure" aria-hidden="true">{{ block.title || titleLabel }}</span>
				<NcTextField class="element-title-editor" input-class="variable-title"
					:label="t('cocalculator', 'Label')" :aria-label="t('cocalculator', 'Variable block title')" :model-value="block.title"
					:placeholder="titleLabel" :title="readonly ? (block.title || titleLabel) : editLabel"
					:readonly="readonly" size="1" maxlength="180" autocomplete="off" spellcheck="false"
					@input="edit($event, null, 'title')" />
			</span>
			<span v-if="!readonly" class="variable-actions">
				<button type="button" class="variable-add-btn" :title="addBlockLabel" :aria-label="addBlockLabel"
					@mousedown.prevent @click.stop="emit('add-below')">
					<PlusIcon :size="18" aria-hidden="true" />
				</button>
				<button type="button" class="variable-paragraph-btn" :title="paragraphLabel" :aria-label="paragraphLabel"
					@mousedown.prevent @click.stop="emit('paragraph')">
					<KeyboardReturnIcon :size="18" aria-hidden="true" />
				</button>
				<button type="button" class="variable-delete-btn" :title="deleteBlockLabel" :aria-label="deleteBlockLabel"
					@mousedown.prevent @click.stop="emit('remove')">
					<DeleteOutlineIcon :size="18" aria-hidden="true" />
				</button>
			</span>
			<span v-if="errors" class="variable-error" role="status">{{ n('cocalculator', '%n error', '%n errors', errors) }}</span>
			<button type="button" class="variable-fold" :aria-expanded="!folded"
				:aria-label="foldLabel" :title="foldLabel" @click="setFold(!folded)">
				<ChevronRightIcon v-if="folded" :size="18" aria-hidden="true" />
				<ChevronDownIcon v-else :size="18" aria-hidden="true" />
			</button>
		</div>
		<template v-if="!folded">
			<table v-if="rows.length" :aria-label="block.title || titleLabel">
				<thead><tr><th scope="col">{{ t('cocalculator', 'Name') }}</th><th scope="col">{{ valueLabel }}</th><th v-if="!readonly" scope="col" class="variable-action-column" :aria-label="t('cocalculator', 'Actions')" /></tr></thead>
				<tbody>
					<tr v-for="({ entry }, index) in rows" :key="entry.id" :data-entry-id="entry.id">
						<td>
							<NcTextArea class="table-cell-field" input-class="variable-cell-input variable-name" :rows="1" resize="none"
								:model-value="entry.name" :maxlength="MAX_LINE_CHARS" :readonly="readonly"
								:label="t('cocalculator', 'Name')" :placeholder="t('cocalculator', 'e.g. price')"
								:aria-label="t('cocalculator', 'Variable name {number}', { number: index + 1 })"
								:helper-text="feedback[index].nameError" :error="!!feedback[index].nameError" :aria-invalid="!!feedback[index].nameError"
								spellcheck="false" autocomplete="off" autocapitalize="off" @focus="editing = entry.id" @input="edit($event, entry, 'name')" />
						</td>
						<td>
							<div class="variable-value">
								<NcTextArea class="table-cell-field" input-class="variable-cell-input variable-expression" :rows="1" resize="none"
									:model-value="entry.expression" :maxlength="MAX_LINE_CHARS" :readonly="readonly"
									:label="t('cocalculator', 'Value')" :placeholder="t('cocalculator', 'e.g. 85 EUR')"
									:aria-label="t('cocalculator', 'Value or formula for {name}', { name: entry.name || index + 1 }, { escape: false })"
									:aria-describedby="feedback[index].preview ? 'variable-result-' + lineId + '-' + entry.id : undefined"
									:helper-text="feedback[index].valueError || feedback[index].hint" :error="!!feedback[index].valueError" :aria-invalid="!!feedback[index].valueError"
									spellcheck="false" autocomplete="off" autocapitalize="off" @focus="editing = entry.id"
									@input="edit($event, entry, 'expression')" @click="suggestions = null" />
								<span v-if="feedback[index].preview" :id="'variable-result-' + lineId + '-' + entry.id" class="variable-preview">= {{ feedback[index].preview }}</span>
							</div>
							<div v-if="suggestions?.entryId === entry.id" class="variable-suggestions" role="listbox">
								<div v-for="(option, i) of suggestions.options" :key="option.label" role="option" :aria-selected="choice === i"
									@mousedown.prevent @click="accept(i)">{{ option.label }} · {{ option.value }}</div>
							</div>
						</td>
						<td v-if="!readonly">
							<NcButton v-if="hasContent(entry)" class="variable-remove" variant="tertiary"
								:aria-label="t('cocalculator', 'Remove variable {name}', { name: entry.name || index + 1 }, { escape: false })"
								@click="remove(entry.id)">
								<template #icon><DeleteOutlineIcon :size="18" /></template>
							</NcButton>
						</td>
					</tr>
				</tbody>
			</table>
			<NcButton v-if="!readonly" class="variable-add" variant="tertiary"
				:aria-label="t('cocalculator', 'Add variable')" :title="t('cocalculator', 'Add variable')" @click="add">
				<template #icon><PlusIcon :size="20" /></template>
			</NcButton>
		</template>
	</div>
</template>
