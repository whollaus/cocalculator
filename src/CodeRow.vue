<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
import { EditorSelection, EditorState, StateEffect, StateField, Transaction } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, drawSelection, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { insertNewlineKeepIndent } from '@codemirror/commands'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import CodeTagsIcon from 'vue-material-design-icons/CodeTags.vue'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import { copyText } from './services/clipboard.js'
import { CODE_LANGUAGES, DEFAULT_CODE_LANGUAGE, codeHighlightRanges, highlightCode } from './services/code-rows.js'
import { focusLineEdge } from './services/line-focus.js'
import { showError } from './services/notifications.js'

const props = defineProps({
	lineId: { type: String, required: true },
	language: { type: String, required: true },
	text: { type: String, default: '' },
	editing: { type: Boolean, default: false },
	readonly: { type: Boolean, default: false },
})
const emit = defineEmits(['edit', 'close', 'dismiss', 'text', 'language', 'add-below', 'paragraph', 'remove', 'leave', 'history'])
const mount = ref(null)
const copied = ref(false)
let copiedTimer = 0
const tokens = computed(() => highlightCode(props.language, props.text))
const copyLabel = computed(() => copied.value ? t('cocalculator', 'Copied') : t('cocalculator', 'Copy code'))
let editor = null
let syncing = false
let pendingCompose = false
let initialLanguage = DEFAULT_CODE_LANGUAGE
let newlineAt = 0

const setLanguage = StateEffect.define()
const languageField = StateField.define({
	create: () => initialLanguage,
	update(value, transaction) {
		for (const effect of transaction.effects) if (effect.is(setLanguage)) return effect.value
		return value
	},
})

function highlightDecorations(state) {
	const ranges = codeHighlightRanges(state.field(languageField), state.doc.toString())
	if (!ranges.length) return Decoration.none
	return Decoration.set(ranges.map(range => Decoration.mark({ class: `code-token code-token-${range.type}` }).range(range.from, range.to)))
}

const highlightPlugin = ViewPlugin.fromClass(class {
	constructor(view) { this.decorations = highlightDecorations(view.state) }
	update(update) {
		if (update.docChanged || update.transactions.some(transaction => transaction.effects.some(effect => effect.is(setLanguage)))) {
			this.decorations = highlightDecorations(update.state)
		}
	}
}, { decorations: plugin => plugin.decorations })

function keepIndent(view) {
	newlineAt = Date.now()
	return insertNewlineKeepIndent(view)
}
function indentCode({ state, dispatch }) {
	dispatch(state.update(state.changeByRange(range => ({
		changes: { from: range.from, to: range.to, insert: '\t' },
		range: EditorSelection.cursor(range.from + 1),
	})), { scrollIntoView: false, userEvent: 'input' }))
	return true
}

function outdentCode({ state, dispatch }) {
	let changed = false
	const spec = state.changeByRange(range => {
		const line = state.doc.lineAt(range.from)
		const remove = line.text.startsWith('\t') ? 1 : line.text.startsWith('    ') ? 4 : 0
		if (!remove) return { range }
		changed = true
		const shift = pos => pos > line.from ? Math.max(line.from, pos - remove) : pos
		return {
			changes: { from: line.from, to: line.from + remove },
			range: EditorSelection.range(shift(range.anchor), shift(range.head)),
		}
	})
	if (changed) dispatch(state.update(spec, { scrollIntoView: false, userEvent: 'input' }))
	return true
}

function publishChange() {
	if (!editor || syncing || editor.composing) return
	const range = editor.state.selection.main
	emit('text', editor.state.doc.toString(), { start: range.from, end: range.to })
}

const extensions = [
	languageField,
	highlightPlugin,
	drawSelection(),
	lineNumbers(),
	placeholder(t('cocalculator', 'Enter code')),
	EditorView.editorAttributes.of({ class: 'code-input' }),
	EditorView.contentAttributes.of({
		'aria-label': 'Code',
		spellcheck: 'false',
		autocorrect: 'off',
		autocapitalize: 'off',
	}),
	keymap.of([
		{ key: 'Tab', run: indentCode, preventDefault: true },
		{ key: 'Shift-Tab', run: outdentCode, preventDefault: true },
		{ key: 'Enter', run: keepIndent, preventDefault: true },
		{ key: 'Shift-Enter', run: keepIndent, preventDefault: true },
	]),
	EditorView.updateListener.of(update => {
		if (syncing) return
		if (update.view.composing) {
			if (update.docChanged) pendingCompose = true
			return
		}
		const internal = update.docChanged && update.transactions.every(transaction => transaction.isUserEvent('code'))
		if (internal) return
		if (!update.docChanged && !pendingCompose) return
		pendingCompose = false
		queueMicrotask(publishChange)
	}),
	EditorView.domEventHandlers({
		compositionend: () => queueMicrotask(publishChange),
		beforeinput: (event, view) => {
			if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') return true
			if (event.isComposing) return false
			if (event.inputType !== 'insertParagraph' && event.inputType !== 'insertLineBreak') return false
			if (Date.now() - newlineAt < 50) return true
			keepIndent(view)
			return true
		},
	}),
]

