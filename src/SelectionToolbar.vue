<script setup>
import { translate as t } from '@nextcloud/l10n'
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import BoldIcon from 'vue-material-design-icons/FormatBold.vue'
import ItalicIcon from 'vue-material-design-icons/FormatItalic.vue'
import UnderlineIcon from 'vue-material-design-icons/FormatUnderline.vue'
import StrikeIcon from 'vue-material-design-icons/FormatStrikethrough.vue'
import SmallIcon from 'vue-material-design-icons/FormatFontSizeDecrease.vue'
import ColorIcon from 'vue-material-design-icons/FormatColorText.vue'
import HighlightIcon from 'vue-material-design-icons/FormatColorHighlight.vue'
import LinkIcon from 'vue-material-design-icons/LinkVariant.vue'
import NoteIcon from 'vue-material-design-icons/NoteEditOutline.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import CodeTagsIcon from 'vue-material-design-icons/CodeTags.vue'
import SlashForwardIcon from 'vue-material-design-icons/SlashForward.vue'
import CopyWithResultsIcon from './CopyWithResultsIcon.vue'
import { keyboardReducesViewport, visibleViewport } from './services/menu-placement.js'
import { MENU_COLORS } from './services/palette-labels.js'
import { safeNoteUrl } from './services/markdown.js'
import { textFormatStyle } from './services/text-format.js'

const props = defineProps({ selection: { type: Object, required: true } })
const emit = defineEmits(['format', 'note', 'wrap-code', 'copy-with-results', 'open-slash-menu', 'close', 'return-focus', 'blur', 'interact'])
const host = ref(null), panel = ref(''), href = ref(''), submitted = ref(false), placement = ref({ visibility: 'hidden' })
const styles = [
	{ key: 'bold', label: t('cocalculator', 'Bold'), icon: BoldIcon },
	{ key: 'italic', label: t('cocalculator', 'Italic'), icon: ItalicIcon },
	{ key: 'underline', label: t('cocalculator', 'Underline'), icon: UnderlineIcon },
	{ key: 'strike', label: t('cocalculator', 'Strikethrough'), icon: StrikeIcon },
	{ key: 'small', label: t('cocalculator', 'Small font'), title: t('cocalculator', 'Small font (10 px)'), icon: SmallIcon },
]

function normalizeLinkInput(raw) {
	const trimmed = String(raw || '').trim()
	if (!trimmed) return ''
	if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) return trimmed
	if (trimmed.includes('@') && !trimmed.includes('/')) return `mailto:${trimmed}`
	if (/^[a-zA-Z\d-]+(\.[a-zA-Z\d-]+)+([/?#:]|$)/.test(trimmed)) return `https://${trimmed}`
	return trimmed
}

const colorTitle = computed(() => panel.value === 'color' ? t('cocalculator', 'Text color') : t('cocalculator', 'Background color'))
const urlError = computed(() => submitted.value && !safeNoteUrl(normalizeLinkInput(href.value)))

function focusPanelInput(selector) {
	emit('interact')
	nextTick(() => {
		const input = host.value?.querySelector(selector)
		if (input) {
			emit('interact')
			input.focus()
		}
	})
}

function handleToolbarMouseDown(event) {
	emit('interact')
	if (event.target.closest('input, textarea, select')) return
	const field = event.target.closest('.input-field')
	if (field) {
		event.preventDefault()
		field.querySelector('input, textarea, select')?.focus()
		return
	}
	event.preventDefault()
}

function togglePanel(name) {
	panel.value = panel.value === name ? '' : name
	if (name === 'link') {
		href.value = props.selection.format.href || ''
		submitted.value = false
		if (panel.value === 'link') focusPanelInput('.selection-link-panel input')
	}
	if (!panel.value) emit('return-focus')
}

function setColor(id) { emit('format', { [panel.value]: id }); panel.value = ''; emit('return-focus') }
function saveLink() {
	submitted.value = true
	const url = safeNoteUrl(normalizeLinkInput(href.value))
	if (!url || url.length > 2048) return
	emit('format', { href: url }); panel.value = ''; emit('return-focus')
}
function removeLink() { emit('format', { href: null }); panel.value = ''; emit('return-focus') }

function escape() {
	if (panel.value) { panel.value = ''; emit('return-focus') }
	else emit('close', true)
}

async function position() {
	await nextTick()
	if (!host.value) return
	const rect = host.value.getBoundingClientRect(), anchor = props.selection.anchor
	const viewport = visibleViewport(window)
	const left = Math.max(viewport.left + 8, Math.min(anchor.left, viewport.left + viewport.width - rect.width - 8))
	const minTop = Math.max(viewport.top + 8, (document.getElementById('header')?.getBoundingClientRect().bottom || 0) + 8)
	const top = anchor.top - rect.height - 8 >= minTop ? anchor.top - rect.height - 8 : Math.min(anchor.bottom + 8, viewport.top + viewport.height - rect.height - 8)
	placement.value = { left: `${left}px`, top: `${Math.max(minTop, top)}px`, visibility: 'visible' }
}

function outside(event) { if (!host.value?.contains(event.target)) emit('close', false) }
function dismiss(event) {
	if (event?.target && host.value?.contains(event.target)) return
	if (keyboardReducesViewport(window)) { void position(); return }
	emit('close', false)
}
watch(() => props.selection.signature, () => { panel.value = '' })
watch([() => props.selection.anchor, panel], position, { deep: true })
onMounted(() => {
	position()
	document.addEventListener('pointerdown', outside, true)
	document.addEventListener('scroll', dismiss, true)
	window.addEventListener('resize', position)
	window.visualViewport?.addEventListener('resize', position)
	window.visualViewport?.addEventListener('scroll', position)
})
onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', outside, true)
	document.removeEventListener('scroll', dismiss, true)
	window.removeEventListener('resize', position)
	window.visualViewport?.removeEventListener('resize', position)
	window.visualViewport?.removeEventListener('scroll', position)
})
</script>

