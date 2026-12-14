<script setup>
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { computed, ref, useId } from 'vue'
import NcNoteCard from '@nextcloud/vue/components/NcNoteCard'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import { copyText } from './services/clipboard.js'
import { showSuccess, showError } from './services/notifications.js'
import { useDialogEscape } from './services/modal-escape.js'

const props = defineProps({
	multipleAreas: { type: Boolean, required: true },
	variables: { type: Array, required: true },
	results: { type: Array, required: true },
	returnFocus: { type: Function, required: true },
})
const emit = defineEmits(['close', 'jump'])
const locale = getCanonicalLocale()
const tabs = [
	{ id: 'variables', label: t('cocalculator', 'Variables') },
	{ id: 'results', label: t('cocalculator', 'Results') },
]
const activeTab = ref('variables')
const panelId = useId()
const queries = ref({ variables: '', results: '' })
const term = computed(() => queries.value[activeTab.value].trim().toLocaleLowerCase(locale))
const matches = text => text.toLocaleLowerCase(locale).includes(term.value)
const showingVariables = computed(() => activeTab.value === 'variables')
const groups = computed(() => showingVariables.value ? props.variables : props.results)
const visibleGroups = computed(() => groups.value.flatMap(group => {
	if (!term.value || matches(group.title) || matches(group.alias)) return [group]
	const rows = group.rows.filter(row => (row.name && matches(row.name)) || matches(row.formula) || matches(row.value))
	return rows.length ? [{ ...group, rows }] : []
}))
function navigateTabs(event) {
	const buttons = [...event.currentTarget.querySelectorAll('[role="tab"]')]
	const index = buttons.indexOf(event.target)
	if (index < 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
	const target = { Home: 0, End: buttons.length - 1, ArrowLeft: (index + buttons.length - 1) % buttons.length, ArrowRight: (index + 1) % buttons.length }[event.key]
	if (target === undefined) return
	event.preventDefault()
	activeTab.value = tabs[target].id
	buttons[target].focus()
}
const content = ref(null)
let destination = null
function closeDialog() {
	content.value?.closest('[role="dialog"]')?.querySelector('[data-overview-close]')?.click()
}
async function copyEntry(value) {
	if (!value) return
	try {
		await copyText(value)
		showSuccess(t('cocalculator', 'Copied {value}.', { value }))
	} catch {
		showError(t('cocalculator', 'Could not copy to the clipboard.'))
	}
}
function goToRow(id) {
	destination = id
	closeDialog()
}
function finishClose(open) {
	if (open) return
	if (destination) emit('jump', destination)
	else emit('close')
}
useDialogEscape(closeDialog)
</script>

<template>
	<NcDialog :open="true" :name="t('cocalculator', 'Variables & results')" size="normal"
		:buttons="[{ label: t('cocalculator', 'Close'), variant: 'tertiary', 'data-overview-close': '' }]"
		:set-return-focus="() => destination ? false : returnFocus()" @update:open="finishClose">
		<div ref="content" class="variable-overview" data-grid-area="inspector-form">
			<div class="overview-tabs" role="tablist" :aria-label="t('cocalculator', 'Variables & results')" @keydown="navigateTabs">
				<button v-for="tab in tabs" type="button" class="area-tab-item" :key="tab.id" :id="`${panelId}-${tab.id}`" role="tab"
					:aria-controls="panelId" :aria-selected="activeTab === tab.id" :tabindex="activeTab === tab.id ? 0 : -1"
					:class="{ 'is-active-tab': activeTab === tab.id }" @click="activeTab = tab.id">{{ tab.label }}</button>
			</div>
			<div :id="panelId" class="overview-panel" role="tabpanel" :aria-labelledby="`${panelId}-${activeTab}`">
				<div data-grid-probe="variable-search">
					<NcTextField v-model="queries[activeTab]" :label="t('cocalculator', 'Search')"
						:placeholder="activeTab === 'variables' ? t('cocalculator', 'Search by name, area, value or formula…') : t('cocalculator', 'Search by area, formula or result…')" />
				</div>
				<table v-if="visibleGroups.length" class="cocalculator-data-table" :aria-labelledby="`${panelId}-${activeTab}`" :data-grid-probe="showingVariables ? 'variable-table' : undefined">
					<thead><tr>
						<th scope="col">{{ showingVariables ? t('cocalculator', 'Name') : t('cocalculator', 'Formula') }}</th>
						<th v-if="multipleAreas" scope="col">{{ t('cocalculator', 'Area') }}</th>
						<th v-if="showingVariables" scope="col">{{ t('cocalculator', 'Value') }}</th>
						<th v-if="showingVariables" scope="col">{{ t('cocalculator', 'Formula') }}</th>
						<th v-if="!showingVariables" scope="col">{{ t('cocalculator', 'Result') }}</th>
						<th scope="col">{{ t('cocalculator', 'Row') }}</th>
					</tr></thead>
					<tbody v-for="group in visibleGroups" :key="group.id">
						<tr v-for="row in group.rows" :key="row.key ?? row.rowId" :class="{ 'overview-copy-row': row.copyValue }"
							:title="row.copyValue ? t('cocalculator', 'Copy {value}', { value: row.copyValue }, { escape: false, sanitize: false }) : undefined" @click="copyEntry(row.copyValue)">
							<th scope="row" :aria-label="showingVariables && row.copyValue ? row.name : undefined">
								<button v-if="showingVariables && row.copyValue" type="button" class="overview-copy-value" :aria-label="t('cocalculator', 'Copy {value}', { value: row.copyValue }, { escape: false, sanitize: false })"
									@click.stop="copyEntry(row.copyValue)">{{ row.name }}</button>
								<template v-else>{{ showingVariables ? row.name : row.formula }}</template>
							</th>
							<td v-if="multipleAreas">{{ group.title }}</td>
							<td>
								<button v-if="!showingVariables && row.copyValue" type="button" class="overview-copy-value" :aria-label="t('cocalculator', 'Copy {value}', { value: row.copyValue }, { escape: false, sanitize: false })"
									@click.stop="copyEntry(row.copyValue)">{{ row.value }}</button>
								<template v-else>{{ row.value }}</template>
							</td>
							<td v-if="showingVariables">{{ row.formula }}</td>
							<td @click.stop><NcButton variant="tertiary" :title="t('cocalculator', 'Jump to line {line}', { line: row.line })"
								:aria-label="showingVariables
								? t('cocalculator', 'Go to row {row} for {name}', { row: row.line, name: row.name }, { escape: false })
								: t('cocalculator', 'Go to row {row} in {area}', { row: row.line, area: group.title }, { escape: false })"
								@click="goToRow(row.rowId)">{{ row.line }}</NcButton></td>
						</tr>
					</tbody>
				</table>
				<template v-if="!visibleGroups.length">
					<p v-if="groups.length">{{ t('cocalculator', 'No matching entries.') }}</p>
					<NcNoteCard v-else-if="showingVariables" type="info" :heading="t('cocalculator', 'No variables defined')"
						:text="t('cocalculator', 'In an editable sheet, type “price = 20” in an empty row to create a variable. You can also choose “{command}” from the + menu on that row.', { command: t('cocalculator', 'Create variable') }, { escape: false })" />
					<p v-else>{{ t('cocalculator', 'This sheet has no unnamed calculations yet.') }}</p>
				</template>
			</div>
		</div>
	</NcDialog>
</template>