function attachEditor() {
	const parent = mount.value
	if (!(parent instanceof HTMLElement)) return
	if (editor && parent.contains(editor.dom)) return
	if (editor) {
		parent.replaceChildren(editor.dom)
		return
	}
	initialLanguage = props.language
	editor = new EditorView({
		parent,
		state: EditorState.create({ doc: props.text, extensions }),
	})
}

function destroyEditor() {
	const current = editor
	editor = null
	pendingCompose = false
	current?.destroy()
}

onMounted(() => { if (props.editing) attachEditor() })
onUpdated(() => { if (props.editing) attachEditor() })
watch(() => props.editing, editing => {
	if (editing) nextTick(attachEditor)
	else destroyEditor()
})
watch(() => props.language, language => {
	if (!editor || editor.state.field(languageField) === language) return
	editor.dispatch({ effects: setLanguage.of(language), annotations: Transaction.addToHistory.of(false) })
})
watch(() => props.text, text => {
	if (!editor || editor.state.doc.toString() === text) return
	const range = editor.state.selection.main
	syncing = true
	try {
		editor.dispatch({
			changes: { from: 0, to: editor.state.doc.length, insert: text },
			selection: { anchor: Math.min(range.anchor, text.length), head: Math.min(range.head, text.length) },
			userEvent: 'code.sync',
			annotations: Transaction.addToHistory.of(false),
		})
	} finally {
		syncing = false
	}
})
onBeforeUnmount(() => {
	window.clearTimeout(copiedTimer)
	destroyEditor()
})

function focusEditorCaret(caret) {
	if (!editor) return false
	const pos = caret === 'start' ? 0 : editor.state.doc.length
	const current = editor.state.selection.main
	if (!current.empty || current.head !== pos) editor.dispatch({ selection: { anchor: pos }, scrollIntoView: false })
	editor.contentDOM.focus({ preventScroll: true })
	return editor.hasFocus
}
function focusNeighbor(from, direction) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	return focusLineEdge(sibling, direction < 0 ? 'end' : 'start')
}
function editorLine(view) {
	return view.state.doc.lineAt(view.state.selection.main.head)
}
function moveWithArrows(event) {
	if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const row = event.currentTarget
	const field = editor && event.target instanceof Node && editor.dom.contains(event.target) ? editor : null
	const select = event.target instanceof HTMLSelectElement ? event.target : null
	const preview = event.target instanceof Element && event.target.closest('.code-preview') ? event.target.closest('.code-preview') : null
	const copy = event.target instanceof Element && event.target.closest('.code-copy') ? event.target.closest('.code-copy') : null
	const actionBtn = event.target instanceof Element ? event.target.closest('.code-add-btn, .code-paragraph-btn, .code-delete-btn') : null
	if (!field && !select && !preview && !copy && !actionBtn) return
	if (select && vertical) return
	if (field && horizontal) {
		const range = field.state.selection.main
		if (!range.empty) return
		const atStart = range.head === 0
		const atEnd = range.head === field.state.doc.length
		if (forward ? !atEnd : !atStart) return
	}
	if (field && vertical) {
		const range = field.state.selection.main
		if (!range.empty) return
		const line = editorLine(field)
		if (forward ? line.number !== field.state.doc.lines : line.number !== 1) return
	}
	if (horizontal) {
		const controls = [
			row.querySelector('.code-language'),
			field?.dom || row.querySelector('.code-preview'),
			row.querySelector('.code-add-btn'),
			row.querySelector('.code-paragraph-btn'),
			row.querySelector('.code-delete-btn'),
			row.querySelector('.code-copy'),
		].filter(control => control instanceof HTMLElement && !control.disabled)
		const current = select || field?.dom || preview || copy || actionBtn
		const neighbor = controls[controls.indexOf(current) + direction]
		if (neighbor) {
			event.preventDefault()
			event.stopPropagation()
			if (neighbor === editor?.dom) focusEditorCaret(forward ? 'start' : 'end')
			else neighbor.focus()
			return
		}
	}
	event.preventDefault()
	event.stopPropagation()
	const moved = focusNeighbor(row, direction)
	emit('dismiss')
	if (!moved) emit('leave', direction)
}
function keydown(event) {
	const inField = editor && event.target instanceof Node && editor.dom.contains(event.target)
	if (inField && event.key === 'Tab') return
	const preview = event.target instanceof Element ? event.target.closest('.code-preview') : null
	const copy = event.target instanceof Element ? event.target.closest('.code-copy') : null
	const button = event.target instanceof Element ? event.target.closest('.code-copy, .code-add-btn, .code-paragraph-btn, .code-delete-btn') : null
	if ((event.metaKey || event.ctrlKey) && !event.altKey && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
		return
	}
	if (event.key === 'Escape') {
		event.preventDefault()
		const focused = event.target instanceof HTMLElement ? event.target.closest('.code-language, .code-copy, .code-add-btn, .code-paragraph-btn, .code-delete-btn, .code-preview') : null
		focused?.blur()
		emit('close')
		return
	}
	if (preview && (event.key === 'Enter' || event.key === ' ') && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault()
		emit('edit')
		return
	}
	if (button && (event.key === 'Enter' || event.key === ' ') && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault()
		button.click()
		return
	}
}
async function copyCode() {
	try {
		await copyText(props.text)
		copied.value = true
		window.clearTimeout(copiedTimer)
		copiedTimer = window.setTimeout(() => { copied.value = false }, 1500)
	} catch (error) {
		showError(error.message || t('cocalculator', 'Could not copy the code.'))
	}
}
</script>

