<script setup>
import { translate as t } from '@nextcloud/l10n'
import { useChartSegments } from './services/chart-segment-interaction.js'
import ChartBarTooltip from './ChartBarTooltip.vue'
const props = defineProps({ segments: { type: Array, required: true }, interactive: { type: Boolean, default: true } })
const { root, active, shown, arcs, current, show, showSource, hide, leave, keydown } = useChartSegments(props)
defineExpose({ showSource, leave, hide })
</script>
<template>
	<div ref="root" class="chart-share-bar" @mouseleave="leave" @focusout="leave">
		<svg class="chart-share-track" viewBox="0 0 100 100" preserveAspectRatio="none" role="group" :aria-label="t('cocalculator', 'Explore shares with the arrow keys')" focusable="false">
			<rect v-for="(arc, index) in arcs" :key="arc.id" class="chart-share-segment" :class="{ 'is-active': shown && current?.id === arc.id }" :style="arc.colors" :x="arc.offset" y="0" :width="arc.width" height="100"
				:data-chart-segment="index" :tabindex="active === index ? 0 : -1" role="button" :aria-label="`${arc.label}: ${arc.text} · ${arc.percent}`" :aria-expanded="shown && current?.id === arc.id"
				@mouseenter="show(index)" @mouseleave="leave" @focus="show(index)" @click.stop="show(index)" @keydown="keydown($event, index)" />
			<line v-for="arc in arcs.slice(1)" :key="`boundary-${arc.id}`" class="chart-share-boundary" :x1="arc.offset" :x2="arc.offset" y1="0" y2="100" vector-effect="non-scaling-stroke" aria-hidden="true" />
		</svg>
		<Transition name="chart-ring-details" mode="out-in">
			<ChartBarTooltip v-if="shown && current" :key="current.id" :host="root" :segment="current" :segments="segments" />
		</Transition>
	</div>
</template>
