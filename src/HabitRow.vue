<script setup>
import { translate as t, translatePlural as n } from '@nextcloud/l10n'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TargetIcon from 'vue-material-design-icons/Target.vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import ChevronLeftIcon from 'vue-material-design-icons/ChevronLeft.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import CalendarMonthIcon from 'vue-material-design-icons/CalendarMonth.vue'
import CogOutlineIcon from 'vue-material-design-icons/CogOutline.vue'
import FireIcon from 'vue-material-design-icons/Fire.vue'
import PlusIcon from 'vue-material-design-icons/Plus.vue'
import KeyboardReturnIcon from 'vue-material-design-icons/KeyboardReturn.vue'
import DeleteOutlineIcon from 'vue-material-design-icons/DeleteOutline.vue'
import SettingsFormField from './SettingsFormField.vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcSelect from '@nextcloud/vue/components/NcSelect'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import InformationOutlineIcon from 'vue-material-design-icons/InformationOutline.vue'
import { copyText, flashResult } from './services/clipboard.js'
import { shouldDeferDialogEscape } from './services/modal-escape.js'
import {
	getMonthCalendar,
	getTimelineDates,
	getTimelineWeekGroups,
	calculateHabitStreak,
	getMetEntriesSet,
	getCurrentPeriodStatus,
	getPositiveStreakDaysSet,
	isDayInPositiveStreak,
	toISODate,
	evaluateHabit,
	getHabitPropertyList,
	habitTitleToVariableName,
	getISOWeek,
	getEntriesByWeek,
} from './services/habit-rows.js'
import { inflectedUnit } from './services/units.js'
import { monthName, monthNames, shortMonth, weekdays, displayDate, dateRange, dateTimeLabel, displayHabitUnit, formatDecimal } from './services/habit-display.js'
import { focusLineEdge } from './services/line-focus.js'
import { choiceInDirection } from './services/choice-navigation.js'

const props = defineProps({
	lineId: { type: String, required: true },
	title: { type: String, default: '' },
	entries: { type: [Object, Array], default: () => ({}) },
	options: { type: Object, default: () => ({}) },
	variableName: { type: String, default: '' },
	readonly: { type: Boolean, default: false },
})

const emit = defineEmits([
	'title',
	'toggle-date',
	'value-date',
	'toggle-count',
	'value-count',
	'add-count',
	'open-config',
	'add-below',
	'paragraph',
	'remove',
	'leave',
	'history',
])

const rowRef = ref(null)
const daysRowRef = ref(null)
const titleInput = ref(null)

const numCols = ref(14)
const offsetDays = ref(0)
let resizeObserver = null

function calculateFittingCols(available) {
	if (!available || available <= 0) return 7
	// Jede Tagesspalte hat mindestens 38px.
	// Ein N-Tage-Zeitstrahl kann sich auf bis zu ceil((N - 1) / 7) + 1 Kalenderwochen verteilen.
	// Jede Woche benötigt 6px Innenabstand (2 * 3px) und zwischen den Wochen liegt ein 8px Gap.
	let n = 7
	while (n < 60) {
		const next = n + 1
		const maxWeekCount = Math.ceil((next - 1) / 7) + 1
		const weekPadding = maxWeekCount * 6
		const gaps = (maxWeekCount - 1) * 8
		const needed = next * 38 + weekPadding + gaps
		if (needed > available) break
		n = next
	}
	return Math.max(7, Math.min(60, n))
}

function updateCols(width) {
	if (!width || width <= 0) return
	// Pagers links und rechts (je 28px) + Gaps (2 * 6px) = 68px, plus 2px Puffer gegen Subpixel-Rundung
	const available = Math.floor(width - 70)
	const nextCols = calculateFittingCols(available)
	if (nextCols !== numCols.value) {
		numCols.value = nextCols
	}
}

const activeWeekKey = ref(null)

function toggleWeek(key) {
	activeWeekKey.value = activeWeekKey.value === key ? null : key
}

function onWindowPointerDown(e) {
	if (editingIso.value || editingCountIndex.value >= 0) {
		if (!e.target?.closest?.('.habit-day-inline-input')) {
			commitInlineEdit()
		}
	}
	if (!activeWeekKey.value) return
	if (e.target?.closest?.('.habit-week-popover, .habit-week-badge-btn')) {
		return
	}
	activeWeekKey.value = null
}

function onDocumentKeydown(e) {
	if (e.key === 'Escape') {
		if (editingIso.value || editingCountIndex.value >= 0) {
			cancelInlineEdit()
			e.preventDefault()
			e.stopPropagation()
			return
		}
		if (activeWeekKey.value) {
			activeWeekKey.value = null
			e.preventDefault()
			e.stopPropagation()
			return
		}
		if (showMonthModal.value && !shouldDeferDialogEscape(e)) {
			showMonthModal.value = false
			e.preventDefault()
			e.stopPropagation()
			return
		}
		if (showInfoModal.value && !shouldDeferDialogEscape(e)) {
			showInfoModal.value = false
			e.preventDefault()
			e.stopPropagation()
		}
	}
}

onMounted(() => {
	window.addEventListener('pointerdown', onWindowPointerDown, true)
	document.addEventListener('keydown', onDocumentKeydown)
	rowRef.value?.addEventListener('habit-focus-field', onHabitFocusField)
	const targetEl = daysRowRef.value || rowRef.value
	if (targetEl && typeof ResizeObserver !== 'undefined') {
		const initialWidth = targetEl === daysRowRef.value
			? targetEl.clientWidth
			: Math.max(0, targetEl.clientWidth - 20)
		updateCols(initialWidth)
		resizeObserver = new ResizeObserver(entries => {
			for (const entry of entries) {
				const w = targetEl === daysRowRef.value
					? entry.contentRect.width
					: Math.max(0, entry.contentRect.width)
				updateCols(w)
			}
		})
		resizeObserver.observe(targetEl)
	}
})

onBeforeUnmount(() => {
	window.removeEventListener('pointerdown', onWindowPointerDown, true)
	document.removeEventListener('keydown', onDocumentKeydown)
	rowRef.value?.removeEventListener('habit-focus-field', onHabitFocusField)
	if (resizeObserver) {
		resizeObserver.disconnect()
		resizeObserver = null
	}
})

// Month modal state
const showMonthModal = ref(false)
const monthViewRef = ref(null)
const modalYear = ref(new Date().getFullYear())
const modalMonth = ref(new Date().getMonth() + 1) // 1..12

// Info / Help modal state
const showInfoModal = ref(false)
const infoContent = ref(null)

async function openInfoModal() {
	showInfoModal.value = true
	await nextTick()
	infoContent.value?.closest('[role="dialog"]')?.focus({ preventScroll: true })
}

async function copyProperty(item, event) {
	if (!item?.name) return
	const codeEl = (event?.currentTarget || event?.target)?.closest?.('tr')?.querySelector?.('.habit-info-code') || event?.target
	if (codeEl) flashResult(codeEl)
	await copyText(item.name).catch(() => {})
}

async function copyExample(example, event) {
	if (!example) return
	const target = (event?.currentTarget || event?.target)?.closest?.('.habit-example-code') || event?.currentTarget || event?.target
	if (target) flashResult(target)
	await copyText(example).catch(() => {})
}

const evaluatedHabit = computed(() => {
	const spec = {
		title: props.title,
		entries: props.entries,
		options: props.options,
	}
	return evaluateHabit(spec, new Date())
})

const effectiveVariableName = computed(() => {
	if (props.variableName && props.variableName !== 'tracker') return props.variableName
	if (props.title) {
		const derived = habitTitleToVariableName(props.title)
		if (derived) return derived
	}
	return props.variableName || 'tracker'
})

const propertyItems = computed(() => {
	return getHabitPropertyList(evaluatedHabit.value, effectiveVariableName.value)
})

const infoModalTitle = computed(() => {
	if (props.title) {
		return t('cocalculator', 'Variables and analysis: {name}', { name: props.title })
	}
	if (props.variableName) {
		return t('cocalculator', 'Variables and analysis: {name}', { name: props.variableName })
	}
	return t('cocalculator', 'Use this tracker in the sheet')
})

const exampleFormulas = computed(() => {
	const name = effectiveVariableName.value
	const list = [name]
	if (target.value) {
		list.push(`balken(${name}.quote; "Ziel"; "green")`)
		list.push(`verbleibend = ${name}.offen`)
	}
	list.push(`summe_monat = ${name}.monat`)
	list.push(`bonus = wenn(${name}.serie >= 5; 20 €; 0 €)`)
	return list
})

