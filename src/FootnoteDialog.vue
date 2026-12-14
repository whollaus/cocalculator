<script setup>
import SettingsFormField from './SettingsFormField.vue'
import { translate as t } from '@nextcloud/l10n'
import { ref, computed, nextTick, onMounted } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({
	id: { type: String, default: '1' },
	content: { type: String, default: '' },
	returnFocus: { type: Function, required: true },
})
const emit = defineEmits(['save', 'close'])

const footnoteContent = ref(props.content || '')
const contentInput = ref(null)

const cleanId = computed(() => (props.id || '1').trim().replace(/[^a-zA-Z0-9_-]/g, '') || '1')

function save() {
	let targetId = cleanId.value
	let targetContent = footnoteContent.value.trim()
	const match = targetContent.match(/^\[?\^?([a-zA-Z0-9_-]+)\]?:\s*(.*)$/)
	if (match) {
		targetId = match[1]
		targetContent = match[2]
	}
	emit('save', {
		id: targetId,
		content: targetContent,
	})
}

onMounted(() => {
	nextTick(() => {
		const el = contentInput.value?.$el?.querySelector?.('input')
		el?.focus?.()
	})
})
useDialogEscape(() => emit('close'))
</script>

<template>
	<NcDialog
		class="cocalculator-note-modal cocalculator-footnote-modal"
		:open="true"
		:name="t('cocalculator', 'Add footnote [^{id}]', { id: cleanId }, { escape: false })"
		size="small"
		dialog-classes="cocalculator-note-dialog"
		:close-on-click-outside="true"
		:set-return-focus="returnFocus"
		@update:open="open => { if (!open) emit('close') }">
		<div class="cocalculator-inline-form cocalculator-footnote-form cocalculator-settings-form">
			<SettingsFormField :label="t('cocalculator', 'Footnote content')"
				:description="t('cocalculator', 'Enter an explanation, note or source…')" v-slot="{ id, label }">
				<NcTextField :id="id" :label="label" label-outside class="cocalculator-native-field" ref="contentInput" v-model="footnoteContent"
					maxlength="1000" @keydown.enter.prevent="save" />
			</SettingsFormField>
		</div>
		<template #actions>
			<NcButton variant="tertiary" @click="emit('close')">{{ t('cocalculator', 'Cancel') }}</NcButton>
			<NcButton variant="primary" @click="save">{{ t('cocalculator', 'Add') }}</NcButton>
		</template>
	</NcDialog>
</template>
