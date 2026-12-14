<script setup>
import { translate as t } from '@nextcloud/l10n'
import { ref, computed, defineAsyncComponent, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
const NcEmojiPicker = defineAsyncComponent(() => import('@nextcloud/vue/components/NcEmojiPicker'))

import ContentCutIcon from 'vue-material-design-icons/ContentCut.vue'
import ContentCopyIcon from 'vue-material-design-icons/ContentCopy.vue'
import ContentPasteIcon from 'vue-material-design-icons/ContentPaste.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import VariableIcon from 'vue-material-design-icons/Variable.vue'
import FunctionVariantIcon from 'vue-material-design-icons/FunctionVariant.vue'
import AlertCircleOutlineIcon from 'vue-material-design-icons/AlertCircleOutline.vue'
import NoteEditOutlineIcon from 'vue-material-design-icons/NoteEditOutline.vue'
import CalendarTodayOutlineIcon from 'vue-material-design-icons/CalendarTodayOutline.vue'
import ClockOutlineIcon from 'vue-material-design-icons/ClockOutline.vue'
import TableLargeIcon from 'vue-material-design-icons/TableLarge.vue'
import TimerOutlineIcon from 'vue-material-design-icons/TimerOutline.vue'
import FormatListNumberedIcon from 'vue-material-design-icons/FormatListNumbered.vue'
import SlashForwardIcon from 'vue-material-design-icons/SlashForward.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import MinusIcon from 'vue-material-design-icons/Minus.vue'
import EmoticonOutlineIcon from 'vue-material-design-icons/EmoticonOutline.vue'
import FormatQuoteCloseIcon from 'vue-material-design-icons/FormatQuoteClose.vue'
import CheckboxMarkedOutlineIcon from 'vue-material-design-icons/CheckboxMarkedOutline.vue'
import FormatListBulletedIcon from 'vue-material-design-icons/FormatListBulleted.vue'
import ChartBarIcon from 'vue-material-design-icons/ChartBar.vue'
import TargetIcon from 'vue-material-design-icons/Target.vue'
import ProgressCheckIcon from 'vue-material-design-icons/ProgressCheck.vue'
import CodeTagsIcon from 'vue-material-design-icons/CodeTags.vue'
import TextBoxOutlineIcon from 'vue-material-design-icons/TextBoxOutline.vue'
import TableOfContentsIcon from 'vue-material-design-icons/TableOfContents.vue'
import CalculatorIcon from 'vue-material-design-icons/Calculator.vue'
import PercentIcon from 'vue-material-design-icons/Percent.vue'
import CalendarMonthOutlineIcon from 'vue-material-design-icons/CalendarMonthOutline.vue'
import ScaleBalanceIcon from 'vue-material-design-icons/ScaleBalance.vue'
import CalendarClockOutlineIcon from 'vue-material-design-icons/CalendarClockOutline.vue'
import AccountOutlineIcon from 'vue-material-design-icons/AccountOutline.vue'

import { BLOCK_CATEGORIES, BLOCK_ITEMS, FUNCTION_CATEGORIES, DATA_ITEMS, PLACEHOLDER_ITEMS } from './services/editor-catalog.js'
import { resolvePlaceholder } from './services/placeholders.js'

const iconMap = {
	TableLarge: TableLargeIcon,
	AlertCircleOutline: AlertCircleOutlineIcon,
	FormatQuoteClose: FormatQuoteCloseIcon,
	CheckboxMarkedOutline: CheckboxMarkedOutlineIcon,
	FormatListBulleted: FormatListBulletedIcon,
	FormatListNumbered: FormatListNumberedIcon,
	Minus: MinusIcon,
	ChartBar: ChartBarIcon,
	Target: TargetIcon,
	ProgressCheck: ProgressCheckIcon,
	TimerOutline: TimerOutlineIcon,
	CodeTags: CodeTagsIcon,
	TextBoxOutline: TextBoxOutlineIcon,
	TableOfContents: TableOfContentsIcon,
	Calculator: CalculatorIcon,
	Percent: PercentIcon,
	CalendarMonthOutline: CalendarMonthOutlineIcon,
	ClockOutline: ClockOutlineIcon,
	ScaleBalance: ScaleBalanceIcon,
	FunctionVariant: FunctionVariantIcon,
	CalendarTodayOutline: CalendarTodayOutlineIcon,
	CalendarClockOutline: CalendarClockOutlineIcon,
	AccountOutline: AccountOutlineIcon,
}

const props = defineProps({
	x: { type: Number, required: true },
	y: { type: Number, required: true },
	hasSelection: { type: Boolean, default: false },
	selectedText: { type: String, default: '' },
	placeholderContext: { type: Object, default: () => ({}) },
})

const emit = defineEmits([
	'close',
	'cut',
	'copy',
	'paste',
	'delete-line',
	'as-variable',
	'wrap-formula',
	'as-callout',
	'add-note',
	'insert-snippet',
	'footnote',
	'open-palette',
])

const host = ref(null)
const varInput = ref(null)
const customVarName = ref('')
const activeSubmenu = ref(null) // 'variable' | 'formula' | 'blocks' | 'functions' | 'data' | null
const activeNestedSubmenu = ref(null) // cat.id | null
const placement = ref({ left: `${props.x}px`, top: `${props.y}px` })

const submenuAlignLeft = computed(() => {
	if (typeof window === 'undefined') return false
	return props.x + 360 > window.innerWidth
})

const dataList = computed(() => {
	return DATA_ITEMS.map(item => ({
		...item,
		value: resolvePlaceholder(item.key, props.placeholderContext) || item.format,
	}))
})

const formulaOptions = [
	{ key: 'sum', label: 'sum(x)', title: t('cocalculator', 'Calculate the sum') },
	{ key: 'average', label: 'average(x)', title: t('cocalculator', 'Calculate the average') },
	{ key: 'round', label: 'round(x; 2)', title: t('cocalculator', 'Round to two decimal places') },
	{ key: 'min', label: 'min(x; 0)', title: t('cocalculator', 'Minimum') },
	{ key: 'max', label: 'max(x; 0)', title: t('cocalculator', 'Maximum') },
	{ key: 'rabatt', label: '- 20%', title: t('cocalculator', 'Subtract a 20% discount') },
	{ key: 'aufschlag', label: '+ 20%', title: t('cocalculator', 'Add a 20% surcharge') },
	{ key: 'brutto', label: t('cocalculator', 'Net to gross'), title: t('cocalculator', 'Add VAT') },
	{ key: 'netto', label: t('cocalculator', 'Gross to net'), title: t('cocalculator', 'Subtract VAT') },
]

watch(activeSubmenu, val => {
	if (val === 'variable') {
		customVarName.value = ''
		nextTick(() => varInput.value?.focus())
	}
	activeNestedSubmenu.value = null
})

function submitVariable(event) {
	const name = customVarName.value.trim()
	if (!name) return
	handleAction(event, 'as-variable', name)
}

function handleAction(event, action, payload = null) {
	event.stopPropagation()
	if (payload !== null) emit(action, payload)
	else emit(action)
	emit('close')
}

function adjustPosition() {
	if (!host.value) return
	const rect = host.value.getBoundingClientRect()
	let left = props.x
	let top = props.y
	if (left + rect.width > window.innerWidth - 8) {
		left = Math.max(8, window.innerWidth - rect.width - 8)
	}
	if (top + rect.height > window.innerHeight - 8) {
		top = Math.max(8, window.innerHeight - rect.height - 8)
	}
	placement.value = { left: `${left}px`, top: `${top}px` }
}

function onPointerDownOutside(event) {
	if (host.value && !host.value.contains(event.target) && !event.target.closest?.('.emoji-mart, .nc-emoji-picker, [data-floating-vue-portal]')) {
		emit('close')
	}
}

function onKeyDown(event) {
	if (event.key === 'Escape') {
		emit('close')
	}
}

onMounted(() => {
	nextTick(adjustPosition)
	document.addEventListener('pointerdown', onPointerDownOutside, true)
	document.addEventListener('keydown', onKeyDown, true)
	document.addEventListener('scroll', () => emit('close'), true)
	window.addEventListener('resize', () => emit('close'))
})

onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', onPointerDownOutside, true)
	document.removeEventListener('keydown', onKeyDown, true)
	document.removeEventListener('scroll', () => emit('close'), true)
	window.removeEventListener('resize', () => emit('close'))
})
</script>

