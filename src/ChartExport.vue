<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcPopover from '@nextcloud/vue/components/NcPopover'
import DownloadIcon from 'vue-material-design-icons/Download.vue'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import CloudUploadOutlineIcon from 'vue-material-design-icons/CloudUploadOutline.vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import ChevronDownIcon from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import { chartFilename, chartToCsv, chartToPngBlob, chartToSvg, chartToTsv, copyPngToClipboard, copyTextToClipboard, downloadBlob, saveToNextcloud } from './services/chart-export.js'
import { isMobileMenuViewport, menuPlacementStyle, mobileSheetPlacement, visibleViewport } from './services/menu-placement.js'
import { MobileSheetPortal } from './services/mobile-sheet-portal.js'
import { showError, showSuccess } from './services/notifications.js'

const props = defineProps({
	chart: { type: Object, required: true },
	numberFormat: { type: String, default: 'de-AT' }
})

const shown = ref(false)
const root = ref(null)
const closeButton = ref(null)
const openFormat = ref(null)
const copying = ref(false)
const downloading = ref(false)
const savingNextcloud = ref(false)
const busy = computed(() => copying.value || downloading.value || savingNextcloud.value)
const isMobileSheet = ref(typeof window !== 'undefined' && isMobileMenuViewport(window))
const mobileSheetStyle = ref({})

function syncMobileViewport() {
	if (typeof window === 'undefined') return
	isMobileSheet.value = isMobileMenuViewport(window)
	mobileSheetStyle.value = isMobileSheet.value
		? menuPlacementStyle(mobileSheetPlacement(visibleViewport(window)))
		: {}
}

