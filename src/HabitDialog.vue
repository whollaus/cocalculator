<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref, watch } from 'vue'
import ElementEditDialog from './ElementEditDialog.vue'
import NcFormBoxSwitch from '@nextcloud/vue/components/NcFormBoxSwitch'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import CalendarRange from 'vue-material-design-icons/CalendarRange.vue'
import FormatListCheckbox from 'vue-material-design-icons/FormatListCheckbox.vue'
import CheckboxMarkedOutline from 'vue-material-design-icons/CheckboxMarkedOutline.vue'
import Numeric from 'vue-material-design-icons/Numeric.vue'
import Target from 'vue-material-design-icons/Target.vue'
import { navigateChoiceCards, navigateChoiceTitle } from './services/choice-navigation.js'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({
	spec: { type: Object, required: true },
	existing: { type: Boolean, default: true },
	returnFocus: { type: Function, default: null },
})
const emit = defineEmits(['save', 'close', 'delete'])

const periodOptions = [
	{ value: 'days_7', label: t('cocalculator', 'Every 7 days') },
	{ value: 'days_14', label: t('cocalculator', 'Every 14 days (2 weeks)') },
	{ value: 'days_30', label: t('cocalculator', 'Every 30 days') },
	{ value: 'days_custom', label: t('cocalculator', 'Custom number of days') },
	{ value: 'week', label: t('cocalculator', 'Per calendar week (Mon–Sun)') },
	{ value: 'month', label: t('cocalculator', 'Per calendar month') },
	{ value: 'total', label: t('cocalculator', 'Overall target (entire period)') },
]

function getInitialPeriodType() {
	const opt = props.spec.options || {}
	if (opt.targetPeriod === 'week') return 'week'
	if (opt.targetPeriod === 'month') return 'month'
	if (opt.targetPeriod === 'total') return 'total'
	if (opt.targetPeriod === 'days') {
		const d = Number(opt.targetDays) || 7
		if (d === 7) return 'days_7'
		if (d === 14) return 'days_14'
		if (d === 30) return 'days_30'
		return 'days_custom'
	}
	return 'days_7'
}

const form = ref(null)
const title = ref(props.spec.title || 'Tracker')
const mode = ref(props.spec.options?.mode || (Array.isArray(props.spec.entries) ? 'count' : 'week'))
const valueType = ref(props.spec.options?.valueType || 'check')
const targetEnabled = ref(Number(props.spec.options?.target) > 0)
const target = ref(String(props.spec.options?.target ?? 1))
const selectedPeriodType = ref(getInitialPeriodType())
const customDays = ref(String(props.spec.options?.targetDays || 7))
const countBoxes = ref(Array.isArray(props.spec.entries) ? props.spec.entries.length || 5 : 5)

const checkPresets = [
	{ label: t('cocalculator', 'None (no unit)'), value: '__none__' },
	{ label: t('cocalculator', 'Days'), value: 'Tage' },
	{ label: t('cocalculator', 'Workouts'), value: 'Workouts' },
	{ label: t('cocalculator', 'Units'), value: 'Einheiten' },
	{ label: t('cocalculator', 'Tasks'), value: 'Aufgaben' },
	{ label: t('cocalculator', 'Glasses'), value: 'Gläser' },
	{ label: t('cocalculator', 'Pages'), value: 'Seiten' },
	{ label: t('cocalculator', 'Times'), value: 'Mal' },
	{ label: t('cocalculator', 'Custom'), value: '__custom__' },
]

