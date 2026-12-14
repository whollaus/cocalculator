<script setup>
import { translate as t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import FormatListBulleted from 'vue-material-design-icons/FormatListBulleted.vue'
defineProps({ visible: Boolean, controls: String })
const emit = defineEmits(['toggle'])
</script>
<template>
	<NcButton class="chart-legend-toggle" variant="tertiary" :aria-label="visible ? t('cocalculator', 'Hide legend') : t('cocalculator', 'Show legend')" :title="visible ? t('cocalculator', 'Hide legend') : t('cocalculator', 'Show legend')" :aria-expanded="visible" :aria-controls="controls" @mousedown.stop @click.stop="emit('toggle')">
		<template #icon><FormatListBulleted :size="18" /></template>
	</NcButton>
</template>