const mode = computed(() => props.options?.mode || (Array.isArray(props.entries) ? 'count' : 'week'))
const valueType = computed(() => props.options?.valueType || 'check')
const isNumeric = computed(() => valueType.value === 'number')
const target = computed(() => Number(props.options?.target) || null)
const targetPeriod = computed(() => props.options?.targetPeriod || (target.value ? (props.options?.targetDays ? 'days' : 'week') : null))
const targetDays = computed(() => Number(props.options?.targetDays) || 7)
const UNIT_EXPANSION_MAP = {
	'std.': 'Stunden',
	'std': 'Stunden',
	'stunde': 'Stunden',
	'stunden': 'Stunden',
	'h': 'Stunden',
	'min.': 'Minuten',
	'min': 'Minuten',
	'minute': 'Minuten',
	'minuten': 'Minuten',
	'km': 'Kilometer',
	'kilometer': 'Kilometer',
	'm': 'Meter',
	'meter': 'Meter',
	'l': 'Liter',
	'liter': 'Liter',
	'ml': 'Milliliter',
	'milliliter': 'Milliliter',
	'kg': 'Kilogramm',
	'kilogramm': 'Kilogramm',
	'g': 'Gramm',
	'gramm': 'Gramm',
	'kcal': 'Kalorien',
	'kalorien': 'Kalorien',
	'€': 'Euro',
	'euro': 'Euro',
}

const unit = computed(() => {
	const u = props.options?.unit
	if (props.options?.unitSingular) return u
	if (!u || u === 'none') return ''
	const expanded = UNIT_EXPANSION_MAP[u.trim().toLowerCase()]
	return expanded || u.trim()
})

function amountWithUnit(amount) {
	if (!unit.value) return String(amount)
	const singular = props.options?.unitSingular
	const label = singular ? inflectedUnit(unit.value, amount, singular) : displayHabitUnit(unit.value, amount)
	return `${amount} ${label}`
}

const timeline = computed(() => getTimelineDates(new Date(), numCols.value, offsetDays.value))
const timelineDays = computed(() => timeline.value.days.map(day => ({ ...day, weekdayName: weekdays[day.weekdayIndex] })))
const todayIso = computed(() => timeline.value.todayIso)
const isShifted = computed(() => offsetDays.value !== 0)

const metEntries = computed(() => getMetEntriesSet(props.entries, target.value, targetPeriod.value, targetDays.value, isNumeric.value))
const streakDays = computed(() => getPositiveStreakDaysSet(timelineDays.value, props.entries, target.value, targetPeriod.value, targetDays.value, isNumeric.value))
const currentStatus = computed(() => getCurrentPeriodStatus(props.entries, target.value, targetPeriod.value, targetDays.value, isNumeric.value, new Date()))
const weekGroups = computed(() => getTimelineWeekGroups(timelineDays.value, props.entries, props.options))
const streak = computed(() => calculateHabitStreak(props.entries, target.value, targetPeriod.value, targetDays.value, isNumeric.value, new Date()))
const streakLabel = computed(() => {
	if (streak.value <= 0) return ''
	if (targetPeriod.value === 'month') {
		return n('cocalculator', '%n month', '%n months', streak.value)
	}
	if (targetPeriod.value === 'days') {
		return n('cocalculator', '%n day', '%n days', streak.value)
	}
	return n('cocalculator', '%n week', '%n weeks', streak.value)
})

const countDone = computed(() => {
	if (!Array.isArray(props.entries)) return 0
	if (isNumeric.value) {
		return props.entries.reduce((sum, v) => sum + (Number(v) || 0), 0)
	}
	return props.entries.filter(Boolean).length
})

const isCountTargetMet = computed(() => {
	return target.value != null && target.value > 0 && countDone.value >= target.value
})

const targetPercent = computed(() => {
	if (!target.value || target.value <= 0) return 0
	const cur = currentStatus.value?.currentVal || (mode.value === 'count' ? countDone.value : 0)
	return Math.min(100, Math.max(0, Math.round((cur / target.value) * 100)))
})

const targetBadgeTooltip = computed(() => {
	if (!target.value || target.value <= 0) return ''
	const cur = currentStatus.value?.currentVal || (mode.value === 'count' ? countDone.value : 0)
	const pct = targetPercent.value
	if (cur >= target.value) {
		return t('cocalculator', 'Target reached: {current} of {target} ({percent}%)', { current: cur, target: amountWithUnit(target.value), percent: pct })
	}
	const diff = target.value - cur
	return t('cocalculator', 'Progress: {current} of {target} ({percent}%). {remaining} to go.', { current: cur, target: amountWithUnit(target.value), percent: pct, remaining: amountWithUnit(diff) })
})

const maxNumericValue = computed(() => {
	if (!isNumeric.value) return 0
	let max = 0
	if (Array.isArray(props.entries)) {
		for (const v of props.entries) {
			const n = Number(v) || 0
			if (n > max) max = n
		}
	} else if (props.entries && typeof props.entries === 'object') {
		for (const v of Object.values(props.entries)) {
			const n = Number(v) || 0
			if (n > max) max = n
		}
	}
	return max > 0 ? max : (target.value || 1)
})

function getDayIntensityStyle(_iso) {
	return null
}

function getCountIntensityStyle(_val) {
	return null
}

function formatDec(num) {
	return formatDecimal(num)
}

const enrichedWeekGroups = computed(() => {
	const days = timelineDays.value || []
	const weekMap = getEntriesByWeek(props.entries, isNumeric.value)
	const isNum = isNumeric.value
	const groups = []
	let current = null

	for (let i = 0; i < days.length; i++) {
		const day = days[i]
		const isoWeek = getISOWeek(day.date)
		const weekKey = `${isoWeek.year}-W${String(isoWeek.week).padStart(2, '0')}`

		if (!current || current.weekKey !== weekKey) {
			const stat = weekMap.get(weekKey)
			const val = isNum ? (stat?.sum || 0) : (stat?.count || 0)
			const activeDays = stat?.count || 0
			const isTargetMet = Boolean(target.value && targetPeriod.value === 'week' && val >= target.value)

			current = {
				weekKey,
				weekNumber: isoWeek.week,
				year: isoWeek.year,
				val,
				activeDays,
				isTargetMet,
				days: [],
			}
			groups.push(current)
		}
		current.days.push({
			...day,
			globalIndex: i,
		})
	}

	for (const g of groups) {
		const firstDay = g.days[0]
		const lastDay = g.days[g.days.length - 1]
		const range = dateRange(firstDay.iso, lastDay.iso)
		g.dateRange = range

		if (isNum) {
			const avg7 = formatDec(g.val / 7)
			const avgActive = g.activeDays > 0 ? formatDec(g.val / g.activeDays) : '0'
			g.sumText = amountWithUnit(g.val)
			g.avg7Text = t('cocalculator', 'Ø {value} / day', { value: amountWithUnit(avg7) })
			g.avgActiveText = g.activeDays > 0 ? t('cocalculator', 'Ø {value} / day', { value: amountWithUnit(avgActive) }) : '—'
			g.targetText = target.value && targetPeriod.value === 'week' ? `${g.val} / ${amountWithUnit(target.value)}` : ''
			g.ariaLabel = t('cocalculator', 'Week {week}, {range}: {sum}, weekly average {average}', { week: g.weekNumber, range, sum: g.sumText, average: g.avg7Text })
			if (g.activeDays > 0) g.ariaLabel += ' · ' + t('cocalculator', 'Recorded days: {average}', { average: g.avgActiveText })
		} else {
			const pct = Math.round((g.val / 7) * 100)
			g.sumText = t('cocalculator', '{count} of 7 days', { count: g.val })
			g.pctText = `${pct} %`
			g.targetText = target.value && targetPeriod.value === 'week' ? t('cocalculator', '{count} / {target} days', { count: g.val, target: target.value }) : ''
			g.ariaLabel = t('cocalculator', 'Week {week}, {range}: {sum} ({percent})', { week: g.weekNumber, range, sum: g.sumText, percent: g.pctText })
			if (g.isTargetMet) g.ariaLabel += ' · ' + t('cocalculator', 'Target reached')
		}
	}

	return groups
})

function getCountBoxTitle(index, val) {
	const num = index + 1
	const ts = props.options?.timestamps?.[index] || props.options?.timestamps?.[String(index)]
	const time = ts ? dateTimeLabel(ts) : ''
	if (isNumeric.value) {
		const value = Number(val) || 0
		if (!value) return t('cocalculator', 'Box {number}: no value yet', { number: num })
		const amount = amountWithUnit(value)
		return time ? t('cocalculator', 'Box {number}: {amount} (recorded {time})', { number: num, amount, time }) : t('cocalculator', 'Box {number}: {value}', { number: num, value: amount })
	}
	if (val && time) return t('cocalculator', 'Box {number}: done {time}', { number: num, time })
	return t('cocalculator', 'Box {number}: {value}', { number: num, value: val ? t('cocalculator', 'Done') : t('cocalculator', 'Not completed') })
}

const monthLabel = computed(() => monthName(modalYear.value, modalMonth.value))
const yearOptions = computed(() => {
	const currentYear = new Date().getFullYear()
	const startYear = currentYear - 8
	const endYear = currentYear + 1
	const years = []
	for (let y = startYear; y <= endYear; y++) {
		years.push(y)
	}
	if (!years.includes(modalYear.value)) {
		years.push(modalYear.value)
		years.sort((a, b) => a - b)
	}
	return years
})
const monthCalendar = computed(() => getMonthCalendar(modalYear.value, modalMonth.value))
const monthCalendarDays = computed(() => monthCalendar.value.days.filter(Boolean))
const monthStreakDays = computed(() => getPositiveStreakDaysSet(monthCalendarDays.value, props.entries, target.value, targetPeriod.value, targetDays.value, isNumeric.value))

