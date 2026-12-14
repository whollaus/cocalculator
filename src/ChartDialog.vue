<script setup>
import { useDialogEscape } from './services/modal-escape.js'
import { translate as t } from '@nextcloud/l10n'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { computed, ref, watch, nextTick, onMounted } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import SettingsFormField from './SettingsFormField.vue'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import ChartView from './ChartView.vue'
import ChartChoice from './ChartChoice.vue'
import ChartAppearancePreview from './ChartAppearancePreview.vue'
import ChartSourceTable from './ChartSourceTable.vue'
import { navigateChoiceTitle, navigateDialogArrows } from './services/choice-navigation.js'
import { provideChartTooltipGuard } from './services/chart-tooltip-guard.js'
import ChartPeriodControls from './ChartPeriodControls.vue'
import Decimal from 'decimal.js'
import { formatValue, chartTargetValue } from './engine.js'
import { CHART_MODES, CHART_APPEARANCES, isChartTagSource, areSourcesCompatible, areValuesCompatible, chartAppearance, chartSource, compatibleNumber, emptyChart, evaluateChart, selectedChartSources } from './services/chart-rows.js'
import { comparisonKinds, comparisonSetup, validChartDate, validChartMetric } from './services/chart-periods.js'
import { CHART_PALETTES } from './services/chart-colors.js'
const props = defineProps({ colors: { type: Object, default: () => ({}) }, config: { type: Object, default: null }, calculationSettings: { type: Object, default: () => ({}) }, sources: { type: Array, required: true }, existing: Boolean, numberFormat: { type: String, default: 'de-AT' } })
const emit = defineEmits(['save', 'delete', 'close'])
const tooltipOpen = provideChartTooltipGuard()
const config = ref(props.config ? JSON.parse(JSON.stringify(props.config)) : emptyChart())
// Empty UI choices stay separate from the valid persisted chart schema.
const scope = ref(props.existing ? (config.value.mode === 'trend' ? 'trend' : config.value.breakdown ? 'sections' : config.value.periods ? 'periods' : config.value.selection === 'tags' ? 'tags' : 'sources') : '')
const isTrend = computed(() => scope.value === 'trend')
const periodComparison = computed(() => scope.value === 'periods')
const isSections = computed(() => scope.value === 'sections')
const isTags = computed(() => scope.value === 'tags')
const sourceDescription = computed(() => {
	if (periodComparison.value) return t('cocalculator', 'Select a tracker to compare two periods.')
	if (isTrend.value) return t('cocalculator', 'Select up to three numeric trackers for the trend.')
	if (isSections.value) return t('cocalculator', 'Select a tracker to group its entries by period.')
	if (isTags.value) return t('cocalculator', 'Shows totals for all #tags in this sheet. Deselect any tags you want to exclude.')
	if (config.value.selection !== 'selected') return t('cocalculator', 'New matching rows are included automatically.')
	return undefined
})
const availableTags = computed(() => {
	const map = new Map()
	for (const source of props.sources) {
		if (!isChartTagSource(source)) continue
		for (const tag of source.tags || []) {
			if (!map.has(tag.key)) {
				map.set(tag.key, tag)
			}
		}
	}
	return [...map.values()]
})
const tagOptions = computed(() => {
	const rawTags = availableTags.value.map(tag => {
		const matchingSources = props.sources.filter(s => isChartTagSource(s) && (s.tags || []).some(t => t.key === tag.key) && s.value?.n !== undefined)
		let sum = null
		let text = '—'
		let unit = ''
		if (matchingSources.length) {
			const firstVal = matchingSources[0].value
			unit = firstVal.unit || ''
			let total = new Decimal(0)
			let compatible = true
			for (const s of matchingSources) {
				try {
					total = total.plus(compatibleNumber(s.value, firstVal))
				} catch {
					compatible = false
					break
				}
			}
			if (compatible) {
				sum = { ...firstVal, n: total }
				text = formatValue(sum, props.calculationSettings)
			}
		}
		return {
			...tag,
			count: matchingSources.length,
			sum,
			text,
			unit
		}
	})

	const selectedTagKeys = Array.isArray(config.value.tags) && config.value.tags.length ? new Set(config.value.tags) : null
	const referenceTag = selectedTagKeys
		? rawTags.find(t => selectedTagKeys.has(t.key) && t.sum)
		: rawTags.find(t => t.sum)

	return rawTags.map(tag => {
		let disabled = false
		let disabledReason = ''
		if (!tag.sum) {
			disabled = true
			disabledReason = t('cocalculator', 'No rows with numeric values for this tag')
		} else if (referenceTag && !areValuesCompatible(tag.sum, referenceTag.sum)) {
			disabled = true
			disabledReason = t('cocalculator', 'The unit ({unit}) differs from the selected tags ({selected}).', { unit: tag.unit || t('cocalculator', 'none'), selected: referenceTag.unit || t('cocalculator', 'none') })
		}
		return {
			...tag,
			disabled,
			disabledReason
		}
	})
})
const compatibleTagKeys = computed(() => tagOptions.value.filter(t => !t.disabled).map(t => t.key))
function isTagActive(key) {
	if (config.value.tags === undefined || config.value.tags === null) {
		const tag = tagOptions.value.find(t => t.key === key)
		return tag ? !tag.disabled : true
	}
	return config.value.tags.includes(key)
}
function toggleTag(key, checked) {
	const allKeys = compatibleTagKeys.value
	let currentKeys = Array.isArray(config.value.tags) ? [...config.value.tags] : [...allKeys]
	if (checked) {
		if (!currentKeys.includes(key)) currentKeys.push(key)
	} else {
		currentKeys = currentKeys.filter(k => k !== key)
	}
	if (currentKeys.length === allKeys.length && allKeys.every(k => currentKeys.includes(k))) {
		delete config.value.tags
	} else {
		config.value.tags = currentKeys
	}
}
function clickTagRow(event, tag) {
	if (tag.disabled) return
	if (event.target.closest('.checkbox-radio-switch, input, label')) return
	event.currentTarget.querySelector('input')?.focus()
	toggleTag(tag.key, !isTagActive(tag.key))
}
const isAllTagsActive = computed(() => !config.value.tags || compatibleTagKeys.value.every(k => config.value.tags.includes(k)))
const isSomeTagsActive = computed(() => {
	if (!config.value.tags) return true
	return config.value.tags.length > 0
})
function toggleAllTags(checked) {
	if (checked) {
		delete config.value.tags
	} else {
		config.value.tags = []
	}
}
const modeLabels = {
	'compare': t('cocalculator', 'Compare'),
	'share': t('cocalculator', 'Shares'),
	'progress': t('cocalculator', 'Progress'),
}
const modeDetails = {
	'compare': t('cocalculator', 'Compare values side by side'),
	'share': t('cocalculator', 'Distribution of the total'),
	'progress': t('cocalculator', 'Compare values with their targets'),
}
const appearanceLabels = {
	'compare-bars': t('cocalculator', 'Bars'),
	'compare-columns': t('cocalculator', 'Column chart'),
	'share-bars': t('cocalculator', 'Stacked bar'),
	'share-donut': t('cocalculator', 'Donut chart'),
	'progress-bars': t('cocalculator', 'Progress bars'),
	'progress-rings': t('cocalculator', 'Progress rings'),
	'trend-area': t('cocalculator', 'Area chart'),
	'trend-line': t('cocalculator', 'Line chart'),
}
const paletteLabels = {
	'default': t('cocalculator', 'Colorful'),
	'blue': t('cocalculator', 'Nextcloud blue'),
	'pastel': t('cocalculator', 'Pastel'),
	'status': t('cocalculator', 'Traffic light'),
}
const paletteDetails = {
	'default': t('cocalculator', 'High contrast and colorful'),
	'blue': t('cocalculator', 'Shades of blue and slate gray'),
	'pastel': t('cocalculator', 'Soft, muted colors'),
	'status': t('cocalculator', 'Green, yellow and red for budgets and targets'),
}
const displayModes = computed(() => {
	if (isTags.value) {
		return CHART_MODES.filter(mode => mode.id === 'share' || mode.id === 'compare')
	}
	return CHART_MODES.filter(mode => mode.id !== 'trend')
})
const display = ref(props.existing ? (config.value.mode === 'trend' || config.value.breakdown ? '' : config.value.mode) : '')
const form = ref(null), autoSelectBtn = ref(null)
const selected = computed(() => selectedChartSources(config.value, props.sources))
const selectedIds = computed(() => new Set(selected.value.map(source => source.id)))
const otherIds = computed(() => new Set((config.value.sources || []).filter(source => source.other).map(source => source.id)))
const otherSourcesCount = computed(() => otherIds.value.size)
const isOtherOpen = ref(otherSourcesCount.value > 0)
function onOtherToggle(event) {
	isOtherOpen.value = event.target.open
}
function focusAutoSelectBtn() {
	const el = autoSelectBtn.value?.$el || autoSelectBtn.value
	const btn = (el instanceof HTMLElement && el.tagName === 'BUTTON') ? el : el?.querySelector?.('button') || el
	if (btn && typeof btn.focus === 'function') {
		btn.focus({ preventScroll: true })
	}
}
const referenceModeSelect = ref(null)
const hasReference = computed(() => {
	const ref = config.value.reference
	if (!ref) return false
	return Boolean(ref.statistic || ref.average || ref.id || (ref.value !== undefined && ref.value.trim() !== ''))
})
const referenceMode = computed(() => {
	const ref = config.value.reference
	if (!ref) return 'none'
	if (ref.statistic) return ref.statistic
	if (ref.average) return 'average'
	if (ref.id) return 'source'
	if (ref.value !== undefined) return 'manual'
	return 'none'
})
const isStatisticMode = computed(() => ['average', 'median', 'min', 'max'].includes(referenceMode.value))
const statisticDefaultLabel = computed(() => {
	switch (referenceMode.value) {
		case 'average': return t('cocalculator', 'Average')
		case 'median': return t('cocalculator', 'Median')
		case 'min': return t('cocalculator', 'Minimum')
		case 'max': return t('cocalculator', 'Maximum')
		default: return t('cocalculator', 'Reference')
	}
})
const statisticDetailText = computed(() => {
	switch (referenceMode.value) {
		case 'average': return t('cocalculator', 'The mean is calculated from all values.')
		case 'median': return t('cocalculator', 'The median divides the sorted values into two halves.')
		case 'min': return t('cocalculator', 'The minimum marks the lowest value with a reference line.')
		case 'max': return t('cocalculator', 'The maximum marks the highest value with a reference line.')
		default: return ''
	}
})
const isReferenceOpen = ref(hasReference.value)
function onReferenceToggle(event) {
	isReferenceOpen.value = event.target.open
}
const numericSources = computed(() => {
	return props.sources.filter(source => {
		if (source.error || !source.value) return false
		const val = source.value
		return val.n && !val.kind && val.n.isFinite()
	})
})
const compatibleReferenceSources = computed(() => {
	const firstSource = selectedDetails.value[0]?.source || (isTags.value ? tagOptions.value.find(t => t.sum && isTagActive(t.key)) : null)
	return numericSources.value.filter(source => {
		if (!firstSource) return true
		if (config.value.reference?.id === source.id) return true
		return areSourcesCompatible(source, firstSource, config.value.metric)
	})
})
const selectedReferenceSourceLabel = computed(() => {
	const id = config.value.reference?.id
	if (!id) return ''
	const found = props.sources.find(s => s.id === id)
	return found?.label || ''
})
const referenceSummary = computed(() => {
	if (!hasReference.value) return ''
	const ref = config.value.reference
	if (ref.statistic || ref.average) {
		const stat = ref.statistic || 'average'
		const defaultNames = {
			average: t('cocalculator', 'Average'),
			median: t('cocalculator', 'Median'),
			min: t('cocalculator', 'Minimum'),
			max: t('cocalculator', 'Maximum')
		}
		return ref.label?.trim() || defaultNames[stat] || t('cocalculator', 'Statistic')
	}
	if (ref.id) {
		const s = props.sources.find(src => src.id === ref.id)
		return `${ref.label?.trim() || s?.label || t('cocalculator', 'Source')}${s?.text ? `: ${s.text}` : ''}`
	}
	if (ref.value?.trim()) return `${ref.label?.trim() || t('cocalculator', 'Value')}: ${ref.value.trim()}`
	return t('cocalculator', 'Active')
})
const referenceHint = computed(() => {
	const firstItem = selectedDetails.value[0]?.source
	const value = firstItem?.type === 'tracker' ? (firstItem.metrics?.[config.value.metric] || firstItem.value) : (firstItem?.value || (isTags.value ? tagOptions.value.find(t => t.sum)?.sum : null))
	const unit = value?.percent ? '%' : value?.unit === 'EUR' ? '€' : value?.unit
	return unit ? t('cocalculator', 'Enter a number to use the unit “{unit}” automatically.', { unit }) : t('cocalculator', 'Enter a number.')
})
function changeReferenceMode(mode) {
	makeFixed()
	isReferenceOpen.value = true
	if (mode === 'none') {
		delete config.value.reference
	} else if (['average', 'median', 'min', 'max'].includes(mode)) {
		config.value.reference = {
			statistic: mode,
			...(mode === 'average' ? { average: true } : {}),
			...(config.value.reference?.label ? { label: config.value.reference.label } : {})
		}
	} else if (mode === 'source') {
		const firstSource = compatibleReferenceSources.value.find(s => !selectedIds.value.has(s.id)) || compatibleReferenceSources.value[0]
		config.value.reference = { id: firstSource?.id || '', ...(config.value.reference?.label ? { label: config.value.reference.label } : {}) }
	} else if (mode === 'manual') {
		config.value.reference = { value: '', ...(config.value.reference?.label ? { label: config.value.reference.label } : {}) }
	}
}
function setReferenceValue(val) {
	makeFixed()
	config.value.reference = { ...(config.value.reference || {}), value: val }
}
function setReferenceLabel(label) {
	makeFixed()
	config.value.reference = { ...(config.value.reference || {}), label }
}
function setReferenceSource(id) {
	makeFixed()
	config.value.reference = { ...(config.value.reference || {}), id }
}
function clearReference() {
	makeFixed()
	delete config.value.reference
	nextTick(() => {
		referenceModeSelect.value?.focus?.({ preventScroll: true })
	})
}
const selectableSources = computed(() => {
	return selected.value.map(choice => {
		const source = props.sources.find(src => src.id === choice.id)
		const other = Boolean(choice.other || (config.value.selection === 'selected' && config.value.sources.find(s => s.id === choice.id)?.other))
		return {
			id: choice.id,
			label: source?.label || t('cocalculator', 'Source'),
			text: source?.text || '—',
			other
		}
	})
})
const selectedDetails = computed(() => selected.value.map(choice => ({ choice, source: props.sources.find(source => source.id === choice.id) })))
const draftColors = ref({ ...props.colors })
const settings = computed(() => ({ ...props.calculationSettings, numberFormat: props.numberFormat }))
const preview = computed(() => evaluateChart(config.value, props.sources, { colorAssignments: draftColors.value, format: value => formatValue(value, settings.value), parseValue: text => chartTargetValue(text, settings.value) }))
watch(preview, value => { draftColors.value = value.colorAssignments }, { immediate: true })
const sourceError = computed(() => { try { chartSource(config.value); return '' } catch (error) { return error.message } })
const ready = computed(() => Boolean(scope.value && (periodComparison.value ? config.value.periods : isTrend.value ? config.value.mode === 'trend' : isSections.value ? config.value.breakdown : display.value) && selected.value.length))
function navigateForm(event) {
	navigateChoiceTitle(event, form.value, '.chart-dialog-title input', '.chart-choice input', 'fieldset')
	if (!event.defaultPrevented) navigateDialogArrows(event)
}
const datedTrackers = computed(() => props.sources.filter(source => source.type === 'tracker' && source.dated && !source.error))
const trendTrackers = computed(() => props.sources.filter(source => source.type === 'tracker' && source.dated && (source.numeric || source.calendar?.numeric) && !source.error))
const appearances = computed(() => CHART_APPEARANCES[config.value.mode])
function selectScope(nextScope) {
	if (scope.value === nextScope) return
	scope.value = nextScope
	if (nextScope === 'trend') {
		delete config.value.reference
		delete config.value.breakdown
		delete config.value.breakdownYear
		delete config.value.tags
		if (config.value.periods && config.value.metric === 'eigen') config.value.range = { ...config.value.ranges[0] }
		delete config.value.periods
		const matchingTrendTrackers = trendTrackers.value.filter(source => selectedIds.value.has(source.id))
		let selectedSources = []
		if (matchingTrendTrackers.length > 0) {
			const first = matchingTrendTrackers[0]
			selectedSources = matchingTrendTrackers.filter(s => areSourcesCompatible(s, first, config.value.metric)).slice(0, 3).map(s => ({ id: s.id }))
		} else if (trendTrackers.value[0]) {
			selectedSources = [{ id: trendTrackers.value[0].id }]
		}
		config.value = {
			...config.value,
			mode: 'trend',
			appearance: chartAppearance({ mode: 'trend', appearance: config.value.appearance }),
			metric: 'gesamt',
			selection: 'selected',
			sources: selectedSources
		}
		return
	}
	if (nextScope === 'periods') {
		delete config.value.breakdown
		delete config.value.breakdownYear
		delete config.value.tags
		const source = datedTrackers.value.find(source => selectedIds.value.has(source.id))
		config.value = { ...config.value, mode: 'compare', selection: 'selected', sources: [] }
		config.value.appearance = chartAppearance(config.value)
		if (source) selectTracker(source.id)
		return
	}
	if (nextScope === 'sections') {
		delete config.value.periods
		delete config.value.range
		delete config.value.ranges
		delete config.value.sameSection
		delete config.value.tags
		const matchingTracker = datedTrackers.value.find(source => selectedIds.value.has(source.id)) || datedTrackers.value[0]
		const sources = matchingTracker ? [{ id: matchingTracker.id }] : []
		config.value = {
			...config.value,
			mode: 'compare',
			breakdown: config.value.breakdown || 'weekday',
			appearance: config.value.appearance === 'bars' ? 'bars' : 'columns',
			metric: 'gesamt',
			selection: 'selected',
			sources
		}
		return
	}
	if (nextScope === 'tags') {
		delete config.value.reference
		delete config.value.breakdown
		delete config.value.breakdownYear
		delete config.value.periods
		delete config.value.range
		delete config.value.ranges
		delete config.value.sameSection
		display.value = display.value === 'compare' ? 'compare' : 'share'
		config.value = {
			...config.value,
			title: config.value.title || 'Tags',
			mode: display.value,
			appearance: display.value === 'compare' ? 'bars' : 'donut',
			legendVisible: true,
			metric: 'gesamt',
			selection: 'tags',
			sources: []
		}
		return
	}
	// nextScope === 'sources'
	delete config.value.breakdown
	delete config.value.breakdownYear
	delete config.value.tags
	if (config.value.periods && config.value.metric === 'eigen') config.value.range = { ...config.value.ranges[0] }
	delete config.value.periods
	config.value.mode = display.value || 'compare'
	config.value.selection = 'selected'
	config.value.appearance = chartAppearance(config.value)
	if (config.value.mode !== 'compare' && config.value.mode !== 'share' && config.value.mode !== 'trend') delete config.value.reference
	if (!config.value.metric || ['7tage', '14tage', '30tage'].includes(config.value.metric)) config.value.metric = 'gesamt'
}
function selectDisplay(value) {
	display.value = value
	config.value.mode = value
	delete config.value.breakdown
	delete config.value.breakdownYear
	if (isTags.value) {
		config.value.appearance = value === 'share' ? 'donut' : 'bars'
	} else {
		config.value.appearance = chartAppearance(config.value)
	}
	if (value !== 'compare' && value !== 'share' && value !== 'trend') delete config.value.reference
	if (value === 'share' && (config.value.reference?.statistic || config.value.reference?.average)) delete config.value.reference
}
function selectTracker(id) {
	const source = datedTrackers.value.find(source => source.id === id)
	if (!source) return
	const metric = config.value.metric === 'eigen' || comparisonKinds(source).includes(config.value.metric) ? config.value.metric : comparisonKinds(source)[0] || 'eigen'
	config.value = { ...config.value, sources: [{ id }], ...comparisonSetup(source, metric, config.value) }
}
watch(selectedDetails, items => {
	if (!periodComparison.value && !isTrend.value && !isSections.value && items.some(item => item.source?.type === 'tracker' && !item.source.dated)) config.value.metric = 'gesamt'
}, { immediate: true })
const hasTrackers = computed(() => selectedDetails.value.some(item => item.source?.type === 'tracker'))
const disabledSourceIds = computed(() => {
	if (periodComparison.value || isSections.value) {
		const disabled = new Set()
		for (const source of props.sources) {
			if (selectedIds.value.has(source.id)) continue
			if (source.type !== 'tracker' || !source.dated || (!source.numeric && !source.calendar?.numeric) || source.error) {
				disabled.add(source.id)
			}
		}
		return disabled
	}
	if (isTrend.value) {
		const selectedTrend = props.sources.filter(s => selectedIds.value.has(s.id))
		const disabled = new Set()
		for (const source of props.sources) {
			if (selectedIds.value.has(source.id)) continue
			if (source.type !== 'tracker' || !source.dated || (!source.numeric && !source.calendar?.numeric) || source.error) {
				disabled.add(source.id)
				continue
			}
			if (selectedTrend.length >= 3) {
				disabled.add(source.id)
				continue
			}
			if (selectedTrend.length > 0) {
				if (!areSourcesCompatible(source, selectedTrend[0], config.value.metric)) {
					disabled.add(source.id)
				}
			}
		}
		return disabled
	}
	const firstSelected = props.sources.find(s => selectedIds.value.has(s.id) && s.value && !s.error)
	if (!firstSelected) return new Set()
	const disabled = new Set()
	for (const source of props.sources) {
		if (selectedIds.value.has(source.id)) continue
		if (source.error || !source.value) {
			disabled.add(source.id)
			continue
		}
		if (!areSourcesCompatible(source, firstSelected, config.value.metric)) {
			disabled.add(source.id)
		}
	}
	return disabled
})

