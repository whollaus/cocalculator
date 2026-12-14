<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcChip from '@nextcloud/vue/components/NcChip'
import NcPopover from '@nextcloud/vue/components/NcPopover'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import NcFormBoxSwitch from '@nextcloud/vue/components/NcFormBoxSwitch'
import StarIcon from 'vue-material-design-icons/Star.vue'
import StarOutlineIcon from 'vue-material-design-icons/StarOutline.vue'
import Calendar from 'vue-material-design-icons/CalendarEdit.vue'
import Shapes from 'vue-material-design-icons/ShapeOutline.vue'
import Tag from 'vue-material-design-icons/TagOutline.vue'
import Palette from 'vue-material-design-icons/PaletteOutline.vue'
import Folder from 'vue-material-design-icons/FolderOutline.vue'
import Filter from 'vue-material-design-icons/FilterVariant.vue'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import ChevronRight from 'vue-material-design-icons/ChevronRight.vue'
import ArrowLeft from 'vue-material-design-icons/ArrowLeft.vue'
import Check from 'vue-material-design-icons/Check.vue'
import Target from 'vue-material-design-icons/Target.vue'
import TimerOutline from 'vue-material-design-icons/TimerOutline.vue'
import Counter from 'vue-material-design-icons/Counter.vue'
import ProgressCheck from 'vue-material-design-icons/ProgressCheck.vue'
import ChartBar from 'vue-material-design-icons/ChartBar.vue'
import TableLarge from 'vue-material-design-icons/TableLarge.vue'
import TextBoxOutline from 'vue-material-design-icons/TextBoxOutline.vue'
import CheckboxMarkedOutline from 'vue-material-design-icons/CheckboxMarkedOutline.vue'
import CodeTags from 'vue-material-design-icons/CodeTags.vue'
import AlertCircleOutline from 'vue-material-design-icons/AlertCircleOutline.vue'
import TableOfContents from 'vue-material-design-icons/TableOfContents.vue'
import { MENU_SURFACE_COLORS } from './services/palette-labels.js'
import { sheetFilterTags } from './services/sheet-filters.js'
import { sheetStatuses as statuses } from './services/sheet-status-labels.js'

const props = defineProps({ sheets: Array, folder: Function, pending: Boolean, favoritesOnly: Boolean })
const filters = defineModel({ type: Object, required: true })
const focusedOption = ref(null)
const emit = defineEmits(['browse', 'toggle-favorites', 'reset'])
const toolbar = ref(null)
const opened = ref('')
// Keep the panel mounted until NcPopover has released its focus trap.
const rendered = ref('')
const section = ref('')
const query = ref('')
const custom = ref(false)
const from = ref('')
const to = ref('')
const year = new Date().getFullYear()
const favoritesLabel = t('cocalculator', 'Favorites')
const groups = [
	{ id: 'modified', label: t('cocalculator', 'Modified'), icon: Calendar, shortcut: true },
	{ id: 'elements', label: t('cocalculator', 'Contains'), icon: Shapes, shortcut: true },
	{ id: 'tags', label: t('cocalculator', 'Tags'), icon: Tag },
	{ id: 'colors', label: t('cocalculator', 'Sheet color'), icon: Palette },
	{ id: 'folders', label: t('cocalculator', 'Folder'), icon: Folder },
]
const buttons = [...groups.filter(group => group.shortcut), { id: 'all', label: t('cocalculator', 'Filter'), icon: Filter }]
const overflowGroups = shallowRef([])
// The popover is outside the overview container. Read the actual shortcuts
// so the CSS container queries remain the only source of breakpoints.
watch(toolbar, (bar, _, onCleanup) => {
	if (!bar) return
	const shortcuts = [...bar.querySelectorAll('[data-filter]')]
	function updateOverflow() {
		const visible = new Set(shortcuts.filter(el => el.getClientRects().length).map(el => el.dataset.filter))
		overflowGroups.value = groups.filter(group => !visible.has(group.id))
	}
	updateOverflow()
	const observer = new ResizeObserver(updateOverflow)
	observer.observe(bar)
	onCleanup(() => observer.disconnect())
})
const overflowActive = computed(() => filters.value.status.length > 0
	|| overflowGroups.value.some(group => filters.value[group.id].length > 0))
