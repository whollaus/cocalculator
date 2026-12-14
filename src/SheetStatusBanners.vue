<script setup>
import NcButton from '@nextcloud/vue/components/NcButton'
import { translate as t, translatePlural as n } from '@nextcloud/l10n'

defineProps({
	draftCount: Number, remoteUpdate: Boolean, problem: String, protectionChanged: Boolean,
	conflict: Boolean, dirty: Boolean, readonly: Boolean, canLoadServer: Boolean,
})
const emit = defineEmits(['recover', 'load-update', 'unlock', 'keep-copy', 'load-server', 'retry', 'download'])
</script>

<template>
	<div v-if="draftCount" class="draft-recovery-notice" role="status">
		<span>{{ n('cocalculator', 'One local draft can be restored.', '%n local drafts can be restored.', draftCount) }}</span>
		<NcButton @click="emit('recover')">{{ t('cocalculator', 'View drafts') }}</NcButton>
	</div>
	<div v-if="remoteUpdate" class="update-notice" role="status">
		<span>{{ t('cocalculator', 'A newer version of this sheet is available.') }}</span>
		<NcButton @click="emit('load-update')">{{ t('cocalculator', 'Load new version') }}</NcButton>
	</div>
	<div v-if="problem" class="save-warning" role="alert" data-grid-probe="save-warning" data-grid-edge="banner">
		<p>{{ problem }}</p>
		<div v-if="protectionChanged" class="button-row">
			<NcButton variant="primary" @click="emit('unlock')">{{ t('cocalculator', 'Enter password') }}</NcButton>
		</div>
		<div v-else-if="conflict" class="button-row">
			<NcButton variant="primary" @click="emit('keep-copy')">{{ t('cocalculator', 'Keep own version as new sheet') }}</NcButton>
			<NcButton v-if="canLoadServer" @click="emit('load-server')">{{ t('cocalculator', 'Download own version and open server version') }}</NcButton>
		</div>
		<div v-else-if="dirty" class="button-row">
			<NcButton v-if="!readonly" @click="emit('retry')">{{ t('cocalculator', 'Try saving again') }}</NcButton>
			<NcButton @click="emit('download')">{{ t('cocalculator', 'Save as file') }}</NcButton>
		</div>
	</div>
</template>