<template>
	<div ref="host" class="cocalculator-selection-toolbar" :data-editor-id="selection.editorId" :style="placement" @pointerdown="emit('interact')" @mousedown="handleToolbarMouseDown" @keydown.esc.stop.prevent="escape" @focusout="event => { if (!host.contains(event.relatedTarget)) emit('blur', event.relatedTarget) }">
		<div class="selection-tools" role="toolbar" :aria-label="t('cocalculator', 'Format selection')">
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Open command menu (/)')" :title="t('cocalculator', 'Open command menu (/)')" @mousedown.prevent @click="emit('open-slash-menu')"><template #icon><SlashForwardIcon :size="20" /></template></NcButton>
			<span class="selection-tool-divider" aria-hidden="true" />
			<NcButton v-for="style in styles" :key="style.key" variant="tertiary" :aria-label="style.label" :title="style.title || style.label" :aria-pressed="Boolean(selection.format[style.key])" @mousedown.prevent @click="emit('format', { [style.key]: !selection.format[style.key] })"><template #icon><component :is="style.icon" :size="20" /></template></NcButton>
			<span class="selection-tool-divider" aria-hidden="true" />
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Text color')" :title="t('cocalculator', 'Text color')" :aria-expanded="panel === 'color'" :aria-pressed="Boolean(selection.format.color)" @mousedown.prevent @click="togglePanel('color')"><template #icon><ColorIcon :size="20" /></template></NcButton>
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Background color')" :title="t('cocalculator', 'Background color')" :aria-expanded="panel === 'background'" :aria-pressed="Boolean(selection.format.background)" @mousedown.prevent @click="togglePanel('background')"><template #icon><HighlightIcon :size="20" /></template></NcButton>
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Link')" :title="t('cocalculator', 'Add or edit link')" :aria-expanded="panel === 'link'" :aria-pressed="Boolean(selection.format.href)" @mousedown.prevent @click="togglePanel('link')"><template #icon><LinkIcon :size="20" /></template></NcButton>
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Format as source code')" :title="t('cocalculator', 'Format as source code (`code`)')" @mousedown.prevent @click="emit('wrap-code')"><template #icon><CodeTagsIcon :size="20" /></template></NcButton>
			<span class="selection-tool-divider" aria-hidden="true" />
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Add note')" :title="selection.canNote ? t('cocalculator', 'Add note') : t('cocalculator', 'Select an unannotated range in one row to add a note')" :disabled="!selection.canNote" @mousedown.prevent @click="emit('note')"><template #icon><NoteIcon :size="20" /></template></NcButton>
			<span class="selection-tool-divider" aria-hidden="true" />
			<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Copy selection with results')" :title="t('cocalculator', 'Copy selection with results')" @mousedown.prevent @click="emit('copy-with-results')"><template #icon><CopyWithResultsIcon :size="20" /></template></NcButton>
		</div>

		<!-- Panel: Color / Background -->
		<div v-if="panel === 'color' || panel === 'background'" class="selection-color-panel" role="group" :aria-label="colorTitle">
			<span class="selection-panel-title">{{ colorTitle }}</span>
			<div class="selection-color-options">
				<NcButton v-for="color in MENU_COLORS" :key="color.id" class="selection-color" variant="tertiary" :class="`selection-color-${panel}`" :style="textFormatStyle({ [panel]: color.id })" :aria-label="`${colorTitle}: ${color.label}`" :title="color.label" :aria-pressed="selection.format[panel] === color.id" @mousedown.prevent @click="setColor(color.id)"><template #icon><CheckIcon v-if="selection.format[panel] === color.id" :size="18" /><span v-else aria-hidden="true">{{ panel === 'color' ? 'A' : '' }}</span></template></NcButton>
			</div>
			<NcButton variant="tertiary" @mousedown.prevent @click="setColor(null)">{{ panel === 'color' ? t('cocalculator', 'Default color') : t('cocalculator', 'No background') }}</NcButton>
		</div>

		<!-- Panel: Link -->
		<form v-if="panel === 'link'" class="selection-link-panel" :aria-label="t('cocalculator', 'Edit link')" @submit.prevent="saveLink">
			<NcTextField v-model="href" :label="t('cocalculator', 'Link address')" placeholder="https://…" :maxlength="2048" :error="urlError" :helper-text="urlError ? t('cocalculator', 'Enter a valid https://, http:// or mailto: address.') : ''" />
			<div class="selection-link-actions">
				<NcButton v-if="selection.format.href" variant="tertiary" @click="removeLink">{{ t('cocalculator', 'Remove') }}</NcButton>
				<NcButton variant="tertiary" @click="panel = ''; emit('return-focus')">{{ t('cocalculator', 'Cancel') }}</NcButton>
				<NcButton type="submit" variant="primary">{{ t('cocalculator', 'Apply') }}</NcButton>
			</div>
		</form>
	</div>
</template>
