import { translate as t } from '@nextcloud/l10n'
import Decimal from 'decimal.js'
import { chartColors, getChartPalette } from './chart-colors.js'

function escapeXml(str) {
	return String(str ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;')
}

export function chartFilename(chart, extension = 'png') {
	const raw = (chart?.title || 'diagramm').toLowerCase()
	const clean = raw.replace(/[^a-z0-9äöüß_-]+/gi, '-').slice(0, 120).replace(/^-+|-+$/g, '') || 'diagramm'
	return `${clean}.${extension}`
}

function getItemColor(item, colorMap, index = 0, paletteId = 'default') {
	if (colorMap && typeof colorMap.get === 'function') {
		const c = colorMap.get(item.id)
		if (c?.['--chart-light-color']) return c['--chart-light-color']
	}
	const palette = getChartPalette(paletteId).colors
	return palette[index % palette.length][0]
}

export function chartToSvg(chart, options = {}) {
	if (!chart) return ''
	const padding = 28
	// Reserve a readable slot for each column; twelve months must not share
	// the same 640px canvas as a two-column comparison.
	const columnSlot = Math.max(100, ...((chart.items || []).map(item => Math.min(220, Math.max(String(item.label || '').length, String(item.text || '').length) * 8 + 20))))
	const width = Math.max(options.width || 640, chart.appearance === 'columns' ? (chart.items || []).length * columnSlot + padding * 2 : 0)
	const contentW = width - padding * 2
	const colorMap = options.colors || chartColors(chart.items || [], chart.colorAssignments, chart.palette)

	const title = chart.title || t('cocalculator', 'Chart')
	const summary = [
		chart.subtitle,
		chart.total && (chart.appearance !== 'donut' || chart.empty)
			? ((chart.mode === 'trend' || chart.breakdown) ? chart.total : t('cocalculator', 'Total: {total}', { total: chart.total }, { sanitize: false }))
			: ''
	].filter(Boolean).join(' · ')

	const headerH = summary ? 74 : 52

	let height = 300
	let contentSvg = ''

	const isDonut = chart.appearance === 'donut'
	const isRings = chart.appearance === 'rings'
	const isColumns = chart.appearance === 'columns'
	const isTrend = chart.mode === 'trend'
	const isShare = chart.mode === 'share'
	const isProgress = chart.mode === 'progress'
	const items = chart.items || []

	if (isTrend && chart.trend) {
		const trend = chart.trend
		const seriesList = trend.series && trend.series.length ? trend.series : [{
			id: items[0]?.id || 's0',
			label: title,
			points: trend.points || [],
			color: getItemColor({ id: items[0]?.id || 's0' }, colorMap, 0),
			avg: trend.avg,
			min: trend.min,
			max: trend.max,
			sum: trend.sum
		}]
		const isMulti = seriesList.length > 1
		const plotTop = headerH + 16
		const plotH = 130
		const padBottom = isMulti ? 30 + seriesList.length * 24 : 36
		height = plotTop + plotH + padBottom

		// Collect min/max across all series
		let allVals = []
		for (const s of seriesList) {
			for (const p of s.points || []) {
				const v = trend.cumulative ? p.cumValue : p.value
				if (v !== null && v !== undefined) allVals.push(v instanceof Decimal ? v : new Decimal(v))
			}
		}
		if (!allVals.length) allVals = [new Decimal(0)]
		let yMin = Decimal.min(...allVals)
		let yMax = Decimal.max(...allVals)
		if (trend.zeroBaseline || trend.cumulative) yMin = Decimal.min(0, yMin)
		if (yMin.eq(yMax)) yMax = yMin.plus(1)
		const ySpan = yMax.minus(yMin)

		let pathsSvg = ''
		for (let sIdx = 0; sIdx < seriesList.length; sIdx++) {
			const s = seriesList[sIdx]
			const sColor = s.color || getItemColor({ id: s.id }, colorMap, sIdx)
			const pts = s.points || []
			const totalDays = pts.length
			const computedPoints = pts.map((p, pIdx) => {
				const ratio = p.ratioX ?? (totalDays > 1 ? pIdx / (totalDays - 1) : 0.5)
				const x = padding + ratio * contentW
				const val = trend.cumulative ? p.cumValue : p.value
				let y = null
				if (val !== null && val !== undefined) {
					const decVal = val instanceof Decimal ? val : new Decimal(val)
					y = plotTop + plotH - decVal.minus(yMin).div(ySpan).times(plotH).toNumber()
				}
				return { ...p, x, y }
			})

			const segments = []
			let current = []
			for (const p of computedPoints) {
				if (p.y !== null) current.push(p)
				else if (current.length) { segments.push(current); current = [] }
			}
			if (current.length) segments.push(current)

			const linePath = segments.map(seg => seg.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')).join(' ')
			const baseY = (plotTop + plotH).toFixed(1)
			const areaPath = segments.map(seg => {
				const first = seg[0], last = seg[seg.length - 1]
				const subLine = seg.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
				return `${subLine} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`
			}).join(' ')

			if (chart.appearance === 'area' && areaPath) {
				pathsSvg += `<path d="${areaPath}" fill="${sColor}" opacity="0.2" />`
			}
			if (linePath) {
				pathsSvg += `<path d="${linePath}" fill="none" stroke="${sColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`
			}
			for (const p of computedPoints) {
				if (p.hasEntry && p.y !== null) {
					pathsSvg += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="${sColor}" />`
				}
			}
		}

		// Average line if single series
		let avgSvg = ''
		if (!isMulti && trend.avg !== undefined && trend.showAverage !== false) {
			const avgDec = trend.avg instanceof Decimal ? trend.avg : new Decimal(trend.avg)
			const avgY = plotTop + plotH - avgDec.minus(yMin).div(ySpan).times(plotH).toNumber()
			if (avgY >= plotTop && avgY <= plotTop + plotH) {
				avgSvg = `<line x1="${padding}" y1="${avgY.toFixed(1)}" x2="${width - padding}" y2="${avgY.toFixed(1)}" stroke="#a0aec0" stroke-width="1.5" stroke-dasharray="3 3" />`
			}
		}

		// Date markers at bottom
		let dateLabelsSvg = ''
		const samplePts = seriesList[0]?.points || []
		if (samplePts.length > 1) {
			const firstP = samplePts[0]
			const lastP = samplePts[samplePts.length - 1]
			const midP = samplePts[Math.floor(samplePts.length / 2)]
			const axisY = plotTop + plotH + 18
			dateLabelsSvg = `
				<text class="meta" x="${padding}" y="${axisY}" text-anchor="start">${escapeXml(firstP.label || '')}</text>
				<text class="meta" x="${padding + contentW / 2}" y="${axisY}" text-anchor="middle">${escapeXml(midP?.label || '')}</text>
				<text class="meta" x="${width - padding}" y="${axisY}" text-anchor="end">${escapeXml(lastP.label || '')}</text>
			`
		}

		// Multi-series legend below
		let legendSvg = ''
		if (isMulti) {
			const startLegendY = plotTop + plotH + 34
			for (let i = 0; i < seriesList.length; i++) {
				const s = seriesList[i]
				const sColor = s.color || getItemColor({ id: s.id }, colorMap, i)
				const lY = startLegendY + i * 22
				const valText = trend.cumulative ? (s.sumText || '') : (s.avgText ? `Ø ${s.avgText}` : '')
				legendSvg += `
					<circle cx="${padding + 6}" cy="${lY - 4}" r="5" fill="${sColor}" />
					<text class="label" x="${padding + 18}" y="${lY}">${escapeXml(s.label)}</text>
					<text class="value" x="${width - padding}" y="${lY}" text-anchor="end">${escapeXml(valText)}</text>
				`
			}
		}

		contentSvg = `
			<rect x="${padding}" y="${plotTop}" width="${contentW}" height="${plotH}" fill="#fcfcfc" rx="4" />
			<line x1="${padding}" y1="${plotTop + plotH}" x2="${width - padding}" y2="${plotTop + plotH}" stroke="#e2e8f0" stroke-width="1" />
			${avgSvg}
			${pathsSvg}
			${dateLabelsSvg}
			${legendSvg}
		`
	} else if (isDonut) {
		const donutCX = 140
		const donutCY = headerH + 105
		const radius = 60
		const strokeW = 24
		height = Math.max(headerH + 230, headerH + 20 + items.length * 28 + 24)

		let ringArcs = ''
		let cumOffset = 0
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const wPct = Math.max(0, item.percent || item.width || 0)
			ringArcs += `<circle cx="${donutCX}" cy="${donutCY}" r="${radius}" fill="none" stroke="${color}" stroke-width="${strokeW}" pathLength="100" stroke-dasharray="${wPct.toFixed(2)} ${(100 - wPct).toFixed(2)}" stroke-dashoffset="${(-cumOffset).toFixed(2)}" transform="rotate(-90 ${donutCX} ${donutCY})" />`
			cumOffset += wPct
		}

		let legendItems = ''
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const lY = headerH + 28 + i * 28
			const pctText = (item.percent !== undefined) ? `${item.percent.toFixed(1)} %` : ''
			const valText = [item.text, pctText].filter(Boolean).join(' · ')
			legendItems += `
				<circle cx="286" cy="${lY - 4}" r="5" fill="${color}" />
				<text class="label" x="298" y="${lY}">${escapeXml(item.label)}</text>
				<text class="value" x="${width - padding}" y="${lY}" text-anchor="end">${escapeXml(valText)}</text>
			`
		}

		let centerSvg = ''
		if (chart.reference) {
			const isWarn = chart.reference.isExceeded
			const metaColor = isWarn ? '#e53935' : '#718096'
			const valColor = isWarn ? '#e53935' : '#1a202c'
			centerSvg = `
				<text class="meta" x="${donutCX}" y="${donutCY - 10}" text-anchor="middle" font-size="11" fill="${metaColor}">${escapeXml(chart.reference.label || 'Budget')}: ${escapeXml(chart.reference.text)}</text>
				<text class="value" x="${donutCX}" y="${donutCY + 8}" text-anchor="middle" font-size="15" font-weight="700" fill="${valColor}">${escapeXml(chart.total || '')}</text>
				<text class="meta" x="${donutCX}" y="${donutCY + 24}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${metaColor}">${escapeXml(chart.reference.statusText || '')}</text>
			`
		} else {
			centerSvg = `
				<text class="meta" x="${donutCX}" y="${donutCY - 6}" text-anchor="middle">${escapeXml(t('cocalculator', 'Total'))}</text>
				<text class="value" x="${donutCX}" y="${donutCY + 16}" text-anchor="middle" font-size="15" font-weight="700">${escapeXml(chart.total || '')}</text>
			`
		}

		let overhangSvg = ''
		if (chart.reference?.isExceeded && chart.reference.overhangPercent > 0) {
			const oRad = radius + strokeW / 2 + 3
			const oCirc = 2 * Math.PI * oRad
			const oDash = (Math.min(100, chart.reference.overhangPercent) / 100) * oCirc
			overhangSvg = `
				<circle cx="${donutCX}" cy="${donutCY}" r="${oRad}" fill="none" stroke="#d32f2f" stroke-width="3" stroke-dasharray="${oDash.toFixed(1)} ${(oCirc - oDash).toFixed(1)}" transform="rotate(-90 ${donutCX} ${donutCY})" />
			`
		}

		contentSvg = `
			<circle cx="${donutCX}" cy="${donutCY}" r="${radius}" fill="none" stroke="#edf2f7" stroke-width="${strokeW}" />
			${ringArcs}
			${overhangSvg}
			${centerSvg}
			${legendItems}
		`
	} else if (isColumns) {
		const plotH = 150
		const colW = Math.min(60, Math.max(22, Math.floor(contentW / (Math.max(1, items.length) * 1.5))))
		const gap = (contentW - items.length * colW) / (items.length + 1)
		height = headerH + 20 + plotH + 36

		let colSvg = ''
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const x = padding + gap * (i + 1) + colW * i
			const hFill = Math.max(0, ((item.width || 0) / 100) * plotH)
			const baseline = headerH + 20 + plotH - ((item.start || 0) / 100) * plotH
			const yFill = baseline - hFill
			let fillCols = ''
			if (item.exceedsReference && typeof item.baseWidth === 'number' && typeof item.overhangWidth === 'number') {
				const baseH = Math.max(0, (item.baseWidth / 100) * plotH)
				const overH = Math.max(0, (item.overhangWidth / 100) * plotH)
				const yBase = baseline - baseH
				const yOver = yBase - overH
				fillCols = `
					<rect x="${x.toFixed(1)}" y="${yBase.toFixed(1)}" width="${colW}" height="${baseH.toFixed(1)}" rx="4" fill="${color}" />
					<rect x="${x.toFixed(1)}" y="${yOver.toFixed(1)}" width="${colW}" height="${overH.toFixed(1)}" rx="4" fill="url(#chart-overhang-pattern)" />
				`
			} else {
				fillCols = `<rect data-export="column" x="${x.toFixed(1)}" y="${yFill.toFixed(1)}" width="${colW}" height="${hFill.toFixed(1)}" rx="4" fill="${color}" />`
			}
			colSvg += `
				<rect x="${x.toFixed(1)}" y="${headerH + 20}" width="${colW}" height="${plotH}" rx="4" fill="#edf2f7" />
				${fillCols}
				<text class="value" x="${(x + colW / 2).toFixed(1)}" y="${(yFill - 6).toFixed(1)}" text-anchor="middle" font-size="11">${escapeXml(item.text)}</text>
				<text class="meta" x="${(x + colW / 2).toFixed(1)}" y="${headerH + 20 + plotH + 18}" text-anchor="middle"><title>${escapeXml(item.label)}</title>${escapeXml(String(item.label || '').length > 26 ? String(item.label).slice(0, 25) + '…' : item.label)}</text>
			`
		}

		let refColSvg = ''
		if (chart.reference && chart.mode === 'compare' && typeof chart.reference.position === 'number') {
			const refY = headerH + 20 + plotH - (chart.reference.position / 100) * plotH
			refColSvg = `
				<line x1="${padding}" y1="${refY.toFixed(1)}" x2="${(width - padding)}" y2="${refY.toFixed(1)}" stroke="#718096" stroke-width="1.5" stroke-dasharray="3 3" />
				<text class="meta" x="${width - padding}" y="${(refY - 6).toFixed(1)}" text-anchor="end">${escapeXml(chart.reference.label)}: ${escapeXml(chart.reference.text)}</text>
			`
		}

		const zeroY = headerH + 20 + plotH - ((chart.zero || 0) / 100) * plotH
		contentSvg = `${colSvg}<line data-export="zero" x1="${padding}" x2="${width - padding}" y1="${zeroY.toFixed(1)}" y2="${zeroY.toFixed(1)}" stroke="#718096" />${refColSvg}`
	} else if (isRings) {
		const ringCount = Math.max(1, items.length)
		const columns = Math.min(4, ringCount)
		const slotW = contentW / columns
		const ringSize = Math.min(130, slotW - 16)
		const radius = Math.floor(ringSize * 0.38)
		const strokeW = Math.max(6, Math.floor(ringSize * 0.11))
		const rowH = ringSize + 74
		height = headerH + Math.ceil(ringCount / columns) * rowH + 16

		let ringsSvg = ''
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const cx = padding + slotW * (i % columns) + slotW / 2
			const cy = headerH + Math.floor(i / columns) * rowH + 20 + ringSize / 2
			const wPct = Math.min(100, Math.max(0, item.percent || item.width || 0))
			const pctText = (item.percent !== undefined) ? `${item.percent.toFixed(0)} %` : `${wPct.toFixed(0)} %`
			const valText = item.targetText ? `${item.text || ''} / ${item.targetText}` : (item.text || '')

			ringsSvg += `
				<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${radius}" fill="none" stroke="#edf2f7" stroke-width="${strokeW}" />
				<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${radius}" fill="none" stroke="${color}" stroke-width="${strokeW}" pathLength="100" stroke-dasharray="${wPct.toFixed(2)} ${(100 - wPct).toFixed(2)}" stroke-linecap="round" transform="rotate(-90 ${cx.toFixed(1)} ${cy.toFixed(1)})" />
				<text class="value" x="${cx.toFixed(1)}" y="${(cy - 2).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="700">${escapeXml(pctText)}</text>
				<text class="meta" x="${cx.toFixed(1)}" y="${(cy + 13).toFixed(1)}" text-anchor="middle" font-size="9">${escapeXml(valText)}</text>
				<text class="label" x="${cx.toFixed(1)}" y="${(cy + radius + strokeW + 20).toFixed(1)}" text-anchor="middle">${escapeXml(item.label)}</text>
			`
		}

		contentSvg = ringsSvg
	} else if (isShare) {
		// Stacked Share Bar (Anteile Balken)
		const barH = 24
		const barY = headerH + 16
		let cumOffset = 0
		let segmentsSvg = ''
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const wPct = Math.max(0, item.percent || item.width || 0)
			const segW = (wPct / 100) * contentW
			const segX = (cumOffset / 100) * contentW
			segmentsSvg += `<rect x="${segX.toFixed(1)}" y="0" width="${segW.toFixed(1)}" height="${barH}" fill="${color}" />`
			cumOffset += wPct
		}

		let legendItems = ''
		const legendStartY = barY + barH + 28
		height = legendStartY + items.length * 28 + 16
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const lY = legendStartY + i * 28
			const pctText = (item.percent !== undefined) ? `${item.percent.toFixed(1)} %` : ''
			const valText = [item.text, pctText].filter(Boolean).join(' · ')
			legendItems += `
				<circle cx="${padding + 6}" cy="${lY - 4}" r="5" fill="${color}" />
				<text class="label" x="${padding + 18}" y="${lY}">${escapeXml(item.label)}</text>
				<text class="value" x="${width - padding}" y="${lY}" text-anchor="end">${escapeXml(valText)}</text>
			`
		}

		contentSvg = `
			<svg x="${padding}" y="${barY}" width="${contentW}" height="${barH}" rx="6">
				<rect x="0" y="0" width="${contentW}" height="${barH}" rx="6" fill="#edf2f7" />
				${segmentsSvg}
			</svg>
			${legendItems}
		`
	} else {
		// Horizontal Bars (Default for compare, progress)
		const itemH = 46
		const refHeight = (chart.reference && chart.mode === 'compare') ? 34 : 0
		height = headerH + items.length * itemH + refHeight + 20

		let barsSvg = ''
		for (let i = 0; i < items.length; i++) {
			const item = items[i]
			const color = getItemColor(item, colorMap, i)
			const y = headerH + i * itemH
			const valSuffix = isProgress && item.targetText ? ` / ${item.targetText}` : (chart.mode !== 'compare' && item.percent ? ` · ${item.percent.toFixed(1)} %` : '')
			const overhangSuffix = item.exceedsReference && item.overhangDeltaText ? ` (+${item.overhangDeltaText})` : ''
			const valText = `${item.text || ''}${valSuffix}${overhangSuffix}`

			let fillX = padding
			let fillW = Math.max(0, ((item.width || 0) / 100) * contentW)
			if (chart.zero > 0 && typeof item.start === 'number') {
				fillX = padding + (item.start / 100) * contentW
			}

			let fillBars = ''
			if (item.exceedsReference && typeof item.baseWidth === 'number' && typeof item.overhangWidth === 'number') {
				const baseW = Math.max(0, (item.baseWidth / 100) * contentW)
				const overW = Math.max(0, (item.overhangWidth / 100) * contentW)
				fillBars = `
					<rect x="${fillX.toFixed(1)}" y="${y + 22}" width="${baseW.toFixed(1)}" height="10" rx="5" fill="${color}" />
					<rect x="${(fillX + baseW).toFixed(1)}" y="${y + 22}" width="${overW.toFixed(1)}" height="10" rx="5" fill="url(#chart-overhang-pattern)" />
				`
			} else {
				fillBars = `<rect x="${fillX.toFixed(1)}" y="${y + 22}" width="${fillW.toFixed(1)}" height="10" rx="5" fill="${color}" />`
			}

			barsSvg += `
				<text class="label" x="${padding}" y="${y + 14}">${escapeXml(item.label)}</text>
				<text class="value" x="${width - padding}" y="${y + 14}" text-anchor="end">${escapeXml(valText)}</text>
				<rect x="${padding}" y="${y + 22}" width="${contentW}" height="10" rx="5" fill="#edf2f7" />
				${fillBars}
			`
		}

		let refSvg = ''
		if (chart.reference && chart.mode === 'compare' && typeof chart.reference.position === 'number') {
			const refX = padding + (chart.reference.position / 100) * contentW
			const lineY1 = headerH
			const lineY2 = headerH + items.length * itemH + 6
			refSvg = `
				<line x1="${refX.toFixed(1)}" y1="${lineY1}" x2="${refX.toFixed(1)}" y2="${lineY2}" stroke="#718096" stroke-width="1.5" stroke-dasharray="3 3" />
				<text class="meta" x="${refX.toFixed(1)}" y="${lineY2 + 16}" text-anchor="middle">${escapeXml(chart.reference.label)}: ${escapeXml(chart.reference.text)}</text>
			`
		}

		contentSvg = `${barsSvg}${refSvg}`
	}

	return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
	<defs>
		<pattern id="chart-overhang-pattern" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
			<rect width="8" height="8" fill="#edf2f7" />
			<rect width="4" height="8" fill="#d32f2f" />
		</pattern>
	</defs>
	<style>
		.title { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 18px; font-weight: 700; fill: #1a202c; }
		.subtitle { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; font-weight: 500; fill: #718096; }
		.label { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; font-weight: 500; fill: #2d3748; }
		.value { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; font-weight: 600; fill: #1a202c; }
		.meta { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 11px; font-weight: 500; fill: #718096; }
	</style>
	<rect width="100%" height="100%" rx="10" fill="#ffffff" />
	<text class="title" x="${padding}" y="36">${escapeXml(title)}</text>
	${summary ? `<text class="subtitle" x="${padding}" y="56">${escapeXml(summary)}</text>` : ''}
	${contentSvg}
</svg>`
}

export async function chartToPngBlob(chart, options = {}) {
	const width = options.width || 640
	const svgString = chartToSvg(chart, { ...options, width })
	const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
	const url = URL.createObjectURL(blob)

	return new Promise((resolve, reject) => {
		const img = new Image()
		img.onload = () => {
			try {
				const scale = 2
				const imgW = img.naturalWidth || img.width || width
				const imgH = img.naturalHeight || img.height || 360
				const canvas = document.createElement('canvas')
				canvas.width = Math.round(imgW * scale)
				canvas.height = Math.round(imgH * scale)
				const ctx = canvas.getContext('2d')
				if (!ctx) {
					URL.revokeObjectURL(url)
					reject(new Error(t('cocalculator', 'The canvas 2D context is unavailable.')))
					return
				}
				ctx.scale(scale, scale)
				ctx.drawImage(img, 0, 0, imgW, imgH)
				URL.revokeObjectURL(url)
				canvas.toBlob(pngBlob => {
					if (pngBlob) resolve(pngBlob)
					else reject(new Error(t('cocalculator', 'Could not create the PNG image.')))
				}, 'image/png')
			} catch (err) {
				URL.revokeObjectURL(url)
				reject(err)
			}
		}
		img.onerror = err => {
			URL.revokeObjectURL(url)
			reject(err)
		}
		img.src = url
	})
}

export function downloadBlob(blob, filename) {
	const url = URL.createObjectURL(blob)
	const a = document.createElement('a')
	a.href = url
	a.download = filename
	document.body.appendChild(a)
	a.click()
	document.body.removeChild(a)
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyPngToClipboard(blob) {
	if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
		throw new Error(t('cocalculator', 'This browser does not support clipboard access.'))
	}
	await navigator.clipboard.write([
		new ClipboardItem({ 'image/png': typeof blob === 'function' ? Promise.resolve().then(blob) : blob })
	])
}

export function nextcloudCopyName(filename, copyIndex = 0) {
	const name = String(filename ?? '').trim()
	if (copyIndex < 1) return name
	const dot = name.lastIndexOf('.')
	const number = copyIndex + 1
	const suffix = `-${number}`
	if (dot <= 0) return `${name}${suffix}`
	return `${name.slice(0, dot)}${suffix}${name.slice(dot)}`
}

export function nextcloudFilePath(folder, filename) {
	const name = String(filename ?? '').replace(/[\\/]/g, '').trim()
	const parts = String(folder ?? '').replace(/\\/g, '/').split('/').filter(part => part && part !== '.' && part !== '..')
	return `/${[...parts, name].filter(Boolean).join('/')}`
}

export function encodeNextcloudPath(path) {
	return String(path ?? '').split('/').map(segment => encodeURIComponent(segment)).join('/')
}

export async function saveToNextcloud({ blob, filename, mimeType = 'image/png' }) {
	const dialogs = await import('@nextcloud/dialogs')
	let folder
	try {
		folder = await dialogs.getFilePickerBuilder(t('cocalculator', 'Save in Nextcloud'))
			.setMultiSelect(false)
			.allowDirectories(true)
			.setMimeTypeFilter(['httpd/unix-directory'])
			.addButton({ label: t('cocalculator', 'Save here'), variant: 'primary', callback() {} })
			.build()
			.pick()
	} catch (error) {
		if (error instanceof dialogs.FilePickerClosed || error?.name === 'FilePickerClosed') {
			return null
		}
		throw error
	}

	if (folder === null || folder === undefined) return null

	const auth = await import('@nextcloud/auth')
	const uid = auth.getCurrentUser()?.uid || window.OC?.getCurrentUser?.()?.uid || window.oc_currentUser || ''
	if (!uid) throw new Error(t('cocalculator', 'Could not identify the Nextcloud user.'))

	const router = await import('@nextcloud/router')
	const axiosModule = await import('@nextcloud/axios')
	const axios = axiosModule.default || axiosModule
	return uploadChartExport({ blob, filename, mimeType, folder, uid }, {
		put: (url, data, options) => axios.put(url, data, options),
		remoteUrl: path => router.generateRemoteUrl(path),
	})
}

// Keep conditional creation and bounded collision retries independent of the picker.
export async function uploadChartExport({ blob, filename, mimeType, folder, uid }, { put, remoteUrl }) {
	let storedName = filename
	for (let copy = 0; copy < 100; copy++) {
		storedName = nextcloudCopyName(filename, copy)
		const path = nextcloudFilePath(folder, storedName)
		const davUrl = remoteUrl(`dav/files/${encodeURIComponent(uid)}${encodeNextcloudPath(path)}`)

		try {
			await put(davUrl, blob, {
				headers: {
					'Content-Type': mimeType,
					'If-None-Match': '*'
				}
			})
			return { path, filename: storedName, folder }
		} catch (error) {
			if (error?.response?.status !== 412) throw error
		}
	}

	throw new Error(t('cocalculator', 'No available filename was found in this Nextcloud folder.'))
}

export function chartToTableData(chart) {
	if (!chart || chart.empty) return { headers: [], rows: [] }

	const isTrend = chart.mode === 'trend'
	const isShare = chart.mode === 'share'
	const isProgress = chart.mode === 'progress'
	const items = chart.items || []

	if (isTrend && chart.trend) {
		const trend = chart.trend
		const seriesList = trend.series && trend.series.length ? trend.series : [{
			label: chart.title || t('cocalculator', 'Trend'),
			points: trend.points || []
		}]
		const isMulti = seriesList.length > 1

		if (isMulti) {
			const headers = [t('cocalculator', 'Date'), ...seriesList.map(s => s.label || t('cocalculator', 'Series'))]
			const samplePoints = seriesList[0]?.points || []
			const rows = []
			for (let i = 0; i < samplePoints.length; i++) {
				const dateLabel = samplePoints[i]?.iso || samplePoints[i]?.label || t('cocalculator', 'Day {day}', { day: i + 1 })
				const row = [dateLabel]
				for (const s of seriesList) {
					const p = s.points?.[i]
					const val = trend.cumulative
						? (p?.cumText || (p?.cumValue != null ? String(p.cumValue) : ''))
						: (p?.deltaText || (p?.value != null ? String(p.value) : ''))
					row.push(val ?? '')
				}
				rows.push(row)
			}
			return { headers, rows }
		}

		const s = seriesList[0]
		const points = s?.points || []
		if (trend.cumulative) {
			const headers = [t('cocalculator', 'Date'), t('cocalculator', 'Daily value'), t('cocalculator', 'Cumulative')]
			const rows = points.map(p => [
				p.iso || p.label || '',
				p.deltaText ?? (p.hasEntry && p.value != null ? String(p.value) : ''),
				p.cumText ?? (p.cumValue != null ? String(p.cumValue) : '')
			])
			return { headers, rows }
		}

		const headers = [t('cocalculator', 'Date'), t('cocalculator', 'Value')]
		const rows = points.map(p => [
			p.iso || p.label || '',
			p.deltaText ?? (p.value != null ? String(p.value) : '')
		])
		return { headers, rows }
	}

	if (isShare) {
		const headers = [t('cocalculator', 'Item label'), t('cocalculator', 'Value'), t('cocalculator', 'Proportion')]
		const rows = items.map(item => [
			item.label || '',
			item.text || '',
			item.percent != null ? `${Number(item.percent).toFixed(1)} %` : ''
		])
		if (chart.total) {
			rows.push([t('cocalculator', 'Total'), chart.total, '100.0 %'])
		}
		return { headers, rows }
	}

	if (isProgress) {
		const headers = [t('cocalculator', 'Item label'), t('cocalculator', 'Actual value'), t('cocalculator', 'Target value'), t('cocalculator', 'Progress')]
		const rows = items.map(item => [
			item.label || '',
			item.text || '',
			item.targetText || '',
			item.percent != null ? `${Number(item.percent).toFixed(1)} %` : ''
		])
		return { headers, rows }
	}

	const hasDetail = items.some(item => item.detail || item.basis)
	const headers = hasDetail ? [t('cocalculator', 'Item label'), t('cocalculator', 'Value'), 'Details'] : [t('cocalculator', 'Item label'), t('cocalculator', 'Value')]
	const rows = items.map(item => {
		const row = [item.label || '', item.text || '']
		if (hasDetail) {
			row.push(item.detail || item.basis || '')
		}
		return row
	})
	return { headers, rows }
}

export function chartToTsv(chart) {
	const { headers, rows } = chartToTableData(chart)
	if (!headers.length && !rows.length) return ''
	const lines = [headers, ...rows]
	return lines.map(line => line.map(cell => csvFormulaSafe(String(cell ?? '').replace(/[\t\r\n]+/g, ' '))).join('\t')).join('\n')
}

export function csvFormulaSafe(value) {
	const text = String(value ?? '')
	if (text === '') return ''
	// Only complete numeric values (with literal units) may bypass escaping.
	if (/^ *[-+]?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:[eE][-+]?\d+)?(?: *[\p{L}€$£¥%°µ²³]+)? *$/u.test(text)) {
		return text
	}
	return /^(?:[\u0000-\u001f]|[\s\u0000-\u0020]*[=+\-@|!＝＋－＠])/.test(text) ? `'${text}` : text
}

export function csvField(value) {
	const text = csvFormulaSafe(value)
	return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function chartToCsv(chart) {
	const { headers, rows } = chartToTableData(chart)
	if (!headers.length && !rows.length) return ''
	const lines = [headers, ...rows]
	const content = lines.map(line => line.map(csvField).join(';')).join('\r\n')
	return `\uFEFF${content}\r\n`
}

export async function copyTextToClipboard(text) {
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(text)
		return
	}
	const textarea = document.createElement('textarea')
	textarea.value = text
	textarea.style.position = 'fixed'
	textarea.style.opacity = '0'
	document.body.appendChild(textarea)
	textarea.select()
	try {
		if (!document.execCommand('copy')) throw new Error('Die Zwischenablage konnte nicht beschrieben werden.')
	} finally {
		document.body.removeChild(textarea)
	}
}


