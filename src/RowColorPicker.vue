<script setup>
import { translate as t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import { MENU_COLORS } from './services/palette-labels.js'

defineProps({ color: { type: String, default: null } })
defineEmits(['select'])
</script>

<template>
	<div class="line-color-picker" role="group" :aria-label="t('cocalculator', 'Row color')">
		<div class="line-color-options">
			<NcButton v-for="option in MENU_COLORS" :key="option.id" role="menuitem" variant="tertiary" :aria-label="t('cocalculator', 'Row color: {color}', { color: option.label }, { escape: false, sanitize: false })" :title="option.label" :aria-pressed="color === option.id" @click="$emit('select', option.id)">
				<span class="line-color-swatch" :class="`row-color-${option.id}`"><CheckIcon v-if="color === option.id" :size="18" /></span>
			</NcButton>
		</div>
		<NcButton role="menuitem" variant="tertiary" :aria-pressed="!color" @click="$emit('select', null)">{{ t('cocalculator', 'No color') }}</NcButton>
	</div>
</template>
