<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, onBeforeUnmount, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'

const props = defineProps({ title: { type: String, required: true }, description: { type: String, default: '' }, tooltipId: { type: String, required: true }, readonly: { type: Boolean, default: false }, kind: { type: String, default: () => t('cocalculator', 'Annotation') } })
const emit = defineEmits(['open'])
const preview = ref(null)
const label = computed(() => {
	const action = props.readonly
		? t('cocalculator', 'View {kind}', { kind: props.kind }, { escape: false })
		: t('cocalculator', 'Edit {kind}', { kind: props.kind }, { escape: false })
	return [props.title.trim(), action].filter(Boolean).join(': ')
})
let timer, blocked = false
function hide() {
	clearTimeout(timer); timer = undefined; preview.value = null
	document.removeEventListener('scroll', hide, true)
	window.removeEventListener('resize', hide)
}
function open() { blocked = true; hide(); emit('open') }
function hover(event) {
	if (!props.description || timer || preview.value || document.querySelector('.cocalculator-note-dialog')) return
	blocked = false
	const button = event.currentTarget
	document.addEventListener('scroll', hide, true)
	window.addEventListener('resize', hide)
	timer = setTimeout(() => {
		timer = undefined
		if (blocked || !button.isConnected || !button.matches(':hover') || document.querySelector('.cocalculator-note-dialog')) return
		const rect = button.getBoundingClientRect(), width = Math.min(340, window.innerWidth - 24)
		preview.value = { left: `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`, width: `${width}px`,
			...(window.innerHeight - rect.bottom < 260 && rect.top > 260 ? { bottom: `${window.innerHeight - rect.top + 6}px` } : { top: `${rect.bottom + 6}px` }) }
	}, 400)
}
onBeforeUnmount(hide)
</script>

<template>
	<NcButton class="inline-note-title" variant="tertiary-no-background" :aria-label="label" :title="description ? undefined : title.trim() || label" aria-haspopup="dialog" :aria-describedby="preview ? tooltipId : undefined" @click.stop="open" @mousemove="hover" @mouseleave="hide" @blur="hide" @keydown.esc="hide">{{ title }}</NcButton>
	<Teleport to="body">
		<div v-if="preview" :id="tooltipId" class="cocalculator-note-preview cocalculator-inline-preview" :style="preview" role="tooltip"><div><template v-if="title.trim()"><strong>{{ title }}</strong><br></template>{{ description }}</div></div>
	</Teleport>
</template>