function isMonthDayStreakMet(iso) {
	if (!target.value) return false
	return monthStreakDays.value.has(iso)
}

const modalMonthStats = computed(() => {
	const y = modalYear.value
	const m = modalMonth.value
	const prefix = `${y}-${String(m).padStart(2, '0')}`
	const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
	const isNum = valueType.value === 'number'

	const entries = props.entries && typeof props.entries === 'object' && !Array.isArray(props.entries)
		? props.entries
		: {}

	let sum = 0
	let activeDaysCount = 0
	for (const [iso, val] of Object.entries(entries)) {
		if (iso.startsWith(prefix) && val != null && val !== false && val !== 0 && val !== '') {
			activeDaysCount++
			sum += isNum ? (Number(val) || 0) : 1
		}
	}

	const weeksInMonth = daysInMonth / 7

	if (isNum) {
		const avgPerActiveDay = activeDaysCount > 0 ? Math.round((sum / activeDaysCount) * 10) / 10 : 0
		const avgPerWeek = Math.round((sum / weeksInMonth) * 10) / 10
		return {
			sum,
			activeDaysCount,
			sumText: amountWithUnit(sum),
			sumSubText: activeDaysCount > 0 ? n('cocalculator', '%n recorded day', '%n recorded days', activeDaysCount) : t('cocalculator', 'No entries'),
			avgText: activeDaysCount > 0 ? t('cocalculator', 'Ø {value} / day', { value: amountWithUnit(avgPerActiveDay) }) : '—',
			avgSubText: activeDaysCount > 0 ? t('cocalculator', 'Ø {value} / week', { value: amountWithUnit(avgPerWeek) }) : '',
		}
	} else {
		// Checkboxes
		const completedDays = unit.value ? amountWithUnit(sum) : n('cocalculator', '%n day', '%n days', sum)
		const avgPerWeek = Math.round((sum / weeksInMonth) * 10) / 10
		const quotePct = Math.round((sum / daysInMonth) * 100)
		return {
			sum,
			activeDaysCount: sum,
			sumText: completedDays,
			sumSubText: t('cocalculator', '{count} of {days} days', { count: sum, days: daysInMonth }),
			avgText: sum > 0 ? t('cocalculator', 'Ø {days} days / week', { days: avgPerWeek }) : '—',
			avgSubText: sum > 0 ? t('cocalculator', 'Completion rate: {percent}%', { percent: quotePct }) : '',
		}
	}
})

const placeholder = computed(() => props.readonly ? '' : 'Tracker')
const measure = computed(() => props.title || placeholder.value || '\u00a0')

watch(() => props.title, value => {
	if (titleInput.value && document.activeElement !== titleInput.value && titleInput.value.value !== value) {
		titleInput.value.value = value
	}
})

function prevDays() {
	commitInlineEdit()
	activeWeekKey.value = null
	offsetDays.value -= 7
}

function nextDays() {
	commitInlineEdit()
	activeWeekKey.value = null
	offsetDays.value += 7
}

function resetToToday() {
	commitInlineEdit()
	activeWeekKey.value = null
	offsetDays.value = 0
}

function openMonthModal() {
	commitInlineEdit()
	activeWeekKey.value = null
	const anchor = timeline.value.anchorDate
	modalYear.value = anchor.getFullYear()
	modalMonth.value = anchor.getMonth() + 1
	showMonthModal.value = true
	nextTick(() => {
		monthViewRef.value?.focus({ preventScroll: true })
	})
	setTimeout(() => {
		if (document.activeElement && document.activeElement.tagName === 'BUTTON' && monthViewRef.value?.contains(document.activeElement)) {
			monthViewRef.value?.focus({ preventScroll: true })
		}
	}, 280)
}

function prevMonth() {
	if (modalMonth.value === 1) {
		modalYear.value--
		modalMonth.value = 12
	} else {
		modalMonth.value--
	}
}

function nextMonth() {
	if (modalMonth.value === 12) {
		modalYear.value++
		modalMonth.value = 1
	} else {
		modalMonth.value++
	}
}

function getDayValue(iso) {
	if (!props.entries || typeof props.entries !== 'object' || Array.isArray(props.entries)) return null
	return props.entries[iso] ?? null
}

function getDayTitle(day) {
	const prefix = displayDate(day.iso)
	const val = getDayValue(day.iso)
	if (val != null && val !== false && val !== 0 && val !== '') {
		if (isNumeric.value) {
			return `${prefix}: ${amountWithUnit(val)}`
		}
		return `${prefix}: ${t('cocalculator', 'Done')}`
	}
	return `${prefix}: ${t('cocalculator', 'Not completed')}`
}

function isDayChecked(iso) {
	const val = getDayValue(iso)
	return val != null && val !== false && val !== 0 && val !== ''
}

function dayValueLabel(iso) {
	if (!isNumeric.value) return isDayChecked(iso) ? t('cocalculator', 'Checked') : t('cocalculator', 'Unchecked')
	const value = getDayValue(iso)
	if (value == null || value === '' || value === false) return t('cocalculator', 'No value')
	return amountWithUnit(value)
}

function isDayTargetMet(iso) {
	if (!isDayChecked(iso) || !target.value) return false
	return metEntries.value.has(iso) || streakDays.value.has(iso)
}

function isDayTargetUnmet(iso) {
	if (!isDayChecked(iso) || !target.value) return false
	return !isDayTargetMet(iso)
}

function isDayStreakMet(iso) {
	if (!target.value) return false
	return streakDays.value.has(iso)
}

function getStreakPosition(index) {
	const days = timelineDays.value
	if (!days || index < 0 || index >= days.length) return null
	const currentIso = days[index]?.iso
	if (!currentIso || !isDayStreakMet(currentIso)) return null

	const prevDay = days[index - 1]
	const nextDay = days[index + 1]

	const hasPrev = Boolean(prevDay && isDayStreakMet(prevDay.iso))
	const hasNext = Boolean(nextDay && isDayStreakMet(nextDay.iso))

	if (!hasPrev && !hasNext) return 'single'
	if (!hasPrev && hasNext) return 'start'
	if (hasPrev && !hasNext) return 'end'
	return 'middle'
}

function hasStreakBridgeNext(day, dIdx, week) {
	if (!isDayStreakMet(day.iso)) return false
	if (dIdx !== week.days.length - 1) return false
	const nextDay = timelineDays.value[day.globalIndex + 1]
	return Boolean(nextDay && isDayStreakMet(nextDay.iso))
}


const editingIso = ref(null)
const editingCountIndex = ref(-1)
const editingInput = ref('')
const inlineInputEl = ref(null)
let blurTimeout = null

function setInlineInputRef(el) {
	if (el) {
		inlineInputEl.value = el
	}
}

const inlineInputStyle = computed(() => {
	const isCount = editingCountIndex.value >= 0
	const baseSize = isCount ? 32 : 30
	const str = String(editingInput.value ?? '')
	// Bis zu 2 Zeichen bleibt das Feld exakt quadratisch (30x30 bzw. 32x32), passend zur Box
	const width = str.length <= 2
		? baseSize
		: Math.min(100, Math.max(baseSize, baseSize + (str.length - 2) * 9))
	return {
		width: `${width}px`,
		height: `${baseSize}px`,
	}
})

function getDayValClass(val) {
	if (val == null || val === '') return 'is-empty'
	const str = String(val)
	if (str.length >= 4) return 'is-long'
	if (str.length >= 3) return 'is-medium'
	return ''
}

function formatDayDisplayVal(val) {
	if (val == null || val === '' || val === 0 || val === false) return '—'
	return String(val)
}

function focusInlineInput() {
	if (blurTimeout) {
		clearTimeout(blurTimeout)
		blurTimeout = null
	}
	nextTick(() => {
		const container = showMonthModal.value ? monthViewRef.value : rowRef.value
		const el = container?.querySelector('.habit-day-inline-input')
			|| inlineInputEl.value
		if (el instanceof HTMLInputElement) {
			inlineInputEl.value = el
			el.focus()
			el.select()
		}
	})
}

function startInlineEditForDate(iso) {
	if (props.readonly) return
	if (blurTimeout) {
		clearTimeout(blurTimeout)
		blurTimeout = null
	}
	activeWeekKey.value = null
	editingIso.value = iso
	editingCountIndex.value = -1
	const current = getDayValue(iso)
	editingInput.value = (current != null && current !== '' && current !== 0 && current !== false) ? String(current) : ''
	focusInlineInput()
}