const periods = [
	{ id: 'today', label: t('cocalculator', 'Today') },
	{ id: 'week', label: t('cocalculator', 'Last 7 days') },
	{ id: 'month', label: t('cocalculator', 'Last 30 days') },
	{ id: 'year', label: t('cocalculator', 'This year ({year})', { year }) },
	{ id: 'previous', label: t('cocalculator', 'Last year ({year})', { year: year - 1 }) },
	{ id: 'custom', label: t('cocalculator', 'Custom range') },
]
const elements = [
	{ id: 'tracker', label: t('cocalculator', 'Tracker'), icon: Target },
	{ id: 'timer', label: t('cocalculator', 'Timer'), icon: TimerOutline },
	{ id: 'counter', label: t('cocalculator', 'Counter'), icon: Counter },
	{ id: 'bar', label: t('cocalculator', 'Progress bar'), icon: ProgressCheck },
	{ id: 'chart', label: t('cocalculator', 'Chart'), icon: ChartBar },
	{ id: 'table', label: t('cocalculator', 'Table'), icon: TableLarge },
	{ id: 'input', label: t('cocalculator', 'Input field'), icon: TextBoxOutline },
	{ id: 'checklist', label: t('cocalculator', 'Checklist'), icon: CheckboxMarkedOutline },
	{ id: 'code', label: t('cocalculator', 'Code block'), icon: CodeTags },
	{ id: 'callout', label: t('cocalculator', 'Info box'), icon: AlertCircleOutline },
	{ id: 'toc', label: t('cocalculator', 'Table of contents'), icon: TableOfContents },
]
const { compare } = new Intl.Collator(getCanonicalLocale(), { numeric: true, sensitivity: 'base' })
function uniqueOptions(labels, icon, fold = false) {
	const entries = new Map(labels.map(label => [fold ? label.toLowerCase() : label, label]))
	return Array.from(entries, ([id, label]) => ({ id, label, icon })).sort((a, b) => compare(a.label, b.label))
}
const tags = computed(() => uniqueOptions(props.sheets.flatMap(sheetFilterTags), Tag, true))
const folders = computed(() => uniqueOptions(props.sheets.map(props.folder), Folder))
function options(key) {
	if (key === 'tags') return tags.value
	if (key === 'folders') return folders.value
	return { modified: periods, elements, colors: MENU_SURFACE_COLORS, status: statuses }[key] || []
}
const visible = computed(() => options(section.value).filter(item => item.label.toLowerCase().includes(query.value.trim().toLowerCase())))
const chips = computed(() => {
	const result = []
	if (props.favoritesOnly) result.push({ key: 'favorites', id: 'favorites', label: favoritesLabel, icon: StarIcon })
	for (const key of ['modified', 'elements', 'tags', 'colors', 'folders', 'status']) {
		const value = filters.value[key]
		if (!value.length) continue
		const groupIcon = groups.find(group => group.id === key)?.icon
		for (const id of key === 'modified' ? [value] : value) {
			const option = options(key).find(item => item.id === id)
			let label = option?.label || id
			if (key === 'modified' && id === 'custom') {
				const format = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString(getCanonicalLocale()) : '…'
				label = format(filters.value.from) + ' – ' + format(filters.value.to)
			}
			result.push({ key, id, label, icon: option?.icon ?? groupIcon ?? Filter, color: key === 'colors' && option?.id })
		}
	}
	return result
})

function show(id, shown) {
	if (!shown && opened.value !== id) return
	opened.value = shown ? id : ''
	if (!shown) return
	rendered.value = id
	section.value = id
	focusedOption.value = null
	query.value = ''
	custom.value = false
}
function hidden(id) {
	if (id === rendered.value && !opened.value) rendered.value = ''
}
function navigate(id, event) {
	const panel = event.currentTarget.closest('.sheet-filter-panel')
	const previous = section.value
	section.value = id
	focusedOption.value = null
	query.value = ''
	custom.value = false
	if (['tags', 'folders'].includes(id)) emit('browse')
	nextTick(() => {
		// A resize can move the previous group back into the toolbar.
		const target = id === 'all'
			? panel.querySelector('[data-group="' + previous + '"]') ?? panel.querySelector('button, input')
			: panel.querySelector('input, [tabindex="0"]')
		target?.focus()
	})
}
function toggle(key, id) {
	const value = filters.value[key]
	filters.value = { ...filters.value, [key]: value.includes(id) ? value.filter(v => v !== id) : [...value, id] }
}
function setPeriod(id, start = '', end = '') {
	filters.value = { ...filters.value, modified: id, from: start, to: end }
	opened.value = ''
}
function choose(id, event) {
	if (section.value !== 'modified') return toggle(section.value, id)
	if (id !== 'custom') return setPeriod(filters.value.modified === id ? '' : id)
	const panel = event.currentTarget.closest('.sheet-filter-panel')
	from.value = filters.value.from
	to.value = filters.value.to
	custom.value = true
	nextTick(() => panel.querySelector('input')?.focus())
}
function clear(chip) {
	if (!chip) emit('reset')
	else if (chip.key === 'favorites') emit('toggle-favorites')
	else if (chip.key === 'modified') setPeriod('')
	else toggle(chip.key, chip.id)
	nextTick(() => toolbar.value.querySelector('[data-filter="all"] button')?.focus())
}
function move(event) {
	if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
	const buttons = [...event.currentTarget.querySelectorAll('button')]
	const index = buttons.indexOf(event.target)
	if (index < 0) return
	const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 }[event.key]
	if (next === undefined) return
	event.preventDefault()
	buttons[(next + buttons.length) % buttons.length]?.focus()
}
const tabStop = computed(() => visible.value.find(item => item.id === focusedOption.value)?.id
	?? visible.value.find(item => selected(item.id))?.id ?? visible.value[0]?.id)