const UNIT_EXPANSION_MAP = {
	'std.': 'Stunden',
	'std': 'Stunden',
	'stunde': 'Stunden',
	'stunden': 'Stunden',
	'h': 'Stunden',
	'min.': 'Minuten',
	'min': 'Minuten',
	'minute': 'Minuten',
	'minuten': 'Minuten',
	'km': 'Kilometer',
	'kilometer': 'Kilometer',
	'm': 'Meter',
	'meter': 'Meter',
	'l': 'Liter',
	'liter': 'Liter',
	'ml': 'Milliliter',
	'milliliter': 'Milliliter',
	'kg': 'Kilogramm',
	'kilogramm': 'Kilogramm',
	'g': 'Gramm',
	'gramm': 'Gramm',
	'kcal': 'Kalorien',
	'kalorien': 'Kalorien',
	'€': 'Euro',
	'euro': 'Euro',
}

const numberPresets = [
	{ label: t('cocalculator', 'None (no unit)'), value: '__none__' },
	{ label: t('cocalculator', 'Minutes'), value: 'Minuten' },
	{ label: t('cocalculator', 'Hours'), value: 'Stunden' },
	{ label: t('cocalculator', 'Kilometers'), value: 'Kilometer' },
	{ label: t('cocalculator', 'Meters'), value: 'Meter' },
	{ label: t('cocalculator', 'Liters'), value: 'Liter' },
	{ label: t('cocalculator', 'Milliliters'), value: 'Milliliter' },
	{ label: t('cocalculator', 'Kilograms'), value: 'Kilogramm' },
	{ label: t('cocalculator', 'Grams'), value: 'Gramm' },
	{ label: t('cocalculator', 'Steps'), value: 'Schritte' },
	{ label: t('cocalculator', 'Pages'), value: 'Seiten' },
	{ label: t('cocalculator', 'Calories'), value: 'Kalorien' },
	{ label: t('cocalculator', 'Euros'), value: 'Euro' },
	{ label: t('cocalculator', 'Custom'), value: '__custom__' },
]

const initialUnit = (props.spec.options?.unit || '').trim()

function getInitialUnitPreset() {
	if (props.spec.options?.unitSingular) return '__custom__'
	if (initialUnit === 'none') return '__none__'
	const isNum = (props.spec.options?.valueType || valueType.value) === 'number'
	if (!initialUnit) {
		return isNum ? '__none__' : 'Tage'
	}
	const normalized = UNIT_EXPANSION_MAP[initialUnit.toLowerCase()] || initialUnit
	const presets = isNum ? numberPresets : checkPresets
	const match = presets.find(p => p.value && p.value.toLowerCase() === normalized.toLowerCase())
	if (match) return match.value
	return '__custom__'
}

const unitOptions = computed(() => valueType.value === 'number' ? numberPresets : checkPresets)
const selectedUnitPreset = ref(getInitialUnitPreset())
const customSingular = ref(selectedUnitPreset.value === '__custom__' ? props.spec.options?.unitSingular || initialUnit : '')
const customPlural = ref(selectedUnitPreset.value === '__custom__' && initialUnit !== props.spec.options?.unitSingular ? initialUnit : '')

watch(valueType, (newType) => {
	if (selectedUnitPreset.value !== '__custom__') {
		selectedUnitPreset.value = newType === 'number' ? '__none__' : 'Tage'
	}
	if (newType === 'check' && maxTargetAllowed.value != null && target.value) {
		const enteredTarget = Number(target.value)
		if (!isNaN(enteredTarget) && enteredTarget > maxTargetAllowed.value) {
			target.value = String(maxTargetAllowed.value)
		}
	}
})

const effectiveUnit = computed(() => {
	if (selectedUnitPreset.value === '__none__') {
		return ''
	}
	if (selectedUnitPreset.value === '__custom__') {
		return customPlural.value.trim() || customSingular.value.trim()
	}
	return selectedUnitPreset.value
})

const unitLabel = computed(() => {
	const preset = (valueType.value === 'number' ? numberPresets : checkPresets).find(option => option.value === selectedUnitPreset.value)
	return effectiveUnit.value && selectedUnitPreset.value !== '__custom__' ? preset?.label || effectiveUnit.value : effectiveUnit.value
})

