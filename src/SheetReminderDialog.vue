<script setup>
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import { showSuccess } from './services/notifications.js'
import { useDialogEscape } from './services/modal-escape.js'
import { clearFileReminder, getFileReminder, setFileReminder } from './services/api.js'
import {
	defaultCustomReminderDate,
	formatReminderDateTime,
	parseDateTimeLocalValue,
	toDateTimeLocalValue,
} from './services/reminders.js'

const props = defineProps({
	sheet: { type: Object, required: true },
	returnFocus: { type: Function, required: true },
})
const emit = defineEmits(['updated', 'close'])

const inputEl = ref(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const existingDueDate = ref('')
const dateTimeValue = ref('')
const minDateTimeValue = ref('')
const interacted = ref(false)
const liveAnnouncement = ref('')
let announceTimer = null

useDialogEscape(() => emit('close'))

const parsedDate = computed(() => parseDateTimeLocalValue(dateTimeValue.value))

const validationError = computed(() => {
	if (!parsedDate.value) return t('cocalculator', 'Enter a valid date and time.')
	if (parsedDate.value.getTime() <= Date.now()) return t('cocalculator', 'Choose a time in the future.')
	return ''
})

const showValidationError = computed(() => !loading.value && interacted.value && Boolean(validationError.value))

function scheduleAnnouncement(message) {
	clearTimeout(announceTimer)
	liveAnnouncement.value = ''
	if (!message) return
	announceTimer = window.setTimeout(() => {
		liveAnnouncement.value = t('cocalculator', 'Date and time: {message}', { message }, { escape: false })
	}, 250)
}

function onBlur() {
	interacted.value = true
	scheduleAnnouncement(validationError.value)
}

function onChange() {
	interacted.value = true
	scheduleAnnouncement(validationError.value)
}

function onInput() {
	if (interacted.value && !validationError.value) {
		scheduleAnnouncement('')
	}
}

onMounted(async () => {
	minDateTimeValue.value = toDateTimeLocalValue(new Date())
	try {
		const dueDate = await getFileReminder(props.sheet.fileId)
		if (dueDate) {
			existingDueDate.value = dueDate
			const current = new Date(dueDate)
			dateTimeValue.value = Number.isNaN(current.getTime())
				? toDateTimeLocalValue(defaultCustomReminderDate())
				: toDateTimeLocalValue(current)
		} else {
			dateTimeValue.value = toDateTimeLocalValue(defaultCustomReminderDate())
		}
	} catch {
		dateTimeValue.value = toDateTimeLocalValue(defaultCustomReminderDate())
	} finally {
		loading.value = false
	}
})

onBeforeUnmount(() => {
	clearTimeout(announceTimer)
})

async function submit() {
	if (loading.value || saving.value) return
	interacted.value = true
	if (validationError.value || !parsedDate.value) {
		scheduleAnnouncement('')
		inputEl.value?.focus()
		return
	}
	saving.value = true
	error.value = ''
	try {
		const iso = parsedDate.value.toISOString()
		await setFileReminder(props.sheet.fileId, iso)
		const formatted = formatReminderDateTime(parsedDate.value, getCanonicalLocale())
		showSuccess(t('cocalculator', 'Reminder for “{sheet}” set ({date}).', { sheet: props.sheet.title, date: formatted }))
		emit('updated', { fileId: String(props.sheet.fileId), dueDate: iso })
		emit('close')
	} catch (err) {
		error.value = err?.response?.data?.ocs?.meta?.message || t('cocalculator', 'Could not save the reminder.')
	} finally {
		saving.value = false
	}
}

async function removeReminder() {
	if (loading.value || saving.value) return
	saving.value = true
	error.value = ''
	try {
		await clearFileReminder(props.sheet.fileId)
		showSuccess(t('cocalculator', 'Reminder for “{sheet}” removed.', { sheet: props.sheet.title }))
		emit('updated', { fileId: String(props.sheet.fileId), dueDate: '' })
		emit('close')
	} catch (err) {
		error.value = err?.response?.data?.ocs?.meta?.message || t('cocalculator', 'Could not remove the reminder.')
	} finally {
		saving.value = false
	}
}
</script>

<template>
	<NcDialog
		class="cocalculator-reminder-modal"
		:open="true"
		:name="t('cocalculator', 'Reminder for {sheet}', { sheet: sheet.title }, { escape: false })"
		size="small"
		dialog-classes="cocalculator-reminder-dialog"
		:close-on-click-outside="true"
		:set-return-focus="returnFocus"
		@update:open="open => { if (!open) emit('close') }"
	>
		<form id="cocalculator-reminder-form" class="cocalculator-reminder-body" novalidate @submit.prevent="submit">
			<NcNoteCard v-if="error" type="error" :show-alert="true">
				<p>{{ error }}</p>
			</NcNoteCard>

			<p v-if="loading" class="cocalculator-tags-status" role="status">
				<NcLoadingIcon :size="18" />
				<span>{{ t('cocalculator', 'Loading current reminder…') }}</span>
			</p>

			<div v-else class="cocalculator-reminder-field">
				<label class="cocalculator-reminder-label" for="cocalculator-reminder-datetime">{{ t('cocalculator', 'Date and time') }}</label>
				<p id="cocalculator-reminder-hint" class="cocalculator-reminder-hint">
					<template v-if="existingDueDate">
						{{ t('cocalculator', 'Current reminder: {date}', { date: formatReminderDateTime(existingDueDate, getCanonicalLocale()) }) }}
					</template>
					<template v-else>
						{{ t('cocalculator', 'Choose a future time for a Nextcloud notification.') }}
					</template>
				</p>
				<input
					id="cocalculator-reminder-datetime"
					ref="inputEl"
					v-model="dateTimeValue"
					type="datetime-local"
					class="cocalculator-reminder-input"
					:class="{ 'is-invalid': showValidationError }"
					:min="minDateTimeValue"
					required
					:disabled="saving"
					:aria-invalid="showValidationError ? 'true' : 'false'"
					:aria-describedby="showValidationError ? 'cocalculator-reminder-error' : 'cocalculator-reminder-hint'"
					@blur="onBlur"
					@change="onChange"
					@input="onInput"
				>
				<p v-show="showValidationError" id="cocalculator-reminder-error" class="cocalculator-reminder-error">
					{{ t('cocalculator', 'Error: {message}', { message: validationError }) }}
				</p>
				<div class="visually-hidden" aria-live="polite">{{ liveAnnouncement }}</div>
			</div>
		</form>

		<template #actions>
			<NcButton
				v-if="existingDueDate"
				class="cocalculator-dialog-destructive"
				type="button"
				variant="error"
				:disabled="loading || saving"
				@click="removeReminder"
			>{{ t('cocalculator', 'Remove reminder') }}</NcButton>
			<NcButton type="button" variant="tertiary" :disabled="saving" @click="emit('close')">{{ t('cocalculator', 'Cancel') }}</NcButton>
			<NcButton type="submit" form="cocalculator-reminder-form" variant="primary" :disabled="loading || saving">{{ t('cocalculator', 'Create reminder') }}</NcButton>
		</template>
	</NcDialog>
</template>