<template>
	<div
		ref="host"
		class="cocalculator-context-menu"
		:style="placement"
		role="menu"
		:aria-label="t('cocalculator', 'Editor context menu')"
		@contextmenu.prevent>
		
		<!-- 1. CLIPBOARD ACTIONS -->
		<button
			type="button"
			role="menuitem"
			class="context-menu-item"
			:disabled="!hasSelection"
			@click="handleAction($event, 'cut')">
			<span class="menu-item-icon"><ContentCutIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Cut') }}</span>
			<span class="menu-item-shortcut">⌘X</span>
		</button>

		<button
			type="button"
			role="menuitem"
			class="context-menu-item"
			:disabled="!hasSelection"
			@click="handleAction($event, 'copy')">
			<span class="menu-item-icon"><ContentCopyIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Copy') }}</span>
			<span class="menu-item-shortcut">⌘C</span>
		</button>

		<button
			type="button"
			role="menuitem"
			class="context-menu-item"
			@click="handleAction($event, 'paste')">
			<span class="menu-item-icon"><ContentPasteIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Paste') }}</span>
			<span class="menu-item-shortcut">⌘V</span>
		</button>

		<button
			type="button"
			role="menuitem"
			class="context-menu-item"
			@click="handleAction($event, 'delete-line')">
			<span class="menu-item-icon"><DeleteOutlineIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Delete row') }}</span>
		</button>

		<!-- 2. SMARTE SELEKTIONS-AKTIONEN (WENN TEXT MARKIERT IST) -->
		<template v-if="hasSelection">
			<div class="context-menu-separator" role="separator" />
			<div class="context-menu-header">{{ t('cocalculator', 'Selection') }}</div>

			<div
				class="context-menu-item has-submenu"
				:class="{ 'align-left': submenuAlignLeft }"
				@mouseenter="activeSubmenu = 'variable'"
				@mouseleave="activeSubmenu = null">
				<span class="menu-item-icon"><VariableIcon :size="16" /></span>
				<span class="menu-item-label">{{ t('cocalculator', 'Define as variable') }}</span>
				<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

				<div v-if="activeSubmenu === 'variable'" class="context-submenu" @click.stop>
					<div class="context-var-form">
						<span class="context-var-label">{{ t('cocalculator', 'Variable name:') }}</span>
						<div class="context-var-input-row">
							<input
								ref="varInput"
								v-model="customVarName"
								type="text"
								class="context-var-input"
								:placeholder="t('cocalculator', 'e.g. hourly_rate')"
								@keydown.enter.prevent="submitVariable"
							/>
							<button
								type="button"
								class="context-var-submit-btn"
								:disabled="!customVarName.trim()"
								@click="submitVariable"
							>
								{{ t('cocalculator', 'OK') }}
							</button>
						</div>
						<span class="context-var-preview">= {{ selectedText }}</span>
					</div>
				</div>
			</div>

			<div
				class="context-menu-item has-submenu"
				:class="{ 'align-left': submenuAlignLeft }"
				@mouseenter="activeSubmenu = 'formula'"
				@mouseleave="activeSubmenu = null">
				<span class="menu-item-icon"><FunctionVariantIcon :size="16" /></span>
				<span class="menu-item-label">{{ t('cocalculator', 'Wrap in a formula') }}</span>
				<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

				<div v-if="activeSubmenu === 'formula'" class="context-submenu">
					<button
						v-for="opt in formulaOptions"
						:key="opt.key"
						:title="opt.title"
						type="button"
						class="context-menu-item"
						@click="handleAction($event, 'wrap-formula', opt.key)">
						<span class="menu-item-label">{{ opt.label }}</span>
					</button>
				</div>
			</div>

			<button
				type="button"
				role="menuitem"
				class="context-menu-item"
				@click="handleAction($event, 'as-callout')">
				<span class="menu-item-icon"><AlertCircleOutlineIcon :size="16" /></span>
				<span class="menu-item-label">{{ t('cocalculator', 'Convert to callout') }}</span>
			</button>

			<button
				type="button"
				role="menuitem"
				class="context-menu-item"
				@click="handleAction($event, 'add-note')">
				<span class="menu-item-icon"><NoteEditOutlineIcon :size="16" /></span>
				<span class="menu-item-label">{{ t('cocalculator', 'Add note') }}</span>
				<span class="menu-item-shortcut">⌘⇧M</span>
			</button>
		</template>

		<!-- 3. UNIFIZIERTES EINFÜGEN -->
		<div class="context-menu-separator" role="separator" />
		<div class="context-menu-header">{{ t('cocalculator', 'Insert') }}</div>

		<!-- 3a. Elemente & Blöcke -->
		<div
			class="context-menu-item has-submenu"
			:class="{ 'align-left': submenuAlignLeft }"
			@mouseenter="activeSubmenu = 'blocks'"
			@mouseleave="activeSubmenu = null">
			<span class="menu-item-icon"><PlusIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Insert element') }}</span>
			<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

			<div v-if="activeSubmenu === 'blocks'" class="context-submenu">
				<div
					v-for="cat in BLOCK_CATEGORIES"
					:key="cat.id"
					class="context-menu-item has-nested-submenu"
					:class="{ 'align-left': submenuAlignLeft }"
					@mouseenter="activeNestedSubmenu = cat.id"
					@mouseleave="activeNestedSubmenu = null">
					<span class="menu-item-icon"><component :is="iconMap[cat.icon]" :size="16" /></span>
					<span class="menu-item-label">{{ cat.title }}</span>
					<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

					<!-- Nested Submenu for Category Items -->
					<div v-if="activeNestedSubmenu === cat.id" class="context-submenu context-nested-submenu">
						<button
							v-for="item in cat.items"
							:key="item.id"
							type="button"
							role="menuitem"
							class="context-menu-item"
							:title="item.description"
							@click="item.footnote ? handleAction($event, 'footnote') : handleAction($event, 'insert-snippet', { text: item.snippet, block: item.block })">
							<span class="menu-item-icon"><component :is="iconMap[item.icon]" :size="16" /></span>
							<span class="menu-item-label">{{ item.label }}</span>
						</button>
					</div>
				</div>
			</div>
		</div>

		<!-- 3b. Funktionen & Berechnungen -->
		<div
			class="context-menu-item has-submenu"
			:class="{ 'align-left': submenuAlignLeft }"
			@mouseenter="activeSubmenu = 'functions'"
			@mouseleave="activeSubmenu = null">
			<span class="menu-item-icon"><FunctionVariantIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Insert function') }}</span>
			<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

			<div v-if="activeSubmenu === 'functions'" class="context-submenu">
				<div
					v-for="cat in FUNCTION_CATEGORIES"
					:key="cat.id"
					class="context-menu-item has-nested-submenu"
					:class="{ 'align-left': submenuAlignLeft }"
					@mouseenter="activeNestedSubmenu = cat.id"
					@mouseleave="activeNestedSubmenu = null">
					<span class="menu-item-icon"><component :is="iconMap[cat.icon]" :size="16" /></span>
					<span class="menu-item-label">{{ cat.title }}</span>
					<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

					<!-- Nested Submenu for Category Items -->
					<div v-if="activeNestedSubmenu === cat.id" class="context-submenu context-nested-submenu">
						<button
							v-for="item in cat.items"
							:key="item.id"
							type="button"
							role="menuitem"
							class="context-menu-item"
							:title="item.detail"
							@click="handleAction($event, 'insert-snippet', { text: item.snippet, block: false })">
							<span class="menu-item-label">{{ item.label }}</span>
						</button>
					</div>
				</div>
			</div>
		</div>

		<!-- 3c. Daten & Platzhalter -->
		<div
			class="context-menu-item has-submenu"
			:class="{ 'align-left': submenuAlignLeft }"
			@mouseenter="activeSubmenu = 'data'"
			@mouseleave="activeSubmenu = null">
			<span class="menu-item-icon"><CalendarTodayOutlineIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Data and placeholders') }}</span>
			<span class="menu-item-arrow"><ChevronRightIcon :size="16" /></span>

			<div v-if="activeSubmenu === 'data'" class="context-submenu">
				<div class="context-menu-header">{{ t('cocalculator', 'Current values') }}</div>
				<button
					v-for="item in dataList"
					:key="item.id"
					type="button"
					role="menuitem"
					class="context-menu-item"
					@click="handleAction($event, 'insert-snippet', { text: item.value, block: false })">
					<span class="menu-item-icon"><component :is="iconMap[item.icon]" :size="16" /></span>
					<span class="menu-item-label">{{ item.label }} ({{ item.value }})</span>
				</button>
				<div class="context-menu-separator" role="separator" />
				<div class="context-menu-header">{{ t('cocalculator', 'Placeholders') }}</div>
				<button
					v-for="ph in PLACEHOLDER_ITEMS"
					:key="ph.id"
					type="button"
					role="menuitem"
					class="context-menu-item"
					:title="ph.detail"
					@click="handleAction($event, 'insert-snippet', { text: ph.snippet, block: false })">
					<span class="menu-item-label">{{ ph.label }}</span>
				</button>
			</div>
		</div>

		<!-- 3d. Emoji einfügen -->
		<NcEmojiPicker class="context-menu-emoji-picker" @select="emoji => handleAction($event, 'insert-snippet', { text: emoji, block: false })">
			<div class="context-menu-item" role="menuitem">
				<span class="menu-item-icon"><EmoticonOutlineIcon :size="16" /></span>
				<span class="menu-item-label">{{ t('cocalculator', 'Insert emoji') }}</span>
			</div>
		</NcEmojiPicker>

		<!-- 4. BEFEHLE -->
		<div class="context-menu-separator" role="separator" />

		<button
			type="button"
			role="menuitem"
			class="context-menu-item"
			@click="handleAction($event, 'open-palette')">
			<span class="menu-item-icon"><SlashForwardIcon :size="16" /></span>
			<span class="menu-item-label">{{ t('cocalculator', 'Open command palette') }}</span>
			<span class="menu-item-shortcut">/</span>
		</button>
	</div>
</template>