const maxTargetAllowed = computed(() => {
	if (valueType.value !== 'check') return null
	if (mode.value === 'count') {
		const total = Number(countBoxes.value)
		return (total && !isNaN(total) && total > 0) ? Math.min(500, Math.round(total)) : 5
	}
	if (selectedPeriodType.value === 'days_7') return 7
	if (selectedPeriodType.value === 'days_14') return 14
	if (selectedPeriodType.value === 'days_30') return 30
	if (selectedPeriodType.value === 'days_custom') {
		const d = Number(customDays.value)
		return (d && !isNaN(d) && d > 0) ? Math.min(365, Math.round(d)) : 7
	}
	if (selectedPeriodType.value === 'week') return 7
	if (selectedPeriodType.value === 'month') return 31
	return null
})

const targetError = computed(() => {
	if (!targetEnabled.value) return ''
	if (!Number.isFinite(Number(target.value)) || Number(target.value) <= 0) {
		return t('cocalculator', 'The target must be a positive number.')
	}
	if (mode.value === 'week' && selectedPeriodType.value === 'days_custom') {
		const d = Number(customDays.value)
		if (!customDays.value || isNaN(d) || d < 1 || d > 365) {
			return t('cocalculator', 'Enter between 1 and 365 days.')
		}
	}
	if (valueType.value === 'check' && target.value && maxTargetAllowed.value != null) {
		const enteredTarget = Number(target.value)
		if (enteredTarget > maxTargetAllowed.value) {
			if (mode.value === 'count') {
				return t('cocalculator', 'The target cannot exceed the number of boxes ({max}).', { max: maxTargetAllowed.value })
			}
			const periodLabel = selectedPeriodType.value === 'week'
				? t('cocalculator', 'a calendar week (7 days)')
				: selectedPeriodType.value === 'month'
					? t('cocalculator', 'a calendar month (up to 31 days)')
					: t('cocalculator', 'the selected period ({days} days)', { days: maxTargetAllowed.value })
			return t('cocalculator', 'The maximum target for {period} is {max} because each day allows one check.', { period: periodLabel, max: maxTargetAllowed.value })
		}
	}
	return ''
})

const generalError = computed(() => {
	if (selectedUnitPreset.value === '__custom__' && !customSingular.value.trim()) return t('cocalculator', 'Enter the singular form of the unit.')
	if (!title.value.trim()) return t('cocalculator', 'Enter a label.')
	if (mode.value === 'count' && (!countBoxes.value || countBoxes.value < 1 || countBoxes.value > 500)) {
		return t('cocalculator', 'Enter between 1 and 500 boxes.')
	}
	return ''
})

const error = computed(() => generalError.value || targetError.value)

const targetInputHelperText = computed(() => {
	if (mode.value !== 'week') {
		const max = countBoxes.value || 5
		return valueType.value === 'check'
			? t('cocalculator', 'e.g. {example} (up to {max} boxes)', { example: Math.min(4, max), max })
			: t('cocalculator', 'e.g. 10')
	}
	const isNum = valueType.value === 'number'
	const unitStr = unitLabel.value
	if (isNum) {
		return unitStr ? t('cocalculator', 'e.g. 150 {unit}', { unit: unitStr }) : t('cocalculator', 'e.g. 150 (minutes, kilometers, etc.)')
	}
	const max = maxTargetAllowed.value
	if (max != null) {
		const example = Math.min(4, Math.max(1, max - 2))
		const u = example === 1 && selectedUnitPreset.value === '__custom__' ? customSingular.value.trim() : unitStr || t('cocalculator', 'Days')
		return t('cocalculator', 'e.g. {example} {unit} (up to {max} per period)', { example, unit: u, max })
	}
	return unitStr ? t('cocalculator', 'e.g. 4 {unit}', { unit: unitStr }) : t('cocalculator', 'e.g. 4')
})