watch(shown, val => {
	if (val) {
		syncMobileViewport()
		openFormat.value = null
		if (isMobileSheet.value) nextTick(() => closeButton.value?.$el?.focus({ preventScroll: true }))
	} else if (isMobileSheet.value) {
		nextTick(() => root.value?.querySelector('.chart-export-btn')?.focus({ preventScroll: true }))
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

function toggleFormat(fmt) {
	openFormat.value = openFormat.value === fmt ? null : fmt
}

const returnFocus = () => root.value?.querySelector('.chart-export-btn') || false

async function copyPng() {
	if (busy.value) return
	shown.value = false
	copying.value = true
	try {
		// Start the clipboard write within the user gesture (also required by Safari).
		await copyPngToClipboard(() => chartToPngBlob(props.chart, { numberFormat: props.numberFormat }))
		showSuccess(t('cocalculator', 'Chart copied to the clipboard as an image.'))
	} catch (err) {
		console.error('Diagramm-Kopie fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not copy image: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		copying.value = false
	}
}

async function downloadPng() {
	if (busy.value) return
	shown.value = false
	downloading.value = true
	try {
		const blob = await chartToPngBlob(props.chart, { numberFormat: props.numberFormat })
		const filename = chartFilename(props.chart, 'png')
		downloadBlob(blob, filename)
		showSuccess(t('cocalculator', 'Downloaded {format}: {filename}', { format: 'PNG', filename }))
	} catch (err) {
		console.error('Download fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not create PNG: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		downloading.value = false
	}
}

async function savePngToCloud() {
	if (busy.value) return
	shown.value = false
	savingNextcloud.value = true
	try {
		const blob = await chartToPngBlob(props.chart, { numberFormat: props.numberFormat })
		const filename = chartFilename(props.chart, 'png')
		const saved = await saveToNextcloud({ blob, filename, mimeType: 'image/png' })
		if (saved) {
			showSuccess(t('cocalculator', 'Saved in Nextcloud: {filename}', { filename: saved.filename }))
		}
	} catch (err) {
		console.error('Speichern in Nextcloud fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not save in Nextcloud: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		savingNextcloud.value = false
	}
}

async function downloadSvg() {
	if (busy.value) return
	shown.value = false
	downloading.value = true
	try {
		const svgString = chartToSvg(props.chart, { numberFormat: props.numberFormat })
		const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
		const filename = chartFilename(props.chart, 'svg')
		downloadBlob(blob, filename)
		showSuccess(t('cocalculator', 'Downloaded {format}: {filename}', { format: 'SVG', filename }))
	} catch (err) {
		console.error('Download fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not create SVG: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		downloading.value = false
	}
}

async function saveSvgToCloud() {
	if (busy.value) return
	shown.value = false
	savingNextcloud.value = true
	try {
		const svgString = chartToSvg(props.chart, { numberFormat: props.numberFormat })
		const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
		const filename = chartFilename(props.chart, 'svg')
		const saved = await saveToNextcloud({ blob, filename, mimeType: 'image/svg+xml' })
		if (saved) {
			showSuccess(t('cocalculator', 'Saved in Nextcloud: {filename}', { filename: saved.filename }))
		}
	} catch (err) {
		console.error('Speichern in Nextcloud fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not save in Nextcloud: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		savingNextcloud.value = false
	}
}

async function copyTable() {
	if (busy.value) return
	shown.value = false
	copying.value = true
	try {
		const tsv = chartToTsv(props.chart)
		await copyTextToClipboard(tsv)
		showSuccess(t('cocalculator', 'Table copied to clipboard.'))
	} catch (err) {
		console.error('Tabelle kopieren fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not copy table: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		copying.value = false
	}
}

async function downloadCsv() {
	if (busy.value) return
	shown.value = false
	downloading.value = true
	try {
		const csvString = chartToCsv(props.chart)
		const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8' })
		const filename = chartFilename(props.chart, 'csv')
		downloadBlob(blob, filename)
		showSuccess(t('cocalculator', 'Downloaded {format}: {filename}', { format: 'CSV', filename }))
	} catch (err) {
		console.error('Download fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not create CSV: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		downloading.value = false
	}
}

async function saveCsvToCloud() {
	if (busy.value) return
	shown.value = false
	savingNextcloud.value = true
	try {
		const csvString = chartToCsv(props.chart)
		const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8' })
		const filename = chartFilename(props.chart, 'csv')
		const saved = await saveToNextcloud({ blob, filename, mimeType: 'text/csv;charset=utf-8' })
		if (saved) {
			showSuccess(t('cocalculator', 'Saved in Nextcloud: {filename}', { filename: saved.filename }))
		}
	} catch (err) {
		console.error('Speichern in Nextcloud fehlgeschlagen:', err)
		showError(t('cocalculator', 'Could not save in Nextcloud: {error}', { error: err?.message || t('cocalculator', 'Unknown error') }))
	} finally {
		savingNextcloud.value = false
	}
}
</script>

<template>
	<span ref="root" class="chart-export" @mousedown.stop @click.stop>
		<component :is="isMobileSheet ? MobileSheetPortal : NcPopover" v-model:shown="shown" placement="bottom-end" popup-role="dialog" :set-return-focus="returnFocus" popover-base-class="chart-export-popover">
			<template #trigger>
				<NcButton class="chart-export-btn" variant="tertiary" :aria-label="t('cocalculator', 'Export chart')" :title="t('cocalculator', 'Export chart')" @click="isMobileSheet && (shown = !shown)">
					<template #icon><DownloadIcon :size="18" /></template>
				</NcButton>
			</template>
			<div class="chart-export-content" :class="{ 'cocalculator-mobile-sheet': isMobileSheet }" :style="isMobileSheet ? mobileSheetStyle : undefined" role="dialog" :aria-modal="isMobileSheet ? 'true' : undefined" tabindex="-1" :aria-label="t('cocalculator', 'Export chart')" @keydown.esc.stop.prevent="shown = false">
				<div v-if="isMobileSheet" class="line-menu-mobile-header">
					<h2 class="line-menu-mobile-title">{{ t('cocalculator', 'Export chart') }}</h2>
					<NcButton ref="closeButton" variant="tertiary-no-background" class="line-menu-mobile-close" :aria-label="t('cocalculator', 'Close')" :title="t('cocalculator', 'Close')" @click="shown = false">
						<template #icon><CloseIcon :size="20" /></template>
					</NcButton>
				</div>
				<div v-else class="chart-export-heading">
					<strong>{{ t('cocalculator', 'Export chart') }}</strong>
					<NcButton variant="tertiary" :aria-label="t('cocalculator', 'Close')" @click="shown = false">
						<template #icon><CloseIcon :size="20" /></template>
					</NcButton>
				</div>

				<div class="line-menu-scroll-content">
				<div class="chart-export-accordion">
					<!-- PNG Bereich (Ein-/Ausklappbar wie Screen 2) -->
					<div class="chart-export-accordion-item" :class="{ 'is-open': openFormat === 'png' }">
						<button
							type="button"
							class="chart-export-accordion-toggle"
							:aria-expanded="openFormat === 'png'"
							@click.stop.prevent="toggleFormat('png')">
							<span class="chart-export-accordion-heading">
								<span class="chart-export-format-badge">PNG</span>
								<span class="chart-export-accordion-title">{{ t('cocalculator', 'Image') }}</span>
							</span>
							<ChevronDownIcon v-if="openFormat === 'png'" :size="18" class="chart-export-chevron" />
							<ChevronRightIcon v-else :size="18" class="chart-export-chevron" />
						</button>
						<div v-if="openFormat === 'png'" class="chart-export-accordion-body">
							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="copyPng">
								<ContentCopyIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Copy to clipboard') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Paste as an image (Ctrl+V)') }}</small>
								</div>
							</button>

							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="downloadPng">
								<DownloadIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Save on this device') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Download PNG file') }}</small>
								</div>
							</button>

							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="savePngToCloud">
								<CloudUploadOutlineIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Save in Nextcloud') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Choose a folder in Nextcloud') }}</small>
								</div>
							</button>
						</div>
					</div>

					<!-- SVG Bereich (Ein-/Ausklappbar wie Screen 2) -->
					<div class="chart-export-accordion-item" :class="{ 'is-open': openFormat === 'svg' }">
						<button
							type="button"
							class="chart-export-accordion-toggle"
							:aria-expanded="openFormat === 'svg'"
							@click.stop.prevent="toggleFormat('svg')">
							<span class="chart-export-accordion-heading">
								<span class="chart-export-format-badge">SVG</span>
								<span class="chart-export-accordion-title">{{ t('cocalculator', 'Vector graphic') }}</span>
							</span>
							<ChevronDownIcon v-if="openFormat === 'svg'" :size="18" class="chart-export-chevron" />
							<ChevronRightIcon v-else :size="18" class="chart-export-chevron" />
						</button>
						<div v-if="openFormat === 'svg'" class="chart-export-accordion-body">
							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="downloadSvg">
								<DownloadIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Save on this device') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Download SVG vector graphic') }}</small>
								</div>
							</button>

							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="saveSvgToCloud">
								<CloudUploadOutlineIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Save in Nextcloud') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Choose a folder in Nextcloud') }}</small>
								</div>
							</button>
						</div>
					</div>

					<!-- CSV Bereich (Ein-/Ausklappbar wie Screen 2) -->
					<div class="chart-export-accordion-item" :class="{ 'is-open': openFormat === 'csv' }">
						<button
							type="button"
							class="chart-export-accordion-toggle"
							:aria-expanded="openFormat === 'csv'"
							@click.stop.prevent="toggleFormat('csv')">
							<span class="chart-export-accordion-heading">
								<span class="chart-export-format-badge">CSV</span>
								<span class="chart-export-accordion-title">{{ t('cocalculator', 'Table data') }}</span>
							</span>
							<ChevronDownIcon v-if="openFormat === 'csv'" :size="18" class="chart-export-chevron" />
							<ChevronRightIcon v-else :size="18" class="chart-export-chevron" />
						</button>
						<div v-if="openFormat === 'csv'" class="chart-export-accordion-body">
							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="copyTable">
								<ContentCopyIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Copy to clipboard') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Paste into Excel or another spreadsheet (Ctrl+V)') }}</small>
								</div>
							</button>

							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="downloadCsv">
								<DownloadIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Save on this device') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Download CSV file') }}</small>
								</div>
							</button>

							<button
								type="button"
								class="chart-export-action-btn"
								:disabled="busy"
								@click="saveCsvToCloud">
								<CloudUploadOutlineIcon :size="18" class="chart-export-action-icon" />
								<div class="chart-export-action-text">
									<span class="chart-export-action-title">{{ t('cocalculator', 'Save in Nextcloud') }}</span>
									<small class="chart-export-action-hint">{{ t('cocalculator', 'Choose a folder in Nextcloud') }}</small>
								</div>
							</button>
						</div>
					</div>
				</div>
				</div>
			</div>
		</component>
	</span>
</template>

