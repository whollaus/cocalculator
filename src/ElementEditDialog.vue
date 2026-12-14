<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, nextTick } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'

const props = defineProps({ existing: Boolean, readonly: Boolean, disableSave: Boolean })
const emit = defineEmits(['save', 'delete', 'close'])
const buttons = computed(() => {
	const actions = []
	if (props.existing && !props.readonly) actions.push({
		label: t('cocalculator', 'Delete'), variant: 'error', class: 'cocalculator-dialog-destructive', callback: () => 'delete',
	})
	actions.push({ label: props.readonly ? t('cocalculator', 'Close') : t('cocalculator', 'Cancel'), variant: 'tertiary' })
	if (!props.readonly) actions.push({
		label: props.existing ? t('cocalculator', 'Save') : t('cocalculator', 'Add'), variant: 'primary', disabled: props.disableSave, callback: () => 'save',
	})
	return actions
})
let deleting = false
async function closing(action) {
	deleting = action === 'delete'
	if (action === 'save' && !props.readonly && !props.disableSave) {
		// Commit before a reload can discard the submitted values.
		await nextTick()
		emit('save')
	}
}
function closed(open) {
	if (open) return
	// Deleting can remove the opener or open a reference confirmation.
	// Let Nextcloud finish releasing the dialog's focus trap first.
	if (deleting && props.existing && !props.readonly) emit('delete')
	else emit('close')
}
</script>

<template>
	<NcDialog :open="true" :buttons="buttons" :close-on-click-outside="true"
		@closing="closing" @update:open="closed">
		<slot />
	</NcDialog>
</template>
