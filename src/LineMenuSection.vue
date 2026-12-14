<script>
import { getCurrentUser } from '@nextcloud/auth'
import { reactive } from 'vue'

const collapsedSections = reactive(new Map())
</script>

<script setup>
import { computed } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'

const props = defineProps({
	sectionId: { type: String, required: true },
	title: { type: String, required: true },
})
const accountId = getCurrentUser()?.uid
const storageKey = accountId ? `cocalculator.menu-section.v1:${encodeURIComponent(accountId)}:${props.sectionId}` : null
const key = storageKey ?? props.sectionId
if (!collapsedSections.has(key)) {
	let collapsed = false
	try {
		collapsed = !!storageKey && localStorage.getItem(storageKey) === '1'
	} catch {}
	collapsedSections.set(key, collapsed)
}
const expanded = computed(() => !collapsedSections.get(key))
function toggle() {
	const collapse = expanded.value
	collapsedSections.set(key, collapse)
	if (!storageKey) return
	try {
		if (collapse) localStorage.setItem(storageKey, '1')
		else localStorage.removeItem(storageKey)
	} catch { /* Keep the choice in memory if browser storage is unavailable. */ }
}
</script>

<template>
	<NcButton class="line-menu-section-header" variant="tertiary" alignment="start" role="menuitem"
		:aria-label="title" :aria-expanded="expanded" @click="toggle">
		<template #icon><component :is="expanded ? ChevronDownIcon : ChevronRightIcon" aria-hidden="true" :size="16" /></template>
		{{ title }}
	</NcButton>
	<slot v-if="expanded" />
</template>

<style scoped>
.line-menu-section-header {
	color: var(--color-text-maxcontrast);
	font-size: var(--cocalculator-small-font-size, 11px);
	letter-spacing: 0.5px;
	text-transform: uppercase;
}
</style>
