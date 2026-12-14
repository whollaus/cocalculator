import { translate as t } from '@nextcloud/l10n'

// Placeholders and text expansions for CoCalculator editor

export function getIsoCalendarWeek(d) {
	const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
	date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7))
	const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
	return Math.ceil((((date - yearStart) / 86400000) + 1) / 7)
}

function safeDateTimeFormat(locale, options) {
	try {
		return new Intl.DateTimeFormat(locale, options)
	} catch {
		try {
			return new Intl.DateTimeFormat('de-DE', { ...options, timeZone: undefined })
		} catch {
			return new Intl.DateTimeFormat('en-GB')
		}
	}
}

export function formatLocalDate(date, locale = 'de-DE', timezone) {
	const formatter = safeDateTimeFormat(locale, {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		...(timezone ? { timeZone: timezone } : {}),
	})
	return formatter.format(date)
}

export function formatIsoDate(date, timezone) {
	const formatter = safeDateTimeFormat('en-CA', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		...(timezone ? { timeZone: timezone } : {}),
	})
	return formatter.format(date)
}

export function formatLongDate(date, locale = 'de-DE', timezone) {
	const formatter = safeDateTimeFormat(locale, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		...(timezone ? { timeZone: timezone } : {}),
	})
	return formatter.format(date)
}

export function formatLocalTime(date, locale = 'de-DE', timezone, withSeconds = false) {
	const formatter = safeDateTimeFormat(locale, {
		hour: '2-digit',
		minute: '2-digit',
		...(withSeconds ? { second: '2-digit' } : {}),
		hourCycle: 'h23',
		...(timezone ? { timeZone: timezone } : {}),
	})
	return formatter.format(date)
}

export function getWeekdayName(date, locale = 'de-DE', timezone) {
	const formatter = safeDateTimeFormat(locale, {
		weekday: 'long',
		...(timezone ? { timeZone: timezone } : {}),
	})
	return formatter.format(date)
}

export function getMonthName(date, locale = 'de-DE', timezone) {
	const formatter = safeDateTimeFormat(locale, {
		month: 'long',
		...(timezone ? { timeZone: timezone } : {}),
	})
	return formatter.format(date)
}

export function generateShortId() {
	const chars = '0123456789ABCDEF'
	let first = '', second = ''
	for (let i = 0; i < 4; i++) {
		first += chars[Math.floor(Math.random() * chars.length)]
		second += chars[Math.floor(Math.random() * chars.length)]
	}
	return `${first}-${second}`
}

function resolveUser(context) {
	if (context.userName) return context.userName
	if (context.user?.displayName) return context.user.displayName
	if (context.user?.uid) return context.user.uid
	if (typeof window !== 'undefined') {
		const ocUser = window.OC?.getCurrentUser?.()
		if (ocUser?.displayName) return ocUser.displayName
		if (ocUser?.uid) return ocUser.uid
		if (typeof ocUser === 'string' && ocUser) return ocUser
		if (window.oc_currentUser) return window.oc_currentUser
	}
	return 'Benutzer'
}

function resolveUserId(context) {
	if (context.userId) return context.userId
	if (context.user?.uid) return context.user.uid
	if (typeof window !== 'undefined') {
		const ocUser = window.OC?.getCurrentUser?.()
		if (ocUser?.uid) return ocUser.uid
		if (typeof ocUser === 'string' && ocUser) return ocUser
		if (window.oc_currentUser) return window.oc_currentUser
	}
	return 'user'
}

function resolveSheetTitle(context) {
	if (context.sheetTitle) return context.sheetTitle
	if (context.title) return context.title
	return 'Blatt'
}

function resolveArea(context) {
	return context.areaAlias || context.area || 'c1'
}

function resolveCurrency(context) {
	return context.currency || 'EUR'
}

