<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, useId, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
	chart: { type: Object, required: true },
	colors: { type: Object, default: () => new Map() },
	colorStyle: { type: Object, default: () => ({}) },
	sourceNavigation: Boolean,
})
const emit = defineEmits(['source'])

const rootRef = ref(null)
const containerWidth = ref(600)
let resizeObserver = null

onMounted(() => {
	if (rootRef.value && typeof ResizeObserver !== 'undefined') {
		const initial = rootRef.value.clientWidth
		if (initial > 0) containerWidth.value = Math.round(initial)
		resizeObserver = new ResizeObserver(entries => {
			for (const entry of entries) {
				const w = entry.contentRect.width
				if (w > 0) containerWidth.value = Math.round(w)
			}
		})
		resizeObserver.observe(rootRef.value)
	}
})

onBeforeUnmount(() => {
	if (resizeObserver) {
		resizeObserver.disconnect()
		resizeObserver = null
	}
})

const padLeft = 20, padRight = 20
const width = computed(() => containerWidth.value || 600)

const trend = computed(() => props.chart.trend || {})
const seriesList = computed(() => trend.value.series || [])
const isMulti = computed(() => Boolean(trend.value.multi && seriesList.value.length > 1))
const isArea = computed(() => props.chart.appearance === 'area')

function seriesColorStyle(s, idx) {
	if (props.colors && typeof props.colors.get === 'function') {
		const style = props.colors.get(s.id)
		if (style) return style
	}
	if (idx === 0 && props.colorStyle && Object.keys(props.colorStyle).length) {
		return props.colorStyle
	}
	return {}
}

const gradientId = useId()

const seriesData = computed(() => {
	const w = width.value
	const usableW = Math.max(1, w - padLeft - padRight)
	const list = seriesList.value.length ? seriesList.value : [{
		id: props.chart.items?.[0]?.id || 's0',
		label: props.chart.title || '',
		points: trend.value.points || [],
		linePath: trend.value.linePath || '',
		areaPath: trend.value.areaPath || '',
		avgY: trend.value.avgY,
		avgText: trend.value.avgText,
		sumText: trend.value.sumText
	}]

	return list.map((s, idx) => {
		const rawPoints = s.points || []
		const totalDays = rawPoints.length
		const pts = rawPoints.map((p, i) => {
			const ratio = p.ratioX ?? (totalDays > 1 ? i / (totalDays - 1) : 0.5)
			const x = padLeft + ratio * usableW
			return { ...p, x }
		})

		const segments = []
		let current = []
		for (const p of pts) {
			if (p.y !== null) current.push(p)
			else if (current.length) { segments.push(current); current = [] }
		}
		if (current.length) segments.push(current)

		const linePath = segments.map(seg => seg.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')).join(' ')
		const baseY = (20 + 114).toFixed(1)
		const areaPath = segments.map(seg => {
			const first = seg[0], last = seg[seg.length - 1]
			const subLine = seg.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
			return `${subLine} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`
		}).join(' ')

		const style = seriesColorStyle(s, idx)

		return {
			...s,
			index: idx,
			points: pts,
			entryPoints: pts.filter(p => p.hasEntry && p.y !== null),
			linePath,
			areaPath,
			colorStyle: style,
			gradientId: `${gradientId}_${idx}`
		}
	})
})

const dynamicPoints = computed(() => seriesData.value[0]?.points || [])
const entryPoints = computed(() => dynamicPoints.value.filter(p => p.hasEntry))

const activeIndex = ref(-1)

const activePoint = computed(() => {
	if (activeIndex.value >= 0 && activeIndex.value < dynamicPoints.value.length) {
		return dynamicPoints.value[activeIndex.value]
	}
	return null
})

const activeSeriesPoints = computed(() => {
	if (activeIndex.value < 0) return []
	return seriesData.value.map(s => ({
		series: s,
		point: s.points[activeIndex.value]
	})).filter(item => item.point && item.point.y !== null)
})

const multiTooltipItems = computed(() => {
	if (activeIndex.value < 0 || !isMulti.value) return []
	return seriesData.value.map(s => {
		const pt = s.points[activeIndex.value]
		let valText = '—'
		if (pt) {
			if (trend.value.cumulative) {
				valText = pt.cumText || '—'
			} else {
				valText = pt.hasEntry ? pt.text : (pt.interpolated ? `≈ ${pt.text}` : '—')
			}
		}
		return {
			id: s.id,
			label: s.label,
			truncatedLabel: s.label.length > 14 ? s.label.slice(0, 13) + '…' : s.label,
			valText,
			colorStyle: s.colorStyle
		}
	})
})

function onPointerMove(event) {
	const firstSeries = seriesData.value[0]
	if (!firstSeries || !firstSeries.points.length) return
	const svg = event.currentTarget
	const rect = svg.getBoundingClientRect()
	const x = event.clientX - rect.left
	let closestIdx = 0
	let minDiff = Infinity
	for (let i = 0; i < firstSeries.points.length; i++) {
		const diff = Math.abs(firstSeries.points[i].x - x)
		if (diff < minDiff) {
			minDiff = diff
			closestIdx = i
		}
	}
	activeIndex.value = closestIdx
}

function onPointerLeave() {
	activeIndex.value = -1
}

function onKeydown(event) {
	if (!dynamicPoints.value.length) return
	if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
		event.preventDefault()
		event.stopPropagation()
		if (event.key === 'Home') {
			activeIndex.value = 0
		} else if (event.key === 'End') {
			activeIndex.value = dynamicPoints.value.length - 1
		} else if (event.key === 'ArrowLeft') {
			if (activeIndex.value <= 0) activeIndex.value = dynamicPoints.value.length - 1
			else activeIndex.value--
		} else if (event.key === 'ArrowRight') {
			if (activeIndex.value < 0 || activeIndex.value >= dynamicPoints.value.length - 1) activeIndex.value = 0
			else activeIndex.value++
		}
	} else if (event.key === 'Escape') {
		activeIndex.value = -1
	}
}

