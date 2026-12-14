<script setup>
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import ArrowUpIcon from 'vue-material-design-icons/ArrowUp.vue'
import ArrowDownIcon from 'vue-material-design-icons/ArrowDown.vue'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { computed, ref } from 'vue'
import { sortChartSources } from './services/chart-source-sort.js'
const props = defineProps({
	sources: { type: Array, required: true },
	selectedIds: { type: Set, required: true },
	disabledIds: { type: Set, default: () => new Set() },
	otherIds: { type: Set, default: () => new Set() },
	numberFormat: { type: String, default: 'de-AT' }
})
const emit = defineEmits(['toggle'])
const sortBy = ref(''), direction = ref(1)
const columns = [
	{ id: 'title', label: t('cocalculator', 'Label'), sortLabel: t('cocalculator', 'Sort by label') },
	{ id: 'value', label: t('cocalculator', 'Current value'), sortLabel: t('cocalculator', 'Sort by current value') },
	{ id: 'type', label: t('cocalculator', 'Type'), sortLabel: t('cocalculator', 'Sort by type') },
	{ id: 'line', label: t('cocalculator', 'Row'), sortLabel: t('cocalculator', 'Sort by row') },
	{ id: 'column', label: t('cocalculator', 'Column'), sortLabel: t('cocalculator', 'Sort by column') },
]
function sourceLabel(source) {
	if (source.title) return source.title
	if (source.column) return t('cocalculator', 'Column {column}', { column: source.column })
	if (source.labelLine) return t('cocalculator', 'Row {row}', { row: source.labelLine })
	return source.typeLabel || source.label
}
function sourceDescription(source) {
 const position = source.column ? t('cocalculator', 'Row {row} in column {column}', { row: source.lineNumber, column: source.column }) : t('cocalculator', 'Row {row}', { row: source.lineNumber })
	return [source.areaLabel, source.typeLabel, position, source.title].filter(Boolean).join(' · ')
}
const sortedSources = computed(() => sortChartSources(props.sources, sortBy.value, direction.value, getCanonicalLocale()))
function sort(column) {
	if (sortBy.value === column) direction.value *= -1
	else { sortBy.value = column; direction.value = column === 'value' ? -1 : 1 }
}
function clickRow(event, source, selected) {
	if (props.disabledIds.has(source.id)) return
	if (event.target.closest('.checkbox-radio-switch, input, label')) return
	event.currentTarget.querySelector('input')?.focus()
	emit('toggle', source.id, !selected)
}
</script>
<template>
	<div v-if="sources.length" class="chart-source-scroll">
		<table class="cocalculator-data-table chart-source-table" :aria-label="t('cocalculator', 'Select sources')">
			<colgroup><col class="chart-source-check-column"><col><col class="chart-source-value-column"><col class="chart-source-type-column"><col class="chart-source-line-column"><col class="chart-source-column-column"></colgroup>
			<thead><tr>
				<th scope="col" class="chart-source-check"><span class="hidden-visually">{{ t('cocalculator', 'Selection') }}</span></th>
				<th v-for="column in columns" :key="column.id" scope="col" :class="{ 'chart-source-value': column.id === 'value', 'chart-source-position': ['line', 'column'].includes(column.id) }" :aria-sort="sortBy === column.id ? (direction === 1 ? 'ascending' : 'descending') : undefined">
					<NcButton variant="tertiary" :alignment="column.id === 'value' ? 'end' : 'start'" class="chart-source-sort" :aria-label="column.sortLabel" @click="sort(column.id)">
						<template v-if="sortBy === column.id" #icon>
							<component :is="direction === 1 ? ArrowUpIcon : ArrowDownIcon" :size="16" aria-hidden="true" />
						</template>
						<span class="chart-source-sort-label">{{ column.label }}</span>
					</NcButton>
				</th>
			</tr></thead>
			<tbody>
				<tr v-for="source in sortedSources" :key="source.id" :class="{ 'is-selected': selectedIds.has(source.id), 'is-disabled': disabledIds.has(source.id) }" :title="disabledIds.has(source.id) ? (source.error || t('cocalculator', 'This source uses a different unit from the selected sources.')) : undefined" @click="clickRow($event, source, selectedIds.has(source.id))">
					<td class="chart-source-check"><NcCheckboxRadioSwitch :model-value="selectedIds.has(source.id)" :disabled="disabledIds.has(source.id)" :aria-label="sourceLabel(source)" :aria-description="disabledIds.has(source.id) ? t('cocalculator', 'Unavailable because the unit differs') : sourceDescription(source)" @update:model-value="emit('toggle', source.id, $event)" @keydown.enter.exact.stop.prevent="!disabledIds.has(source.id) && emit('toggle', source.id, !selectedIds.has(source.id))" /></td>
					<th scope="row"><div class="chart-source-title-row"><span class="chart-source-title" :title="source.title || undefined">{{ source.title || '–' }}</span><span v-if="otherIds?.has(source.id)" class="chart-source-other-tag">{{ t('cocalculator', 'Other') }}</span></div><small v-if="source.areaLabel">{{ source.areaLabel }}</small></th>
					<td class="chart-source-value">{{ source.error ? t('cocalculator', 'Error') : source.text }}</td>
					<td class="chart-source-type">{{ source.typeLabel }}</td>
					<td class="chart-source-line chart-source-position">{{ source.lineNumber }}</td>
					<td class="chart-source-column chart-source-position">{{ source.type === 'table' ? source.column : '' }}</td>
				</tr>
			</tbody>
		</table>
	</div>
	<p v-else class="chart-message">{{ t('cocalculator', 'This sheet has no matching sources yet. Add a tracker, timer or table.') }}</p>
</template>
