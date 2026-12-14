<script setup>
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import ChartBarIcon from 'vue-material-design-icons/ChartBar.vue'
import ChartBarStackedIcon from 'vue-material-design-icons/ChartBarStacked.vue'
import TargetIcon from 'vue-material-design-icons/Target.vue'
import CalendarRangeIcon from 'vue-material-design-icons/CalendarRange.vue'
import ChartTimelineVariantIcon from 'vue-material-design-icons/ChartTimelineVariant.vue'
import CalendarMonthIcon from 'vue-material-design-icons/CalendarMonth.vue'
import TagOutlineIcon from 'vue-material-design-icons/TagOutline.vue'
import { navigateChoiceCards } from './services/choice-navigation.js'
defineProps({ modelValue: String, first: Boolean, value: { type: String, required: true }, name: { type: String, required: true }, title: { type: String, required: true }, detail: String, sources: String, icon: { type: String, default: 'compare' } })
const emit = defineEmits(['update:modelValue', 'activate'])
const icons = { empty: PlusIcon, compare: ChartBarIcon, share: ChartBarStackedIcon, progress: TargetIcon, periods: CalendarRangeIcon, trend: ChartTimelineVariantIcon, sections: CalendarMonthIcon, tags: TagOutlineIcon }
function keydown(event) {
	if (event.key !== 'Enter' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
		navigateChoiceCards(event, '.chart-choice input', 'fieldset')
		return
	}
	if (event.isComposing || event.repeat) return
	event.preventDefault()
	event.stopPropagation()
	emit('update:modelValue', event.currentTarget.value)
	emit('activate')
}
</script>
<template>
	<label class="chart-choice" :class="{ 'is-selected': modelValue === value }">
		<input type="radio" :name="name" :value="value" :checked="modelValue === value" :tabindex="modelValue === value || (!modelValue && first) ? 0 : -1" :aria-label="title" :aria-description="[detail, sources].filter(Boolean).join(' ')" @change="emit('update:modelValue', value)" @keydown="keydown">
		<span class="chart-choice-content">
			<span class="chart-choice-title"><slot name="icon"><component :is="icons[icon]" :size="20" aria-hidden="true" /></slot><strong>{{ title }}</strong></span>
			<span v-if="detail" class="chart-choice-detail">{{ detail }}</span>
			<span v-if="sources" class="chart-choice-sources">{{ sources }}</span>
		</span>
	</label>
</template>
