<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, onMounted, ref } from 'vue'
import FileOutlineIcon from 'vue-material-design-icons/FileOutline.vue'
import ImageOutlineIcon from 'vue-material-design-icons/ImageOutline.vue'
import { isPreviewableImageMime } from './services/file-references.js'
import { cachedFileInfo, filePreviewUrl, loadFileInfo } from './services/file-reference-lookup.js'

const props = defineProps({
	fileId: { type: String, required: true },
	label: { type: String, required: true },
	image: { type: Boolean, default: false },
	unnamed: { type: Boolean, default: false },
})
const emit = defineEmits(['open', 'resolved'])
const info = ref(cachedFileInfo(props.fileId))
const previewFailed = ref(false)
const missing = computed(() => Boolean(info.value?.missing))
const name = computed(() => props.unnamed || props.label === 'Datei' ? info.value?.name || t('cocalculator', 'File') : props.label)
const showImage = computed(() => !missing.value && !previewFailed.value && (props.image || isPreviewableImageMime(info.value?.mime || '')))
const preview = filePreviewUrl(props.fileId)

onMounted(async () => {
	if (info.value) return
	try { info.value = await loadFileInfo(props.fileId) } catch { info.value = null; return }
	const image = !info.value?.missing && (info.value?.mime ? isPreviewableImageMime(info.value.mime) : props.image)
	if (image !== props.image) emit('resolved')
})

function open() {
	if (!missing.value) emit('open')
}
</script>

<template>
	<span class="file-reference" :class="{ 'file-reference-image': showImage }">
		<button v-if="showImage" type="button" class="file-reference-preview-button" :aria-label="t('cocalculator', 'Open {name}', { name }, { escape: false })" @pointerdown.stop @click.stop="open">
			<img class="file-reference-preview" :src="preview" :alt="name" @error="previewFailed = true">
		</button>
		<span class="file-reference-row">
			<button type="button" class="file-reference-chip" :disabled="missing" :aria-label="missing ? t('cocalculator', '{name}, file unavailable', { name }, { escape: false }) : t('cocalculator', 'Open {name}', { name }, { escape: false })" @pointerdown.stop @click.stop="open">
				<ImageOutlineIcon v-if="showImage" :size="18" />
				<FileOutlineIcon v-else :size="18" />
				<span class="file-reference-name">{{ name }}</span>
			</button>
			<span v-if="missing" class="file-reference-state">{{ t('cocalculator', 'File unavailable') }}</span>
		</span>
	</span>
</template>