export const PLACEHOLDER_DEFINITIONS = [
	{
		id: 'datum',
		key: 'datum',
		aliases: ['datum', 'date', 'heute', 'today'],
		description: t('cocalculator', 'Current local date'),
		resolve: ctx => formatLocalDate(ctx.now || new Date(), ctx.locale, ctx.timezone),
	},
	{
		id: 'iso',
		key: 'iso',
		aliases: ['iso', 'date:iso', 'datum:iso', 'isodate'],
		description: t('cocalculator', 'ISO date (YYYY-MM-DD)'),
		resolve: ctx => formatIsoDate(ctx.now || new Date(), ctx.timezone),
	},
	{
		id: 'datum-lang',
		key: 'datum:lang',
		aliases: ['datum:lang', 'date:long', 'langdatum'],
		description: t('cocalculator', 'Date in words'),
		resolve: ctx => formatLongDate(ctx.now || new Date(), ctx.locale, ctx.timezone),
	},
	{
		id: 'zeit',
		key: 'zeit',
		aliases: ['zeit', 'time', 'uhrzeit'],
		description: t('cocalculator', 'Current time (HH:mm)'),
		resolve: ctx => formatLocalTime(ctx.now || new Date(), ctx.locale, ctx.timezone, false),
	},
	{
		id: 'zeit-sek',
		key: 'zeit:sek',
		aliases: ['zeit:sek', 'time:sec', 'zeit:mitsekunden'],
		description: t('cocalculator', 'Time with seconds'),
		resolve: ctx => formatLocalTime(ctx.now || new Date(), ctx.locale, ctx.timezone, true),
	},
	{
		id: 'jetzt',
		key: 'jetzt',
		aliases: ['jetzt', 'now', 'datetime', 'zeitstempel', 'timestamp'],
		description: t('cocalculator', 'Date and time'),
		resolve: ctx => {
			const now = ctx.now || new Date()
			return `${formatLocalDate(now, ctx.locale, ctx.timezone)} ${formatLocalTime(now, ctx.locale, ctx.timezone, false)}`
		},
	},
	{
		id: 'kw',
		key: 'kw',
		aliases: ['kw', 'cw', 'kalenderwoche', 'week'],
		description: t('cocalculator', 'Calendar week (e.g. week 44)'),
		resolve: ctx => `KW ${getIsoCalendarWeek(ctx.now || new Date())}`,
	},
	{
		id: 'wochentag',
		key: 'wochentag',
		aliases: ['wochentag', 'weekday', 'tag'],
		description: t('cocalculator', 'Name of the weekday'),
		resolve: ctx => getWeekdayName(ctx.now || new Date(), ctx.locale, ctx.timezone),
	},
	{
		id: 'gestern',
		key: 'gestern',
		aliases: ['gestern', 'yesterday'],
		description: t('cocalculator', 'Yesterday’s date'),
		resolve: ctx => {
			const now = ctx.now || new Date()
			const yesterday = new Date(now.getTime() - 86400000)
			return formatLocalDate(yesterday, ctx.locale, ctx.timezone)
		},
	},
	{
		id: 'morgen',
		key: 'morgen',
		aliases: ['morgen', 'tomorrow'],
		description: t('cocalculator', 'Tomorrow’s date'),
		resolve: ctx => {
			const now = ctx.now || new Date()
			const tomorrow = new Date(now.getTime() + 86400000)
			return formatLocalDate(tomorrow, ctx.locale, ctx.timezone)
		},
	},
	{
		id: 'jahr',
		key: 'jahr',
		aliases: ['jahr', 'year'],
		description: t('cocalculator', 'Current year (YYYY)'),
		resolve: ctx => {
			const now = ctx.now || new Date()
			const formatter = safeDateTimeFormat(ctx.locale || 'de-DE', {
				year: 'numeric',
				...(ctx.timezone ? { timeZone: ctx.timezone } : {}),
			})
			return formatter.format(now)
		},
	},
	{
		id: 'monat',
		key: 'monat',
		aliases: ['monat', 'month'],
		description: t('cocalculator', 'Current month name'),
		resolve: ctx => getMonthName(ctx.now || new Date(), ctx.locale, ctx.timezone),
	},
	{
		id: 'benutzer',
		key: 'benutzer',
		aliases: ['benutzer', 'user', 'autor', 'author'],
		description: t('cocalculator', 'Nextcloud user name'),
		resolve: resolveUser,
	},
	{
		id: 'benutzer-id',
		key: 'benutzer:id',
		aliases: ['benutzer:id', 'user:id', 'username', 'uid'],
		description: t('cocalculator', 'User ID'),
		resolve: resolveUserId,
	},
	{
		id: 'blatt',
		key: 'blatt',
		aliases: ['blatt', 'title', 'titel', 'sheet'],
		description: t('cocalculator', 'Current sheet title'),
		resolve: resolveSheetTitle,
	},
	{
		id: 'bereich',
		key: 'bereich',
		aliases: ['bereich', 'area', 'abschnitt'],
		description: t('cocalculator', 'Current calculation area'),
		resolve: resolveArea,
	},
	{
		id: 'waehrung',
		key: 'waehrung',
		aliases: ['waehrung', 'currency'],
		description: t('cocalculator', 'Default currency'),
		resolve: resolveCurrency,
	},
	{
		id: 'uuid',
		key: 'uuid',
		aliases: ['uuid', 'id'],
		description: t('cocalculator', 'Short random ID'),
		resolve: generateShortId,
	},
]

