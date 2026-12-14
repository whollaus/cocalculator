<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcPopover from '@nextcloud/vue/components/NcPopover'
import InformationOutlineIcon from 'vue-material-design-icons/InformationOutline.vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import { isMobileMenuViewport, menuPlacementStyle, mobileSheetPlacement, visibleViewport } from './services/menu-placement.js'
import { MobileSheetPortal } from './services/mobile-sheet-portal.js'
const props = defineProps({ chart: { type: Object, required: true } })
const shown = ref(false)
const root = ref(null)
const closeButton = ref(null)
const isMobileSheet = ref(typeof window !== 'undefined' && isMobileMenuViewport(window))
const mobileSheetStyle = ref({})
function syncMobileViewport() {
	if (typeof window === 'undefined') return
	isMobileSheet.value = isMobileMenuViewport(window)
	mobileSheetStyle.value = isMobileSheet.value
		? menuPlacementStyle(mobileSheetPlacement(visibleViewport(window)))
		: {}
}
watch(shown, open => {
	if (open) {
		syncMobileViewport()
		if (isMobileSheet.value) nextTick(() => closeButton.value?.$el?.focus({ preventScroll: true }))
	} else if (isMobileSheet.value) {
		nextTick(() => root.value?.querySelector('.chart-info-btn')?.focus({ preventScroll: true }))
	}
})
onMounted(() => {
	syncMobileViewport()
	window.addEventListener('resize', syncMobileViewport)
	window.visualViewport?.addEventListener('resize', syncMobileViewport)
	window.visualViewport?.addEventListener('scroll', syncMobileViewport)
})
onBeforeUnmount(() => {
	window.removeEventListener('resize', syncMobileViewport)
	window.visualViewport?.removeEventListener('resize', syncMobileViewport)
	window.visualViewport?.removeEventListener('scroll', syncMobileViewport)
})
const returnFocus = () => root.value?.querySelector('.chart-info-btn') || false
const bases = computed(() => props.chart.items.filter(item => item.basis))
const available = computed(() => props.chart.infoSources?.length || props.chart.notes?.length || bases.value.length)
</script>
<template>
	<span v-if="available" ref="root" class="chart-info" @mousedown.stop @click.stop>
		<component :is="isMobileSheet ? MobileSheetPortal : NcPopover" v-model:shown="shown" placement="bottom-end" popup-role="dialog" :set-return-focus="returnFocus" popover-base-class="chart-info-popover">
			<template #trigger>
				<NcButton class="chart-info-btn" variant="tertiary" :aria-label="t('cocalculator', 'Chart information')" :title="t('cocalculator', 'Chart information')" @click="isMobileSheet && (shown = !shown)">
					<template #icon><InformationOutlineIcon :size="18" /></template>
				</NcButton>
			</template>
			<div class="chart-info-content" :class="{ 'cocalculator-mobile-sheet': isMobileSheet }" :style="isMobileSheet ? mobileSheetStyle : undefined" role="dialog" :aria-modal="isMobileSheet ? 'true' : undefined" tabindex="-1" :aria-label="t('cocalculator', 'Chart information')" @keydown.esc.stop.prevent="shown = false">
				<div v-if="isMobileSheet" class="line-menu-mobile-header">
					<h2 class="line-menu-mobile-title">{{ t('cocalculator', 'Chart information') }}</h2>
					<NcButton ref="closeButton" variant="tertiary-no-background" class="line-menu-mobile-close" :aria-label="t('cocalculator', 'Close')" :title="t('cocalculator', 'Close')" @click="shown = false"><template #icon><CloseIcon :size="20" /></template></NcButton>
				</div>
				<div v-else class="chart-info-heading">
					<strong>{{ t('cocalculator', 'Chart information') }}</strong>
					<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Close information')" @click="shown = false"><template #icon><CloseIcon :size="20" /></template></NcButton>
				</div>
				<div class="line-menu-scroll-content">
					<section v-if="chart.infoSources?.length" class="chart-info-section">
						<h3>{{ chart.infoSources.length === 1 ? t('cocalculator', 'Source') : t('cocalculator', 'Sources') }}</h3>
						<ul><li v-for="source in chart.infoSources" :key="source.id">{{ source.description || source.label }}</li></ul>
					</section>
					<section v-if="chart.notes?.length || bases.length" class="chart-info-section">
						<h3>{{ t('cocalculator', 'About this analysis') }}</h3>
						<ul><li v-for="note in chart.notes" :key="note">{{ note }}</li><li v-for="item in bases" :key="item.id">{{ item.basis }}</li></ul>
					</section>
				</div>
			</div>
		</component>
	</span>
</template>
