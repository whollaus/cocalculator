<script setup>
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { computed, ref, watch, onMounted } from 'vue'
import SettingsFormField from './SettingsFormField.vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import SwapHorizontal from 'vue-material-design-icons/SwapHorizontal.vue'
import { swapChartPeriods } from './services/chart-periods.js'
import { selectedChartSources } from './services/chart-rows.js'
import { AVERAGES, availableChartPeriods, recordedPeriods, comparisonKinds, comparisonSetup, resolveChartPeriod, averagePeriod, isCalendarMetric, validChartRange, customPeriodComparison, sameChartRange, matchingSectionDays, groupedChartPeriods } from './services/chart-periods.js'
const periodKinds = {
	'woche': t('cocalculator', 'Weeks'),
	'monat': t('cocalculator', 'Months'),
	'quartal': t('cocalculator', 'Quarters'),
	'jahr': t('cocalculator', 'Years'),
}
const metricLabels = {
	'7tage': t('cocalculator', 'Last 7 days'),
	'14tage': t('cocalculator', 'Last 14 days'),
	'30tage': t('cocalculator', 'Last 30 days'),
	'woche': t('cocalculator', 'Current week'),
	'vorwoche': t('cocalculator', 'Last week'),
	'monat': t('cocalculator', 'Current month'),
	'vormonat': t('cocalculator', 'Last month'),
	'quartal': t('cocalculator', 'Current quarter'),
	'vorquartal': t('cocalculator', 'Last quarter'),
	'jahr': t('cocalculator', 'Current year'),
	'vorjahr': t('cocalculator', 'Last year'),
	'gesamt': t('cocalculator', 'Entire period'),
	'eigen': t('cocalculator', 'Custom period'),
	'kalender': t('cocalculator', 'Select calendar period'),
}
const averageLabels = {
	'woche': t('cocalculator', 'Show weekly average'),
	'monat': t('cocalculator', 'Show monthly average'),
	'quartal': t('cocalculator', 'Show quarterly average'),
	'jahr': t('cocalculator', 'Show yearly average'),
}
const periodNames = [t('cocalculator', 'First period'), t('cocalculator', 'Second period')]