<template>
	<span class="code-row" :class="{ 'is-editing': editing, 'is-readonly': readonly }" :data-code-line="lineId" @keydown.capture="moveWithArrows" @keydown.stop="keydown" @copy.stop @cut.stop @paste.stop @beforeinput.stop>
		<span class="code-toolbar">
			<span class="code-tools">
				<span class="code-language-wrap">
					<CodeTagsIcon class="code-type-icon" :size="18" aria-hidden="true" />
					<label class="code-language-field">
						<span class="code-language-label">{{ t('cocalculator', 'Code language') }}</span>
						<select class="code-language" :aria-label="t('cocalculator', 'Code language')" :value="language" :disabled="readonly" @change="emit('language', $event.target.value)">
							<option v-for="option in CODE_LANGUAGES" :key="option.id" :value="option.id">{{ option.label }}</option>
						</select>
						<ChevronDownIcon class="code-language-arrow" :size="16" aria-hidden="true" />
					</label>
				</span>
				<span v-if="!readonly" class="code-actions" role="toolbar" :aria-label="t('cocalculator', 'Code actions')">
					<button
						type="button"
						class="code-add-btn"
						:title="t('cocalculator', 'Insert code block below')"
						:aria-label="t('cocalculator', 'Insert code block below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('add-below')"
					>
						<PlusIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="code-paragraph-btn"
						:title="t('cocalculator', 'Insert paragraph below')"
						:aria-label="t('cocalculator', 'Insert paragraph below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('paragraph')"
					>
						<KeyboardReturnIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="code-delete-btn"
						:title="t('cocalculator', 'Delete code block')"
						:aria-label="t('cocalculator', 'Delete code block')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('remove')"
					>
						<DeleteOutlineIcon :size="18" aria-hidden="true" />
					</button>
				</span>
			</span>
			<button type="button" class="code-copy" :aria-label="copyLabel" :title="copyLabel" @mousedown.prevent @click.stop="copyCode">
				<CheckIcon v-if="copied" :size="18" aria-hidden="true" />
				<ContentCopyIcon v-else :size="18" aria-hidden="true" />
			</button>
		</span>
		<div v-if="editing" ref="mount" class="code-editor-mount"></div>
		<button v-else-if="!readonly" type="button" class="code-preview" :aria-label="t('cocalculator', 'Edit code')" @click="emit('edit')">
			<span v-if="!text" class="code-placeholder">{{ t('cocalculator', 'Enter code') }}</span>
			<template v-else>
				<span v-for="(token, index) in tokens" :key="index" :class="token.type ? `code-token code-token-${token.type}` : null">{{ token.text }}</span>
			</template>
		</button>
		<pre v-else class="code-preview is-readonly" tabindex="0" :aria-label="t('cocalculator', 'Code')"><span v-if="!text" class="code-placeholder">{{ t('cocalculator', 'No code') }}</span><template v-else><span v-for="(token, index) in tokens" :key="index" :class="token.type ? `code-token code-token-${token.type}` : null">{{ token.text }}</span></template></pre>
	</span>
</template>
