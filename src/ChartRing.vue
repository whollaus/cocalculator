<script setup>
import { translate as t } from '@nextcloud/l10n'
import { useChartSegments } from './services/chart-segment-interaction.js'
import ChartSegmentDetails from './ChartSegmentDetails.vue'
const props = defineProps({ segments: { type: Array, required: true }, interactive: Boolean, overhangPercent: { type: Number, default: 0 }, hasBudget: Boolean })
const { root, active, shown, arcs, current, show, showSource, hide, leave, keydown } = useChartSegments(props)
defineExpose({ showSource, leave, hide })
</script>
<template>
	<div ref="root" class="chart-ring" @mouseleave="leave" @focusout="leave">
		<svg viewBox="0 0 100 100" :aria-hidden="interactive ? undefined : true" :role="interactive ? 'group' : undefined" :aria-label="interactive ? t('cocalculator', 'Explore shares with the arrow keys') : undefined" focusable="false">
			<circle class="chart-ring-track" cx="50" cy="50" r="40" />
			<circle v-for="(arc, index) in arcs" :key="index" class="chart-ring-fill" :style="arc.colors" :class="[{ 'is-active': interactive && shown && current?.id === arc.id }]" cx="50" cy="50" r="40" pathLength="100" :stroke-dasharray="`${arc.width} ${100 - arc.width}`" :stroke-dashoffset="-arc.offset" transform="rotate(-90 50 50)"
				:data-ring-segment="interactive ? index : undefined" :data-chart-segment="interactive ? index : undefined" :tabindex="interactive ? (active === index ? 0 : -1) : undefined" :role="interactive ? 'button' : undefined" :aria-label="interactive ? `${arc.label}: ${arc.text} · ${arc.percent}` : undefined" :aria-expanded="interactive ? shown && current?.id === arc.id : undefined"
				@mouseenter="show(index)" @mouseleave="leave" @focus="show(index)" @click.stop="show(index)" @keydown="keydown($event, index)" />
			<!-- Overlay boundaries without shrinking the values or their hit areas.
			     Limit their width for tiny slices so those remain visible. -->
			<line v-for="(arc, index) in interactive && arcs.length > 1 ? arcs : []" :key="`boundary-${index}`" class="chart-ring-boundary" x1="50" y1="16" x2="50" y2="4" :transform="`rotate(${arc.offset * 3.6} 50 50)`" :style="{ strokeWidth: Math.min(0.65, arc.width * 0.6, arcs[(index + arcs.length - 1) % arcs.length].width * 0.6) }" aria-hidden="true" />
			<line v-if="hasBudget || overhangPercent > 0" class="chart-ring-budget-marker" x1="50" y1="5" x2="50" y2="15" aria-hidden="true" />
			<circle v-if="overhangPercent > 0" class="chart-ring-overhang" cx="50" cy="50" r="46" pathLength="100" :stroke-dasharray="`${Math.min(100, overhangPercent)} ${Math.max(0, 100 - Math.min(100, overhangPercent))}`" stroke-dashoffset="0" transform="rotate(-90 50 50)" aria-hidden="true" />
		</svg>
		<div class="chart-ring-center">
			<Transition name="chart-ring-details" mode="out-in">
			<div v-if="interactive && shown && current" :key="current.id" class="chart-segment-tooltip" role="tooltip" @mouseenter="show()" @mouseleave="leave">
				<ChartSegmentDetails :segment="current" />
			</div>
			<div v-else key="total" class="chart-ring-total"><slot /></div>
			</Transition>
		</div>
	</div>
</template>
