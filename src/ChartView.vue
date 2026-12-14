<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, useId, watch } from 'vue'
import ChartLegendToggle from './ChartLegendToggle.vue'
import ChartShareBar from './ChartShareBar.vue'
import ChartExport from './ChartExport.vue'
import ChartChange from './ChartChange.vue'
import ChartRing from './ChartRing.vue'
import ChartTrend from './ChartTrend.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import ArrowRightIcon from 'vue-material-design-icons/ArrowRight.vue'
import { chartColors } from './services/chart-colors.js'
const props = defineProps({ chart: { type: Object, required: true }, numberFormat: { type: String, default: 'de-AT' }, showHeading: { type: Boolean, default: true }, showSummary: { type: Boolean, default: true }, readonly: Boolean, sourceNavigation: Boolean })
const emit = defineEmits(['legend', 'source'])
const itemLabel = item => item.labelLine ? t('cocalculator', 'Row {line}', { line: item.labelLine }) : item.label
const sourceTitle = item => item.location
	? t('cocalculator', 'Jump to source: {label} ({location})', { label: itemLabel(item), location: item.location }, { escape: false })
	: t('cocalculator', 'Jump to source: {label}', { label: itemLabel(item) }, { escape: false })
// Read-only sheets may still reveal the legend without changing the document.
const localLegend = ref(null)
const legendVisible = computed(() => props.readonly && localLegend.value !== null ? localLegend.value : props.chart.legendVisible === true)
function toggleLegend() {
	const visible = !legendVisible.value
	if (props.readonly) localLegend.value = visible
	else emit('legend', visible)
}
const legendId = useId()
const shareRing = ref(null)
watch(legendVisible, visible => { if (!visible) shareRing.value?.hide() })
function legendKeydown(event) {
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	const delta = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key]
	if (delta === undefined && !['Home', 'End'].includes(event.key)) return
	const entries = [...event.currentTarget.closest('ul').querySelectorAll('.chart-legend-entry')]
	const index = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : entries.indexOf(event.currentTarget) + delta
	event.preventDefault(); event.stopPropagation()
	const next = index < 0 ? (event.currentTarget.closest('.chart-row') || event.currentTarget.closest('.chart-view')).querySelector('.chart-legend-toggle') : entries[Math.min(index, entries.length - 1)]
	next?.focus()
}
const summary = computed(() => [props.chart.subtitle, props.chart.total && (props.chart.appearance !== 'donut' || props.chart.empty) ? ((props.chart.mode === 'trend' || props.chart.breakdown) ? props.chart.total : t('cocalculator', 'Total: {total}', { total: props.chart.total })) : ''].filter(Boolean).join(' · '))
const percent = value => new Intl.NumberFormat(props.numberFormat, { maximumFractionDigits: 1 }).format(value) + ' %'
const colors = computed(() => chartColors(props.chart.items, props.chart.colorAssignments, props.chart.palette))
const columns = computed(() => props.chart.appearance === 'columns')
const rings = computed(() => props.chart.appearance === 'rings')
const share = computed(() => props.chart.mode === 'share')
const isTrend = computed(() => props.chart.mode === 'trend')
const hasLegend = computed(() => share.value && props.chart.items.length > 0 && !props.chart.error)
defineExpose({ legendVisible, legendId, toggleLegend, hasLegend })
const donut = computed(() => props.chart.appearance === 'donut')
const segments = computed(() => props.chart.items.map(item => ({ id: item.id, width: item.width, colors: colors.value.get(item.id), label: itemLabel(item), text: item.text, percent: percent(item.percent), detail: item.detail })))
</script>
<template>
	<section class="chart-view" :aria-label="chart.title">
		<div v-if="showHeading" class="chart-heading">
			<strong>{{ chart.title }}</strong>
			<span v-if="showSummary && summary && !chart.error">{{ summary }}</span>
			<ChartExport v-if="!chart.error && !chart.empty && chart.items?.length" :chart="chart" :number-format="numberFormat" />
			<ChartLegendToggle v-if="hasLegend" :visible="legendVisible" :controls="legendId" @toggle="toggleLegend" />
		</div>
		<p v-if="chart.error" class="chart-message chart-error" role="status">{{ chart.error }}</p>
		<template v-else>
			<p v-if="!showHeading && showSummary && summary" class="chart-subtitle">{{ summary }}</p>
			<p v-if="chart.empty" class="chart-message">{{ chart.empty }}</p>
			<ChartTrend v-else-if="isTrend" :chart="chart" :colors="colors" :color-style="colors.get(chart.items[0]?.id)" :source-navigation="sourceNavigation" @source="emit('source', $event)" />
			<div v-else :class="{ 'chart-share-layout': share }">
			<ChartRing ref="shareRing" v-if="donut && !chart.empty" class="chart-share-ring" :segments="segments" :overhang-percent="chart.reference?.isExceeded ? chart.reference.overhangPercent : 0" :has-budget="Boolean(chart.reference)" interactive>
				<template v-if="chart.reference">
					<small class="chart-ring-budget-label" :class="{ 'is-warn': chart.reference.isExceeded }">{{ chart.reference.label || t('cocalculator', 'Budget') }}: {{ chart.reference.text }}</small>
					<strong class="chart-ring-budget-total" :class="{ 'is-warn': chart.reference.isExceeded }">{{ chart.total }}</strong>
					<span class="chart-budget-pill" :class="{ 'is-overhang': chart.reference.isExceeded }">{{ chart.reference.statusText }}</span>
				</template>
				<template v-else>
					<small>{{ t('cocalculator', 'Total') }}</small><strong>{{ chart.total }}</strong>
				</template>
			</ChartRing>
			<div v-if="share && !donut && chart.reference" class="chart-share-budget-header">
				<span class="chart-budget-pill" :class="{ 'is-overhang': chart.reference.isExceeded }">
					{{ chart.reference.label || t('cocalculator', 'Budget') }}: {{ chart.reference.text }} · {{ chart.reference.statusText }}
				</span>
			</div>
			<ChartShareBar ref="shareRing" v-if="share && !donut && !chart.empty" :segments="segments" />
			<div v-if="chart.items.length" v-show="!share || legendVisible" :id="legendId" class="chart-items-wrapper" :class="{ 'chart-columns-scroll': columns, 'chart-share-legend': share }" :tabindex="columns && chart.items.length > 2 ? 0 : undefined" :role="columns ? 'region' : undefined" :aria-label="columns ? t('cocalculator', 'Column chart') : undefined">
			<div v-if="chart.mode === 'compare' && chart.reference && !columns" class="chart-bars-reference-header">
				<span class="chart-reference-badge">
					<span class="chart-reference-badge-line" aria-hidden="true" />
					<span class="chart-reference-badge-label">{{ chart.reference.label }}: {{ chart.reference.text }}</span>
				</span>
			</div>
			<div class="chart-bars-container" :class="{ 'has-reference': chart.mode === 'compare' && chart.reference && !columns }">
				<div v-if="chart.mode === 'compare' && chart.reference && !columns" class="chart-bars-reference-line" :style="{ left: `${chart.reference.position}%` }" aria-hidden="true" />
				<ul class="chart-items" :class="{ 'chart-items-columns': columns, 'chart-items-rings': rings }" :style="columns ? { gridTemplateColumns: `repeat(${chart.items.length}, minmax(120px, 1fr))` } : undefined">
					<li v-for="(item, index) in chart.items" :key="item.id" class="chart-item" :class="{ 'chart-item-bar': !share && !rings, 'has-overhang': item.exceedsReference }" :style="colors.get(item.id)">
						<ChartRing v-if="rings" :segments="[{ width: item.width }]" :overhang-percent="item.percent > 100 ? item.percent - 100 : 0" :has-budget="true" class="chart-progress-ring">
							<strong>{{ percent(item.percent) }}</strong>
							<small class="chart-item-value">{{ item.text }} / {{ item.targetText }}</small>
						</ChartRing>
						<span v-if="columns" class="chart-column-value">{{ item.text }}</span>
						<div v-if="columns" class="chart-column-track" aria-hidden="true">
							<span class="chart-column-zero" :style="{ bottom: `${chart.zero}%` }" />
							<template v-if="item.exceedsReference">
								<span class="chart-column-fill" :style="{ bottom: `${item.start}%`, height: `${item.baseWidth}%` }" />
								<span class="chart-column-fill chart-column-fill-overhang" :style="{ bottom: `${item.start + item.baseWidth}%`, height: `${item.overhangWidth}%` }" />
							</template>
							<span v-else class="chart-column-fill" :style="{ bottom: `${item.start}%`, height: `${item.width}%` }" />
							<span v-if="chart.mode === 'compare' && chart.reference" class="chart-column-reference-line" :style="{ bottom: `${chart.reference.position}%` }">
								<span v-if="index === chart.items.length - 1" class="chart-columns-reference-badge">{{ chart.reference.label }}: {{ chart.reference.text }}</span>
							</span>
						</div>
						<div v-if="share" class="chart-legend-row">
						<button type="button" class="chart-legend-entry" :tabindex="legendVisible ? 0 : -1" @mouseenter="shareRing?.showSource(item.id)" @mouseleave="shareRing?.leave()" @focus="shareRing?.showSource(item.id)" @blur="shareRing?.leave()" @click.stop="shareRing?.showSource(item.id)" @keydown="legendKeydown">
							<span class="chart-item-name" :title="item.detail || undefined"><i class="chart-dot" aria-hidden="true" />{{ itemLabel(item) }}</span>
							<span class="chart-item-value">{{ item.text }} · {{ percent(item.percent) }}</span>
						</button>
						<NcButton v-if="sourceNavigation && item.sourceId" class="chart-source-link chart-source-icon" variant="tertiary" size="small" :title="sourceTitle(item)" :aria-label="sourceTitle(item)" :tabindex="legendVisible ? 0 : -1" @click.stop="emit('source', item.sourceId)"><template #icon><ArrowRightIcon :size="16" /></template></NcButton>
						</div>
						<div v-else class="chart-item-caption">
							<span class="chart-item-label"><NcButton v-if="sourceNavigation && item.sourceId" class="chart-source-link chart-source-label" variant="tertiary" :title="sourceTitle(item)" :aria-label="sourceTitle(item)" @click.stop="emit('source', item.sourceId)">{{ itemLabel(item) }}<small v-if="item.running"> · {{ t('cocalculator', 'running') }}</small></NcButton><span v-else class="chart-item-name" :title="item.detail || item.location">{{ itemLabel(item) }}<small v-if="item.running"> · {{ t('cocalculator', 'running') }}</small></span><ChartChange v-if="index === 0 && chart.change && chart.change.direction !== 'equal'" :change="chart.change" /></span>
							<span v-if="!columns && !rings" class="chart-item-value">{{ item.text }}<template v-if="chart.mode === 'progress'"> / {{ item.targetText }}</template><template v-if="chart.mode !== 'compare'"> · {{ percent(item.percent) }}</template><span v-if="item.exceedsReference" class="chart-item-overhang-hint">(+{{ item.overhangDeltaText }})</span></span>
						</div>
						<div v-if="chart.mode !== 'share' && !columns && !rings" class="chart-track" aria-hidden="true">
							<span v-if="chart.mode === 'compare' && chart.zero > 0" class="chart-zero" :style="{ left: `${chart.zero}%` }" />
							<template v-if="item.exceedsReference">
								<span class="chart-fill" :style="{ left: `${item.start}%`, width: `${item.baseWidth}%` }" />
								<span class="chart-fill chart-fill-overhang" :style="{ left: `${item.start + item.baseWidth}%`, width: `${item.overhangWidth}%` }" />
							</template>
							<span v-else class="chart-fill" :style="{ left: `${item.start}%`, width: `${item.width}%` }" />
						</div>
						<small v-if="item.period && item.period !== item.label" class="chart-period">{{ item.period }}</small>
					</li>
				</ul>
			</div>
			</div>
			</div>
		</template>
	</section>
</template>
