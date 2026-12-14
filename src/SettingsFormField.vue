<script setup>
import { useId } from 'vue'
import NcFormGroup from '@nextcloud/vue/components/NcFormGroup'

defineProps({ label: { type: String, required: true }, description: String })
const id = useId()
</script>

<template>
	<NcFormGroup class="cocalculator-form-group" :description="description">
		<template #label>
			<label class="cocalculator-form-label" :for="id">{{ label }}</label>
		</template>
		<slot :id="id" :label="label" />
	</NcFormGroup>
</template>
