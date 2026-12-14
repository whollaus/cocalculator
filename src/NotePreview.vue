<script>
import { h } from 'vue'
import { fileIdFromText } from './services/file-references.js'
import { fileOpenUrl, openFileReference } from './services/file-reference-lookup.js'
import { safeNoteUrl } from './services/markdown.js'
import { inlineNoteParts, noteBlocks } from './services/note-content.js'

function renderParts(parts) {
	return parts.map(part => {
		if (typeof part === 'string') return part
		if (part.tag !== 'a') return h(part.tag, {}, renderParts(part.children))
		const id = fileIdFromText(part.href, window.location.origin)
		const url = id ? fileOpenUrl(id) : safeNoteUrl(part.href)
		if (!url) return h('span', {}, renderParts(part.children))
		const open = event => { event.preventDefault(); if (id) openFileReference(id); else window.open(url, '_blank', 'noopener,noreferrer') }
		return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', onClick: open }, renderParts(part.children))
	})
}
export default {
	props: { text: { type: String, required: true } },
	render() {
		const blocks = noteBlocks(this.text).filter(block => block.kind !== 'fence')
		return h('div', { class: 'cocalculator-note-preview-content' }, blocks.slice(0, 10).map(block => {
			if (block.kind === 'rule') return h('div', { class: 'note-preview-rule' }, '—')
			const list = block.markdown?.list
			const marker = list ? list.kind === 'task' ? list.checked ? '☑ ' : '☐ ' : list.kind === 'ordered' ? `${list.marker} ` : '• ' : ''
			return h('div', { class: `note-preview-${block.kind}` }, [marker, ...(block.kind === 'code' ? [block.text] : renderParts(inlineNoteParts(block.text.slice(block.prefix))))])
		}))
	},
}
</script>
