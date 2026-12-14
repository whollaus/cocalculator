import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { chartTooltipGuard } from './chart-tooltip-guard.js'

// Shared hover, touch and keyboard behavior for proportional charts.
export function useChartSegments(props) {
	const root = ref(null), active = ref(0), shown = ref(false), selectedSource = ref(null)
	const guard = inject(chartTooltipGuard, null)
	let hideTimer
	const arcs = computed(() => {
		let offset = 0
		return props.segments.map(segment => {
			const width = Math.max(0, Math.min(100, segment.width))
			const arc = { ...segment, width, offset }
			offset += width
			return arc
		}).filter(segment => segment.width > 0)
	})
	const current = computed(() => props.segments.find(segment => segment.id === selectedSource.value) || arcs.value[active.value])
	function show(index) {
		if (!props.interactive) return
		clearTimeout(hideTimer)
		if (index !== undefined) { active.value = index; selectedSource.value = null }
		shown.value = true
	}
	function showSource(id) {
		const index = arcs.value.findIndex(arc => arc.id === id)
		if (index >= 0) active.value = index
		selectedSource.value = id
		show()
	}
	function hide() { clearTimeout(hideTimer); shown.value = false; selectedSource.value = null }
	function leave() { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 220) }
	function keydown(event, index) {
		if (!props.interactive || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
		if (['Enter', ' '].includes(event.key)) { event.preventDefault(); event.stopPropagation(); show(index); return }
		const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
		if (delta === undefined && !['Home', 'End'].includes(event.key)) return
		event.preventDefault(); event.stopPropagation()
		const next = event.key === 'Home' ? 0 : event.key === 'End' ? arcs.value.length - 1 : (index + delta + arcs.value.length) % arcs.value.length
		root.value.querySelectorAll('[data-chart-segment]')[next]?.focus()
	}
	watch(arcs, () => { if (active.value >= arcs.value.length) { active.value = 0; hide() } })
	// Escape dismisses the tooltip before a containing editor or title loses focus.
	watch(shown, (visible, previous, onCleanup) => {
		if (!visible) return
		const release = guard?.()
		const dismiss = event => {
			if (event.key !== 'Escape') return
			event.preventDefault(); event.stopImmediatePropagation(); hide()
		}
		const outside = event => { if (!root.value?.contains(event.target)) hide() }
		window.addEventListener('keydown', dismiss, true)
		document.addEventListener('pointerdown', outside, true)
		onCleanup(() => { window.removeEventListener('keydown', dismiss, true); document.removeEventListener('pointerdown', outside, true); release?.() })
	})
	onBeforeUnmount(() => clearTimeout(hideTimer))
	return { root, active, shown, arcs, current, show, showSource, hide, leave, keydown }
}
