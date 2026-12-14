import { translate as t } from '@nextcloud/l10n'
// Timer rows keep the title in source text. Elapsed time and the running start
// live beside the line id, so a ticking clock never rewrites the sheet.
export const MAX_TIMER_TITLE = 180
export const MAX_TIMER_MS = 366 * 24 * 60 * 60 * 1000 * 1000
const STARTED_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/

export const isTimerExpression = source => /^timer\s*\(/iu.test(String(source || '').trim())

export function timerTitle(text) {
	return String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_TIMER_TITLE)
}

export function timerSource(title) {
	return `timer(${JSON.stringify(timerTitle(title))})`
}

export function readTimerSource(source) {
	const prefix = /^(\s*)timer\s*\(/iu.exec(String(source || ''))
	if (!prefix) return null
	let depth = 1, quoted = false, escaped = false
	const start = prefix[0].length
	for (let i = start; i < source.length; i++) {
		const char = source[i]
		if (quoted) {
			if (escaped) escaped = false
			else if (char === '\\') escaped = true
			else if (char === '"') quoted = false
			continue
		}
		if (char === '"') quoted = true
		else if (char === '(') depth++
		else if (char === ')' && --depth === 0) {
			const suffix = source.slice(i + 1)
			if (suffix.trim() && !/^(?:\/\/|#)/.test(suffix.trim())) return null
			try {
				const title = JSON.parse(source.slice(start, i).trim())
				if (typeof title !== 'string' || title.length > MAX_TIMER_TITLE || /[\u0000-\u001f\u007f]/.test(title)) return null
				return { title, prefix: prefix[1], suffix }
			} catch { return null }
		} else if (char === ',' || char === ';') return null
	}
	return null
}

export function ceilingMinutes(ms) {
	if (!Number.isFinite(ms) || ms <= 0) return 0
	return Math.ceil(ms / 60000)
}

// Hours grow without rolling into days. Minutes and seconds stay two digits.
export function formatExactDuration(ms) {
	const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0
	const hours = Math.floor(total / 3600)
	const minutes = Math.floor(total / 60) % 60
	const seconds = total % 60
	return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

const clockMs = now => now instanceof Date ? now.getTime() : Date.parse(now)

export function timerElapsedMs(state, now = new Date()) {
	const base = Number.isSafeInteger(state?.elapsedMs) && state.elapsedMs > 0 ? Math.min(state.elapsedMs, MAX_TIMER_MS) : 0
	if (!state?.startedAt) return base
	const start = Date.parse(state.startedAt)
	const current = clockMs(now)
	if (!Number.isFinite(start) || !Number.isFinite(current) || current <= start) return base
	return Math.min(base + (current - start), MAX_TIMER_MS)
}

export function stoppedTimer(state, now = new Date()) {
	return { elapsedMs: timerElapsedMs(state, now), startedAt: null }
}

export function toggleTimer(state, now = new Date()) {
	const current = state?.startedAt ? state : { elapsedMs: timerElapsedMs(state, now), startedAt: null }
	if (current.startedAt) return stoppedTimer(current, now)
	const startedAt = now instanceof Date ? now.toISOString() : new Date(now).toISOString()
	return { elapsedMs: current.elapsedMs, startedAt }
}

export function stopTimers(timers = {}, now = new Date()) {
	return Object.fromEntries(Object.entries(timers).map(([id, state]) => [id, stoppedTimer(state, now)]))
}

export function copyTimers(timers = {}) {
	return Object.fromEntries(Object.entries(timers).map(([id, state]) => [id, { elapsedMs: state.elapsedMs, startedAt: state.startedAt ?? null }]))
}

export function sameTimers(left = {}, right = {}) {
	const keys = Object.keys(left || {})
	return keys.length === Object.keys(right || {}).length && keys.every(id => right?.[id] && left[id].elapsedMs === right[id].elapsedMs && left[id].startedAt === right[id].startedAt)
}

export function timersForIds(timers = {}, ids = [], lines = []) {
	if (!Object.keys(timers || {}).length) return {}
	return Object.fromEntries(ids.flatMap((id, index) => {
		const state = timers?.[id]
		if (!state || !isTimerExpression(lines[index] || '')) return []
		return [[id, { elapsedMs: state.elapsedMs, startedAt: state.startedAt ?? null }]]
	}))
}

export function validateTimers(timers, ids, lines) {
	if (!timers || typeof timers !== 'object' || Array.isArray(timers)) throw new Error(t('cocalculator', 'Invalid saved timers.'))
	for (const [id, state] of Object.entries(timers)) {
		const index = ids.indexOf(id)
		if (index < 0 || !isTimerExpression(lines[index] || '') || !validTimerState(state)) throw new Error(t('cocalculator', 'Invalid saved timers.'))
	}
}

function validTimerState(state) {
	if (!state || typeof state !== 'object' || Array.isArray(state)) return false
	const keys = Object.keys(state)
	if (keys.some(key => key !== 'elapsedMs' && key !== 'startedAt')) return false
	if (!Number.isSafeInteger(state.elapsedMs) || state.elapsedMs < 0 || state.elapsedMs > MAX_TIMER_MS) return false
	if (state.startedAt === null) return true
	return typeof state.startedAt === 'string' && STARTED_AT.test(state.startedAt) && Number.isFinite(Date.parse(state.startedAt))
}
