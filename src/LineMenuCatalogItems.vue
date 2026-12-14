<script setup>
import NcButton from '@nextcloud/vue/components/NcButton'

defineProps({
	items: { type: Array, required: true },
	iconMap: { type: Object, required: true },
})
const emit = defineEmits(['select'])
</script>

<template>
	<NcButton
		v-for="item in items"
		:key="item.id"
		:class="{ 'line-menu-described-item': !('value' in item) && !!item.detail, 'line-menu-variable-item': 'value' in item }"
		variant="tertiary"
		alignment="start"
		role="menuitem"
		:aria-label="'value' in item ? undefined : item.label"
		:aria-description="'value' in item ? undefined : item.detail"
		:title="item.detail"
		@click="emit('select', item)">
		<template #icon><component :is="iconMap[item.icon] || iconMap.Plus" :size="20" /></template>
		<template v-if="'value' in item">
			<span class="line-menu-item-name">{{ item.label }}</span>
			<span v-if="item.value || item.value === 0" class="line-menu-item-value">{{ item.value }}</span>
		</template>
		<span v-else-if="item.detail" class="line-menu-item-text">
			<span class="line-menu-item-name">{{ item.label }}</span>
			<span class="line-menu-item-description">{{ item.example || item.detail }}</span>
		</span>
		<template v-else>{{ item.label }}</template>
	</NcButton>
</template>
