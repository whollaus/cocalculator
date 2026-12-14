<script setup>
defineProps({ mode: String, appearance: String })
</script>
<template>
	<svg class="chart-appearance-preview" viewBox="0 0 80 44" aria-hidden="true" focusable="false">
		<template v-if="appearance === 'columns'">
			<path d="M4 40H76" class="chart-preview-axis" />
			<rect x="12" y="14" width="14" height="26" rx="2" /><rect x="33" y="4" width="14" height="36" rx="2" class="chart-preview-secondary" /><rect x="54" y="23" width="14" height="17" rx="2" />
		</template>
		<template v-else-if="appearance === 'donut' || appearance === 'rings'">
			<circle cx="40" cy="22" r="16" class="chart-preview-ring-track" />
			<circle cx="40" cy="22" r="16" pathLength="100" stroke-dasharray="65 35" transform="rotate(-90 40 22)" class="chart-preview-ring-fill" />
			<circle v-if="appearance === 'donut'" cx="40" cy="22" r="16" pathLength="100" stroke-dasharray="35 65" stroke-dashoffset="-65" transform="rotate(-90 40 22)" class="chart-preview-ring-fill chart-preview-secondary" />
		</template>
		<template v-else-if="appearance === 'area'">
			<path d="M6 34 L22 22 L40 28 L56 12 L74 20 L74 38 L6 38 Z" opacity="0.3" />
			<path d="M6 34 L22 22 L40 28 L56 12 L74 20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
		</template>
		<template v-else-if="appearance === 'line'">
			<path d="M6 34 L22 22 L40 28 L56 12 L74 20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
			<circle cx="22" cy="22" r="2.5" />
			<circle cx="40" cy="28" r="2.5" />
			<circle cx="56" cy="12" r="2.5" />
		</template>
		<template v-else-if="mode === 'share'">
			<rect x="4" y="15" width="24" height="14" rx="2" /><rect x="30" y="15" width="46" height="14" rx="2" class="chart-preview-secondary" />
		</template>
		<template v-else>
			<template v-if="mode === 'progress'"><rect x="4" y="7" width="72" height="10" rx="2" class="chart-preview-track" /><rect x="4" y="27" width="72" height="10" rx="2" class="chart-preview-track" /></template>
			<rect x="4" y="7" width="64" height="10" rx="2" /><rect x="4" y="27" width="42" height="10" rx="2" class="chart-preview-secondary" />
		</template>
	</svg>
</template>