function makeFixed() {
	if (config.value.selection !== 'selected') { config.value.sources = selected.value.map(item => ({ ...item })); config.value.selection = 'selected' }
}
function toggle(id, checked) {
	if (periodComparison.value || isSections.value) {
		if (checked) {
			if (disabledSourceIds.value.has(id)) return
			makeFixed()
			if (periodComparison.value) selectTracker(id)
			else config.value.sources = [{ id }]
		} else {
			makeFixed()
			config.value.sources = []
		}
		return
	}
	if (isTrend.value) {
		if (checked) {
			if (disabledSourceIds.value.has(id)) return
			makeFixed()
			config.value.sources = [...config.value.sources.filter(s => s.id !== id), { id }].slice(0, 3)
		} else {
			makeFixed()
			config.value.sources = config.value.sources.filter(s => s.id !== id)
		}
		return
	}
	if (checked && disabledSourceIds.value.has(id)) return
	makeFixed()
	config.value.sources = checked ? [...config.value.sources, { id }] : config.value.sources.filter(source => source.id !== id)
}
const availableBreakdownYears = computed(() => {
	const source = selectedDetails.value[0]?.source
	if (!source?.calendar?.entries) return [new Date().getFullYear()]
	const years = new Set()
	for (const iso of Object.keys(source.calendar.entries)) {
		if (validChartDate(iso)) {
			years.add(parseInt(iso.slice(0, 4), 10))
		}
	}
	if (!years.size) years.add(new Date().getFullYear())
	return [...years].sort((a, b) => b - a)
})
function setBreakdown(val) {
	makeFixed()
	config.value.breakdown = val
}
function setBreakdownYear(val) {
	makeFixed()
	if (!val) {
		delete config.value.breakdownYear
	} else {
		config.value.breakdownYear = parseInt(val, 10)
	}
}
function setAggregation(val) {
	makeFixed()
	if (val === 'average') {
		config.value.aggregation = 'average'
	} else {
		delete config.value.aggregation
	}
}
function setTarget(id, target) {
	makeFixed()
	config.value.sources = config.value.sources.map(source => source.id === id ? { ...source, target } : source)
}
function targetMode(choice) { return choice.target?.id ? choice.target.id : choice.target ? 'manual' : 'auto' }
function changeTarget(id, value) { setTarget(id, value === 'auto' ? undefined : value === 'manual' ? { value: '' } : { id: value }) }
function compatibleTargetSources(itemSource, currentTargetId) {
	if (!itemSource) return []
	return props.sources.filter(source => {
		if (source.error || !source.value) return false
		if (currentTargetId && source.id === currentTargetId) return true
		return areSourcesCompatible(source, itemSource, config.value.metric)
	})
}
function targetHint(source) {
	const value = source?.type === 'tracker' ? source.metrics[config.value.metric] : source?.value
	const unit = value?.percent ? '%' : value?.unit === 'EUR' ? '€' : value?.unit
	return unit ? t('cocalculator', 'Enter a number to use “{unit}”, or enter a compatible unit.', { unit }) : t('cocalculator', 'Enter the target value.')
}
function toggleOther(id) {
	makeFixed()
	config.value.sources = config.value.sources.map(source => {
		if (source.id === id) {
			const nextOther = !source.other
			return { ...source, ...(nextOther ? { other: true } : { other: undefined }) }
		}
		return source
	})
}
function clearOther(event) {
	if (event) {
		event.preventDefault()
		event.stopPropagation()
	}
	makeFixed()
	focusAutoSelectBtn()
	config.value.sources = config.value.sources.map(source => {
		const { other, ...rest } = source
		return rest
	})
	nextTick(() => {
		focusAutoSelectBtn()
	})
}
function setOtherLabel(label) {
	config.value.otherLabel = label
}
function autoSelectSmallest() {
	makeFixed()
	isOtherOpen.value = true
	const itemsWithValues = config.value.sources.map(s => {
		const found = props.sources.find(src => src.id === s.id)
		const n = found?.value?.n ? found.value.n.toNumber() : 0
		return { id: s.id, n }
	})
	itemsWithValues.sort((a, b) => a.n - b.n)
	const totalCount = itemsWithValues.length
	const keepTop = totalCount <= 4 ? 2 : totalCount <= 7 ? 3 : 5
	const toGroup = new Set(itemsWithValues.slice(0, Math.max(1, totalCount - keepTop)).map(i => i.id))
	config.value.sources = config.value.sources.map(source => {
		if (toGroup.has(source.id)) return { ...source, other: true }
		const { other, ...rest } = source
		return rest
	})
}
let submittedChart = null
const dialogButtons = computed(() => [
	...(props.existing ? [{ label: t('cocalculator', 'Delete'), type: 'button', variant: 'error', class: 'cocalculator-dialog-destructive', callback: () => 'delete' }] : []),
	{ label: t('cocalculator', 'Cancel'), variant: 'tertiary', 'data-chart-cancel': '' },
	{
		label: props.existing ? t('cocalculator', 'Save') : t('cocalculator', 'Add'),
		variant: 'primary',
		'data-chart-submit': '',
		disabled: !ready.value || Boolean(preview.value.error || sourceError.value),
		callback: () => ({ source: chartSource(config.value), colors: preview.value.colorAssignments }),
	},
])
// Escape can arrive before NcModal has activated its focus trap. Use the
// native cancel action so its leave transition completes before unmounting.
useDialogEscape(() => form.value?.closest('[role="dialog"]')?.querySelector('[data-chart-cancel]')?.click(), { canClose: () => !tooltipOpen.value })
function submitShortcut() {
	form.value?.closest('[role="dialog"]')?.querySelector('[data-chart-submit]:not([disabled])')?.click()
}
function finishDialog(open) {
	if (open) return
	if (submittedChart === 'delete') { emit('delete'); return }
	if (submittedChart) emit('save', submittedChart.source, submittedChart.colors)
	else emit('close')
}
onMounted(() => {
	nextTick(() => form.value?.querySelector('input')?.focus())
})
</script>
<template>
	<NcDialog :open="true" :buttons="dialogButtons" @closing="result => { submittedChart = result }" :no-close="tooltipOpen" :close-on-click-outside="true" class="cocalculator-note-modal cocalculator-chart-editor-modal" @keydown.capture="navigateForm" :name="existing ? t('cocalculator', 'Edit chart') : t('cocalculator', 'Add chart')" size="normal" dialog-classes="cocalculator-chart-dialog cocalculator-chart-editor-dialog" :set-return-focus="false" @update:open="finishDialog">
		<div ref="form" class="chart-dialog cocalculator-settings-form" data-grid-area="chart-form" @keydown.ctrl.enter.prevent="submitShortcut" @keydown.meta.enter.prevent="submitShortcut">
			<p v-if="!sources.length" class="chart-message">{{ t('cocalculator', 'Add values to your sheet to create a chart, for example a tracker, timer or table.') }}</p>
			<SettingsFormField class="chart-dialog-title" :label="t('cocalculator', 'Label (optional)')" v-slot="{ id, label }">
				<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside v-model="config.title" :maxlength="180" :placeholder="t('cocalculator', 'Chart')" />
			</SettingsFormField>
				<NcFormGroup class="cocalculator-form-group" data-grid-probe="chart-scope" :label="t('cocalculator', 'Analysis')">
					<div class="chart-choice-grid">
						<ChartChoice :model-value="scope" name="chart-scope" value="sources" first :title="t('cocalculator', 'Compare sources')" :detail="t('cocalculator', 'For example, compare two trackers or table columns.')" @update:model-value="selectScope('sources')" />
						<ChartChoice v-if="datedTrackers.length || periodComparison" :model-value="scope" name="chart-scope" value="periods" :title="t('cocalculator', 'Compare periods')" icon="periods" :detail="t('cocalculator', 'Compare a tracker across two periods.')" @update:model-value="selectScope('periods')" />
						<ChartChoice v-if="trendTrackers.length || isTrend" :model-value="scope" name="chart-scope" value="trend" :title="t('cocalculator', 'Show trend')" icon="trend" :detail="t('cocalculator', 'Plot daily values for up to three trackers.')" @update:model-value="selectScope('trend')" />
						<ChartChoice v-if="datedTrackers.length || isSections" :model-value="scope" name="chart-scope" value="sections" :title="t('cocalculator', 'Analyze periods')" icon="sections" :detail="t('cocalculator', 'Group a tracker by weekday, month or quarter.')" @update:model-value="selectScope('sections')" />
						<ChartChoice v-if="availableTags.length || isTags" :model-value="scope" name="chart-scope" value="tags" :title="t('cocalculator', 'Analyze tags')" icon="tags" :detail="t('cocalculator', 'Automatically summarize all #tags in the sheet.')" @update:model-value="selectScope('tags')" />
					</div>
				</NcFormGroup>
				<NcFormGroup v-if="scope && !periodComparison && !isTrend && !isSections" class="cocalculator-form-group" :label="t('cocalculator', 'What would you like to show?')">
					<div class="chart-choice-grid chart-display-options">
						<ChartChoice v-for="(mode, index) in displayModes" :key="mode.id" :model-value="display" :first="index === 0" name="chart-display" :value="mode.id" :title="modeLabels[mode.id]" :detail="modeDetails[mode.id]" :icon="mode.id" @update:model-value="selectDisplay" />
					</div>
				</NcFormGroup>
				<NcFormGroup v-if="display || periodComparison || isTrend || isSections" class="cocalculator-form-group" :label="t('cocalculator', 'Chart style')">
					<div class="chart-choice-grid chart-appearance-options">
						<ChartChoice v-for="option in appearances" :key="option.id" :model-value="chartAppearance(config)" name="chart-appearance" :value="option.id" :title="appearanceLabels[config.mode + '-' + option.id]" @update:model-value="config.appearance = $event">
							<template #icon><ChartAppearancePreview :mode="config.mode" :appearance="option.id" /></template>
						</ChartChoice>
					</div>
				</NcFormGroup>
				<NcFormGroup v-if="display || periodComparison || isTrend || isSections" class="cocalculator-form-group" :label="t('cocalculator', 'Color scheme')">
					<div class="chart-choice-grid chart-palette-options">
						<ChartChoice v-for="pal in CHART_PALETTES" :key="pal.id" :model-value="config.palette || 'default'" name="chart-palette" :value="pal.id" :title="paletteLabels[pal.id]" :detail="paletteDetails[pal.id]" @update:model-value="config.palette = $event">
							<template #icon>
								<span class="chart-palette-preview" aria-hidden="true">
									<span v-for="(color, cIdx) in pal.sampleColors" :key="cIdx" class="chart-palette-dot" :style="{ backgroundColor: color }" />
								</span>
							</template>
						</ChartChoice>
					</div>
				</NcFormGroup>
				<NcFormGroup v-if="scope" :description="sourceDescription" class="cocalculator-form-group" :label="isTags ? t('cocalculator', 'Tags in sheet') : t('cocalculator', 'Sources')">
					<div v-if="isTags" class="chart-source-scroll">
						<table class="cocalculator-data-table chart-source-table chart-tags-table" :aria-label="t('cocalculator', 'Select tags')">
							<colgroup>
								<col class="chart-source-check-column">
								<col>
								<col class="chart-tags-count-column chart-source-line-column">
								<col class="chart-source-value-column">
							</colgroup>
							<thead>
								<tr>
									<th scope="col" class="chart-source-check">
										<NcCheckboxRadioSwitch :model-value="isAllTagsActive" :indeterminate="isSomeTagsActive && !isAllTagsActive" :aria-label="t('cocalculator', 'Select all tags')" @update:model-value="toggleAllTags($event)" />
									</th>
									<th scope="col">{{ t('cocalculator', 'Tag') }}</th>
									<th scope="col" class="chart-source-position">{{ t('cocalculator', 'Rows') }}</th>
									<th scope="col" class="chart-source-value">{{ t('cocalculator', 'Grand total') }}</th>
								</tr>
							</thead>
							<tbody>
								<tr v-for="tag in tagOptions" :key="tag.key" :class="{ 'is-selected': isTagActive(tag.key), 'is-disabled': tag.disabled }" :title="tag.disabled ? tag.disabledReason : undefined" @click="clickTagRow($event, tag)">
									<td class="chart-source-check">
										<NcCheckboxRadioSwitch :model-value="isTagActive(tag.key)" :disabled="tag.disabled" :aria-label="`#${tag.name}`" :aria-description="tag.disabled ? tag.disabledReason : undefined" @update:model-value="toggleTag(tag.key, $event)" @keydown.enter.exact.stop.prevent="!tag.disabled && toggleTag(tag.key, !isTagActive(tag.key))" />
									</td>
									<th scope="row">
										<div class="chart-source-title-row">
											<span class="chart-source-title"><strong>#{{ tag.name }}</strong></span>
										</div>
									</th>
									<td class="chart-source-line chart-source-position">{{ tag.count }}</td>
									<td class="chart-source-value">{{ tag.text }}</td>
								</tr>
							</tbody>
						</table>
					</div>
					<ChartSourceTable v-else :sources="periodComparison || isSections ? datedTrackers : isTrend ? trendTrackers : sources" :selected-ids="selectedIds" :disabled-ids="disabledSourceIds" :other-ids="otherIds" :number-format="numberFormat" @toggle="toggle" />
					<label v-if="!isTags" v-for="item in selectedDetails.filter(item => !item.source)" :key="item.choice.id" class="chart-source-option"><input type="checkbox" checked @change="toggle(item.choice.id, false)" @keydown.enter.exact.stop.prevent="toggle(item.choice.id, false)">{{ t('cocalculator', 'Source missing · remove selection') }}</label>
				</NcFormGroup>
				<NcFormGroup v-if="periodComparison && selected.length" class="cocalculator-form-group" :label="t('cocalculator', 'Periods')">
					<ChartPeriodControls v-model="config" :sources="sources" />
				</NcFormGroup>
				<NcFormGroup v-else-if="isTrend && selected.length" class="cocalculator-form-group" :label="t('cocalculator', 'Period')">
					<ChartPeriodControls v-model="config" :sources="sources" />
					<div class="chart-trend-dialog-options">
						<label class="chart-source-option"><input type="checkbox" :checked="Boolean(config.cumulative)" @change="config.cumulative = $event.target.checked">{{ t('cocalculator', 'Show cumulative values') }}</label>
						<label class="chart-source-option"><input type="checkbox" :checked="Boolean(config.zeroBaseline)" @change="config.zeroBaseline = $event.target.checked">{{ t('cocalculator', 'Start the scale at zero') }}</label>
						<label v-if="!config.cumulative && selected.length === 1" class="chart-source-option"><input type="checkbox" :checked="config.showAverage !== false" @change="config.showAverage = $event.target.checked">{{ t('cocalculator', 'Show average line') }}</label>
					</div>
				</NcFormGroup>
				<NcFormGroup v-else-if="isSections && selected.length" class="cocalculator-form-group" :label="t('cocalculator', 'Time intervals')">
					<div class="chart-sections-controls">
						<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Grouping')" v-slot="{ id }">
							<select :id="id" :value="config.breakdown || 'weekday'" :aria-label="t('cocalculator', 'Group time intervals')" @change="setBreakdown($event.target.value)">
								<option value="weekday">{{ t('cocalculator', 'Weekdays (Monday–Sunday)') }}</option>
								<option value="month">{{ t('cocalculator', 'Months (January–December)') }}</option>
								<option value="quarter">{{ t('cocalculator', 'Quarters (Q1–Q4)') }}</option>
							</select>
						</SettingsFormField>
						<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Period / year')" v-slot="{ id }">
							<select :id="id" :value="config.breakdownYear !== undefined ? String(config.breakdownYear) : ''" :aria-label="t('cocalculator', 'Year for interval analysis')" @change="setBreakdownYear($event.target.value)">
								<option value="">{{ t('cocalculator', 'All years (entire period)') }}</option>
								<option v-for="year in availableBreakdownYears" :key="year" :value="String(year)">{{ year }}</option>
							</select>
						</SettingsFormField>
						<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Calculate values')" v-slot="{ id }">
							<select :id="id" :value="config.aggregation === 'average' ? 'average' : 'total'" :aria-label="t('cocalculator', 'Value calculation')" @change="setAggregation($event.target.value)">
								<option value="total">{{ t('cocalculator', 'Grand total') }}</option>
								<option value="average">{{ t('cocalculator', 'Daily average') }}</option>
							</select>
						</SettingsFormField>
					</div>
				</NcFormGroup>
				<template v-else-if="!periodComparison && !isTrend && !isSections && !isTags">
					<NcFormGroup v-if="hasTrackers && (config.mode !== 'progress' || selectedDetails.some(item => item.choice.target))" class="cocalculator-form-group" :label="t('cocalculator', 'Period')">
						<ChartPeriodControls v-model="config" :sources="sources" />
					</NcFormGroup>
					<details v-if="display !== 'progress' && (selected.length >= 4 || otherSourcesCount > 0)" class="chart-form-section chart-other-details" :open="isOtherOpen" @toggle="onOtherToggle">
						<summary class="chart-other-summary">
							<div class="chart-other-summary-main">
								<ChevronDownIcon v-if="isOtherOpen" :size="18" class="chart-other-chevron" aria-hidden="true" />
								<ChevronRightIcon v-else :size="18" class="chart-other-chevron" aria-hidden="true" />
								<span class="chart-other-heading">{{ t('cocalculator', 'Grouped category') }} <small class="chart-optional-hint">{{ t('cocalculator', '(optional)') }}</small></span>
							</div>
							<span v-if="otherSourcesCount > 0" class="chart-other-badge-count">{{ t('cocalculator', '{count} of {total} grouped', { count: otherSourcesCount, total: selected.length }) }}</span>
						</summary>
						<div class="chart-other-body">
							<p class="chart-template-detail">{{ t('cocalculator', 'Select the sources to group under “{name}”.', { name: config.otherLabel?.trim() || t('cocalculator', 'Other') }) }}</p>
							<div class="chart-other-controls">
								<SettingsFormField class="chart-other-label-input" :label="t('cocalculator', 'Label (optional)')" v-slot="{ id, label }">
									<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside :model-value="config.otherLabel || ''" :placeholder="t('cocalculator', 'Other')" :maxlength="60" @update:model-value="setOtherLabel" />
								</SettingsFormField>
								<div class="chart-other-actions">
									<NcButton ref="autoSelectBtn" variant="secondary" @click="autoSelectSmallest">{{ t('cocalculator', 'Group smallest values') }}</NcButton>
									<NcButton v-if="otherSourcesCount > 0" variant="secondary" @click="clearOther">{{ t('cocalculator', 'Clear grouping') }}</NcButton>
								</div>
							</div>
							<div class="chart-other-chips" role="group" :aria-label="t('cocalculator', 'Sources for the grouped category')">
								<button v-for="item in selectableSources" :key="item.id" type="button" class="chart-other-chip" :class="{ 'is-grouped': item.other }" :aria-pressed="Boolean(item.other)" :title="item.other ? t('cocalculator', 'Remove {name} from the group', { name: item.label }) : t('cocalculator', 'Add {name} to the group', { name: item.label })" @click="toggleOther(item.id)">
									<span class="chart-other-chip-state" aria-hidden="true">{{ item.other ? '✓' : '+' }}</span>
									<span class="chart-other-chip-name">{{ item.label }}</span>
									<span class="chart-other-chip-val">{{ item.text }}</span>
								</button>
							</div>
						</div>
					</details>
					<NcFormGroup v-if="display === 'progress'" class="cocalculator-form-group" :label="t('cocalculator', 'Targets')">
						<div v-for="item in selectedDetails" :key="item.choice.id" class="chart-target">
							<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Target for {source}', { source: item.source?.label || t('cocalculator', 'missing source') })" v-slot="{ id }">
								<select :id="id" :value="targetMode(item.choice)" :aria-label="t('cocalculator', 'Target for {source}', { source: item.source?.label || t('cocalculator', 'missing source') })" @change="changeTarget(item.choice.id, $event.target.value)">
									<option value="auto">{{ item.source?.goal?.n.gt(0) ? t('cocalculator', 'Use tracker target') : t('cocalculator', 'Select a target') }}</option><option value="manual">{{ t('cocalculator', 'Enter a target value') }}</option>
									<option v-for="source in compatibleTargetSources(item.source, item.choice.target?.id)" :key="source.id" :value="source.id">{{ source.label }} · {{ source.text }} · {{ source.location }}</option>
								</select>
							</SettingsFormField>
							<SettingsFormField v-if="targetMode(item.choice) === 'manual'" :label="t('cocalculator', 'Target value for {source}', { source: item.source?.label || t('cocalculator', 'Source') })" :description="targetHint(item.source)" v-slot="{ id, label }">
								<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside :model-value="item.choice.target.value" @update:model-value="setTarget(item.choice.id, { value: $event })" />
							</SettingsFormField>
						</div>
					</NcFormGroup>
				</template>
				<details v-if="(periodComparison || isTrend || isSections || isTags || display === 'compare' || display === 'share') && (selected.length >= 1 || (isTags && tagOptions.length >= 1))" class="chart-form-section chart-reference-details" :open="isReferenceOpen" @toggle="onReferenceToggle">
					<summary class="chart-reference-summary">
						<div class="chart-reference-summary-main">
							<ChevronDownIcon v-if="isReferenceOpen" :size="18" class="chart-reference-chevron" aria-hidden="true" />
							<ChevronRightIcon v-else :size="18" class="chart-reference-chevron" aria-hidden="true" />
							<span class="chart-reference-heading">{{ t('cocalculator', 'Target / reference line') }} <small class="chart-optional-hint">{{ t('cocalculator', '(optional)') }}</small></span>
						</div>
						<span v-if="hasReference" class="chart-reference-badge-count">{{ referenceSummary }}</span>
					</summary>
					<div class="chart-reference-body">
						<p class="chart-template-detail">{{ t('cocalculator', 'Set a budget limit or a statistical reference line for the chart.') }}</p>
						<div class="chart-reference-controls">
							<div class="chart-reference-field">
								<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Target / reference line type')" v-slot="{ id }">
									<select :id="id" ref="referenceModeSelect" :value="referenceMode" :aria-label="t('cocalculator', 'Type of target or reference line')" @change="changeReferenceMode($event.target.value)">
										<option value="none">{{ t('cocalculator', 'No reference line') }}</option>
										<option value="manual">{{ t('cocalculator', 'Fixed target (e.g. €1,200)') }}</option>
										<option value="source">{{ t('cocalculator', 'Use a value from the sheet') }}</option>
										<optgroup v-if="!isTrend && config.mode !== 'share'" :label="t('cocalculator', 'Automatic statistics')">
											<option value="average">{{ t('cocalculator', 'Calculate mean (Ø)') }}</option>
											<option value="median">{{ t('cocalculator', 'Calculate median') }}</option>
											<option value="min">{{ t('cocalculator', 'Calculate minimum') }}</option>
											<option value="max">{{ t('cocalculator', 'Calculate maximum') }}</option>
										</optgroup>
									</select>
								</SettingsFormField>
							</div>
							<template v-if="referenceMode === 'manual'">
								<div class="chart-reference-field">
									<SettingsFormField class="chart-reference-value-input" :label="t('cocalculator', 'Value')" :description="referenceHint" v-slot="{ id, label }">
										<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside :model-value="config.reference?.value || ''" :placeholder="t('cocalculator', 'e.g. €1,200')" @update:model-value="setReferenceValue" />
									</SettingsFormField>
								</div>
								<div class="chart-reference-field">
									<SettingsFormField class="chart-reference-label-input" :label="t('cocalculator', 'Label (optional)')" v-slot="{ id, label }">
										<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside :model-value="config.reference?.label || ''" :placeholder="config.mode === 'share' ? t('cocalculator', 'Maximum budget') : t('cocalculator', 'Budget limit')" :maxlength="60" @update:model-value="setReferenceLabel" />
									</SettingsFormField>
								</div>
							</template>
							<template v-else-if="referenceMode === 'source'">
								<div class="chart-reference-field">
									<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Source from sheet')" v-slot="{ id }">
										<select :id="id" :value="config.reference?.id || ''" :aria-label="t('cocalculator', 'Sheet source for target')" @change="setReferenceSource($event.target.value)">
											<option value="">{{ t('cocalculator', 'Select a source') }}</option>
											<option v-for="source in compatibleReferenceSources" :key="source.id" :value="source.id">{{ source.label }} · {{ source.text }} · {{ source.location }}</option>
										</select>
									</SettingsFormField>
								</div>
								<div class="chart-reference-field">
									<SettingsFormField class="chart-reference-label-input" :label="t('cocalculator', 'Label (optional)')" v-slot="{ id, label }">
										<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside :model-value="config.reference?.label || ''" :placeholder="selectedReferenceSourceLabel || (config.mode === 'share' ? t('cocalculator', 'Budget') : t('cocalculator', 'Reference'))" :maxlength="60" @update:model-value="setReferenceLabel" />
									</SettingsFormField>
								</div>
							</template>
							<template v-else-if="isStatisticMode">
								<p class="chart-template-detail">{{ statisticDetailText }}</p>
								<div class="chart-reference-field">
									<SettingsFormField class="chart-reference-label-input" :label="t('cocalculator', 'Label (optional)')" v-slot="{ id, label }">
										<NcTextField :id="id" :label="label" class="cocalculator-native-field" label-outside :model-value="config.reference?.label || ''" :placeholder="statisticDefaultLabel" :maxlength="60" @update:model-value="setReferenceLabel" />
									</SettingsFormField>
								</div>
							</template>
							<div v-if="hasReference" class="chart-reference-actions">
								<NcButton variant="secondary" @click="clearReference">{{ t('cocalculator', 'Remove reference line') }}</NcButton>
							</div>
						</div>
					</div>
				</details>
				<NcFormGroup class="cocalculator-form-group" :label="t('cocalculator', 'Preview')"><div class="chart-preview"><ChartView v-if="ready" :chart="preview" :number-format="numberFormat" @legend="config.legendVisible = $event" /><p v-else class="chart-message">{{ !scope ? t('cocalculator', 'Choose an analysis.') : isTags && (!config.tags || !config.tags.length) ? t('cocalculator', 'Select at least one tag for the chart.') : !periodComparison && !isTrend && !isSections && !isTags && !display ? t('cocalculator', 'Choose what to display.') : t('cocalculator', 'Select a source for the chart.') }}</p></div></NcFormGroup>
				<p v-if="ready && sourceError" class="chart-error" role="alert">{{ sourceError }}</p>
		</div>
	</NcDialog>
</template>
