<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, watch } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import ChartPeriodControls from './ChartPeriodControls.vue'
import ChartView from './ChartView.vue'
import { provideChartTooltipGuard } from './services/chart-tooltip-guard.js'
import { useDialogEscape } from './services/modal-escape.js'
import { chartSource, evaluateChart } from './services/chart-rows.js'
import { formatValue, chartTargetValue } from './engine.js'
const props = defineProps({ colors: { type: Object, default: () => ({}) }, config: { type: Object, required: true }, sources: { type: Array, required: true }, initialChoice: { type: String, default: '' }, calculationSettings: { type: Object, default: () => ({}) }, numberFormat: { type: String, default: 'de-AT' } })
const emit = defineEmits(['save', 'close'])
const tooltipOpen = provideChartTooltipGuard()
const draft = ref(JSON.parse(JSON.stringify(props.config)))
const draftColors = ref({ ...props.colors })
const settings = computed(() => ({ ...props.calculationSettings, numberFormat: props.numberFormat }))
const preview = computed(() => evaluateChart(draft.value, props.sources, { colorAssignments: draftColors.value, format: value => formatValue(value, settings.value), parseValue: text => chartTargetValue(text, settings.value) }))
watch(preview, value => { draftColors.value = value.colorAssignments }, { immediate: true })
const serialized = computed(() => { try { return chartSource(draft.value) } catch { return '' } })
function save() { if (serialized.value && !preview.value.error) emit('save', serialized.value, preview.value.colorAssignments) }
useDialogEscape(() => emit('close'), { canClose: () => !tooltipOpen.value })
</script>
<template>
	<NcDialog :open="true" :no-close="tooltipOpen" :close-on-click-outside="true" class="cocalculator-note-modal" :name="t('cocalculator', 'Chart period')" size="normal" dialog-classes="cocalculator-chart-dialog" :set-return-focus="false" @update:open="open => { if (!open) emit('close') }">
		<div class="chart-dialog cocalculator-settings-form" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save">
			<ChartPeriodControls v-model="draft" :sources="sources" :initial-choice="initialChoice" />
			<div v-if="serialized" class="chart-preview"><ChartView :chart="preview" :number-format="numberFormat" @legend="draft.legendVisible = $event" /></div>
		</div>
		<template #actions><NcButton variant="tertiary" @click="emit('close')">{{ t('cocalculator', 'Cancel') }}</NcButton><NcButton variant="primary" :disabled="!serialized || Boolean(preview.error)" @click="save">{{ t('cocalculator', 'Save') }}</NcButton></template>
	</NcDialog>
</template>
