<script setup>
import { translate as t } from '@nextcloud/l10n'
import { nextTick, onMounted, ref, useId, watch } from 'vue'
import NcRadioGroup from '@nextcloud/vue/components/NcRadioGroup'
import NcRadioGroupButton from '@nextcloud/vue/components/NcRadioGroupButton'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import { INLINE_NOTE_COLORS, inlineNoteColorStyle } from './services/inline-annotations.js'
import { onRadioGroupKeydown, syncRadioGroup } from './services/choice-navigation.js'

defineProps({ disabled: Boolean })
const color = defineModel({ type: String, required: true })
const colorGroup = ref(null)
const name = useId()
function syncSelection() { syncRadioGroup(colorGroup, name) }
onMounted(() => nextTick(syncSelection))
watch(color, syncSelection, { flush: 'post' })
</script>

<template>
	<NcRadioGroup ref="colorGroup" v-model="color" class="cocalculator-form-group cocalculator-radio-group"
		:label="t('cocalculator', 'Color')" @keydown="onRadioGroupKeydown">
		<NcRadioGroupButton v-for="option in INLINE_NOTE_COLORS" :key="option.id"
			:disabled="disabled" :value="option.id" :aria-label="option.label" :title="option.label">
			<template #icon>
				<span class="inline-note-color element-color-swatch" :style="inlineNoteColorStyle(option.id)">
					<CheckIcon v-if="color === option.id" :size="16" aria-hidden="true" />
				</span>
			</template>
		</NcRadioGroupButton>
	</NcRadioGroup>
</template>