function startInlineEditForCount(index) {
	if (props.readonly) return
	if (blurTimeout) {
		clearTimeout(blurTimeout)
		blurTimeout = null
	}
	activeWeekKey.value = null
	editingIso.value = null
	editingCountIndex.value = index
	const list = Array.isArray(props.entries) ? props.entries : []
	const current = list[index]
	editingInput.value = (current != null && current !== 0 && current !== '' && current !== false) ? String(current) : ''
	focusInlineInput()
}

function closeInlineEdit() {
	if (blurTimeout) {
		clearTimeout(blurTimeout)
		blurTimeout = null
	}
	editingIso.value = null
	editingCountIndex.value = -1
	editingInput.value = ''
	inlineInputEl.value = null
}

function cancelInlineEdit() {
	const container = showMonthModal.value ? monthViewRef.value : rowRef.value
	const selector = editingCountIndex.value >= 0 ? `.habit-count-check[data-index="${editingCountIndex.value}"]` : `.habit-day-check[data-iso="${editingIso.value}"]`
	closeInlineEdit()
	nextTick(() => container?.querySelector(selector)?.focus())
}

function commitInlineEdit(andNavigate = null) {
	if (blurTimeout) {
		clearTimeout(blurTimeout)
		blurTimeout = null
	}
	if (!editingIso.value && editingCountIndex.value < 0) return

	const currentIso = editingIso.value
	const currentCountIndex = editingCountIndex.value
	const raw = String(editingInput.value ?? '').trim().replace(',', '.')

	let cleanVal = 0
	if (raw !== '') {
		const num = Number(raw)
		if (isNaN(num) || num < 0) {
			if (andNavigate === 'next') {
				navigateToNextField(currentIso, currentCountIndex)
			} else if (andNavigate === 'prev') {
				navigateToPrevField(currentIso, currentCountIndex)
			} else if (andNavigate === 'stay') {
				// edit continues elsewhere
			} else {
				closeInlineEdit()
			}
			return
		}
		cleanVal = num
	}

	if (currentCountIndex >= 0) {
		const list = Array.isArray(props.entries) ? props.entries : []
		const prevVal = Number(list[currentCountIndex]) || 0
		if (cleanVal !== prevVal) {
			emit('value-count', currentCountIndex, cleanVal)
		}
	} else if (currentIso) {
		const prevVal = Number(getDayValue(currentIso)) || 0
		if (cleanVal !== prevVal) {
			emit('value-date', currentIso, cleanVal)
		}
	}

	if (andNavigate === 'next') {
		navigateToNextField(currentIso, currentCountIndex)
	} else if (andNavigate === 'prev') {
		navigateToPrevField(currentIso, currentCountIndex)
	} else if (andNavigate === 'stay') {
		// edit continues elsewhere
	} else {
		closeInlineEdit()
	}
}

function focusFirstField() {
	if (props.readonly) return false
	if (mode.value === 'count') {
		const total = Array.isArray(props.entries) ? props.entries.length : 0
		if (total > 0) {
			if (valueType.value === 'number') {
				startInlineEditForCount(0)
				return true
			}
			const btn = rowRef.value?.querySelector('.habit-count-check')
			if (btn instanceof HTMLElement) {
				btn.focus()
				return true
			}
		} else {
			const addBtn = rowRef.value?.querySelector('.habit-add-count-btn')
			if (addBtn instanceof HTMLElement) {
				addBtn.focus()
				return true
			}
		}
	} else {
		const days = timelineDays.value || []
		if (days.length > 0) {
			if (valueType.value === 'number') {
				startInlineEditForDate(days[0].iso)
				return true
			}
			const btn = rowRef.value?.querySelector('.habit-day-check')
			if (btn instanceof HTMLElement) {
				btn.focus()
				return true
			}
		}
	}
	return false
}

function focusLastField() {
	if (props.readonly) return false
	if (mode.value === 'count') {
		const total = Array.isArray(props.entries) ? props.entries.length : 0
		if (total > 0) {
			const lastIdx = total - 1
			if (valueType.value === 'number') {
				startInlineEditForCount(lastIdx)
				return true
			}
			const all = rowRef.value?.querySelectorAll('.habit-count-check')
			const btn = all && all.length > 0 ? all[all.length - 1] : null
			if (btn instanceof HTMLElement) {
				btn.focus()
				return true
			}
		} else {
			const addBtn = rowRef.value?.querySelector('.habit-add-count-btn')
			if (addBtn instanceof HTMLElement) {
				addBtn.focus()
				return true
			}
		}
	} else {
		const days = timelineDays.value || []
		if (days.length > 0) {
			const lastDay = days[days.length - 1]
			if (valueType.value === 'number') {
				startInlineEditForDate(lastDay.iso)
				return true
			}
			const all = rowRef.value?.querySelectorAll('.habit-day-check')
			const btn = all && all.length > 0 ? all[all.length - 1] : null
			if (btn instanceof HTMLElement) {
				btn.focus()
				return true
			}
		}
	}
	return false
}

function onHabitFocusField(event) {
	event.preventDefault()
	const pos = event.detail?.position
	if (pos === 'last') {
		focusLastField()
	} else if (pos === 'first') {
		focusFirstField()
	}
}

function navigateToNextField(currentIso, currentCountIndex) {
	if (currentCountIndex >= 0) {
		const total = Array.isArray(props.entries) ? props.entries.length : 0
		if (currentCountIndex + 1 < total) {
			startInlineEditForCount(currentCountIndex + 1)
		} else {
			closeInlineEdit()
			emit('leave', 1)
		}
		return
	}

	if (currentIso) {
		const days = showMonthModal.value ? monthCalendarDays.value : (timelineDays.value || [])
		const idx = days.findIndex(d => d.iso === currentIso)
		if (idx >= 0 && idx + 1 < days.length) {
			startInlineEditForDate(days[idx + 1].iso)
		} else {
			closeInlineEdit()
			if (showMonthModal.value) monthViewRef.value?.closest('[role="dialog"]')?.querySelector('.dialog__actions button')?.focus()
			else emit('leave', 1)
		}
	}
}

function navigateToPrevField(currentIso, currentCountIndex) {
	if (currentCountIndex >= 0) {
		if (currentCountIndex - 1 >= 0) {
			startInlineEditForCount(currentCountIndex - 1)
		} else {
			closeInlineEdit()
			if (titleInput.value) {
				focusControl(titleInput.value, 'end')
				titleInput.value.select()
			} else if (document.activeElement instanceof HTMLElement) {
				document.activeElement.blur()
			}
		}
		return
	}

	if (currentIso) {
		const days = showMonthModal.value ? monthCalendarDays.value : (timelineDays.value || [])
		const idx = days.findIndex(d => d.iso === currentIso)
		if (idx > 0) {
			startInlineEditForDate(days[idx - 1].iso)
		} else {
			closeInlineEdit()
			if (showMonthModal.value) {
				monthViewRef.value?.querySelector('.month-select input')?.focus()
			} else if (titleInput.value) {
				focusControl(titleInput.value, 'end')
				titleInput.value.select()
			} else if (document.activeElement instanceof HTMLElement) {
				document.activeElement.blur()
			}
		}
	}
}

function onInlineInputKeydown(e) {
	if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
	if (e.key === 'Enter') {
		e.preventDefault()
		e.stopPropagation()
		commitInlineEdit('next')
		return
	}

	if (e.key === 'Tab') {
		e.preventDefault()
		e.stopPropagation()
		commitInlineEdit(e.shiftKey ? 'prev' : 'next')
		return
	}

	if (e.key === 'ArrowRight' && !e.shiftKey && e.target.selectionStart === e.target.selectionEnd && e.target.selectionEnd === e.target.value.length) {
		e.preventDefault()
		e.stopPropagation()
		commitInlineEdit('next')
		return
	}

	if (e.key === 'ArrowLeft' && !e.shiftKey && e.target.selectionStart === e.target.selectionEnd && e.target.selectionStart === 0) {
		e.preventDefault()
		e.stopPropagation()
		commitInlineEdit('prev')
		return
	}

	if (e.key === 'ArrowUp' && !e.shiftKey) {
		e.preventDefault()
		e.stopPropagation()
		if (showMonthModal.value) {
			const days = monthCalendarDays.value
			const idx = days.findIndex(d => d.iso === editingIso.value)
			if (idx >= 7) {
				commitInlineEdit('stay')
				startInlineEditForDate(days[idx - 7].iso)
				return
			}
			commitInlineEdit()
			monthViewRef.value?.querySelector('.month-select input')?.focus()
			return
		}
		commitInlineEdit()
		nextTick(() => {
			if (titleInput.value) {
				focusControl(titleInput.value, 'end')
				titleInput.value.select()
			}
		})
		return
	}

	if (e.key === 'ArrowDown' && !e.shiftKey) {
		e.preventDefault()
		e.stopPropagation()
		if (showMonthModal.value) {
			const days = monthCalendarDays.value
			const idx = days.findIndex(d => d.iso === editingIso.value)
			if (idx >= 0 && idx + 7 < days.length) {
				commitInlineEdit('stay')
				startInlineEditForDate(days[idx + 7].iso)
				return
			}
			commitInlineEdit()
			monthViewRef.value?.closest('[role="dialog"]')?.querySelector('.dialog__actions button')?.focus()
			return
		}
		commitInlineEdit()
		emit('leave', 1)
		return
	}

	if (e.key === 'Escape') {
		e.preventDefault()
		e.stopPropagation()
		cancelInlineEdit()
		return
	}
}

