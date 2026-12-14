<script setup>
import { computed } from 'vue'

const props = defineProps({
	areaId: { type: String, required: true },
	calculation: { type: Object, required: true },
	colorClass: String,
	noteOpen: Boolean,
	collapsed: Boolean,
	showTotal: Boolean,
	hasSummableRows: { type: Function, required: true },
})
const area = computed(() => props.calculation.value)
const hasTotal = computed(() => props.showTotal && props.hasSummableRows(area.value))
</script>

<template>
	<div class="calculation-surface" :data-grid-area="areaId" :class="[colorClass, { 'has-area-note-dialog': noteOpen, 'has-area-total': hasTotal, 'is-collapsed': collapsed }]">
		<slot :area="area" :has-total="hasTotal" />
	</div>
</template>
