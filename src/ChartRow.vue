<script setup>
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { translate as t } from '@nextcloud/l10n'
import { computed, ref } from 'vue'
import ChartBarIcon from 'vue-material-design-icons/ChartBar.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import CogOutlineIcon from 'vue-material-design-icons/CogOutline.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import ChartView from './ChartView.vue'
import ChartExport from './ChartExport.vue'
import ChartLegendToggle from './ChartLegendToggle.vue'
import { groupedChartPeriods } from './services/chart-periods.js'
import { focusLineEdge } from './services/line-focus.js'
const props = defineProps({ chart: { type: Object, required: true }, readonly: Boolean, numberFormat: { type: String, default: 'de-AT' } })
const emit = defineEmits(['title', 'edit', 'add-below', 'paragraph', 'remove', 'leave', 'history', 'period', 'legend', 'source'])
const titleInput = ref(null)
const chartView = ref(null)
const periodGroups = computed(() => groupedChartPeriods(props.chart.periodOptions || [], props.chart.comparingPeriods))
const title = computed(() => props.chart.editableTitle ?? props.chart.title)
const measure = computed(() => title.value || t('cocalculator', 'Chart'))
const summary = computed(() => [props.chart.subtitle, props.chart.total && (props.chart.appearance !== 'donut' || props.chart.empty) ? ((props.chart.mode === 'trend' || props.chart.breakdown) ? props.chart.total : t('cocalculator', 'Total: {total}', { total: props.chart.total })) : ''].filter(Boolean).join(' · '))
function selectPeriod(event) {
	const metric = event.target.value
	event.target.value = props.chart.metric
	emit('period', metric)
}
function toggleTitle() {
	if (titleInput.value?.closest('.chart-row-heading')?.contains(document.activeElement)) { document.activeElement.blur(); return }
	titleInput.value?.focus()
	titleInput.value?.setSelectionRange(title.value.length, title.value.length)
}
const actionSelectors = ['.chart-edit', '.chart-add-btn', '.chart-paragraph-btn', '.chart-delete', '.chart-period-select', '.chart-export-btn', '.chart-legend-toggle', '.chart-change-btn']
function focusControl(control, caret = 'end') {
	if ((!(control instanceof HTMLElement) && !(control instanceof SVGElement)) || control.disabled) return false
	control.focus()
	if (control instanceof HTMLInputElement) {
		const pos = caret === 'start' ? 0 : control.value.length
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}
function moveWithArrows(event) {
	if (props.readonly || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return false
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const input = event.target === titleInput.value ? titleInput.value : null
	const button = event.target instanceof Element ? event.target.closest('.chart-actions button, .chart-period-select, .chart-export-btn, .chart-change-btn, .chart-legend-toggle') : null
	if (!input && !button) return false
	if (button instanceof HTMLSelectElement && vertical) return false
	// Preserve normal caret movement and selection inside the title.
	if (horizontal && input) {
		const collapsed = input.selectionStart != null && input.selectionStart === input.selectionEnd
		if (!collapsed || input.selectionStart !== (forward ? input.value.length : 0)) return false
	}
	const row = event.currentTarget
	const line = row.closest('.cm-line')
	const sibling = forward ? line?.nextElementSibling : line?.previousElementSibling
	event.preventDefault()
	if (forward && button?.matches('.chart-legend-toggle') && focusControl(row.querySelector('[data-chart-segment][tabindex="0"]'))) return true
	if (horizontal) {
		const controls = [titleInput.value, ...actionSelectors.map(selector => row.querySelector(selector))].filter(control => control instanceof HTMLElement && !control.disabled)
		const neighbor = controls[controls.indexOf(input || button) + direction]
		if (focusControl(neighbor, forward ? 'start' : 'end')) return true
	} else if (button) {
		// Between diagrams, keep the same action just as between tracker rows.
		const selector = actionSelectors.find(selector => button.matches(selector))
		if (selector && focusControl(sibling?.querySelector(`.chart-row ${selector}`))) return true
	}
	if (!focusLineEdge(sibling, forward ? 'start' : 'end')) emit('leave', direction)
	return true
}
function keydown(event) {
	if (moveWithArrows(event)) return
	if (event.isComposing) return
	const button = event.target instanceof Element ? event.target.closest('.chart-actions button, .chart-icon-btn') : null
	if (button && ['Enter', ' '].includes(event.key) && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault(); button.click(); return
	}
	if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault(); emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
	} else if (event.key === 'Escape') { event.preventDefault(); event.target.blur() }
	else if (event.key === 'Enter' && event.target === titleInput.value) { event.preventDefault(); emit('leave', 1) }
}

</script>
<template>
	<div class="chart-row" tabindex="-1" :aria-label="t('cocalculator', 'Chart: {title}', { title: chart.title })" @keydown.stop="keydown" @beforeinput.stop @paste.stop @cut.stop @copy.stop>
		<div class="chart-row-heading">
			<button v-if="!readonly" type="button" class="chart-icon-btn" :title="t('cocalculator', 'Edit chart label')" :aria-label="t('cocalculator', 'Edit chart label')" tabindex="-1" @mousedown.prevent @click="toggleTitle"><ChartBarIcon :size="20" aria-hidden="true" /></button>
			<ChartBarIcon v-else class="chart-icon" :size="20" aria-hidden="true" />
			<span class="chart-title-field element-title-field">
				<span class="chart-title-measure" aria-hidden="true">{{ measure }}</span>
				<NcTextField
					:ref="field => titleInput = field?.$el.querySelector('input')"
					class="element-title-editor"
					input-class="chart-title"
					:label="t('cocalculator', 'Label')"
					type="text"
					:model-value="title"
					:readonly="readonly"
					:title="readonly ? (title || t('cocalculator', 'Chart')) : t('cocalculator', 'Edit chart label')"
					:aria-label="t('cocalculator', 'Chart label')"
					:placeholder="t('cocalculator', 'Chart')"
					maxlength="180"
					autocomplete="off"
					spellcheck="false"
					@input="emit('title', $event.target.value)" />
			</span>
			<div v-if="!readonly" class="chart-actions">
				<button type="button" class="chart-edit" :title="t('cocalculator', 'Edit chart')" :aria-label="t('cocalculator', 'Edit chart')" @mousedown.prevent @click.stop="emit('edit')"><CogOutlineIcon :size="18" aria-hidden="true" /></button>
				<button type="button" class="chart-add-btn" :title="t('cocalculator', 'Add chart below')" :aria-label="t('cocalculator', 'Add chart below')" @mousedown.prevent @click.stop="emit('add-below')"><PlusIcon :size="18" aria-hidden="true" /></button>
				<button type="button" class="chart-paragraph-btn" :title="t('cocalculator', 'Insert paragraph below')" :aria-label="t('cocalculator', 'Insert paragraph below')" @mousedown.prevent @click.stop="emit('paragraph')"><KeyboardReturnIcon :size="18" aria-hidden="true" /></button>
				<button type="button" class="chart-delete" :title="t('cocalculator', 'Delete chart')" :aria-label="t('cocalculator', 'Delete chart')" @mousedown.prevent @click.stop="emit('remove')"><DeleteOutlineIcon :size="18" aria-hidden="true" /></button>
			</div>
			<div v-if="summary && !chart.error" class="chart-row-info">
				<span v-if="!readonly && chart.periodOptions?.length > 1" class="chart-period-switch" @mousedown.stop @click.stop>
					<span aria-hidden="true"><span class="chart-period-label">{{ chart.subtitle }}</span><ChevronDownIcon :size="14" /></span>
					<select class="chart-period-select" :value="chart.metric" :aria-label="t('cocalculator', 'Chart period')" :title="chart.subtitle" @change="selectPeriod">
						<optgroup v-for="group in periodGroups" :key="group.label" :label="group.label"><option v-for="option in group.options" :key="option.id" :value="option.id">{{ option.label }}</option></optgroup>
					</select>
				</span>
				<span v-else-if="chart.subtitle" :title="chart.subtitle">{{ chart.subtitle }}</span>
				<span v-if="chart.total && (chart.appearance !== 'donut' || chart.empty)" :title="(chart.mode === 'trend' || chart.breakdown) ? chart.total : t('cocalculator', 'Total: {total}', { total: chart.total })">{{ chart.subtitle ? ' · ' : '' }}{{ (chart.mode === 'trend' || chart.breakdown) ? chart.total : t('cocalculator', 'Total: {total}', { total: chart.total }) }}</span>
			</div>
			<ChartExport v-if="!chart.error && !chart.empty && chart.items?.length" :chart="chart" :number-format="numberFormat" />
			<ChartLegendToggle v-if="chartView?.hasLegend" :visible="chartView.legendVisible" :controls="chartView.legendId" @toggle="chartView.toggleLegend()" />
		</div>
		<ChartView ref="chartView" :chart="chart" :number-format="numberFormat" :show-heading="false" :show-summary="false" :readonly="readonly" source-navigation @legend="emit('legend', $event)" @source="emit('source', $event)" />
	</div>
</template>
