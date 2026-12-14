<script setup>
import { ref, watch, inject, onBeforeUnmount } from 'vue'
import { chartTooltipGuard } from './services/chart-tooltip-guard.js'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcPopover from '@nextcloud/vue/components/NcPopover'
import TrendingUpIcon from 'vue-material-design-icons/TrendingUp.vue'
import TrendingDownIcon from 'vue-material-design-icons/TrendingDown.vue'
defineProps({ change: { type: Object, required: true } })
const shown = ref(false)
const guard = inject(chartTooltipGuard, null)
const root = ref(null)
const panel = ref(null)
let hideTimer
function show() { clearTimeout(hideTimer); shown.value = true }
function hide() { clearTimeout(hideTimer); shown.value = false }
function leave() { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 150) }
onBeforeUnmount(() => clearTimeout(hideTimer))
// Hover must remain dismissible without moving focus, including inside a dialog.
watch(shown, (visible, previous, onCleanup) => {
	if (!visible) return
	const release = guard?.()
	const dismiss = event => {
		if (event.key !== 'Escape') return
		event.preventDefault(); event.stopImmediatePropagation(); hide()
	}
	const outside = event => { if (!root.value?.contains(event.target) && !panel.value?.contains(event.target)) hide() }
	window.addEventListener('keydown', dismiss, true)
	document.addEventListener('pointerdown', outside, true)
	onCleanup(() => { window.removeEventListener('keydown', dismiss, true); document.removeEventListener('pointerdown', outside, true); release?.() })
})
</script>
<template>
	<span ref="root" class="chart-change-indicator" @mouseenter="show" @mouseleave="leave" @focusin="show" @focusout="leave" @mousedown.stop @click.stop @keydown.esc.stop.prevent="hide">
		<NcPopover :shown="shown" placement="bottom-start" :triggers="[]" :no-focus-trap="true" popover-base-class="chart-info-popover">
			<template #trigger>
				<NcButton class="chart-change-btn" :class="`chart-change-${change.direction}`" variant="tertiary" :aria-label="`${change.text}. ${change.context}`" @click="show">
					<template #icon><TrendingUpIcon v-if="change.direction === 'up'" :size="20" /><TrendingDownIcon v-else :size="20" /></template>
				</NcButton>
			</template>
			<div ref="panel" class="chart-change-tooltip" role="tooltip" @mouseenter="show" @mouseleave="leave">
				<strong>{{ change.text }}</strong>
				<span>{{ change.context }}</span>
			</div>
		</NcPopover>
	</span>
</template>
