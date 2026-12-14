<script setup>
import { nextTick, ref, watchEffect } from 'vue'
import { autoUpdate, computePosition, flip, getOverflowAncestors, offset, shift } from '@floating-ui/dom'
import ChartSegmentDetails from './ChartSegmentDetails.vue'
const props = defineProps({ host: { type: Object, required: true }, segment: { type: Object, required: true }, segments: { type: Array, required: true } })
const tooltip = ref(null), pointer = ref(null), placement = ref('top')
const ready = ref(false)
const tooltipStyle = ref({ visibility: 'hidden' }), pointerStyle = ref({}), pointerPath = ref('')
// A virtual reference keeps even very small (or zero) sources anchored to their
// own position. Its context preserves the sheet/dialog clipping boundaries.
watchEffect(onCleanup => {
	const host = props.host, panel = tooltip.value, tip = pointer.value, id = props.segment.id
	const segments = props.segments
	if (!host || !panel || !tip) return
	let cancelled = false, revision = 0, revealFrame
	// CodeMirror's line-number gutter can cover overflow without being a CSS
	// clipping ancestor, so include the actual content column as a side boundary.
	const sideBoundaries = [host.closest('.cm-content, .chart-preview') || host, ...getOverflowAncestors(host).filter(node => node instanceof Element)]
	const reference = {
		contextElement: host,
		getBoundingClientRect() {
			const track = host.querySelector('svg').getBoundingClientRect()
			let start = 0, center = 50
			for (const segment of segments) {
				const width = Math.max(0, Math.min(100, segment.width))
				if (segment.id === id) { center = start + width / 2; break }
				start += width
			}
			return new DOMRect(track.left + track.width * center / 100, track.top, 0, track.height)
		},
	}
	const update = async () => {
		const request = ++revision
		const result = await computePosition(reference, panel, {
			placement: 'top',
			middleware: [offset(10), flip({ fallbackPlacements: ['bottom'], padding: 8 }), shift({ boundary: sideBoundaries, padding: 8 })],
		})
		if (cancelled || request !== revision) return
		placement.value = result.placement
		const left = Math.round(result.x)
		tooltipStyle.value = { left: `${left}px`, top: `${Math.round(result.y)}px` }
		// Keep the arrow's base inside the rounded box, but let its tip lean
		// toward the exact source center when the box is shifted at an edge.
		const target = reference.getBoundingClientRect().left - host.getBoundingClientRect().left - left - panel.clientLeft
		const base = Math.max(8, Math.min(panel.clientWidth - 22, target - 7))
		pointerStyle.value = { left: `${base}px` }
		const top = result.placement === 'top'
		pointerPath.value = `M 0 ${top ? 0 : 8} L ${target - base} ${top ? 8 : 0} L 14 ${top ? 0 : 8}`
		// A new source starts invisible. Reveal only after its own geometry has
		// reached the DOM; never borrow the previous source's position.
		if (!ready.value) {
			await nextTick()
			if (cancelled || request !== revision) return
			cancelAnimationFrame(revealFrame)
			revealFrame = requestAnimationFrame(() => { if (!cancelled) ready.value = true })
		}
	}
	const stop = autoUpdate(reference, panel, update)
	onCleanup(() => { cancelled = true; cancelAnimationFrame(revealFrame); stop() })
}, { flush: 'post' })
</script>
<template>
	<div ref="tooltip" class="chart-segment-tooltip chart-bar-tooltip" :data-source-id="segment.id" :data-ready="ready" :data-placement="placement" :style="tooltipStyle" role="tooltip">
		<div class="chart-bar-details"><ChartSegmentDetails :segment="segment" /></div>
		<svg ref="pointer" class="chart-bar-pointer" :style="pointerStyle" width="14" height="8" viewBox="0 0 14 8" aria-hidden="true"><path :d="pointerPath" /></svg>
	</div>
</template>
