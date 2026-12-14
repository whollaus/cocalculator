<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { MIN_PASSWORD_LENGTH } from './services/encryption.js'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({ mode: { type: String, required: true }, busy: Boolean, error: { type: String, default: '' } })
const emit = defineEmits(['submit', 'close'])
const password = ref(''), confirmation = ref(''), validation = ref('')
const passwordField = ref(null), formElement = ref(null)
watch([passwordField, () => props.busy], async ([field, busy]) => { if (field && !busy) { await nextTick(); field.focus({ preventScroll: true }) } }, { flush: 'post' })
const creating = computed(() => ['encrypt', 'password'].includes(props.mode))
const name = computed(() => ({ unlock: t('cocalculator', 'Open encrypted sheet'), encrypt: t('cocalculator', 'Encrypt sheet'), password: t('cocalculator', 'Change password'), decrypt: t('cocalculator', 'Remove encryption') })[props.mode])
const action = computed(() => ({ unlock: t('cocalculator', 'Open'), encrypt: t('cocalculator', 'Encrypt'), password: t('cocalculator', 'Change password'), decrypt: t('cocalculator', 'Remove encryption') })[props.mode])
function cancel() {
	// NcModal must release its focus trap before the editor restores the trigger.
	formElement.value?.closest('[role="dialog"]')?.querySelector('.modal-container__close')?.click()
}
useDialogEscape(cancel, { canClose: () => !props.busy })
// NcModal activates its trap after the opening transition. The password field
// is already focused and usable, so keep Tab inside the form during that interval.
function wrapOpeningTab(event) {
	const dialog = event.target.closest('[role="dialog"]')
	if (!dialog?.classList.contains('fade-enter-active') || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
	const stops = [...dialog.querySelectorAll('button:enabled, input:enabled')].filter(control =>
		control.tabIndex >= 0 && control.getClientRects().length && getComputedStyle(control).visibility === 'visible')
	const first = stops[0], last = stops.at(-1)
	const boundary = event.shiftKey ? first : last
	if (event.target !== boundary) return
	event.preventDefault()
	const destination = event.shiftKey ? last : first
	destination.focus({ preventScroll: true })
}
function submit() {
	if (props.busy) return
	validation.value = ''
	if (creating.value && [...password.value].length < MIN_PASSWORD_LENGTH) { validation.value = t('cocalculator', 'Use at least {length} characters.', { length: MIN_PASSWORD_LENGTH }); return }
	if (creating.value && password.value !== confirmation.value) { validation.value = t('cocalculator', 'The passwords do not match.'); return }
	if (!password.value) { validation.value = t('cocalculator', 'Enter your password.'); return }
	const value = password.value
	password.value = ''; confirmation.value = ''
	emit('submit', value)
}
</script>

<template>
	<NcDialog :open="true" :name="name" size="small" dialog-classes="cocalculator-encryption-dialog" :is-form="true" :close-on-click-outside="!busy" :no-close="busy" @keydown.tab.capture="wrapOpeningTab" @submit="submit" @update:open="open => { if (!open && !busy) emit('close') }">
		<div ref="formElement" class="encryption-form">
			<template v-if="creating">
				<p>{{ t('cocalculator', 'Your password encrypts the contents of this sheet. The sheet name stays visible. Leaving the sheet locks it again.') }}</p>
				<NcNoteCard type="warning" :text="t('cocalculator', 'You need the password to recover the contents.')" />
			</template>
			<p v-else-if="mode === 'decrypt'">{{ t('cocalculator', 'Afterwards, the sheet can be opened without a password, including in Nextcloud Files. Enter the current password to confirm.') }}</p>
			<p v-else>{{ t('cocalculator', 'Enter the password to open this sheet.') }}</p>
			<NcTextField ref="passwordField" v-model="password" :disabled="busy" type="password" :label="creating ? t('cocalculator', 'New password') : t('cocalculator', 'Password')" :helper-text="creating ? t('cocalculator', 'At least {min} characters; 12–16 characters with letters, numbers and symbols (e.g. *4S!) recommended.', { min: MIN_PASSWORD_LENGTH }) : ''" :autocomplete="creating ? 'new-password' : 'current-password'" :spellcheck="false" autocapitalize="off" required />
			<NcTextField v-if="creating" v-model="confirmation" :disabled="busy" type="password" :label="t('cocalculator', 'Repeat password')" autocomplete="new-password" :spellcheck="false" autocapitalize="off" required />
			<NcNoteCard v-if="validation || error" type="error" :text="validation || error" />
		</div>
		<template #actions>
			<NcButton type="button" variant="tertiary" :disabled="busy" @click="cancel">{{ t('cocalculator', 'Cancel') }}</NcButton>
			<NcButton type="submit" variant="primary" :disabled="busy">{{ busy ? t('cocalculator', 'Please wait…') : action }}</NcButton>
		</template>
	</NcDialog>
</template>