const ariaDescription = computed(() => {
	if (activePoint.value) {
		if (isMulti.value) {
			const valuesSummary = multiTooltipItems.value.map(item => `${item.label}: ${item.valText}`).join(', ')
			return `${activePoint.value.weekday}, ${activePoint.value.label}: ${valuesSummary}`
		}
		if (trend.value.cumulative) {
			const delta = activePoint.value.hasEntry ? t('cocalculator', 'Daily value: {delta}', { delta: activePoint.value.deltaText }) : t('cocalculator', 'No new entry')
			return t('cocalculator', '{date}: {value} cumulative ({delta})', { date: activePoint.value.weekday + ', ' + activePoint.value.label, value: activePoint.value.cumText || t('cocalculator', 'No entry'), delta })
		}
		return `${activePoint.value.weekday}, ${activePoint.value.label}: ${activePoint.value.hasEntry ? activePoint.value.text : t('cocalculator', 'No entry')}`
	}
	if (isMulti.value) {
		const labels = seriesData.value.map(s => s.label).join(' vs. ')
		return t('cocalculator', 'Comparison trend for {labels}. Use the arrow keys to navigate.', { labels })
	}
	if (trend.value.cumulative) {
		return t('cocalculator', 'Cumulative trend for {title}. Total: {total}. Use the arrow keys to navigate.', { title: props.chart.title, total: trend.value.sumText || '' })
	}
	return t('cocalculator', 'Trend for {title}. Days: {days}, average: {average}. Use the arrow keys to navigate.', { title: props.chart.title, days: trend.value.totalDays || 0, average: trend.value.avgText || '' })
})

// Tooltip clamp inside SVG width
const tooltipBox = computed(() => {
	if (!activePoint.value) return null
	const activePt = activePoint.value

	if (!isMulti.value) {
		const isCum = Boolean(trend.value.cumulative)
		const hasCumText = Boolean(activePt.cumText)
		const w = isCum && hasCumText ? 140 : 120
		const h = isCum && hasCumText ? 56 : 42
		let x = activePt.x - w / 2
		if (x < 12) x = 12
		if (x + w > width.value - 12) x = width.value - 12 - w
		let y = (activePt.y ?? 74) - h - 10
		if (y < 8) y = (activePt.y ?? 74) + 12
		return { x, y, w, h }
	}

	const numSeries = seriesData.value.length
	const maxLabelLen = Math.max(...seriesData.value.map(s => (s.label || '').length))
	const w = Math.min(240, Math.max(165, maxLabelLen * 6.8 + 80))
	const h = 26 + numSeries * 19

	let x = activePt.x - w / 2
	if (x < 12) x = 12
	if (x + w > width.value - 12) x = width.value - 12 - w

	const validYs = activeSeriesPoints.value.map(asp => asp.point?.y).filter(y => y !== null && y !== undefined)
	const minY = validYs.length ? Math.min(...validYs) : 74
	const maxY = validYs.length ? Math.max(...validYs) : 74

	let y = minY - h - 10
	if (y < 8) {
		y = maxY + 14
		if (y + h > 156) y = 156 - h
	}
	return { x, y, w, h }
})

