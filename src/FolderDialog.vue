<script setup>
import { translate as t } from '@nextcloud/l10n'
import { computed, ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { APP_FOLDER, folderLabel } from './services/folders.js'
import { useDialogEscape } from './services/modal-escape.js'
const props = defineProps({ request: { type: Object, required: true }, targets: { type: Array, default: () => [] }, appFolder: { type: String, default: APP_FOLDER }, busy: Boolean, error: { type: String, default: '' } })
const emit = defineEmits(['close', 'submit'])
const name = ref(props.request.name || '')
const targetId = ref(props.request.parentId || '')
const title = computed(() => ({ create: t('cocalculator', 'New folder'), rename: t('cocalculator', 'Rename folder'), moveFolder: t('cocalculator', 'Move folder'), moveSheet: t('cocalculator', 'Change sheet folder'), moveDraft: t('cocalculator', 'Change sheet folder') })[props.request.type])
const moving = computed(() => props.request.type.startsWith('move'))
const submit = () => { if (!props.busy) emit('submit', { name: name.value.trim(), targetId: targetId.value }) }
useDialogEscape(() => emit('close'), { canClose: () => !props.busy })
</script>
<template>
	<NcDialog :name="title" :open="true" :no-close="busy" :close-on-click-outside="!busy" @update:open="open => { if (!open) emit('close') }">
		<form class="folder-dialog" @submit.prevent="submit">
			<NcTextField v-if="!moving" v-model="name" :label="t('cocalculator', 'Folder name')" :disabled="busy" :autofocus="true" :maxlength="200" />
			<label v-if="moving || request.type === 'create'" class="setting">{{ moving ? t('cocalculator', 'Destination folder') : t('cocalculator', 'Parent folder') }}
				<select v-model="targetId" :disabled="busy" autofocus>
					<option v-for="target in targets" :key="target.folderId" :value="target.folderId">{{ folderLabel(target.path || appFolder, appFolder) }}</option>
				</select>
			</label>
			<p v-if="error" class="save-warning" role="alert">{{ error }}</p>
		</form>
		<template #actions>
			<NcButton variant="tertiary" :disabled="busy" @click="emit('close')">{{ t('cocalculator', 'Cancel') }}</NcButton>
			<NcButton variant="primary" :disabled="busy || !moving && !name.trim() || (moving || request.type === 'create') && !targets.length" @click="submit">{{ busy ? t('cocalculator', 'Saving…') : moving ? t('cocalculator', 'Move') : request.type === 'create' ? t('cocalculator', 'Create') : t('cocalculator', 'Save') }}</NcButton>
		</template>
	</NcDialog>
</template>