export function getPlaceholderOptions(context = {}) {
	return PLACEHOLDER_DEFINITIONS.map(def => ({
		id: def.id,
		key: def.key,
		aliases: def.aliases,
		description: def.description,
		value: def.resolve(context),
	}))
}

export function resolvePlaceholder(name, context = {}) {
	if (!name || typeof name !== 'string') return null
	const normalized = name.trim().toLocaleLowerCase('de')
	for (const def of PLACEHOLDER_DEFINITIONS) {
		if (def.key.toLocaleLowerCase('de') === normalized || def.aliases.some(alias => alias.toLocaleLowerCase('de') === normalized)) {
			return def.resolve(context)
		}
	}
	return null
}

export function replacePlaceholders(text, context = {}) {
	if (!text || typeof text !== 'string') return text
	// Replace {{placeholder}}
	let result = text.replace(/\{\{([a-zA-Z0-9_:-]+)\}\}/g, (fullMatch, code) => {
		const val = resolvePlaceholder(code, context)
		return val !== null ? val : fullMatch
	})
	// Replace :placeholder: (if matching known placeholder alias)
	result = result.replace(/(?<!:):([a-zA-Z0-9_+-]+):/g, (fullMatch, code) => {
		const val = resolvePlaceholder(code, context)
		return val !== null ? val : fullMatch
	})
	return result
}

export function placeholderCompletion(text, cursor, context = {}) {
	if (cursor < 0 || cursor > text.length) return null
	const before = text.slice(0, cursor)
	const match = /\{\{([a-zA-Z0-9_:-]*)$/.exec(before)
	if (!match) return null

	const prefix = match[1]
	const from = cursor - match[0].length
	const after = text.slice(cursor)
	const closing = after.startsWith('}}') ? 2 : after.startsWith('}') ? 1 : 0
	const to = cursor + closing

	const query = prefix.toLocaleLowerCase('de')
	const allOptions = getPlaceholderOptions(context)
	const options = allOptions
		.filter(opt =>
			opt.key.toLocaleLowerCase('de').includes(query)
			|| opt.aliases.some(a => a.toLocaleLowerCase('de').includes(query))
			|| opt.description.toLocaleLowerCase('de').includes(query)
		)
		.slice(0, 10)

	if (!options.length) return null

	return {
		kind: 'placeholder',
		from,
		to,
		prefix: match[0],
		options: options.map(opt => ({
			label: `{{${opt.key}}}`,
			insert: opt.value,
			value: opt.value,
			description: opt.description,
			key: opt.key,
		})),
	}
}
