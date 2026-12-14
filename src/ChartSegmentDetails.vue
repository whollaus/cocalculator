<script setup>
defineProps({ segment: { type: Object, required: true } })
</script>
<template>
	<strong :title="segment.label">{{ segment.label }}</strong>
	<span class="chart-segment-value">{{ segment.text }}</span>
	<span class="chart-segment-percent">{{ segment.percent }}</span>
	<small v-if="segment.detail" class="chart-segment-detail" :title="segment.detail">{{ segment.detail }}</small>
</template>