const dateFormat = new Intl.DateTimeFormat(getCanonicalLocale(), { day: 'numeric', month: 'short', year: 'numeric' })
const monthFormat = new Intl.DateTimeFormat(getCanonicalLocale(), { month: 'long', year: 'numeric' })
function periodLabel(period) {
	const kind = period.id.split(':')[0].replace(/^vor/, '')
	const start = new Date(period.start + 'T12:00:00')
	const end = new Date(period.end + 'T12:00:00')
	if (kind === 'jahr') return String(start.getFullYear())
	if (kind === 'quartal') return t('cocalculator', 'Q{quarter} {year}', { quarter: Math.floor(start.getMonth() / 3) + 1, year: start.getFullYear() })
	if (kind === 'monat') return monthFormat.format(start)
	return dateFormat.formatRange(start, end)
}
const props = defineProps({ modelValue: { type: Object, required: true }, sources: { type: Array, required: true }, initialChoice: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue'])
const config = computed(() => props.modelValue)
const update = patch => emit('update:modelValue', { ...config.value, ...patch })
const trackers = computed(() => selectedChartSources(config.value, props.sources).map(choice => props.sources.find(source => source.id === choice.id)).filter(source => source?.type === 'tracker'))
const source = computed(() => trackers.value[0])
const comparing = computed(() => Boolean(config.value.periods))
const sectionDays = computed(() => comparing.value ? matchingSectionDays(source.value, config.value.metric, config.value.periods) : 0)
const customComparison = computed(() => customPeriodComparison(config.value))
function updateRange(index, key, value) { update({ ranges: config.value.ranges.map((range, i) => i === index ? { ...range, [key]: value } : range) }) }
const shortcut = ref(isCalendarMetric(config.value.metric) ? 'kalender' : (config.value.metric || 'gesamt'))
const calendarKind = ref(isCalendarMetric(config.value.metric) ? config.value.metric.split(':')[0] : 'monat')
const shortcuts = computed(() => availableChartPeriods(trackers.value, config.value.metric).filter(option => !isCalendarMetric(option.id)))
const shortcutGroups = computed(() => groupedChartPeriods([...shortcuts.value, ...(trackers.value.length && trackers.value.every(source => source.dated) ? [{ id: 'kalender', label: metricLabels.kalender }] : [])]))
const kinds = computed(() => [...new Set([...comparisonKinds(source.value || {}), ...(comparing.value ? [config.value.metric] : [])])].filter(kind => kind !== 'eigen'))
function calendarOptions(kind, current = true) {
	const options = new Map(trackers.value.flatMap(source => recordedPeriods(source, kind, current)).map(period => [period.id, period]))
	for (const key of comparing.value ? config.value.periods : [config.value.metric]) {
		if (isCalendarMetric(key, kind) && !options.has(key)) options.set(key, { id: key, ...resolveChartPeriod(source.value, key) })
	}
	return [...options.values()].sort((a, b) => b.start.localeCompare(a.start)).map(period => ({ ...period, label: periodLabel(period) }))
}
const periods = computed(() => calendarOptions(calendarKind.value))
const comparisonOptions = computed(() => {
	const options = calendarOptions(config.value.metric, false)
	// Keep relative selections relative; show their concrete dates as well.
	for (const key of config.value.periods.filter(key => key !== AVERAGES[config.value.metric])) {
		if (!isCalendarMetric(key)) {
			const period = resolveChartPeriod(source.value, key)
			if (period && !options.some(option => option.id === key)) options.unshift({ id: key, ...period, label: `${metricLabels[key]} · ${periodLabel({ ...period, id: key })}` })
		}
	}
	return options
})
function samePeriod(a, b) { return resolveChartPeriod(source.value, a)?.start === resolveChartPeriod(source.value, b)?.start }
function changePeriod(index, value) {
	const keys = [...config.value.periods]; keys[index] = value
	if (samePeriod(keys[0], keys[1])) {
		const other = comparisonOptions.value.find(option => !samePeriod(option.id, value))
		if (other) keys[1 - index] = other.id
	}
	if (!averagePeriod(source.value, config.value.metric, keys)) keys.splice(2)
	update({ periods: keys })
}
const average = computed(() => comparing.value && !customComparison.value && source.value ? averagePeriod(source.value, config.value.metric, config.value.periods) : null)
function changeKind(kind) { update(comparisonSetup(source.value, kind, config.value)) }
function selectCalendarKind(kind) {
	calendarKind.value = kind
	const options = calendarOptions(kind)
	if (options.length) update({ metric: options[0].id })
}
function changeShortcut(value) {
	shortcut.value = value
	if (value === 'kalender') { selectCalendarKind(calendarKind.value); return }
	if (value === 'eigen') {
		const period = resolveChartPeriod(source.value, config.value.metric, config.value.range) || source.value?.periods.monat
		update({ metric: 'eigen', range: config.value.range || { start: period?.start || '', end: period?.end || '' } })
	} else update({ metric: value })
}
watch(() => config.value.metric, metric => { shortcut.value = isCalendarMetric(metric) ? 'kalender' : (metric || 'gesamt'); if (isCalendarMetric(metric)) calendarKind.value = metric.split(':')[0] })
onMounted(() => {
	if (props.initialChoice === 'eigen' && comparing.value) changeKind('eigen')
	else if (props.initialChoice && !comparing.value) changeShortcut(props.initialChoice === 'auswahl' ? 'kalender' : props.initialChoice)
})
</script>
<template>
	<div class="chart-period-controls">
		<template v-if="comparing">
			<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Compare periods')" v-slot="{ id }">
				<select :id="id" :value="config.metric" :aria-label="t('cocalculator', 'Compare periods')" @change="changeKind($event.target.value)"><optgroup v-if="kinds.length" :label="t('cocalculator', 'Calendar comparisons')"><option v-for="kind in kinds" :key="kind" :value="kind">{{ periodKinds[kind] }}</option></optgroup><optgroup :label="t('cocalculator', 'Custom selection')"><option value="eigen">{{ t('cocalculator', 'Two custom periods') }}</option></optgroup></select>
			</SettingsFormField>
			<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Compare values')"
				:description="config.aggregation === 'daily' ? t('cocalculator', 'Days without entries count. Current periods run through today.') : undefined" v-slot="{ id }">
				<select :id="id" :value="config.aggregation || 'total'" :aria-label="t('cocalculator', 'Compare values')" @change="update({ aggregation: $event.target.value })"><option value="total">{{ t('cocalculator', 'Grand total') }}</option><option value="daily">{{ t('cocalculator', 'Daily average') }}</option></select>
			</SettingsFormField>
			<NcButton class="chart-period-swap" variant="secondary" @click="update(swapChartPeriods(config))">
				<template #icon><SwapHorizontal :size="20" /></template>
				{{ t('cocalculator', 'Swap periods') }}
			</NcButton>
			<template v-if="customComparison">
				<fieldset v-for="(label, index) in periodNames" :key="label" class="chart-custom-period">
					<legend>{{ label }}</legend>
					<SettingsFormField class="chart-select-label chart-period-name" :label="t('cocalculator', 'Label (optional)')" v-slot="{ id }">
						<input :id="id" type="text" :aria-label="t('cocalculator', '{period}: label (optional)', { period: label })" :placeholder="label" :value="config.ranges[index].label || ''" maxlength="80" @input="updateRange(index, 'label', $event.target.value)">
					</SettingsFormField>
					<div class="chart-period-pair">
						<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'From')" v-slot="{ id }">
							<input :id="id" type="date" :aria-label="t('cocalculator', '{period} start', { period: label })" :value="config.ranges[index].start" :max="config.ranges[index].end" @input="updateRange(index, 'start', $event.target.value)">
						</SettingsFormField>
						<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'To')" v-slot="{ id }">
							<input :id="id" type="date" :aria-label="t('cocalculator', '{period} end', { period: label })" :value="config.ranges[index].end" :min="config.ranges[index].start" @input="updateRange(index, 'end', $event.target.value)">
						</SettingsFormField>
					</div>
					<p v-if="!validChartRange(config.ranges[index])" class="chart-error" role="alert">{{ t('cocalculator', 'Choose valid dates. The end date must be on or after the start date.') }}</p>
				</fieldset>
				<p v-if="config.ranges.every(validChartRange) && sameChartRange(...config.ranges)" class="chart-error" role="alert">{{ t('cocalculator', 'Choose two different periods.') }}</p>
				<p v-if="config.aggregation !== 'daily'" class="chart-template-detail">{{ t('cocalculator', 'Both dates are included. The recorded totals for each period are compared.') }}</p>
			</template>
			<template v-else>
			<div class="chart-period-pair">
				<SettingsFormField v-for="(label, index) in periodNames" :key="label" class="chart-select-label" :label="label" v-slot="{ id }">
					<select :id="id" :value="config.periods[index]" :aria-label="label" @change="changePeriod(index, $event.target.value)"><option v-for="period in comparisonOptions" :key="period.id" :value="period.id" :disabled="period.id !== config.periods[index] && samePeriod(period.id, config.periods[1 - index])">{{ period.label }}</option></select>
				</SettingsFormField>
			</div>
			<template v-if="sectionDays || config.sameSection">
				<label class="chart-source-option"><input type="checkbox" :checked="Boolean(config.sameSection)" @change="update({ sameSection: $event.target.checked })">{{ t('cocalculator', 'Compare the same part of each period') }}</label>
				<p class="chart-template-detail">{{ sectionDays ? (sectionDays === 1 ? t('cocalculator', 'Compare the first day of each period.') : t('cocalculator', 'Compare the first {days} days of each period.', { days: sectionDays })) + ' ' + t('cocalculator', 'Current periods run through today. A shorter comparison period limits both ranges.') : t('cocalculator', 'This option becomes available when a selected period is in progress. Both full periods are currently compared.') }}</p>
			</template>
			<label v-if="average" class="chart-source-option"><input type="checkbox" :checked="config.periods.includes(AVERAGES[config.metric])" @change="update({ periods: $event.target.checked ? [...config.periods.slice(0, 2), AVERAGES[config.metric]] : config.periods.slice(0, 2) })">{{ config.aggregation === 'daily' ? t('cocalculator', 'Show daily average') : averageLabels[config.metric] }}</label>
			<p v-if="average && config.periods.includes(AVERAGES[config.metric])" class="chart-template-detail">{{ t('cocalculator', 'The average includes up to four completed periods, including periods without entries.') }}</p>
			</template>
		</template>
		<template v-else>
			<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Tracker period')" v-slot="{ id }">
				<select :id="id" :value="shortcut" :aria-label="t('cocalculator', 'Tracker period')" @change="changeShortcut($event.target.value)"><optgroup v-for="group in shortcutGroups" :key="group.label" :label="group.label"><option v-for="option in group.options" :key="option.id" :value="option.id">{{ metricLabels[option.id] || option.label }}</option></optgroup></select>
			</SettingsFormField>
			<template v-if="shortcut === 'kalender'">
				<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Interval')" v-slot="{ id }">
					<select :id="id" :value="calendarKind" :aria-label="t('cocalculator', 'Interval')" @change="selectCalendarKind($event.target.value)"><option v-for="(label, kind) in periodKinds" :key="kind" :value="kind">{{ label }}</option></select>
				</SettingsFormField>
				<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'Calendar period')" v-slot="{ id }">
					<select :id="id" :value="config.metric" :aria-label="t('cocalculator', 'Calendar period')" @change="update({ metric: $event.target.value })"><option v-for="period in periods" :key="period.id" :value="period.id">{{ period.label }}</option></select>
				</SettingsFormField>
			</template>
			<template v-if="shortcut === 'eigen'">
				<div class="chart-period-pair">
					<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'From')" v-slot="{ id }">
						<input :id="id" type="date" :aria-label="t('cocalculator', 'From')" :value="config.range?.start" :max="config.range?.end" @input="update({ range: { ...config.range, start: $event.target.value } })">
					</SettingsFormField>
					<SettingsFormField class="chart-select-label" :label="t('cocalculator', 'To')" v-slot="{ id }">
						<input :id="id" type="date" :aria-label="t('cocalculator', 'To')" :value="config.range?.end" :min="config.range?.start" @input="update({ range: { ...config.range, end: $event.target.value } })">
					</SettingsFormField>
				</div>
				<p v-if="!validChartRange(config.range)" class="chart-error" role="alert">{{ t('cocalculator', 'Choose two valid dates. The end date must be on or after the start date.') }}</p>
				<p class="chart-template-detail">{{ t('cocalculator', 'Both dates are included, for example for a holiday or a past month.') }}</p>
			</template>
		</template>
	</div>
</template>
