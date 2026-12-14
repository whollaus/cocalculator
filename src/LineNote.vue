<script setup>
import { translate as t } from '@nextcloud/l10n'
import NoteTrigger from './NoteTrigger.vue'
defineProps({ text: { type: String, required: true }, number: { type: Number, required: true }, readonly: { type: Boolean, default: false }, tooltipId: { type: String, required: true } })
defineEmits(['open'])
</script>

<template>
	<NoteTrigger class="row-note-trigger" :text="text" :label="readonly ? t('cocalculator', 'View note for row {row}', { row: number }, { escape: false, sanitize: false }) : t('cocalculator', 'Edit note for row {row}', { row: number }, { escape: false, sanitize: false })" :tooltip-id="tooltipId" @open="$emit('open', $event)" />
</template>
