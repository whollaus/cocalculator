<script setup>
import { translate as t } from '@nextcloud/l10n'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcPopover from '@nextcloud/vue/components/NcPopover'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import { MENU_SURFACE_COLORS } from './services/palette-labels.js'
import { isMobileMenuViewport, menuPlacementStyle, mobileSheetPlacement, visibleViewport } from './services/menu-placement.js'
import { MobileSheetPortal } from './services/mobile-sheet-portal.js'

const props = defineProps({
	area: { type: Boolean, default: false },
	color: { type: String, default: null },
	disabled: { type: Boolean, default: false },
	placement: { type: String, default: 'bottom-start' },
})

const emit = defineEmits(['choose', 'close'])
const shown = ref(false)
const triggerWrap = ref(null)
const closeButton = ref(null)
const focusedColor = ref(MENU_SURFACE_COLORS[0].id)
const isMobileSheet = ref(typeof window !== 'undefined' && isMobileMenuViewport(window))
const mobileSheetStyle = ref({})

function syncMobileViewport() {
	if (typeof window === 'undefined') return
	isMobileSheet.value = isMobileMenuViewport(window)
	mobileSheetStyle.value = isMobileSheet.value
		? menuPlacementStyle(mobileSheetPlacement(visibleViewport(window)))
		: {}
}

function onMobileTriggerClick() {
	if (!props.disabled) shown.value = !shown.value
}

watch(shown, open => {
	if (open) {
		syncMobileViewport()
		focusedColor.value = MENU_SURFACE_COLORS.find(choice => choice.id === props.color)?.id || MENU_SURFACE_COLORS[0].id
		if (isMobileSheet.value) nextTick(() => closeButton.value?.$el?.focus({ preventScroll: true }))
	} else if (isMobileSheet.value) {
		emit('close')
		nextTick(() => triggerWrap.value?.querySelector('button')?.focus({ preventScroll: true }))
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

function navigateColors(event) {
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	const buttons = [...event.currentTarget.querySelectorAll('button[data-surface-color]:not(:disabled)')]
	const index = buttons.indexOf(event.target.closest('button'))
	if (index < 0) return
	let next = index
	if (event.key === 'ArrowRight') next = Math.min(index + 1, buttons.length - 1)
	else if (event.key === 'ArrowLeft') next = Math.max(index - 1, 0)
	else if (event.key === 'ArrowDown' && index < 6) next = Math.min(index + 6, buttons.length - 1)
	else if (event.key === 'ArrowUp' && index >= 6) next = index - 6
	else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') next = index
	else if (event.key === 'Home') next = 0
	else if (event.key === 'End') next = buttons.length - 1
	else return
	event.preventDefault()
	event.stopPropagation()
	buttons[next]?.focus({ preventScroll: true })
}

function onColorClick(colorId) {
	emit('choose', colorId)
	shown.value = false
}
</script>

<template>
	<component
		:is="isMobileSheet ? MobileSheetPortal : NcPopover"
		v-model:shown="shown"
		class="surface-color-popover-wrap"
		popover-base-class="surface-color-popover"
		popup-role="dialog"
		:placement="placement"
		:close-on-click-outside="true"
		:shift-cross-axis="true"
		@apply-hide="emit('close')">
		<template #trigger="slotProps">
			<span v-if="isMobileSheet" ref="triggerWrap" class="surface-color-mobile-trigger" @click="onMobileTriggerClick">
				<slot name="trigger" v-bind="slotProps" />
			</span>
			<slot v-else name="trigger" v-bind="slotProps" />
		</template>
		<div
			class="surface-color-choices"
			:class="{ 'cocalculator-mobile-sheet': isMobileSheet }"
			:style="isMobileSheet ? mobileSheetStyle : undefined"
			:role="isMobileSheet ? 'dialog' : 'group'"
			:aria-modal="isMobileSheet ? 'true' : undefined"
			tabindex="-1"
			:aria-label="area ? t('cocalculator', 'Area color') : t('cocalculator', 'Sheet color')"
			@keydown.esc.stop.prevent="shown = false">
			<div v-if="isMobileSheet" class="line-menu-mobile-header">
				<h2 class="line-menu-mobile-title">{{ area ? t('cocalculator', 'Area color') : t('cocalculator', 'Sheet color') }}</h2>
				<NcButton
					ref="closeButton"
					variant="tertiary-no-background"
					class="line-menu-mobile-close"
					:aria-label="t('cocalculator', 'Close')"
					:title="t('cocalculator', 'Close')"
					@click="shown = false">
					<template #icon><CloseIcon :size="20" /></template>
				</NcButton>
			</div>
			<div v-else class="surface-color-popover-header">
				<strong>{{ area ? t('cocalculator', 'Area color') : t('cocalculator', 'Sheet color') }}</strong>
			</div>
			<div class="line-menu-scroll-content">
				<div class="surface-color-options" @keydown="navigateColors">
					<template v-for="(choice, index) in MENU_SURFACE_COLORS" :key="choice.id">
					<span v-if="index === 6" class="surface-color-group-label">{{ t('cocalculator', 'Dark variants') }}</span>
					<NcButton
						variant="tertiary"
						:data-surface-color="choice.id"
						:tabindex="focusedColor === choice.id ? 0 : -1"
						:aria-label="area ? t('cocalculator', 'Area color: {color}', { color: choice.label }) : t('cocalculator', 'Sheet color: {color}', { color: choice.label })"
						:title="choice.label"
						:aria-pressed="color === choice.id"
						:disabled="disabled"
						@focus="focusedColor = choice.id"
						@click="onColorClick(choice.id)">
						<template #icon>
							<span class="line-color-swatch surface-color-swatch" :class="`surface-color-${choice.id}`">
								<CheckIcon v-if="color === choice.id" :size="18" />
							</span>
						</template>
					</NcButton>
					</template>
				</div>
				<div class="surface-color-actions">
					<NcButton
						v-if="area"
						class="surface-color-reset"
						variant="secondary"
						:pressed="color == null"
						:disabled="disabled"
						@click="onColorClick(null)">{{ t('cocalculator', 'Use sheet color') }}</NcButton>
					<NcButton
						class="surface-color-reset"
						variant="secondary"
						:pressed="area ? color === 'none' : color == null"
						:disabled="disabled"
						@click="onColorClick(area ? 'none' : null)">{{ t('cocalculator', 'No color') }}</NcButton>
				</div>
			</div>
		</div>
	</component>
</template>