const refBadgeLabel = computed(() => {
	if (!trend.value.refText) return ''
	return trend.value.refLabel ? `${trend.value.refLabel}: ${trend.value.refText}` : trend.value.refText
})
const refBadgeWidth = computed(() => {
	const len = refBadgeLabel.value.length
	return Math.max(48, Math.min(220, Math.round(len * 6.8 + 14)))
})
const refBadgeYOffset = computed(() => {
	return (trend.value.refY ?? 0) <= 26 ? 4 : -22
})

// Dynamically select intermediate axis date ticks that respect available width
const axisTicks = computed(() => {
	const pts = dynamicPoints.value
	if (!pts.length) return []
	if (pts.length === 1) {
		return [{ ...pts[0], anchor: 'middle' }]
	}

	const w = width.value
	const usableW = Math.max(1, w - padLeft - padRight)
	const N = pts.length

	const firstTick = { ...pts[0], anchor: 'start' }
	const lastTick = { ...pts[N - 1], anchor: 'end' }

	// Minimum pixel distance between adjacent label centers to prevent any crowding
	const minDistance = 70

	if (usableW < minDistance * 2.2) {
		return [firstTick, lastTick]
	}

	let candidates = []

	if (N >= 120) {
		if (N > 400) {
			candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (p.iso?.endsWith('-01-01') || (p.month === 1 && p.dayOfMonth === 1)))
			if (candidates.length < 2) {
				candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (p.dayOfMonth === 1 || p.iso?.endsWith('-01')) && [1, 4, 7, 10].includes(p.month))
			}
		} else {
			candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (p.dayOfMonth === 1 || p.iso?.endsWith('-01')))
			if (usableW < 450) {
				candidates = candidates.filter((_, idx) => idx % 2 === 0)
			}
		}
	} else if (N >= 35) {
		candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (p.dayOfMonth === 1 || p.iso?.endsWith('-01')))
		if (candidates.length < 2 || usableW >= 500) {
			candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (p.dayOfMonth === 1 || p.dayOfMonth === 15))
		}
	} else if (N >= 16) {
		const getDay = p => p.dayOfMonth || (p.iso ? Number(p.iso.split('-')[2]) : 0)
		if (usableW >= 540) {
			candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (getDay(p) ? getDay(p) % 5 === 0 : i % 5 === 0))
		} else if (usableW >= 300) {
			candidates = pts.filter((p, i) => i > 0 && i < N - 1 && (getDay(p) ? getDay(p) % 10 === 0 : (i + 1) % 10 === 0))
		} else {
			candidates = [pts[Math.floor(N / 2)]]
		}
	} else if (N >= 7) {
		if (usableW >= 460) {
			const step = N <= 8 ? 2 : 3
			candidates = pts.filter((_, i) => i > 0 && i < N - 1 && i % step === 0)
		} else if (usableW >= 260) {
			if (N >= 10) {
				const i1 = Math.round(N / 3), i2 = Math.round((2 * N) / 3)
				candidates = [pts[i1], pts[i2]]
			} else {
				candidates = [pts[Math.floor(N / 2)]]
			}
		} else {
			candidates = [pts[Math.floor(N / 2)]]
		}
	} else {
		candidates = [pts[Math.floor(N / 2)]]
	}

	const accepted = []
	let lastX = firstTick.x

	for (const candidate of candidates) {
		if (candidate.x - lastX >= minDistance && lastTick.x - candidate.x >= minDistance) {
			accepted.push({ ...candidate, anchor: 'middle' })
			lastX = candidate.x
		}
	}

	if (!accepted.length && usableW >= minDistance * 2.2) {
		const mid = pts[Math.floor(N / 2)]
		if (mid.x - firstTick.x >= minDistance && lastTick.x - mid.x >= minDistance) {
			accepted.push({ ...mid, anchor: 'middle' })
		}
	}

	return [firstTick, ...accepted, lastTick]
})
</script>
<template>
	<div ref="rootRef" class="chart-trend-view" :style="colorStyle" :tabindex="0" role="region" :aria-label="ariaDescription" @keydown="onKeydown">
		<svg class="chart-trend-svg" :viewBox="`0 0 ${width} 160`" @pointermove="onPointerMove" @pointerleave="onPointerLeave">
			<defs>
				<linearGradient
					v-for="s in seriesData"
					:key="'grad-' + s.id"
					:id="s.gradientId"
					class="chart-trend-series"
					:style="s.colorStyle"
					x1="0" y1="0" x2="0" y2="1"
				>
					<stop offset="0%" stop-color="var(--chart-color)" stop-opacity="0.32" />
					<stop offset="100%" stop-color="var(--chart-color)" stop-opacity="0.02" />
				</linearGradient>
			</defs>

			<!-- Reference line -->
			<g v-if="trend.refY !== undefined" class="chart-trend-ref-group">
				<line :x1="padLeft" :y1="trend.refY" :x2="width - padRight" :y2="trend.refY" class="chart-trend-ref-line" />
				<g class="chart-trend-ref-badge" :transform="`translate(${width - padRight}, ${trend.refY})`">
					<rect :x="-refBadgeWidth" :y="refBadgeYOffset" :width="refBadgeWidth" height="18" rx="3" class="chart-trend-ref-badge-bg" />
					<text :x="-refBadgeWidth / 2" :y="refBadgeYOffset + 13" text-anchor="middle" class="chart-trend-ref-badge-text">{{ refBadgeLabel }}</text>
				</g>
			</g>

			<!-- Average baseline (single tracker only) -->
			<g v-if="!isMulti && trend.showAverage && trend.avgY !== undefined" class="chart-trend-avg-group">
				<line :x1="padLeft" :y1="trend.avgY" :x2="width - padRight" :y2="trend.avgY" class="chart-trend-avg-line" stroke="currentColor" stroke-dasharray="4 4" opacity="0.35" />
				<text :x="width - padRight" :y="trend.avgY > 24 ? trend.avgY - 4 : trend.avgY + 12" text-anchor="end" class="chart-trend-avg-label">Ø {{ trend.avgText }}</text>
			</g>

			<!-- Area fill -->
			<template v-if="isArea">
				<path
					v-for="s in seriesData"
					:key="'area-' + s.id"
					:d="s.areaPath"
					:fill="`url(#${s.gradientId})`"
					:style="s.colorStyle"
					:opacity="isMulti ? 0.25 : 1"
					class="chart-trend-area chart-trend-series"
				/>
			</template>

			<!-- Line path -->
			<path
				v-for="s in seriesData"
				:key="'line-' + s.id"
				:d="s.linePath"
				fill="none"
				stroke="var(--chart-color)"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				:style="s.colorStyle"
				class="chart-trend-line chart-trend-series"
			/>

			<!-- Entry data points -->
			<g v-for="s in seriesData" :key="'pts-' + s.id" :style="s.colorStyle" class="chart-trend-series">
				<circle
					v-for="point in s.entryPoints"
					:key="point.iso"
					:cx="point.x"
					:cy="point.y"
					:r="activePoint?.iso === point.iso ? 5 : 3"
					:fill="activePoint?.iso === point.iso ? 'var(--color-main-background, #fff)' : 'var(--chart-color)'"
					stroke="var(--chart-color)"
					stroke-width="2"
					class="chart-trend-point"
				/>
			</g>

			<!-- Active day cursor and guide -->
			<g v-if="activePoint">
				<line :x1="activePoint.x" y1="14" :x2="activePoint.x" y2="134" class="chart-trend-cursor" stroke="currentColor" stroke-dasharray="2 2" opacity="0.45" />
				<circle
					v-for="asp in activeSeriesPoints"
					:key="'active-dot-' + asp.series.id"
					:cx="asp.point.x"
					:cy="asp.point.y"
					r="5.5"
					fill="var(--color-main-background, #fff)"
					stroke="var(--chart-color)"
					stroke-width="2.5"
					:style="asp.series.colorStyle"
					class="chart-trend-active-dot chart-trend-series"
				/>
			</g>

			<!-- Tooltip -->
			<template v-if="tooltipBox && activePoint">
				<!-- Single-tracker tooltip -->
				<g v-if="!isMulti" class="chart-trend-tooltip" pointer-events="none">
					<rect :x="tooltipBox.x" :y="tooltipBox.y" :width="tooltipBox.w" :height="tooltipBox.h" rx="4" class="chart-trend-tooltip-bg" />
					<text :x="tooltipBox.x + tooltipBox.w / 2" :y="tooltipBox.y + 15" text-anchor="middle" class="chart-trend-tooltip-date">{{ activePoint.weekday }}, {{ activePoint.label }}</text>
					<template v-if="trend.cumulative">
						<template v-if="activePoint.cumText">
							<text :x="tooltipBox.x + tooltipBox.w / 2" :y="tooltipBox.y + 31" text-anchor="middle" class="chart-trend-tooltip-val">{{ activePoint.cumText }}</text>
							<text :x="tooltipBox.x + tooltipBox.w / 2" :y="tooltipBox.y + 46" text-anchor="middle" class="chart-trend-tooltip-delta">{{ activePoint.hasEntry ? (activePoint.deltaText?.startsWith('-') ? activePoint.deltaText : `+${activePoint.deltaText}`) : t('cocalculator', 'No new entry') }}</text>
						</template>
						<template v-else>
							<text :x="tooltipBox.x + tooltipBox.w / 2" :y="tooltipBox.y + 32" text-anchor="middle" class="chart-trend-tooltip-val">{{ t('cocalculator', 'No entry yet') }}</text>
						</template>
					</template>
					<template v-else>
						<text :x="tooltipBox.x + tooltipBox.w / 2" :y="tooltipBox.y + 32" text-anchor="middle" class="chart-trend-tooltip-val">{{ activePoint.hasEntry ? activePoint.text : t('cocalculator', 'No entry') }}</text>
					</template>
				</g>

				<!-- Multi-tracker tooltip -->
				<g v-else class="chart-trend-tooltip" pointer-events="none">
					<rect :x="tooltipBox.x" :y="tooltipBox.y" :width="tooltipBox.w" :height="tooltipBox.h" rx="4" class="chart-trend-tooltip-bg" />
					<text :x="tooltipBox.x + 12" :y="tooltipBox.y + 15" text-anchor="start" class="chart-trend-tooltip-date">{{ activePoint.weekday }}, {{ activePoint.label }}</text>
					<g
						v-for="(item, idx) in multiTooltipItems"
						:key="'tip-' + item.id"
						:transform="`translate(${tooltipBox.x}, ${tooltipBox.y + 31 + idx * 19})`"
						:style="item.colorStyle"
						class="chart-trend-series"
					>
						<circle cx="16" cy="-4" r="3.5" fill="var(--chart-color)" />
						<text x="25" y="0" text-anchor="start" class="chart-trend-tooltip-multi-label">{{ item.truncatedLabel }}</text>
						<text :x="tooltipBox.w - 12" y="0" text-anchor="end" class="chart-trend-tooltip-multi-val">{{ item.valText }}</text>
					</g>
				</g>
			</template>

			<!-- Date boundary and intermediate labels at bottom -->
			<g class="chart-trend-axis">
				<text
					v-for="tick in axisTicks"
					:key="tick.iso + tick.x"
					:x="tick.x"
					y="152"
					:text-anchor="tick.anchor"
					class="chart-trend-axis-label"
				>
					{{ tick.label }}
				</text>
			</g>
		</svg>

		<!-- Multi-trend legend -->
		<div v-if="isMulti" class="chart-trend-legend" role="list" :aria-label="t('cocalculator', 'Legend')">
			<div
				v-for="s in seriesData"
				:key="'legend-' + s.id"
				class="chart-trend-legend-item chart-trend-series"
				:style="s.colorStyle"
				role="listitem"
			>
				<span class="chart-trend-legend-pill" aria-hidden="true" />
				<span class="chart-trend-legend-label">{{ s.label }}</span>
				<span class="chart-trend-legend-val">{{ trend.cumulative ? s.sumText : `Ø ${s.avgText}` }}</span>
			</div>
		</div>
	</div>
</template>
