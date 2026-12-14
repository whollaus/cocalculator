<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Compartment, EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, keymap, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import NcButton from '@nextcloud/vue/components/NcButton'
const NcEmojiPicker = defineAsyncComponent(() => import('@nextcloud/vue/components/NcEmojiPicker'))
import FormatBoldIcon from 'vue-material-design-icons/FormatBold.vue'
import FormatItalicIcon from 'vue-material-design-icons/FormatItalic.vue'
import LinkIcon from 'vue-material-design-icons/Link.vue'
import EmoticonOutlineIcon from 'vue-material-design-icons/EmoticonOutline.vue'
import { MAX_LINE_NOTE_CHARS } from './services/annotations.js'
import { continueNoteList, indentNoteList, markdownList, markdownListDepth, outdentNoteList, toggleMarkdownTask } from './services/markdown-lists.js'
import { safeNoteUrl, smartPasteUrl, toggleEmphasis, toggleLink } from './services/markdown.js'
import { fileIdFromText, fileReferenceCaret, fileReferenceLines, fileReferencePaste, fileReferenceLine } from './services/file-references.js'
import { fileOpenUrl, loadFileInfo, openFileReference } from './services/file-reference-lookup.js'
import { pickNextcloudFiles } from './services/file-reference-picker.js'
import { showError, showInfo } from './services/notifications.js'
import { noteBlocks } from './services/note-content.js'
import { emojiForCode } from './services/emojis.js'
import { FOOTNOTE_REF_PATTERN, isFootnoteDefinition, parseFootnoteDefinition, collectFootnoteDefinitions, nextAvailableFootnoteId, insertFootnotePlan } from './services/footnotes.js'