const targetSummaryDesc = computed(() => {
	const val = Number(target.value)
	const isNum = valueType.value === 'number'
	const unitStr = selectedUnitPreset.value === '__custom__' && val === 1 ? customSingular.value.trim() : unitLabel.value
	const amountStr = unitStr ? `${val} ${unitStr}` : `${val}`

	if (mode.value === 'count') {
		const total = countBoxes.value || 5
		return t('cocalculator', 'Complete at least {count} of {total} boxes.', { count: val, total })
	}

	if (selectedPeriodType.value === 'days_7') {
		return isNum
			? t('cocalculator', 'Reach at least {amount} in each 7-day period to keep your streak.', { amount: amountStr })
			: t('cocalculator', 'Check off at least {amount} in each 7-day period to keep your streak.', { amount: amountStr })
	}
	if (selectedPeriodType.value === 'days_14') {
		return isNum
			? t('cocalculator', 'Reach at least {amount} every 14 days (2 weeks).', { amount: amountStr })
			: t('cocalculator', 'Check off at least {amount} every 14 days (2 weeks).', { amount: amountStr })
	}
	if (selectedPeriodType.value === 'days_30') {
		return isNum
			? t('cocalculator', 'Reach at least {amount} every 30 days.', { amount: amountStr })
			: t('cocalculator', 'Check off at least {amount} every 30 days.', { amount: amountStr })
	}
	if (selectedPeriodType.value === 'days_custom') {
		const d = Number(customDays.value) || 7
		return isNum
			? t('cocalculator', 'Reach at least {amount} every {days} days.', { amount: amountStr, days: d })
			: t('cocalculator', 'Check off at least {amount} every {days} days.', { amount: amountStr, days: d })
	}
	if (selectedPeriodType.value === 'week') {
		return isNum
			? t('cocalculator', 'Reach at least {amount} in each full calendar week (Mon–Sun).', { amount: amountStr })
			: t('cocalculator', 'Check off at least {amount} in each full calendar week (Mon–Sun).', { amount: amountStr })
	}
	if (selectedPeriodType.value === 'month') {
		return isNum
			? t('cocalculator', 'Reach at least {amount} per calendar month.', { amount: amountStr })
			: t('cocalculator', 'Check off at least {amount} per calendar month.', { amount: amountStr })
	}
	if (selectedPeriodType.value === 'total') {
		return isNum
			? t('cocalculator', 'Reach at least {amount} over the entire period.', { amount: amountStr })
			: t('cocalculator', 'Check off at least {amount} over the entire period.', { amount: amountStr })
	}
	return t('cocalculator', 'Target: {amount}', { amount: amountStr })
})

function save() {
	if (error.value) return
	const options = {
		mode: mode.value,
		valueType: valueType.value,
	}
	if (targetEnabled.value) {
		options.target = Number(target.value)
		if (mode.value === 'week') {
			if (selectedPeriodType.value === 'days_7') {
				options.targetPeriod = 'days'
				options.targetDays = 7
			} else if (selectedPeriodType.value === 'days_14') {
				options.targetPeriod = 'days'
				options.targetDays = 14
			} else if (selectedPeriodType.value === 'days_30') {
				options.targetPeriod = 'days'
				options.targetDays = 30
			} else if (selectedPeriodType.value === 'days_custom') {
				options.targetPeriod = 'days'
				options.targetDays = Math.max(1, Math.min(365, Math.round(Number(customDays.value)) || 7))
			} else if (selectedPeriodType.value === 'week') {
				options.targetPeriod = 'week'
			} else if (selectedPeriodType.value === 'month') {
				options.targetPeriod = 'month'
			} else if (selectedPeriodType.value === 'total') {
				options.targetPeriod = 'total'
			}
		} else {
			options.targetPeriod = 'total'
		}
	}
	if (selectedUnitPreset.value === '__none__' || !effectiveUnit.value) {
		options.unit = 'none'
	} else {
		options.unit = effectiveUnit.value
		if (selectedUnitPreset.value === '__custom__') options.unitSingular = customSingular.value.trim()
	}

	let entries = props.spec.entries
	if (mode.value === 'count') {
		const targetCount = Math.max(1, Math.min(500, Number(countBoxes.value) || 5))
		if (Array.isArray(entries)) {
			entries = entries.slice(0, targetCount)
			while (entries.length < targetCount) entries.push(0)
		} else {
			entries = Array(targetCount).fill(0)
		}
	} else {
		// Week/date mode
		if (Array.isArray(entries)) {
			entries = {}
		}
	}

	emit('save', {
		title: title.value.trim(),
		entries,
		options,
	})
}
useDialogEscape(() => emit('close'))
</script>

