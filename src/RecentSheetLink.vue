<script setup>
import { computed } from 'vue'
import { translate as t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import { useFormatRelativeTime } from '@nextcloud/vue/composables/useFormatDateTime'
import SheetIcon from './SheetIcon.vue'
import { surfaceColorClass } from './services/surface-colors.js'

const props = defineProps({
	sheet: { type: Object, required: true },
	presentation: { type: Object, required: true },
})
const emit = defineEmits(['open'])
const filename = computed(() => {
	const name = props.sheet.path.split('/').at(-1)
	const dot = name.lastIndexOf('.')
	return { base: name.slice(0, dot), extension: name.slice(dot) }
})
const timeAgo = useFormatRelativeTime(() => props.sheet.mtime * 1000, { ignoreSeconds: true })
</script>

<template>
	<a class="recent-sheet-link" :class="surfaceColorClass(presentation.encrypted ? null : presentation.color)"
		:data-file-id="sheet.fileId" :href="generateUrl('/apps/cocalculator/') + '?fileId=' + sheet.fileId"
		:title="sheet.path" :aria-description="sheet.path"
		@click.exact.prevent="emit('open')" @keydown.space.exact.prevent="!$event.repeat && $event.currentTarget.click()">
		<SheetIcon class="sheet-navigation-icon" :icon="presentation.encrypted ? 'page' : presentation.icon" :size="32" />
		<span class="recent-sheet-details">
			<span class="recent-sheet-name">{{ filename.base }}<span>{{ filename.extension }}</span></span>
			<span class="recent-sheet-time">{{ t('cocalculator', 'Last updated {timeAgo}', { timeAgo }) }}</span>
		</span>
	</a>
</template>