const props = defineProps({ modelValue: { type: String, default: '' }, readonly: { type: Boolean, default: false }, label: { type: String, required: true } })
const emit = defineEmits(['update:modelValue', 'save', 'close'])
const host = ref(null), menu = ref(null), selected = ref(0), limitReached = ref(false)
let view, suppressed = null
const editability = new Compartment()
const commands = [
	{ title: t('cocalculator', 'Heading'), insert: '# ', keywords: 'titel h1' },
	{ title: t('cocalculator', 'Heading 2'), insert: '## ', keywords: 'titel h2' },
	{ title: t('cocalculator', 'Heading 3'), insert: '### ', keywords: 'titel h3' },
	{ title: t('cocalculator', 'Bulleted list'), insert: '- ', keywords: 'liste stichpunkt bullet' },
	{ title: t('cocalculator', 'Numbered list'), insert: '1. ', keywords: 'liste nummer schritt' },
	{ title: t('cocalculator', 'Checklist'), insert: '- [ ] ', keywords: 'liste checkbox todo aufgabe' },
	{ title: t('cocalculator', 'Quote'), insert: '> ', keywords: 'quote' },
	{ title: t('cocalculator', 'Divider'), insert: '---\n', keywords: 'abschnitt divider' },
	{ title: t('cocalculator', 'Code block'), insert: '```\n\n```', cursorBack: 4, keywords: 'code' },
	{ title: t('cocalculator', 'Bold'), insert: '****', cursorBack: 2, keywords: 'bold' },
	{ title: t('cocalculator', 'Italic'), insert: '**', cursorBack: 1, keywords: 'italic' },
	{ title: t('cocalculator', 'Highlight'), insert: '====', cursorBack: 2, keywords: 'markieren highlight gelb' },
	{ title: t('cocalculator', 'Strikethrough'), insert: '~~~~', cursorBack: 2, keywords: 'durchgestrichen strike' },
	{ title: t('cocalculator', 'Underline'), insert: '<u></u>', cursorBack: 4, keywords: 'unterstrichen underline' },
	{ title: t('cocalculator', 'Subscript'), insert: '<sub></sub>', cursorBack: 6, keywords: 'tiefgestellt sub' },
	{ title: t('cocalculator', 'Superscript'), insert: '<sup></sup>', cursorBack: 6, keywords: 'hochgestellt sup' },
	{ title: 'Emoji', insert: ':+1:', keywords: 'emoji smile daumen hoch reaction' },
	{ title: t('cocalculator', 'Footnote'), footnote: true, keywords: 'fussnote fußnote footnote quelle anmerkung' },
	{ title: 'Link', insert: '[Link](https://)', cursorBack: 1, keywords: 'url' },
	{ title: t('cocalculator', 'File'), files: true, keywords: 'datei anhang nextcloud' },
	{ title: t('cocalculator', 'Image'), files: true, images: true, keywords: 'bild foto image vorschau' },
]
const matches = computed(() => commands.filter(command => `${command.title} ${command.keywords}`.toLocaleLowerCase('de').includes(menu.value?.query || '')))
const focusChanged = StateEffect.define()
const focused = StateField.define({ create: () => false, update: (value, transaction) => transaction.effects.find(effect => effect.is(focusChanged))?.value ?? value })
class EmojiMarker extends WidgetType {
	constructor(emoji) { super(); this.emoji = emoji }
	eq(other) { return this.emoji === other.emoji }
	toDOM() {
		const span = document.createElement('span')
		span.className = 'annotation-emoji'
		span.textContent = this.emoji
		span.setAttribute('aria-label', this.emoji)
		return span
	}
	ignoreEvent() { return false }
}
class FootnoteRefMarker extends WidgetType {
	constructor(id, footnoteMap, onJump, from) {
		super()
		this.id = id
		this.footnoteMap = footnoteMap
		this.onJump = onJump
		this.from = from
	}
	eq(other) {
		return this.id === other.id && this.from === other.from && this.footnoteMap?.[this.id]?.content === other.footnoteMap?.[other.id]?.content
	}
	toDOM() {
		const sup = document.createElement('sup')
		sup.className = 'annotation-footnote cm-note-footnote-ref'
		sup.dataset.footnoteId = this.id
		if (this.from != null) sup.dataset.footnoteFrom = String(this.from)
		sup.textContent = `[${this.id}]`
		sup.setAttribute('role', 'button')
		sup.tabIndex = 0
		const def = this.footnoteMap?.[this.id]
		const title = def ? t('cocalculator', 'Footnote [^{id}]: {content} ({action})', { id: this.id, content: def.content, action: t('cocalculator', 'Jump to definition') }) : t('cocalculator', 'Footnote [^{id}] has no definition.', { id: this.id })
		sup.title = title
		sup.setAttribute('aria-label', title)
		sup.addEventListener('mousedown', event => {
			event.preventDefault()
			event.stopPropagation()
		})
		sup.addEventListener('click', event => {
			event.preventDefault()
			event.stopPropagation()
			this.onJump?.(this.id)
		})
		sup.addEventListener('keydown', event => {
			if (event.key === 'Tab') {
				event.preventDefault()
				event.stopPropagation()
				navigateFromFootnoteMarker(this.from, event.shiftKey ? -1 : 1)
				return
			}
			if (event.key === 'Escape') {
				event.preventDefault()
				event.stopPropagation()
				returnFootnoteFocusToEditor(this.from)
				return
			}
			if (event.key === 'ArrowLeft') {
				event.preventDefault()
				event.stopPropagation()
				returnFootnoteFocusToEditor(this.from)
				return
			}
			if (event.key === 'ArrowRight') {
				event.preventDefault()
				event.stopPropagation()
				if (!view) return
				const afterPos = Math.min(view.state.doc.length, (this.from ?? 0) + this.id.length + 3)
				view.dispatch({ selection: { anchor: afterPos }, scrollIntoView: true })
				view.focus()
				return
			}
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault()
				event.stopPropagation()
				this.onJump?.(this.id)
			}
		})
		return sup
	}
	ignoreEvent() { return true }
}
function jumpToFootnote(footnoteId) {
	if (!view) return false
	const doc = view.state.doc
	for (let i = 1; i <= doc.lines; i++) {
		const line = doc.line(i)
		const def = parseFootnoteDefinition(line.text)
		if (def && def.id === footnoteId) {
			view.dispatch({ selection: { anchor: line.to }, scrollIntoView: true })
			view.focus()
			return true
		}
	}
	showInfo(t('cocalculator', 'No definition found for footnote [^{id}].', { id: footnoteId }))
	return false
}
function getDocumentFootnoteRefs() {
	if (!view) return []
	const refs = []
	const doc = view.state.doc
	for (let i = 1; i <= doc.lines; i++) {
		const line = doc.line(i)
		if (isFootnoteDefinition(line.text)) continue
		for (const match of line.text.matchAll(FOOTNOTE_REF_PATTERN)) {
			refs.push({
				id: match[1],
				pos: line.from + match.index,
				line: i,
			})
		}
	}
	return refs
}
function focusFootnoteRef(ref) {
	if (!view || !ref) return false
	view.dispatch({ effects: EditorView.scrollIntoView(ref.pos, { y: 'nearest' }) })
	const el = view.dom.querySelector(`.cm-note-footnote-ref[data-footnote-from="${ref.pos}"]`)
		|| view.dom.querySelector(`.cm-note-footnote-ref[data-footnote-id="${ref.id}"]`)
	if (el) {
		el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		el.focus()
		return true
	}
	return false
}
function returnFootnoteFocusToEditor(from) {
	if (!view) return
	if (from != null) {
		const pos = Math.min(view.state.doc.length, Math.max(0, from))
		view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
	}
	view.focus()
}
function navigateFromFootnoteMarker(currentFrom, direction) {
	if (!view) return
	const refs = getDocumentFootnoteRefs()
	if (!refs.length) {
		view.focus()
		return
	}
	let currentIndex = refs.findIndex(r => r.pos === currentFrom)
	if (currentIndex === -1) {
		const activeEl = document.activeElement
		const id = activeEl?.dataset?.footnoteId
		if (id) {
			currentIndex = refs.findIndex(r => r.id === id)
		}
	}
	if (currentIndex === -1) {
		view.focus()
		return
	}
	const targetIndex = currentIndex + direction
	if (targetIndex >= 0 && targetIndex < refs.length) {
		focusFootnoteRef(refs[targetIndex])
	} else if (targetIndex >= refs.length) {
		const currentRef = refs[currentIndex]
		const afterPos = Math.min(view.state.doc.length, currentRef.pos + currentRef.id.length + 3)
		view.dispatch({ selection: { anchor: afterPos }, scrollIntoView: true })
		view.focus()
	} else {
		const currentRef = refs[currentIndex]
		view.dispatch({ selection: { anchor: currentRef.pos }, scrollIntoView: true })
		view.focus()
	}
}
function focusFootnoteFromEditor(direction = 1) {
	if (!view) return false
	const refs = getDocumentFootnoteRefs()
	if (!refs.length) return false
	const head = view.state.selection.main.head
	if (direction > 0) {
		const next = refs.find(r => r.pos >= head)
		if (next) {
			return focusFootnoteRef(next)
		}
		return false
	} else {
		const prev = [...refs].reverse().find(r => r.pos < head)
		if (prev) {
			return focusFootnoteRef(prev)
		}
		return false
	}
}
class ListMarker extends WidgetType {
	constructor(list) { super(); this.list = list; this.readonly = props.readonly }
	eq(other) { return this.list.kind === other.list.kind && this.list.checked === other.list.checked && this.list.content === other.list.content && this.readonly === other.readonly && this.list.indent === other.list.indent }
	toDOM(editor) {
		const element = document.createElement('span')
		const depth = markdownListDepth(this.list.indent)
		element.className = `annotation-list-marker${depth > 0 ? ` annotation-list-marker-depth-${Math.min(depth, 4)}` : ''}${this.list.kind === 'task' ? ' annotation-list-task' : ' annotation-list-bullet'}`
		element.dataset.depth = String(depth)
		if (this.list.kind !== 'task') { element.textContent = '•'; element.setAttribute('aria-hidden', 'true'); return element }
		const input = document.createElement('input')
		input.type = 'checkbox'; input.checked = this.list.checked; input.disabled = props.readonly
		input.setAttribute('aria-label', t('cocalculator', 'Task: {title}', { title: this.list.content || t('cocalculator', 'Untitled') }, { escape: false, sanitize: false }))
		input.addEventListener('pointerdown', event => event.stopPropagation())
		input.addEventListener('click', event => {
			event.preventDefault(); event.stopPropagation()
			if (props.readonly || editor.composing) return
			// Resolve the current DOM position, even after preceding rows were edited.
			const line = editor.state.doc.lineAt(editor.posAtDOM(element))
			const change = toggleMarkdownTask(line.text)
			if (change) editor.dispatch({ changes: { ...change, from: line.from + change.from, to: line.from + change.to }, userEvent: 'input.complete' })
			editor.focus()
		})
		element.append(input)
		return element
	}
	ignoreEvent() { return true }
}
class Rule extends WidgetType {
	eq() { return true }
	toDOM() { const element = document.createElement('span'); element.className = 'annotation-rule'; return element }
}
function decorate(state) {
	const docStr = state.doc.toString()
	const footnoteDefs = collectFootnoteDefinitions(docStr)
	const decorations = [], blocks = noteBlocks(docStr)
	const active = (from, to) => state.field(focused) && state.selection.ranges.some(range => range.from <= to && range.to >= from)
	const delimiter = (from, to, visible) => { if (from < to) decorations.push((visible ? Decoration.mark({ class: 'annotation-delimiter' }) : Decoration.replace({})).range(from, to)) }
	blocks.forEach((block, index) => {
		const line = state.doc.line(index + 1), visible = active(line.from, line.to)
		decorations.push(Decoration.line({ attributes: { class: `annotation-${block.kind}` } }).range(line.from))
		if (block.kind === 'rule') { if (!visible) decorations.push(Decoration.replace({ widget: new Rule() }).range(line.from, line.to)); return }
		if (!block.markdown) return
		const { heading, list, links, formats } = block.markdown
		if (list && list.kind !== 'ordered') decorations.push(Decoration.replace({ widget: new ListMarker(list) }).range(line.from + list.from, line.from + list.to))
		else if (heading || block.kind === 'quote') delimiter(line.from, line.from + block.prefix, visible)
		for (const link of links) {
			const visible = active(line.from + link.from, line.from + link.to)
			if (link.markdown) { delimiter(line.from + link.from, line.from + link.labelFrom, visible); delimiter(line.from + link.labelTo, line.from + link.to, visible) }
			const href = link.fileId ? fileOpenUrl(link.fileId) : link.url
			decorations.push(Decoration.mark(visible ? { class: 'annotation-link' } : { tagName: 'a', class: 'annotation-link', attributes: { href, target: '_blank', rel: 'noopener noreferrer', title: link.fileId ? t('cocalculator', 'Open Nextcloud file') : link.url } }).range(line.from + link.labelFrom, line.from + link.labelTo))
		}
		for (const format of formats) {
			const from = line.from + format.from, to = line.from + format.to, visible = active(from, to)
			const openDelim = format.openDelimiter ?? format.delimiter
			const closeDelim = format.closeDelimiter ?? format.delimiter
			delimiter(from, from + openDelim, visible); delimiter(to - closeDelim, to, visible)
			decorations.push(Decoration.mark({ class: `annotation-${format.type}` }).range(from + openDelim, to - closeDelim))
		}
		for (const item of (block.markdown.emojis || [])) {
			const from = line.from + item.from, to = line.from + item.to, visible = active(from, to)
			if (visible) {
				decorations.push(Decoration.mark({ class: 'annotation-emoji-raw' }).range(from, to))
			} else {
				decorations.push(Decoration.replace({ widget: new EmojiMarker(item.emoji) }).range(from, to))
			}
		}
		for (const footnote of (block.markdown.footnotes || [])) {
			const from = line.from + footnote.from, to = line.from + footnote.to, visible = active(from, to)
			if (visible) {
				decorations.push(Decoration.mark({ class: 'annotation-footnote-raw' }).range(from, to))
			} else {
				decorations.push(Decoration.replace({ widget: new FootnoteRefMarker(footnote.id, footnoteDefs, id => jumpToFootnote(id), from) }).range(from, to))
			}
		}
		if (block.markdown.footnoteDef) {
			const from = line.from, to = line.from + block.markdown.footnoteDef.contentFrom, visible = active(from, to)
			if (visible) {
				decorations.push(Decoration.mark({ class: 'annotation-footnote-def-raw' }).range(from, to))
			} else {
				decorations.push(Decoration.mark({ class: 'annotation-footnote-def-badge', attributes: { title: t('cocalculator', 'Definition of footnote [^{id}]', { id: block.markdown.footnoteDef.id }) } }).range(from, to))
			}
		}
		if (block.commentFrom >= 0 && block.commentFrom < line.length) {
			decorations.push(Decoration.mark({ class: 'cm-line-comment' }).range(line.from + block.commentFrom, line.to))
		}
	})
	return Decoration.set(decorations, true)
}
const marks = StateField.define({ create: decorate, update: (value, transaction) => transaction.docChanged || transaction.selection || transaction.effects.some(effect => effect.is(focusChanged)) ? decorate(transaction.state) : value, provide: field => EditorView.decorations.from(field) })
function updateMenu() {
	if (!view || props.readonly || view.composing || !view.hasFocus) { menu.value = null; return }
	const selection = view.state.selection.main, line = view.state.doc.lineAt(selection.head), match = /^\s*\/([^/\s]*)$/.exec(line.text)
	if (!selection.empty || !match || suppressed === line.text) { menu.value = null; return }
	if (menu.value?.query !== match[1]) selected.value = 0
	menu.value = { from: line.from, to: line.to, query: match[1].toLocaleLowerCase('de') }
}
let pickingFiles = false
async function insertPickedFiles(images, lineNumber) {
	if (pickingFiles || !view || props.readonly) return
	const line = view.state.doc.line(lineNumber)
	if (/^\s*\/[^/\s]*$/.test(line.text)) view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, selection: { anchor: line.from }, userEvent: 'delete.backward' })
	pickingFiles = true
	try {
		const files = await pickNextcloudFiles({ images })
		if (!view || props.readonly || !files?.length) {
			if (files && !files.length) showError(t('cocalculator', 'Select a file.'))
			return
		}
		const target = view.state.doc.line(Math.min(lineNumber, view.state.doc.lines))
		if (target.number !== lineNumber || target.text.trim()) { showInfo(t('cocalculator', 'The line changed before the file could be inserted.')); return }
		if (!placeFileLines(target.from, target.to, fileReferenceLines(files), 'input.complete')) return
	} catch { showError(t('cocalculator', 'Could not open the file picker.')) }
	finally { pickingFiles = false }
}
async function pasteFileReference(from, to, expected, planned, doc) {
	let label = planned.label
	if (!label) {
		try {
			const info = await loadFileInfo(planned.id)
			label = info?.name || 'Datei'
		} catch { label = 'Datei' }
	}
	if (!view || view.state.doc !== doc || view.state.sliceDoc(from, to) !== expected) { showInfo(t('cocalculator', 'The line changed before the file link could be inserted.')); return }
	placeFileLines(from, to, fileReferenceLine(label, planned.id), 'input.paste')
}
function placeFileLines(from, to, lines, userEvent) {
	const line = view.state.doc.lineAt(from)
	const placed = fileReferenceCaret(lines, { from, to, docLength: view.state.doc.length, lineFrom: line.from, lineTo: line.to })
	if (view.state.doc.length - (to - from) + placed.insert.length > MAX_LINE_NOTE_CHARS) { limitReached.value = true; return false }
	view.dispatch({ changes: { from, to, insert: placed.insert }, selection: { anchor: placed.anchor }, userEvent, scrollIntoView: true })
	view.focus()
	return true
}
function choose(command) {
	if (!view || !menu.value || !command) return
	const { from, to } = menu.value
	menu.value = null
	if (command.files) { void insertPickedFiles(Boolean(command.images), view.state.doc.lineAt(from).number); return }
	if (command.footnote) {
		const nextId = nextAvailableFootnoteId(view.state.doc.toString())
		const plan = insertFootnotePlan(view.state.doc, { from, to, id: nextId, content: '' })
		view.dispatch({ changes: plan.changes, selection: plan.selection, userEvent: 'input.complete' })
		view.focus()
		return
	}
	view.dispatch({ changes: { from, to, insert: command.insert }, selection: { anchor: from + command.insert.length - (command.cursorBack || 0) }, userEvent: 'input.complete' })
	view.focus()
}
function moveMenu(direction) {
	if (!menu.value || !matches.value.length) return false
	selected.value = (selected.value + direction + matches.value.length) % matches.value.length
	return true
}
function enter(continuation = false) {
	if (props.readonly || view.composing) return false
	if (!continuation && menu.value && matches.value.length) { choose(matches.value[selected.value]); return true }
	const selection = view.state.selection.main
	if (!selection.empty) return false
	const line = view.state.doc.lineAt(selection.head), cursor = selection.head - line.from
	if (['code', 'fence'].includes(noteBlocks(view.state.doc.toString())[line.number - 1].kind)) return false
	let change = continueNoteList(line.text, cursor)
	if (continuation && change) {
		const list = noteBlocks(line.text)[0].markdown?.list
		const insert = '\n' + ' '.repeat(list.to)
		change = { from: cursor, to: cursor, insert, anchor: cursor + insert.length, userEvent: 'input.complete' }
	}
	if (!change) return false
	view.dispatch({ changes: { from: line.from + change.from, to: line.from + change.to, insert: change.insert }, selection: { anchor: line.from + change.anchor }, userEvent: change.userEvent, scrollIntoView: true })
	return true
}
function emphasis(marker) {
	if (!view || props.readonly) return false
	menu.value = null
	const { main } = view.state.selection
	const edit = toggleEmphasis(view.state.sliceDoc(main.from, main.to), marker, view.state.sliceDoc(Math.max(0, main.from - marker.length), main.from), view.state.sliceDoc(main.to, Math.min(view.state.doc.length, main.to + marker.length)))
	if (edit.action === 'unwrap-boundary') view.dispatch({ changes: [{ from: main.from - edit.beforeChars, to: main.from }, { from: main.to, to: main.to + edit.afterChars }], selection: { anchor: main.from - edit.beforeChars, head: main.to - edit.beforeChars }, userEvent: 'input.complete' })
	else view.dispatch({ changes: { from: main.from, to: main.to, insert: edit.insert }, selection: { anchor: main.from + (edit.cursorOffset ?? edit.selectionStart), head: main.from + (edit.cursorOffset ?? edit.selectionStart + edit.selectionLength) }, userEvent: 'input.complete' })
	view.focus(); return true
}
function link() {
	if (!view || props.readonly) return false
	menu.value = null
	const { main } = view.state.selection, edit = toggleLink(view.state.sliceDoc(main.from, main.to))
	view.dispatch({ changes: { from: main.from, to: main.to, insert: edit.insert }, selection: { anchor: main.from + edit.selectionStart, head: main.from + edit.selectionEnd }, userEvent: 'input.complete' })
	view.focus(); return true
}
function insertEmoji(emoji) {
	if (!view || props.readonly) return false
	menu.value = null
	const { main } = view.state.selection
	const line = view.state.doc.lineAt(main.from)
	let textToInsert = emoji
	if (main.from > line.from && !emoji.startsWith(' ')) {
		const charBefore = view.state.sliceDoc(main.from - 1, main.from)
		if (!/\s/.test(charBefore)) {
			textToInsert = ' ' + emoji
		}
	}
	view.dispatch({
		changes: { from: main.from, to: main.to, insert: textToInsert },
		selection: { anchor: main.from + textToInsert.length },
		userEvent: 'input.emoji',
	})
	view.focus()
	return true
}
function handleNoteTab(direction = 'indent') {
	if (!view || props.readonly || view.composing) return false
	if (menu.value && matches.value.length) return false
	const selection = view.state.selection.main
	const doc = view.state.doc
	const startLine = doc.lineAt(selection.from)
	const endLine = doc.lineAt(selection.to)

	if (startLine.number === endLine.number) {
		const line = startLine
		const cursor = selection.head - line.from
		const edit = direction === 'indent'
			? indentNoteList(line.text, cursor)
			: outdentNoteList(line.text, cursor)
		if (!edit) return false
		view.dispatch({
			changes: { from: line.from + edit.from, to: line.from + edit.to, insert: edit.insert },
			selection: { anchor: line.from + edit.anchor },
			userEvent: edit.userEvent,
			scrollIntoView: true
		})
		return true
	}

	const lines = []
	let anyList = false
	for (let n = startLine.number; n <= endLine.number; n++) {
		const l = doc.line(n)
		if (n === endLine.number && selection.to === l.from && !selection.empty) continue
		const isList = Boolean(markdownList(l.text))
		if (isList) anyList = true
		lines.push({ line: l, isList })
	}
	if (!anyList) return false

	const changes = []
	let anchorShift = 0
	let headShift = 0
	for (const { line, isList } of lines) {
		if (!isList) continue
		if (direction === 'indent') {
			changes.push({ from: line.from, to: line.from, insert: '  ' })
			if (line.from <= selection.from) anchorShift += 2
			if (line.from <= selection.to) headShift += 2
		} else {
			const match = /^(\t| {1,2})/.exec(line.text)
			if (match) {
				const len = match[1].length
				changes.push({ from: line.from, to: line.from + len, insert: '' })
				if (line.from <= selection.from) anchorShift -= len
				if (line.from <= selection.to) headShift -= len
			}
		}
	}
	if (!changes.length) return false
	view.dispatch({
		changes,
		selection: {
			anchor: Math.max(0, selection.anchor + anchorShift),
			head: Math.max(0, selection.head + headShift)
		},
		userEvent: 'input.complete',
		scrollIntoView: true
	})
	return true
}
function syncFocus() { if (view && view.hasFocus !== view.state.field(focused)) view.dispatch({ effects: focusChanged.of(view.hasFocus) }) }
onMounted(() => {
	view = new EditorView({ parent: host.value, state: EditorState.create({ doc: props.modelValue, extensions: [
		focused, marks, history(), EditorView.lineWrapping, placeholder(t('cocalculator', 'Enter an annotation … / for Markdown commands')),
		editability.of([EditorView.editable.of(!props.readonly), EditorState.readOnly.of(props.readonly)]),
		EditorView.contentAttributes.of({ 'aria-label': props.label, 'aria-multiline': 'true', 'aria-readonly': String(props.readonly), spellcheck: 'true' }),
		EditorState.transactionFilter.of(transaction => { if (transaction.docChanged && transaction.newDoc.length > MAX_LINE_NOTE_CHARS) { limitReached.value = true; return [] } return transaction }),
		EditorView.atomicRanges.of(editor => editor.state.field(marks).update({ filter: (_from, _to, decoration) => decoration.spec.widget instanceof ListMarker || decoration.spec.widget instanceof EmojiMarker || decoration.spec.widget instanceof FootnoteRefMarker })),
		EditorView.inputHandler.of((editor, from, to, text) => {
			if (text !== ':' || props.readonly || editor.composing) return false
			const line = editor.state.doc.lineAt(from)
			const before = line.text.slice(0, from - line.from)
			const match = /(?<!:):([a-zA-Z0-9_+-]+)$/.exec(before)
			if (!match) return false
			const emoji = emojiForCode(match[1])
			if (!emoji) return false
			const start = line.from + before.length - match[0].length
			editor.dispatch({
				changes: { from: start, to, insert: emoji },
				selection: { anchor: start + emoji.length },
				userEvent: 'input.emoji',
				scrollIntoView: true,
			})
			return true
		}),
		Prec.highest(keymap.of([
			{ key: 'ArrowDown', run: () => moveMenu(1) }, { key: 'ArrowUp', run: () => moveMenu(-1) },
			{ key: 'Enter', run: () => enter() }, { key: 'Shift-Enter', run: () => enter(true) },
			{ key: 'Tab', run: () => {
				if (handleNoteTab('indent')) return true
				return focusFootnoteFromEditor(1)
			} },
			{ key: 'Shift-Tab', run: () => {
				if (handleNoteTab('outdent')) return true
				return focusFootnoteFromEditor(-1)
			} },
			{ key: 'Escape', run: () => { if (!menu.value) { emit('close'); return true } suppressed = view.state.doc.lineAt(view.state.selection.main.head).text; menu.value = null; return true } },
			{ key: 'Mod-b', run: () => emphasis('**') }, { key: 'Mod-i', run: () => emphasis('*') }, { key: 'Mod-k', run: link },
			{ key: 'Mod-Enter', run: () => { if (props.readonly) return false; emit('save'); return true } },
		])), keymap.of([...defaultKeymap, ...historyKeymap]),
		EditorView.updateListener.of(update => { if (update.docChanged) { limitReached.value = false; suppressed = null; emit('update:modelValue', update.state.doc.toString()) } if (update.docChanged || update.selectionSet) queueMicrotask(updateMenu) }),
		EditorView.domEventHandlers({ focus: () => { syncFocus(); updateMenu() }, blur: () => { syncFocus(); menu.value = null }, scroll: () => { menu.value = null }, compositionend: () => queueMicrotask(updateMenu),
			beforeinput: event => { if (['insertParagraph', 'insertLineBreak'].includes(event.inputType) && !event.isComposing && enter(event.inputType === 'insertLineBreak')) { event.preventDefault(); return true } return false },
			paste: event => {
				if (props.readonly) return false
				const { main } = view.state.selection
				const pasted = event.clipboardData?.getData('text/plain')
				const planned = fileReferencePaste(view.state.sliceDoc(main.from, main.to), pasted, window.location.origin)
				if (planned) {
					event.preventDefault()
					const line = view.state.doc.lineAt(main.from)
					const replaceLine = main.empty && !line.text.trim() && line.number === view.state.doc.lineAt(main.to).number
					const from = replaceLine ? line.from : main.from
					const to = replaceLine ? line.to : main.to
					void pasteFileReference(from, to, view.state.sliceDoc(from, to), planned, view.state.doc)
					return true
				}
				const insert = smartPasteUrl(view.state.sliceDoc(main.from, main.to), pasted)
				if (!insert) return false
				event.preventDefault()
				view.dispatch({ changes: { from: main.from, to: main.to, insert }, userEvent: 'input.paste' })
				return true
			},
			click: event => {
				const anchor = event.target.closest?.('a.annotation-link')
				if (!anchor) return false
				event.preventDefault()
				const href = anchor.getAttribute('href') || ''
				const id = fileIdFromText(href, window.location.origin)
				if (id) openFileReference(id)
				else { const url = safeNoteUrl(href); if (url) window.open(url, '_blank', 'noopener,noreferrer') }
				return true
			},
		}),
	] }) })
	// NcModal has already mounted its focus trap by the time this child mounts.
	requestAnimationFrame(() => view?.contentDOM.focus({ preventScroll: true }))
})
onBeforeUnmount(() => { view?.destroy(); view = null })
watch(() => props.readonly, readonly => {
	if (!view) return
	menu.value = null
	view.dispatch({ effects: [editability.reconfigure([EditorView.editable.of(!readonly), EditorState.readOnly.of(readonly)]), focusChanged.of(view.hasFocus)] })
	view.contentDOM.setAttribute('aria-readonly', String(readonly))
})
</script>

