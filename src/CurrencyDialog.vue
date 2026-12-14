<script setup>
import SettingsFormField from './SettingsFormField.vue'
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { computed, ref, watch } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { numericInputValue } from './engine.js'
import { validCurrencyRate } from './services/currency-rates.js'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({ conversion: { type: Object, required: true }, readonly: Boolean, numberFormat: { type: String, default: 'de-AT' }, reload: { type: Function, required: true }, returnFocus: { type: Function, required: true } })
const emit = defineEmits(['close', 'save'])
const stored = ref(props.conversion.rate ? { ...props.conversion.rate } : null)
const formatRate = rate => props.numberFormat === 'en-US' ? rate : rate.replace('.', ',')
const input = ref(stored.value ? formatRate(stored.value.rate) : '')
const busy = ref(false), problem = ref('')
const parsed = computed(() => {
	try { const value = numericInputValue(input.value, { numberFormat: props.numberFormat }); return value.n.gt(0) && value.n.lte('1e30') ? value.n.toString() : null } catch { return null }
})
const modified = computed(() => parsed.value !== stored.value?.rate)
watch(() => props.conversion.rate, rate => { if (rate && !busy.value && (!input.value || !modified.value)) { stored.value = { ...rate }; input.value = formatRate(rate.rate) } })
const rateDate = computed(() => stored.value ? new Date(`${stored.value.date}T00:00:00Z`).toLocaleDateString(getCanonicalLocale(), { timeZone: 'UTC' }) : '—')
const fetchedAt = computed(() => stored.value ? new Date(stored.value.fetchedAt).toLocaleString(getCanonicalLocale()) : '—')
async function refresh() {
	if (props.readonly || busy.value) return
	busy.value = true; problem.value = ''
	try { stored.value = await props.reload(); input.value = formatRate(stored.value.rate) }
	catch (error) { problem.value = error.response?.data?.error || error.message || t('cocalculator', 'Could not load the exchange rate.') }
	finally { busy.value = false }
}
function save() {
	if (props.readonly || busy.value || !parsed.value) return
	const now = new Date().toISOString()
	const rate = modified.value || !stored.value ? { base: props.conversion.base, quote: props.conversion.quote, rate: parsed.value, date: now.slice(0, 10), fetchedAt: now, source: 'manual', providers: [], stale: false } : stored.value
	if (validCurrencyRate(rate, props.conversion.pair)) emit('save', rate)
}
useDialogEscape(() => emit('close'))
</script>

<template>
	<NcDialog class="cocalculator-note-modal" :open="true" :name="t('cocalculator', 'Exchange rate')" size="normal" dialog-classes="cocalculator-note-dialog" :close-on-click-outside="true" :set-return-focus="returnFocus" @update:open="open => { if (!open) emit('close') }">
		<div class="cocalculator-inline-form currency-rate-form cocalculator-settings-form" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save">
			<SettingsFormField :label="t('cocalculator', 'Rate in {currency}', { currency: conversion.quote }, { escape: false })"
				:description="t('cocalculator', 'Enter the amount in {quote} for 1 {base}. The rate is saved for this conversion.', { quote: conversion.quote, base: conversion.base }, { escape: false })" v-slot="{ id, label }">
				<NcTextField :id="id" :label="label" label-outside class="cocalculator-native-field" v-model="input" inputmode="decimal" :maxlength="100"
					:disabled="readonly || busy" :error="Boolean(input && !parsed)"
					:helper-text="input && !parsed ? t('cocalculator', 'Enter a positive exchange rate.') : ''" />
			</SettingsFormField>
			<dl class="currency-rate-details">
				<dt>{{ t('cocalculator', 'Source') }}</dt><dd>{{ modified && parsed ? t('cocalculator', 'Manual') : stored?.source === 'manual' ? t('cocalculator', 'Manual') : stored ? 'Frankfurter' : t('cocalculator', 'No rate yet') }}</dd>
				<dt>{{ t('cocalculator', 'Rate date') }}</dt><dd>{{ rateDate }}</dd>
				<dt>{{ stored?.source === 'manual' ? t('cocalculator', 'Set on') : t('cocalculator', 'Retrieved on') }}</dt><dd>{{ fetchedAt }}</dd>
			</dl>
			<p v-if="stored?.stale && !modified" class="currency-warning" role="status">{{ t('cocalculator', 'Using the exchange rate from {date}. The latest rate could not be retrieved.', { date: rateDate }) }}</p>
			<p v-if="problem" class="currency-warning" role="alert">{{ problem }}</p>
			<NcButton v-if="!readonly" :disabled="busy" @click="refresh">{{ busy ? t('cocalculator', 'Loading exchange rate…') : t('cocalculator', 'Refresh exchange rate') }}</NcButton>
		</div>
		<template #actions>
			<NcButton variant="tertiary" @click="emit('close')">{{ readonly ? t('cocalculator', 'Close') : t('cocalculator', 'Cancel') }}</NcButton>
			<NcButton v-if="!readonly" variant="primary" :disabled="busy || !parsed" @click="save">{{ t('cocalculator', 'Save') }}</NcButton>
		</template>
	</NcDialog>
</template>