<template>
	<ElementEditDialog
		class="cocalculator-note-modal cocalculator-habit-modal"
		:existing="existing" :disable-save="Boolean(error)"
		:name="existing ? t('cocalculator', 'Edit tracker') : t('cocalculator', 'Add tracker')"
		size="normal"
		dialog-classes="cocalculator-note-dialog cocalculator-habit-dialog"
		:set-return-focus="returnFocus"
		@save="save" @delete="emit('delete')" @close="emit('close')">
		<div ref="form" class="cocalculator-inline-form cocalculator-habit-form" data-grid-area="habit-form" @keydown.capture="navigateChoiceTitle($event, form, '.habit-dialog-title input', '.habit-option-card', '[role=radiogroup]')" @keydown.ctrl.enter.prevent="save" @keydown.meta.enter.prevent="save">
			<NcFormGroup class="cocalculator-form-group">
				<template #label>
					<label for="habit-title" class="cocalculator-form-label">{{ t('cocalculator', 'Label') }}</label>
				</template>
				<NcTextField
					id="habit-title"
					label-outside
					v-model="title"
					class="cocalculator-native-field habit-dialog-title"
					:label="t('cocalculator', 'Label')"
					:maxlength="180"
					required />
			</NcFormGroup>

			<!-- Art des Trackers -->
			<div class="habit-option-group" role="radiogroup" aria-labelledby="habit-mode-label" @keydown="navigateChoiceCards($event, '.habit-option-card', '[role=radiogroup]')">
				<div data-grid-probe="habit-mode-label" id="habit-mode-label" class="habit-group-title">{{ t('cocalculator', 'Tracker type') }}</div>
				<div class="habit-option-cards">
					<div
						class="habit-option-card"
						:class="{ 'is-selected': mode === 'week' }"
						role="radio"
						:aria-checked="mode === 'week'"
						:tabindex="mode === 'week' ? 0 : -1"
						@click="mode = 'week'"
						@keydown.space.prevent="mode = 'week'"
						@keydown.enter.prevent="mode = 'week'">
						<div class="habit-card-radio-circle" :class="{ 'is-active': mode === 'week' }">
							<span class="habit-card-radio-dot" />
						</div>
						<div class="habit-card-content">
							<div class="habit-card-heading">
								<CalendarRange :size="18" class="habit-card-icon" />
								<span class="habit-card-title">{{ t('cocalculator', 'Calendar timeline') }}</span>
							</div>
							<div class="habit-card-desc">{{ t('cocalculator', 'Track daily activity by date and weekday in a monthly calendar.') }}</div>
						</div>
					</div>

					<div
						class="habit-option-card"
						:class="{ 'is-selected': mode === 'count' }"
						role="radio"
						:aria-checked="mode === 'count'"
						:tabindex="mode === 'count' ? 0 : -1"
						@click="mode = 'count'"
						@keydown.space.prevent="mode = 'count'"
						@keydown.enter.prevent="mode = 'count'">
						<div class="habit-card-radio-circle" :class="{ 'is-active': mode === 'count' }">
							<span class="habit-card-radio-dot" />
						</div>
						<div class="habit-card-content">
							<div class="habit-card-heading">
								<FormatListCheckbox :size="18" class="habit-card-icon" />
								<span class="habit-card-title">{{ t('cocalculator', 'Fixed number of boxes') }}</span>
							</div>
							<div class="habit-card-desc">{{ t('cocalculator', 'An undated list for tasks, milestones or simple counters.') }}</div>
						</div>
					</div>
				</div>
			</div>

			<template v-if="mode === 'count'">
				<NcFormGroup class="cocalculator-form-group"
					:description="t('cocalculator', 'How many boxes should be created? (1–500)')">
					<template #label>
						<label for="habit-box-count" class="cocalculator-form-label">{{ t('cocalculator', 'Number of boxes') }}</label>
					</template>
					<NcTextField
						id="habit-box-count"
						label-outside
						class="cocalculator-native-field"
						v-model="countBoxes"
						:label="t('cocalculator', 'Number of boxes')"
						type="number"
						min="1"
						max="500" />
				</NcFormGroup>
			</template>

			<!-- Art der Erfassung -->
			<div class="habit-option-group" role="radiogroup" aria-labelledby="habit-value-type-label" @keydown="navigateChoiceCards($event, '.habit-option-card', '[role=radiogroup]')">
				<div id="habit-value-type-label" class="habit-group-title">{{ t('cocalculator', 'Entry type') }}</div>
				<div class="habit-option-cards">
					<div
						class="habit-option-card"
						:class="{ 'is-selected': valueType === 'check' }"
						role="radio"
						:aria-checked="valueType === 'check'"
						:tabindex="valueType === 'check' ? 0 : -1"
						@click="valueType = 'check'"
						@keydown.space.prevent="valueType = 'check'"
						@keydown.enter.prevent="valueType = 'check'">
						<div class="habit-card-radio-circle" :class="{ 'is-active': valueType === 'check' }">
							<span class="habit-card-radio-dot" />
						</div>
						<div class="habit-card-content">
							<div class="habit-card-heading">
								<CheckboxMarkedOutline :size="18" class="habit-card-icon" />
								<span class="habit-card-title">{{ t('cocalculator', 'Checkbox') }}</span>
							</div>
							<div class="habit-card-desc">{{ t('cocalculator', 'Check or uncheck an entry with one click.') }}</div>
						</div>
					</div>

					<div
						class="habit-option-card"
						:class="{ 'is-selected': valueType === 'number' }"
						role="radio"
						:aria-checked="valueType === 'number'"
						:tabindex="valueType === 'number' ? 0 : -1"
						@click="valueType = 'number'"
						@keydown.space.prevent="valueType = 'number'"
						@keydown.enter.prevent="valueType = 'number'">
						<div class="habit-card-radio-circle" :class="{ 'is-active': valueType === 'number' }">
							<span class="habit-card-radio-dot" />
						</div>
						<div class="habit-card-content">
							<div class="habit-card-heading">
								<Numeric :size="18" class="habit-card-icon" />
								<span class="habit-card-title">{{ t('cocalculator', 'Record a number') }}</span>
							</div>
							<div class="habit-card-desc">{{ t('cocalculator', 'Record a measurement, such as 30 minutes, 2.5 liters or 10 km.') }}</div>
						</div>
					</div>
				</div>
			</div>

			<NcFormBoxSwitch v-model="targetEnabled" :label="t('cocalculator', 'Set a target')" />
			<div v-if="targetEnabled" class="habit-target-section">
				<div :class="{ 'habit-target-grid': mode === 'week' }">
					<NcFormGroup class="cocalculator-form-group"
						:description="targetInputHelperText">
						<template #label>
							<label for="habit-target-value" class="cocalculator-form-label">{{ t('cocalculator', 'Target amount') }}</label>
						</template>
						<NcTextField
							id="habit-target-value"
							label-outside
							class="cocalculator-native-field"
							v-model="target"
							:label="t('cocalculator', 'Target amount')"
							type="number"
							required
							min="1"
							:max="maxTargetAllowed || undefined" />
					</NcFormGroup>

					<NcFormGroup v-if="mode === 'week'" class="cocalculator-form-group">
						<template #label>
							<label class="cocalculator-form-label" for="habit-target-period-select">{{ t('cocalculator', 'Target period') }}</label>
						</template>
						<NcSelect
							input-id="habit-target-period-select"
							class="cocalculator-native-select"
							label-outside
							:input-label="t('cocalculator', 'Target period')"
							:model-value="periodOptions.find(option => option.value === selectedPeriodType)"
							:options="periodOptions"
							:clearable="false"
							:searchable="false"
							@update:model-value="selectedPeriodType = $event.value" />
					</NcFormGroup>
				</div>

				<div v-if="mode === 'week' && selectedPeriodType === 'days_custom'" class="habit-custom-days-wrap">
					<NcFormGroup class="cocalculator-form-group"
						:description="t('cocalculator', 'e.g. 10 for “every 10 days”')">
						<template #label>
							<label for="habit-custom-days" class="cocalculator-form-label">{{ t('cocalculator', 'Number of days for the target') }}</label>
						</template>
						<NcTextField
							id="habit-custom-days"
							label-outside
							class="cocalculator-native-field"
							v-model="customDays"
							:label="t('cocalculator', 'Number of days for the target')"
							type="number"
							min="1"
							max="365" />
					</NcFormGroup>
				</div>

				<p v-if="targetError" class="bar-error habit-target-error" role="alert">
					{{ targetError }}
				</p>
				<p v-else class="habit-target-summary">
					<Target :size="20" aria-hidden="true" />
					{{ targetSummaryDesc }}
				</p>
			</div>

			<!-- Einheit -->
			<div class="habit-unit-wrapper">
				<div :class="['habit-unit-container', { 'is-custom': selectedUnitPreset === '__custom__' }]">
					<NcFormGroup class="cocalculator-form-group habit-unit-select-field">
						<template #label>
							<label class="cocalculator-form-label" for="habit-unit-select">{{ t('cocalculator', 'Unit (optional)') }}</label>
						</template>
						<NcSelect
							input-id="habit-unit-select"
							class="cocalculator-native-select"
							label-outside
							:input-label="t('cocalculator', 'Unit (optional)')"
							:model-value="unitOptions.find(option => option.value === selectedUnitPreset)"
							:options="unitOptions"
							:clearable="false"
							:searchable="false"
							@update:model-value="selectedUnitPreset = $event.value" />
					</NcFormGroup>

					<template v-if="selectedUnitPreset === '__custom__'">
						<NcFormGroup class="cocalculator-form-group">
							<template #label>
								<label for="habit-unit-singular" class="cocalculator-form-label">{{ t('cocalculator', 'Singular') }}</label>
							</template>
							<NcTextField id="habit-unit-singular" v-model="customSingular" label-outside
								class="cocalculator-native-field" :label="t('cocalculator', 'Singular')"
								:maxlength="30" :placeholder="t('cocalculator', 'e.g. lap')" />
						</NcFormGroup>
						<NcFormGroup class="cocalculator-form-group">
							<template #label>
								<label for="habit-unit-plural" class="cocalculator-form-label">{{ t('cocalculator', 'Plural (optional)') }}</label>
							</template>
							<NcTextField id="habit-unit-plural" v-model="customPlural" label-outside
								class="cocalculator-native-field" :label="t('cocalculator', 'Plural (optional)')"
								:maxlength="30" :placeholder="customSingular.trim() || t('cocalculator', 'e.g. laps')" />
						</NcFormGroup>
					</template>
				</div>
			</div>


			<p v-if="generalError" class="bar-error" role="alert">
				{{ generalError }}
			</p>
		</div>
	</ElementEditDialog>
</template>