function onInlineInputBlur() {
	if (blurTimeout) clearTimeout(blurTimeout)
	blurTimeout = setTimeout(() => {
		blurTimeout = null
		if (editingIso.value || editingCountIndex.value >= 0) {
			const active = document.activeElement
			if (!active || !active.classList?.contains?.('habit-day-inline-input')) {
				commitInlineEdit()
			}
		}
	}, 120)
}

function handleDateClick(iso, event = null) {
	if (props.readonly) return
	activeWeekKey.value = null
	if (valueType.value === 'number') {
		if (editingIso.value && editingIso.value !== iso) {
			commitInlineEdit('stay')
		}
		startInlineEditForDate(iso)
	} else {
		if (event?.currentTarget instanceof HTMLElement) {
			event.currentTarget.focus()
		}
		emit('toggle-date', iso)
	}
}

function handleCountClick(index, event = null) {
	if (props.readonly) return
	activeWeekKey.value = null
	if (valueType.value === 'number') {
		if (editingCountIndex.value >= 0 && editingCountIndex.value !== index) {
			commitInlineEdit('stay')
		}
		startInlineEditForCount(index)
	} else {
		if (event?.currentTarget instanceof HTMLElement) {
			event.currentTarget.focus()
		}
		emit('toggle-count', index)
	}
}

function onDayButtonKeydown(event, iso) {
	if (props.readonly || event.altKey || event.ctrlKey || event.metaKey) return
	if (showMonthModal.value && !event.shiftKey && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
		const buttons = [...monthViewRef.value.querySelectorAll('.habit-day-check:not(:disabled)')]
		const index = buttons.indexOf(event.currentTarget)
		const next = choiceInDirection(buttons.map(button => button.getBoundingClientRect()), index, event.key)
		event.preventDefault()
		event.stopPropagation()
		buttons[next]?.focus()
		return
	}
	if (event.key === 'Backspace' || event.key === 'Delete') {
		event.preventDefault()
		event.stopPropagation()
		if (valueType.value === 'number') {
			if (getDayValue(iso)) {
				emit('value-date', iso, 0)
			}
		} else {
			if (isDayChecked(iso)) {
				emit('toggle-date', iso)
				nextTick(() => {
					if (event.target instanceof HTMLElement) {
						event.target.focus()
					}
				})
			}
		}
		return
	}
}

function onCountButtonKeydown(event, index) {
	if (props.readonly || event.altKey || event.ctrlKey || event.metaKey) return
	if (event.key === 'Backspace' || event.key === 'Delete') {
		event.preventDefault()
		event.stopPropagation()
		const list = Array.isArray(props.entries) ? props.entries : []
		if (valueType.value === 'number') {
			if (list[index]) {
				emit('value-count', index, 0)
			}
		} else {
			if (Boolean(list[index])) {
				emit('toggle-count', index)
				nextTick(() => {
					if (event.target instanceof HTMLElement) {
						event.target.focus()
					}
				})
			}
		}
		return
	}
}

function focusControl(control, caret) {
	if (!(control instanceof HTMLElement) || control.disabled) return false
	control.focus()
	if (control instanceof HTMLInputElement) {
		const pos = caret === 'end' ? control.value.length : 0
		control.setSelectionRange(pos, pos)
	}
	return document.activeElement === control
}

const TITLE_ACTIONS = '.habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn'

function titleSessionOpen() {
	const active = document.activeElement
	const wrap = titleInput.value?.closest('.habit-title-wrap')
	if (!(active instanceof HTMLElement) || !wrap?.contains(active)) return false
	return active === titleInput.value || !!active.closest(TITLE_ACTIONS)
}

function toggleTitle() {
	if (titleSessionOpen()) {
		document.activeElement?.blur()
		return
	}
	focusControl(titleInput.value, 'end')
}

function controlKind(control) {
	if (control?.classList.contains('habit-delete-btn')) return 'delete'
	if (control?.classList.contains('habit-paragraph-btn')) return 'paragraph'
	if (control?.classList.contains('habit-add-btn')) return 'plus'
	if (control?.classList.contains('habit-info-btn')) return 'info'
	if (control?.classList.contains('habit-settings-btn')) return 'settings'
	return 'title'
}

function focusNeighbor(from, direction) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	return focusLineEdge(sibling, direction < 0 ? 'end' : 'start')
}

function focusAdjacentHabit(from, direction, kind) {
	const line = from?.closest?.('.cm-line')
	const sibling = direction < 0 ? line?.previousElementSibling : line?.nextElementSibling
	const row = sibling?.querySelector?.('.cocalculator-habit-row')
	if (!row) return false
	const selector = kind === 'delete' ? '.habit-delete-btn' : kind === 'paragraph' ? '.habit-paragraph-btn' : kind === 'plus' ? '.habit-add-btn' : kind === 'info' ? '.habit-info-btn' : kind === 'settings' ? '.habit-settings-btn' : ''
	return selector ? focusControl(row.querySelector(selector)) : false
}

const TITLE_CONTROLS = '.habit-title, .habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn'

