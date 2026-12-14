<script>
import { getCanonicalLocale } from '@nextcloud/l10n'

const dateFormat = new Intl.DateTimeFormat(getCanonicalLocale(), { dateStyle: 'medium', timeStyle: 'short' })
</script>

<script setup>
import { computed } from 'vue'
import { translate as t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import NcActions from '@nextcloud/vue/components/NcActions'
import { hasSheetStatus, sheetOverviewTags } from './services/sheet-filters.js'
import { sheetStatuses } from './services/sheet-status-labels.js'

const props = defineProps({
	sheet: { type: Object, required: true },
	pinned: Boolean,
	folder: { type: String, required: true },
	renderControls: Boolean,
})
const emit = defineEmits(['click', 'update:menu-open'])
const indicators = computed(() => sheetStatuses.filter(status => hasSheetStatus(props.sheet, status.id)))
const tags = computed(() => sheetOverviewTags(props.sheet))
const visibleTags = computed(() => tags.value.length > 2 ? tags.value.slice(0, 1) : tags.value)
const tagNames = computed(() => tags.value.map(tag => tag.name))
const description = computed(() => [
	props.pinned && t('cocalculator', 'Favorite'),
	...indicators.value.map(status => status.label),
	...tagNames.value,
].filter(Boolean).join(', ') || undefined)
const modified = computed(() => props.sheet.mtime
	? dateFormat.format(props.sheet.mtime * 1000)
	: t('cocalculator', 'Time unknown'))
</script>

<template>
	<tr>
		<th scope="row">
			<div class="sheet-overview-details">
				<a class="sheet-overview-link" :data-file-id="sheet.fileId" :href="generateUrl('/apps/cocalculator/') + '?fileId=' + sheet.fileId"
					:aria-description="description" :title="sheet.title"
					@click.exact="emit('click', $event)">
					<slot name="icon" />
					<span class="sheet-overview-text">
						<span class="sheet-overview-name">{{ sheet.title }}</span>
						<span class="sheet-overview-meta">{{ folder }} · {{ modified }}</span>
					</span>
				</a>
				<span v-if="tags.length" class="sheet-overview-tags" aria-hidden="true">
					<span v-for="tag in visibleTags" :key="tag.name" class="sheet-overview-tag" :title="tag.name"
						:class="{ 'is-colored': tag.color }" :style="tag.color ? { '--tag-color': tag.color } : undefined">{{ tag.name }}</span>
					<span v-if="tags.length > 2" class="sheet-overview-tag is-more"
						:title="tagNames.slice(1).join(', ')">+{{ tags.length - 1 }}</span>
				</span>
				<span v-if="indicators.length" class="sheet-overview-statuses" aria-hidden="true">
					<span v-for="status in indicators" :key="status.id" :title="status.label">
						<component :is="status.icon" :size="16" />
					</span>
				</span>
				<span class="sheet-overview-menu">
					<NcActions v-if="renderControls" force-menu variant="tertiary" placement="bottom-end"
						:aria-label="t('cocalculator', 'Actions for {title}', { title: sheet.title }, { escape: false })"
						@update:open="emit('update:menu-open', $event)">
						<slot name="actions" />
					</NcActions>
				</span>
			</div>
		</th>
		<td class="sheet-overview-folder" :title="folder">{{ folder }}</td>
		<td class="sheet-overview-date">{{ modified }}</td>
	</tr>
</template>
