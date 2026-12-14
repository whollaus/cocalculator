<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NoteTextOutlineIcon from 'vue-material-design-icons/NoteTextOutline.vue'
import NotePreview from './NotePreview.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({ text: { type: String, required: true }, label: { type: String, required: true }, tooltipId: { type: String, required: true }, iconSize: { type: Number, default: 16 } })
const emit = defineEmits(['open'])
const preview = ref(null)
let hoverTimer, blocked = false
function hidePreview() {
	clearTimeout(hoverTimer); hoverTimer = undefined; preview.value = null
	document.removeEventListener('scroll', hidePreview, true)
	window.removeEventListener('resize', hidePreview)
}
function leave() { hidePreview(); blocked = false }
function open(event) { blocked = true; hidePreview(); emit('open', event) }
function showPreview(event) {
	// Returned modal focus must not restart a preview without pointer movement.
	if (hoverTimer || preview.value || document.querySelector('.cocalculator-note-dialog')) return
	blocked = false
	if (!props.text) return
	const button = event.currentTarget
	document.addEventListener('scroll', hidePreview, true)
	window.addEventListener('resize', hidePreview)
	hoverTimer = setTimeout(() => {
		hoverTimer = undefined
		if (blocked || !button.isConnected || !button.matches(':hover') || document.querySelector('.cocalculator-note-dialog')) return
		const rect = button.getBoundingClientRect(), width = Math.min(340, window.innerWidth - 24)
		preview.value = { left: `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`, width: `${width}px`,
			...(window.innerHeight - rect.bottom < 260 && rect.top > 260 ? { bottom: `${window.innerHeight - rect.top + 6}px` } : { top: `${rect.bottom + 6}px` }) }
	}, 400)
}
watch(() => props.text, hidePreview)
onBeforeUnmount(hidePreview)
</script>

<template>
	<NcButton v-bind="$attrs" variant="tertiary-no-background" :aria-label="label" aria-haspopup="dialog" :aria-describedby="preview ? tooltipId : undefined" @click.stop.prevent="open" @mousemove="showPreview" @mouseleave="leave" @blur="hidePreview" @keydown.esc="hidePreview">
		<template #icon><NoteTextOutlineIcon :size="iconSize" /></template>
		<slot />
	</NcButton>
	<Teleport to="body">
		<div v-if="preview" :id="tooltipId" class="cocalculator-note-preview" :style="preview" role="tooltip"><NotePreview :text="text" /></div>
	</Teleport>
</template>