<template>
	<div class="cocalculator-note-input" data-grid-area="annotation-form">
		<div ref="host" class="cocalculator-note-codemirror" data-grid-probe="annotation-editor" />
		<div v-if="!readonly" class="cocalculator-note-toolbar" role="toolbar" :aria-label="t('cocalculator', 'Text formatting')">
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Bold (Ctrl/Cmd+B)')" :title="t('cocalculator', 'Bold (Ctrl/Cmd+B)')" @click="emphasis('**')"><template #icon><FormatBoldIcon :size="20" /></template></NcButton>
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Italic (Ctrl/Cmd+I)')" :title="t('cocalculator', 'Italic (Ctrl/Cmd+I)')" @click="emphasis('*')"><template #icon><FormatItalicIcon :size="20" /></template></NcButton>
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Link (Ctrl/Cmd+K)')" :title="t('cocalculator', 'Link (Ctrl/Cmd+K)')" @click="link"><template #icon><LinkIcon :size="20" /></template></NcButton>
			<NcEmojiPicker @select="insertEmoji">
				<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Insert emoji')" :title="t('cocalculator', 'Insert emoji')"><template #icon><EmoticonOutlineIcon :size="20" /></template></NcButton>
			</NcEmojiPicker>
			<span>{{ t('cocalculator', '/ for more commands') }}</span>
		</div>
		<div v-if="menu && matches.length" class="cocalculator-note-commands" role="listbox" :aria-label="t('cocalculator', 'Markdown commands')">
			<div v-for="(command, index) in matches" :key="command.title" class="command-item" :class="{ selected: selected === index }" role="option" :aria-selected="selected === index" @mousedown.prevent="choose(command)" @touchend.prevent="choose(command)">{{ command.title }}</div>
		</div>
		<p v-if="limitReached" role="alert" class="cocalculator-note-limit">{{ t('cocalculator', 'Maximum 10,000 characters') }}</p>
	</div>
</template>