function moveWithArrows(event) {
	if (props.readonly || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return false
	const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
	const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown'
	if (!horizontal && !vertical) return false
	const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
	const direction = forward ? 1 : -1
	const title = event.target instanceof HTMLInputElement && event.target.classList.contains('habit-title') ? event.target : null
	const button = event.target instanceof Element ? event.target.closest('.habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn') : null
	const dayBtn = event.target instanceof Element ? event.target.closest('.habit-day-check, .habit-count-check') : null
	if (!title && !button && !dayBtn) return false
	if (dayBtn) {
		const row = event.currentTarget
		if (vertical) {
			event.preventDefault()
			if (!forward) {
				if (titleInput.value) {
					focusControl(titleInput.value, 'end')
					titleInput.value.select()
				}
				return true
			} else {
				emit('leave', 1)
				return true
			}
		}
		if (horizontal) {
			const container = dayBtn.closest('.cocalculator-habit-month-modal, .habit-month-modal') || row
			const buttons = [...container.querySelectorAll(mode.value === 'count' ? '.habit-count-check' : '.habit-day-check')].filter(btn => btn instanceof HTMLElement && !btn.disabled)
			const idx = buttons.indexOf(dayBtn)
			if (idx < 0) return false
			event.preventDefault()
			if (forward) {
				if (idx + 1 < buttons.length) {
					buttons[idx + 1].focus()
				} else {
					emit('leave', 1)
				}
				return true
			} else {
				if (idx > 0) {
					buttons[idx - 1].focus()
				} else {
					if (titleInput.value) {
						focusControl(titleInput.value, 'end')
						titleInput.value.select()
					}
				}
				return true
			}
		}
		return false
	}
	const current = title || button
	if (vertical && forward && current === title) {
		event.preventDefault()
		if (focusFirstField()) return true
		if (!focusNeighbor(event.currentTarget, direction)) emit('leave', direction)
		return true
	}
	if (horizontal && title) {
		const collapsed = title.selectionStart != null && title.selectionStart === title.selectionEnd
		const atStart = collapsed && title.selectionStart === 0
		const atEnd = collapsed && title.selectionStart === title.value.length
		if (forward ? !atEnd : !atStart) return false
	}
	if (horizontal) {
		const row = event.currentTarget
		const controls = [titleInput.value, row.querySelector('.habit-settings-btn'), row.querySelector('.habit-info-btn'), row.querySelector('.habit-add-btn'), row.querySelector('.habit-paragraph-btn'), row.querySelector('.habit-delete-btn')].filter(control => control instanceof HTMLElement && !control.disabled)
		const index = controls.indexOf(current)
		if (index < 0) return false
		const neighbor = controls[index + direction]
		event.preventDefault()
		if (neighbor instanceof HTMLInputElement) {
			focusControl(neighbor, forward ? 'start' : 'end')
		} else if (neighbor instanceof HTMLElement) {
			neighbor.focus()
		} else if (!focusNeighbor(row, direction)) {
			emit('leave', direction)
		}
		return true
	}
	event.preventDefault()
	const kind = controlKind(current)
	const continues = kind === 'settings' || kind === 'info' || kind === 'plus' || kind === 'paragraph' || kind === 'delete'
	if (continues && focusAdjacentHabit(event.currentTarget, direction, kind)) return true
	if (!focusNeighbor(event.currentTarget, direction)) emit('leave', direction)
	return true
}

function keydown(event) {
	if (moveWithArrows(event)) return
	const dayBtn = event.target instanceof Element ? event.target.closest('.habit-day-check, .habit-count-check') : null
	if (dayBtn && (event.key === 'Backspace' || event.key === 'Delete') && !props.readonly && !event.altKey && !event.ctrlKey && !event.metaKey) {
		event.preventDefault()
		const iso = dayBtn.dataset?.iso
		const countIdx = dayBtn.dataset?.index != null && dayBtn.dataset.index !== '' ? Number(dayBtn.dataset.index) : -1
		if (countIdx >= 0) {
			const list = Array.isArray(props.entries) ? props.entries : []
			if (valueType.value === 'number') {
				if (list[countIdx]) emit('value-count', countIdx, 0)
			} else {
				if (Boolean(list[countIdx])) {
					emit('toggle-count', countIdx)
					nextTick(() => { if (dayBtn instanceof HTMLElement) dayBtn.focus() })
				}
			}
		} else if (iso) {
			if (valueType.value === 'number') {
				if (getDayValue(iso)) emit('value-date', iso, 0)
			} else {
				if (isDayChecked(iso)) {
					emit('toggle-date', iso)
					nextTick(() => { if (dayBtn instanceof HTMLElement) dayBtn.focus() })
				}
			}
		}
		return
	}
	const button = event.target instanceof Element ? event.target.closest('.habit-settings-btn, .habit-info-btn, .habit-add-btn, .habit-paragraph-btn, .habit-delete-btn, .habit-icon-btn') : null
	if (button && (event.key === 'Enter' || event.key === ' ') && !event.altKey && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
		event.preventDefault()
		button.click()
		return
	}
	if ((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
		event.preventDefault()
		emit('history', event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
	} else if (event.key === 'Enter' && event.target === titleInput.value) {
		event.preventDefault()
		emit('leave')
	} else if (event.key === 'Escape') {
		if (activeWeekKey.value) {
			activeWeekKey.value = null
			event.preventDefault()
			event.stopPropagation()
			return
		}
		if (editingIso.value || editingCountIndex.value >= 0) {
			cancelInlineEdit()
			event.preventDefault()
			event.stopPropagation()
			return
		}
		const focused = event.target instanceof HTMLElement ? event.target.closest(TITLE_CONTROLS) : null
		if (!focused) return
		event.preventDefault()
		focused.blur()
	}
}

defineExpose({
	focus: () => {
		titleInput.value?.focus()
		titleInput.value?.select()
	},
	focusFirstField,
	focusLastField,
})
</script>

<template>
	<div
		ref="rowRef"
		class="cocalculator-habit-row"
		:data-habit-line="lineId"
		@keydown.stop="keydown"
		@copy.stop
		@cut.stop
		@paste.stop
		@beforeinput.stop>
		<!-- Zeile 1: Titel und Aktionen/Navigation -->
		<div class="habit-header-row">
			<div class="habit-title-wrap">
				<button
					v-if="!readonly"
					type="button"
					class="habit-icon-btn"
					@mousedown.prevent
					@click="toggleTitle"
					:title="t('cocalculator', 'Edit tracker label')"
					:aria-label="t('cocalculator', 'Edit tracker label')"
					tabindex="-1">
					<TargetIcon :size="20" aria-hidden="true" />
				</button>
				<TargetIcon v-else class="habit-icon" :size="20" aria-hidden="true" />
				<span class="habit-title-field element-title-field">
					<span class="habit-title-measure" aria-hidden="true">{{ measure }}</span>
					<NcTextField
						:ref="field => titleInput = field?.$el.querySelector('input')"
						class="element-title-editor"
						input-class="habit-title"
						:label="t('cocalculator', 'Label')"
						type="text"
						:model-value="title"
						:readonly="readonly"
						:placeholder="placeholder"
						:title="readonly ? (title || placeholder) : t('cocalculator', 'Edit tracker label')"
						maxlength="180"
						autocomplete="off"
						spellcheck="false"
						:aria-label="t('cocalculator', 'Tracker label')"
						@input="emit('title', $event.target.value)" />
				</span>
				<span v-if="!readonly" class="habit-title-actions">
					<button
						type="button"
						class="habit-settings-btn"
						:title="t('cocalculator', 'Edit tracker')"
						:aria-label="t('cocalculator', 'Edit tracker')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('open-config')">
						<CogOutlineIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="habit-info-btn"
						:title="t('cocalculator', 'Variables and calculations for this sheet')"
						:aria-label="t('cocalculator', 'Variables and calculations for this sheet')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="openInfoModal">
						<InformationOutlineIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="habit-add-btn"
						:title="t('cocalculator', 'Add tracker below')"
						:aria-label="t('cocalculator', 'Add tracker below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('add-below')">
						<PlusIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="habit-paragraph-btn"
						:title="t('cocalculator', 'Insert paragraph below')"
						:aria-label="t('cocalculator', 'Insert paragraph below')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('paragraph')">
						<KeyboardReturnIcon :size="18" aria-hidden="true" />
					</button>
					<button
						type="button"
						class="habit-delete-btn"
						:title="t('cocalculator', 'Delete tracker')"
						:aria-label="t('cocalculator', 'Delete tracker')"
						tabindex="0"
						@mousedown.prevent
						@click.stop="emit('remove')">
						<DeleteOutlineIcon :size="18" aria-hidden="true" />
					</button>
				</span>
			</div>

			<div class="habit-header-actions">
				<template v-if="mode === 'week'">
					<span
						v-if="target && targetPeriod === 'days'"
						class="habit-target-badge"
						:class="{ 'is-target-met': currentStatus.isMet }"
						:title="targetBadgeTooltip">
						<span class="habit-target-progress-fill" :style="{ width: targetPercent + '%' }" />
						<span class="habit-target-content">
							{{ t('cocalculator', 'Target: {amount} in {days} days', { amount: amountWithUnit(target), days: targetDays }) }}<span v-if="currentStatus.label" class="habit-target-status"> ({{ currentStatus.label }} • {{ targetPercent }}%)</span>
						</span>
					</span>
					<span
						v-else-if="target && targetPeriod === 'week'"
						class="habit-target-badge"
						:class="{ 'is-target-met': currentStatus.isMet }"
						:title="targetBadgeTooltip">
						<span class="habit-target-progress-fill" :style="{ width: targetPercent + '%' }" />
						<span class="habit-target-content">
							{{ t('cocalculator', 'Target: {amount} / week', { amount: amountWithUnit(target) }) }}<span v-if="currentStatus.label" class="habit-target-status"> ({{ currentStatus.label }} • {{ targetPercent }}%)</span>
						</span>
					</span>
					<span
						v-else-if="target && targetPeriod === 'month'"
						class="habit-target-badge"
						:class="{ 'is-target-met': currentStatus.isMet }"
						:title="targetBadgeTooltip">
						<span class="habit-target-progress-fill" :style="{ width: targetPercent + '%' }" />
						<span class="habit-target-content">
							{{ t('cocalculator', 'Target: {amount} / month', { amount: amountWithUnit(target) }) }}<span v-if="currentStatus.label" class="habit-target-status"> ({{ currentStatus.label }} • {{ targetPercent }}%)</span>
						</span>
					</span>
					<span
						v-else-if="target && targetPeriod === 'total'"
						class="habit-target-badge"
						:class="{ 'is-target-met': currentStatus.isMet }"
						:title="targetBadgeTooltip">
						<span class="habit-target-progress-fill" :style="{ width: targetPercent + '%' }" />
						<span class="habit-target-content">
							{{ t('cocalculator', 'Target: {amount} overall', { amount: amountWithUnit(target) }) }}<span v-if="currentStatus.label" class="habit-target-status"> ({{ currentStatus.label }} • {{ targetPercent }}%)</span>
						</span>
					</span>

					<span
						v-if="streak > 0"
						class="habit-streak-badge"
						:title="targetPeriod === 'days' ? n('cocalculator', 'Streak: %n day!', 'Streak: %n days!', streak) : t('cocalculator', 'Target reached for {streak} in a row!', { streak: streakLabel })">
						<FireIcon :size="14" class="habit-fire-icon" />
						{{ streakLabel }}
					</span>

					<button
						v-if="isShifted"
						type="button"
						class="habit-jump-today-btn"
						:title="t('cocalculator', 'Go to today')"
						:aria-label="t('cocalculator', 'Go to today')"
						@mousedown.prevent
						@click="resetToToday">
						{{ t('cocalculator', 'Today') }}
					</button>

					<button
						type="button"
						class="habit-action-btn habit-calendar-btn"
						:title="t('cocalculator', 'Open month view')"
						:aria-label="t('cocalculator', 'Open month view')"
						@mousedown.prevent
						@click="openMonthModal">
						<CalendarMonthIcon :size="16" />
					</button>
				</template>

				<template v-else-if="mode === 'count'">
					<span
						v-if="target"
						class="habit-target-badge"
						:class="{ 'is-target-met': isCountTargetMet }"
						:title="targetBadgeTooltip">
						<span class="habit-target-progress-fill" :style="{ width: targetPercent + '%' }" />
						<span class="habit-target-content">
							{{ t('cocalculator', 'Target: {amount}', { amount: amountWithUnit(target) }) }} ({{ countDone }}/{{ target }} • {{ targetPercent }}%<template v-if="isCountTargetMet"> ✓</template>)
						</span>
					</span>
				</template>
			</div>
		</div>

		<!-- Zeile 2: Timeline mit Pager links und rechts und Wochenblöcken -->
		<div ref="daysRowRef" class="habit-days-row" :class="{ 'is-count-mode': mode === 'count' }">
			<template v-if="mode === 'week'">
				<button
					type="button"
					class="habit-strip-pager prev"
					:title="t('cocalculator', 'Back 7 days')"
					:aria-label="t('cocalculator', 'Back 7 days')"
					@mousedown.prevent
					@click="prevDays">
					<ChevronLeftIcon :size="16" />
				</button>

				<div class="habit-strip-grid">
					<div
						v-for="week in enrichedWeekGroups"
						:key="week.weekKey"
						class="habit-week-group"
						:style="{ '--habit-week-days': week.days.length }"
						:class="{
							'is-open': activeWeekKey === week.weekKey,
							'is-target-met': week.isTargetMet,
						}">
						<!-- Tage der Woche -->
						<div class="habit-week-days">
							<div
								v-for="(day, dIdx) in week.days"
								:key="day.iso"
								class="habit-day-col"
								:data-day-iso="day.iso"
								:class="{
									'is-today': day.isToday,
									'is-future': day.isFuture,
									'is-checked': isDayChecked(day.iso),
									'is-streak-met': isDayStreakMet(day.iso),
									'is-streak-start': getStreakPosition(day.globalIndex) === 'start',
									'is-streak-end': getStreakPosition(day.globalIndex) === 'end',
									'is-streak-middle': getStreakPosition(day.globalIndex) === 'middle',
									'is-streak-single': getStreakPosition(day.globalIndex) === 'single',
									'is-streak-bridge-next': hasStreakBridgeNext(day, dIdx, week),
								}">
								<!-- Oben: Wochentag -->
								<span class="habit-day-name">{{ day.weekdayName }}</span>

								<!-- Mitte: Checkbox / Eingabe -->
								<div class="habit-day-box-wrap">
									<button
										type="button"
										class="habit-day-check"
										:data-iso="day.iso"
										:class="{
											'is-checked': isDayChecked(day.iso),
											'is-target-met': isDayTargetMet(day.iso),
											'is-target-unmet': isDayTargetUnmet(day.iso),
											'is-today': day.isToday,
											'is-future': day.isFuture,
											'is-editing': editingIso === day.iso,
										}"
										:style="getDayIntensityStyle(day.iso)"
										:disabled="readonly"
										:title="getDayTitle(day)"
										:aria-label="`${day.weekdayName}, ${day.dayOfMonth}.: ${dayValueLabel(day.iso)}`"
										@click="handleDateClick(day.iso, $event)"
										@keydown="onDayButtonKeydown($event, day.iso)">
										<template v-if="valueType === 'number'">
											<span class="habit-day-val" :class="getDayValClass(getDayValue(day.iso))">{{ formatDayDisplayVal(getDayValue(day.iso)) }}</span>
										</template>
										<template v-else>
											<CheckIcon v-if="isDayChecked(day.iso)" :size="16" class="habit-check-icon" />
										</template>
									</button>

									<input
										v-if="editingIso === day.iso"
										:ref="setInlineInputRef"
										v-model="editingInput"
										type="text"
										inputmode="decimal"
										class="habit-day-inline-input"
										:style="inlineInputStyle"
										:aria-label="t('cocalculator', 'Enter daily value')"
										@click.stop
										@keydown="onInlineInputKeydown"
										@blur="onInlineInputBlur" />
								</div>

								<!-- Unten: Datum (z. B. 05.) -->
								<span
									class="habit-day-date"
									:class="{ 'is-first-of-month': day.isFirstOfMonth }">
									{{ day.isFirstOfMonth ? `${day.dayOfMonth}. ${shortMonth[day.month - 1]}` : `${String(day.dayOfMonth).padStart(2, '0')}.` }}
								</span>
							</div>
						</div>

						<!-- Wochen-Footer: Durchgehende Linie unten & Badge -->
						<div class="habit-week-footer" :class="{ 'is-single-day': week.days.length < 2 }">
							<div class="habit-week-bracket">
								<span class="habit-bracket-line" aria-hidden="true" />
								<button
									type="button"
									class="habit-week-badge-btn"
									:class="{
										'is-target-met': week.isTargetMet,
										'is-active': activeWeekKey === week.weekKey,
									}"
									:title="activeWeekKey === week.weekKey ? t('cocalculator', 'Close week {week}', { week: week.weekNumber }) : t('cocalculator', 'Show week {week}', { week: week.weekNumber })"
									:aria-label="week.ariaLabel"
									:aria-expanded="activeWeekKey === week.weekKey"
									@click.stop="toggleWeek(week.weekKey)">
									<span>{{ week.days.length < 2 ? week.weekNumber : t('cocalculator', 'Wk {week}', { week: week.weekNumber }) }}</span>
									<span v-if="week.isTargetMet" class="habit-week-badge-check" aria-hidden="true">✓</span>
								</button>
								<span class="habit-bracket-line" aria-hidden="true" />
							</div>

							<!-- Kompakte mehrzeilige Popover-Karte (nur per Klick) -->
							<div
								v-if="activeWeekKey === week.weekKey"
								class="habit-week-popover"
								role="tooltip">
								<div class="habit-week-popover-header">
									<span class="habit-week-popover-title">{{ t('cocalculator', 'Week {week}', { week: week.weekNumber }) }}</span>
									<span class="habit-week-popover-range">{{ week.dateRange }}</span>
								</div>
								<div class="habit-week-popover-body">
									<div class="habit-week-popover-row">
										<span class="habit-week-popover-label">{{ isNumeric ? t('cocalculator', 'Sum') : t('cocalculator', 'Done') }}</span>
										<span class="habit-week-popover-val">{{ week.sumText }}</span>
									</div>
									<template v-if="isNumeric">
										<div class="habit-week-popover-row">
											<span class="habit-week-popover-label">{{ t('cocalculator', 'Weekly average (7 days)') }}</span>
											<span class="habit-week-popover-val">{{ week.avg7Text }}</span>
										</div>
										<div v-if="week.activeDays > 0 && week.activeDays < 7" class="habit-week-popover-row">
											<span class="habit-week-popover-label">{{ t('cocalculator', 'Recorded days ({count})', { count: week.activeDays }) }}</span>
											<span class="habit-week-popover-val">{{ week.avgActiveText }}</span>
										</div>
									</template>
									<template v-else>
										<div class="habit-week-popover-row">
											<span class="habit-week-popover-label">{{ t('cocalculator', 'Weekly completion rate') }}</span>
											<span class="habit-week-popover-val">{{ week.pctText }}</span>
										</div>
									</template>
									<div v-if="week.targetText" class="habit-week-popover-row is-target-row">
										<span class="habit-week-popover-label">{{ t('cocalculator', 'Weekly target') }}</span>
										<span class="habit-week-popover-val" :class="{ 'is-met': week.isTargetMet }">
											{{ week.targetText }}{{ week.isTargetMet ? ' ✓' : '' }}
										</span>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>

				<button
					type="button"
					class="habit-strip-pager next"
					:title="t('cocalculator', 'Forward 7 days')"
					:aria-label="t('cocalculator', 'Forward 7 days')"
					@mousedown.prevent
					@click="nextDays">
					<ChevronRightIcon :size="16" />
				</button>
			</template>

			<!-- Zähl-Modus (Nicht-Datumsbezogen) -->
			<template v-else>
				<div class="habit-count-grid">
					<div
						v-for="(val, index) in (Array.isArray(entries) ? entries : [])"
						:key="index"
						class="habit-count-box-wrap">
						<button
							type="button"
							class="habit-day-check habit-count-check"
							:data-index="index"
							:class="{
								'is-checked': Boolean(val),
								'is-editing': editingCountIndex === index,
							}"
							:style="getCountIntensityStyle(val)"
							:disabled="readonly"
							:title="getCountBoxTitle(index, val)"
							:aria-label="getCountBoxTitle(index, val)"
							@click="handleCountClick(index, $event)"
							@keydown="onCountButtonKeydown($event, index)">
							<template v-if="valueType === 'number'">
								<template v-if="val != null && val !== '' && val !== 0">
									<span class="habit-day-val habit-count-val-default" :class="getDayValClass(val)">{{ val }}</span>
									<span class="habit-count-num habit-count-num-hover">#{{ index + 1 }}</span>
								</template>
								<span v-else class="habit-day-val is-empty">{{ index + 1 }}</span>
							</template>
							<template v-else>
								<template v-if="Boolean(val)">
									<CheckIcon :size="14" class="habit-check-icon habit-count-icon-default" />
									<span class="habit-count-num habit-count-num-hover">{{ index + 1 }}</span>
								</template>
								<span v-else class="habit-count-num">{{ index + 1 }}</span>
							</template>
						</button>

						<input
							v-if="editingCountIndex === index"
							:ref="setInlineInputRef"
							v-model="editingInput"
							type="text"
							inputmode="decimal"
							class="habit-day-inline-input"
							:style="inlineInputStyle"
							:aria-label="t('cocalculator', 'Enter value')"
							@click.stop
							@keydown="onInlineInputKeydown"
							@blur="onInlineInputBlur" />
					</div>

					<button
						v-if="!readonly && (Array.isArray(entries) ? entries.length : 0) < 500"
						type="button"
						class="habit-add-count-btn"
						:title="t('cocalculator', 'Add another step')"
						:aria-label="t('cocalculator', 'Add another step')"
						@mousedown.prevent
						@click="emit('add-count')">
						<PlusIcon :size="14" />
					</button>
				</div>
			</template>
		</div>

		<!-- Monatsansicht Modal / Popover -->
		<NcDialog
			v-if="showMonthModal"
			class="cocalculator-note-modal cocalculator-habit-month-modal"
			:set-return-focus="() => rowRef?.querySelector('.habit-calendar-btn') || false"
			:open="true"
			:name="title || 'Tracker'"
			size="normal"
			dialog-classes="cocalculator-habit-month-dialog"
			:close-on-click-outside="true"
			@update:open="open => { if (!open) showMonthModal = false }">
			<div
				ref="monthViewRef"
				class="cocalculator-month-view"
				tabindex="-1">
				<!-- Monats-Header mit Navigation -->
				<div class="month-view-header">
					<div class="month-view-nav">
						<NcButton
							variant="tertiary"
							:aria-label="t('cocalculator', 'Previous month')"
							@click="prevMonth">
							<template #icon><ChevronLeftIcon :size="20" /></template>
						</NcButton>

						<div class="month-view-selects cocalculator-settings-form">
							<SettingsFormField :label="t('cocalculator', 'Month')" v-slot="{ id, label }">
								<NcSelect
									class="month-select cocalculator-native-select"
									:input-id="id"
									:input-label="label"
									label-outside
									:aria-label-combobox="t('cocalculator', 'Select month')"
									:options="monthNames"
									:model-value="monthNames[modalMonth - 1]"
									:clearable="false"
									:searchable="false"
									:append-to-body="false"
									@update:model-value="modalMonth = monthNames.indexOf($event) + 1" />
							</SettingsFormField>
							<SettingsFormField :label="t('cocalculator', 'Year')" v-slot="{ id, label }">
								<NcSelect
									v-model="modalYear"
									class="year-select cocalculator-native-select"
									:input-id="id"
									:input-label="label"
									label-outside
									:aria-label-combobox="t('cocalculator', 'Select year')"
									:options="yearOptions"
									:clearable="false"
									:searchable="false"
									:append-to-body="false" />
							</SettingsFormField>
						</div>

						<NcButton
							variant="tertiary"
							:aria-label="t('cocalculator', 'Next month')"
							@click="nextMonth">
							<template #icon><ChevronRightIcon :size="20" /></template>
						</NcButton>
					</div>
				</div>

				<!-- Monats-Auswertung: Summe & Durchschnitt -->
				<div class="month-view-kpi-bar">
					<div class="month-kpi-card">
						<span class="month-kpi-label">{{ t('cocalculator', 'Monthly total') }}</span>
						<span class="month-kpi-val">{{ modalMonthStats.sumText }}</span>
						<span v-if="modalMonthStats.sumSubText" class="month-kpi-sub">{{ modalMonthStats.sumSubText }}</span>
					</div>
					<div class="month-kpi-card">
						<span class="month-kpi-label">{{ t('cocalculator', 'Monthly average') }}</span>
						<span class="month-kpi-val">{{ modalMonthStats.avgText }}</span>
						<span v-if="modalMonthStats.avgSubText" class="month-kpi-sub">{{ modalMonthStats.avgSubText }}</span>
					</div>
				</div>

				<!-- Kalender-Wochentage Header -->
				<div class="month-view-weekdays">
					<span v-for="name in weekdays" :key="name" class="month-weekday-label">
						{{ name }}
					</span>
				</div>

				<!-- Kalender-Tagesraster -->
				<div class="month-view-grid">
					<div
						v-for="(day, idx) in monthCalendar.days"
						:key="idx"
						class="month-cell"
						:class="{
							'is-empty': !day,
							'is-today': day && day.iso === todayIso,
							'is-future': day && day.iso > todayIso,
							'is-checked': day && isDayChecked(day.iso),
							'is-streak-met': day && isDayChecked(day.iso) && isMonthDayStreakMet(day.iso),
						}"
						@click="day && handleDateClick(day.iso)">
						<template v-if="day">
							<span class="month-day-number" :class="{ 'is-today': day.iso === todayIso }">
								{{ day.dayOfMonth }}
							</span>
							<div class="habit-day-box-wrap">
								<button
									type="button"
									class="habit-day-check"
									:data-iso="day.iso"
									:class="{
										'is-checked': isDayChecked(day.iso),
										'is-target-met': isDayTargetMet(day.iso),
										'is-target-unmet': isDayTargetUnmet(day.iso),
										'is-today': day.iso === todayIso,
										'is-future': day.iso > todayIso,
										'is-editing': editingIso === day.iso,
									}"
									:disabled="readonly"
									:aria-label="`${day.dayOfMonth}. ${monthLabel}: ${dayValueLabel(day.iso)}`"
									@click.stop="handleDateClick(day.iso, $event)"
									@keydown="onDayButtonKeydown($event, day.iso)">
									<template v-if="valueType === 'number'">
										<span class="habit-day-val" :class="getDayValClass(getDayValue(day.iso))">{{ formatDayDisplayVal(getDayValue(day.iso)) }}</span>
									</template>
									<template v-else>
										<CheckIcon v-if="isDayChecked(day.iso)" :size="16" class="habit-check-icon" />
									</template>
								</button>

								<input
									v-if="editingIso === day.iso"
									:ref="setInlineInputRef"
									v-model="editingInput"
									type="text"
									inputmode="decimal"
									class="habit-day-inline-input"
									:style="inlineInputStyle"
									:aria-label="t('cocalculator', 'Enter daily value')"
									@click.stop
									@keydown="onInlineInputKeydown"
									@blur="onInlineInputBlur" />
							</div>
						</template>
					</div>
				</div>
			</div>

			<template #actions>
				<NcButton variant="tertiary" @click="showMonthModal = false">{{ t('cocalculator', 'Close') }}</NcButton>
			</template>
		</NcDialog>


		<!-- Info / Hilfe Modal: Variablen für das Rechenblatt -->
		<NcDialog
			v-if="showInfoModal"
			:name="infoModalTitle"
			class="cocalculator-note-modal cocalculator-habit-info-modal"
			:close-on-click-outside="true"
			:set-return-focus="() => rowRef?.querySelector('.habit-info-btn') || false"
			:open="showInfoModal"
			size="large"
			@update:open="open => { if (!open) showInfoModal = false }">
			<div ref="infoContent" class="habit-info-dialog-content">
				<div class="habit-info-table-wrap">
					<table class="cocalculator-data-table habit-info-table" :aria-label="infoModalTitle">
						<thead>
							<tr>
								<th scope="col">{{ t('cocalculator', 'Variable') }}</th>
								<th scope="col">{{ t('cocalculator', 'Current value') }}</th>
								<th scope="col">{{ t('cocalculator', 'Meaning') }}</th>
							</tr>
						</thead>
						<tbody>
							<tr
								v-for="item in propertyItems"
								:key="item.rawName"
								class="habit-info-row"
								:title="t('cocalculator', 'Click to copy')"
								@click="copyProperty(item, $event)">
								<th scope="row" class="habit-info-var-cell">
									<code class="habit-info-code" role="button" tabindex="0" @keydown.enter.stop.prevent="copyProperty(item, $event)" @keydown.space.stop.prevent="copyProperty(item, $event)">{{ item.name }}</code>
								</th>
								<td class="habit-info-val-cell">
									<span class="habit-info-val">{{ item.valueText }}</span>
								</td>
								<td class="habit-info-desc-cell">
									<span class="habit-info-label">{{ item.label }}:</span>
									<span class="habit-info-desc">{{ item.desc }}</span>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<div class="habit-info-examples">
					<div class="habit-info-examples-title">{{ t('cocalculator', 'Sheet examples (click to copy):') }}</div>
					<div class="habit-info-example-chips">
						<code
							v-for="example in exampleFormulas"
							:key="example"
							class="habit-example-code"
							role="button" tabindex="0"
							@keydown.enter.prevent="copyExample(example, $event)"
							@keydown.space.prevent="copyExample(example, $event)"
							:title="t('cocalculator', 'Click to copy')"
							@click="copyExample(example, $event)">
							{{ example }}
						</code>
					</div>
				</div>
			</div>

			<template #actions>
				<NcButton variant="tertiary" @click="showInfoModal = false">{{ t('cocalculator', 'Cancel') }}</NcButton>
			</template>
		</NcDialog>
	</div>
</template>