function selected(id) {
	const value = filters.value[section.value]
	return Array.isArray(value) ? value.includes(id) : value === id
}
</script>

<template>
	<div ref="toolbar" class="sheet-filter-bar" role="group" :aria-label="t('cocalculator', 'Filter')">
		<slot name="search" />
		<NcButton variant="tertiary" class="sheet-filter-favorites" :class="{ 'sheet-filter-active': favoritesOnly }"
			:aria-label="favoritesLabel" :title="favoritesLabel" :aria-pressed="favoritesOnly" @click="emit('toggle-favorites')">
			<template #icon><StarIcon v-if="favoritesOnly" :size="20" /><StarOutlineIcon v-else :size="20" /></template>
			<span class="sheet-filter-caption">{{ favoritesLabel }}</span>
		</NcButton>
		<div v-for="button in buttons" :key="button.id" :data-filter="button.id">
			<NcPopover :shown="opened === button.id" placement="bottom-end" popup-role="dialog"
				:close-on-click-outside="true" :shift-cross-axis="true"
				@update:shown="show(button.id, $event)" @apply-hide="hidden(button.id)">
				<template #trigger>
					<NcButton variant="tertiary" :aria-label="button.label"
						:class="{ 'sheet-filter-active': button.id === 'all' ? overflowActive : filters[button.id].length > 0 }">
						<template #icon><component :is="button.icon" :size="20" /></template>
						<span class="sheet-filter-label">{{ button.label }}<ChevronDown v-if="button.id !== 'all'" :size="18" /></span>
					</NcButton>
				</template>
				<div v-if="rendered === button.id" class="sheet-filter-panel" :aria-label="button.label" role="group"
					@keydown.esc.stop.prevent="opened = ''">
					<template v-if="section === 'all'">
						<NcButton v-for="group in overflowGroups" :key="group.id" variant="tertiary" wide alignment="start"
							:data-group="group.id" @click="navigate(group.id, $event)">
							<template #icon><component :is="group.icon" :size="20" /></template>
							<span class="sheet-filter-submenu">{{ group.label }}<ChevronRight :size="18" /></span>
						</NcButton>
						<hr>
						<NcFormBoxSwitch v-for="status in statuses" class="sheet-filter-status" :key="status.id" :label="status.label"
							:model-value="filters.status.includes(status.id)" @update:model-value="toggle('status', status.id)" />
					</template>
					<template v-else>
						<NcButton v-if="button.id === 'all'" variant="tertiary" wide alignment="start" @click="navigate('all', $event)">
							<template #icon><ArrowLeft :size="20" /></template>{{ t('cocalculator', 'Back') }}
						</NcButton>
						<form v-if="custom" class="sheet-filter-dates" @submit.prevent="setPeriod('custom', from, to)">
							<label>{{ t('cocalculator', 'From') }}<input v-model="from" type="date" :max="to || undefined"></label>
							<label>{{ t('cocalculator', 'To') }}<input v-model="to" type="date" :min="from || undefined"></label>
							<NcButton type="submit" variant="primary" :disabled="(!from && !to) || Boolean(from && to && from > to)">{{ t('cocalculator', 'Apply') }}</NcButton>
						</form>
						<template v-else>
							<NcTextField v-if="['tags', 'folders', 'elements'].includes(section)" v-model="query" type="search" :label="t('cocalculator', 'Search')" />
							<div class="sheet-filter-options" @keydown="move">
								<NcButton v-for="item in visible" :key="item.id" variant="tertiary" wide alignment="start"
									:tabindex="tabStop === item.id ? 0 : -1" :aria-pressed="selected(item.id)" :title="item.label"
									@focus="focusedOption = item.id" @click="choose(item.id, $event)">
									<template v-if="item.icon || section === 'colors'" #icon>
										<component :is="item.icon" v-if="item.icon" :size="20" aria-hidden="true" />
										<span v-else class="line-color-swatch surface-color-swatch" :class="'surface-color-' + item.id" />
									</template>
									<span class="sheet-filter-submenu"><span>{{ item.label }}</span><Check v-if="selected(item.id)" :size="18" /></span>
								</NcButton>
								<p v-if="!visible.length" role="status">{{ pending ? t('cocalculator', 'Loading sheets…') : t('cocalculator', 'No matches') }}</p>
							</div>
						</template>
					</template>
				</div>
			</NcPopover>
		</div>
	</div>
	<div v-if="chips.length" class="sheet-filter-chips">
		<NcChip v-for="chip in chips" :key="chip.key + ':' + chip.id" :text="chip.label" :title="chip.label"
			:aria-label-close="t('cocalculator', 'Remove filter {name}', { name: chip.label })" @close="clear(chip)">
			<template #icon>
				<span v-if="chip.color" class="line-color-swatch surface-color-swatch" :class="'surface-color-' + chip.color" aria-hidden="true" />
				<component :is="chip.icon" v-else :size="18" aria-hidden="true" />
			</template>
		</NcChip>
		<NcButton v-if="chips.length > 1" variant="tertiary" @click="clear()">{{ t('cocalculator', 'Reset filters') }}</NcButton>
	</div>
</template>
