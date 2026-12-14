import { translate as t } from '@nextcloud/l10n'

// Command Palette categorization, matching and filtering for CoCalculator

export const COMMAND_CATEGORIES = [
	{ id: 'all', title: t('cocalculator', 'All commands'), icon: 'FormatListBulleted' },
	{ id: 'structure', title: t('cocalculator', 'Blocks and structure'), icon: 'ViewDashboardOutline' },
	{ id: 'math', title: t('cocalculator', 'Math and logic'), icon: 'Calculator' },
	{ id: 'units', title: t('cocalculator', 'Units and finance'), icon: 'CurrencyEur' },
	{ id: 'calendar', title: t('cocalculator', 'Date and calendar'), icon: 'CalendarMonthOutline' },
	{ id: 'variables', title: t('cocalculator', 'Variables and references'), icon: 'Variable' },
	{ id: 'placeholders', title: t('cocalculator', 'Placeholders'), icon: 'FlashOutline' },
	{ id: 'templates', title: t('cocalculator', 'Templates'), icon: 'FileDocumentOutline' },
]

// Only a row-start slash accepts several words. An inline slash must still
// end before the surrounding prose or arithmetic resumes.
const rowSlashQuery = /^\s*\/([^/\s]+(?: [^/\s]*)*|)$/
export const isSlashCommandLine = source => rowSlashQuery.test(source)

export function matchSlashCommand(lineText, cursor) {
	if (cursor < 0 || cursor > lineText.length) return null
	const before = lineText.slice(0, cursor)

	// Whole-line or line-start command.
	const startMatch = rowSlashQuery.exec(before)
	if (startMatch) {
		const after = lineText.slice(cursor)
		const querySuffix = /^[a-zA-Z0-9äöüÄÖÜß_-]*/.exec(after)?.[0] || ''
		return {
			inline: false,
			from: 0,
			to: cursor + querySuffix.length,
			query: (startMatch[1] + querySuffix).toLocaleLowerCase('de'),
		}
	}

	// Inline command: preceded by whitespace or bracket/quote
	const inlineMatch = /(?:^|[\s([{"'„»])\/([a-zA-Z0-9äöüÄÖÜß_-]*)$/.exec(before)
	if (!inlineMatch) return null

	const prefix = inlineMatch[1]
	const slashIndex = before.length - prefix.length - 1

	// Exclude if immediately preceded by a number (division operator in math, e.g. "100 /")
	const textBeforeSlash = before.slice(0, slashIndex).trimEnd()
	if (/\d+([.,]\d+)?$/.test(textBeforeSlash)) {
		return null
	}

	// Exclude if inside URL or double slash
	if (slashIndex > 0 && (before[slashIndex - 1] === '/' || before[slashIndex - 1] === ':')) {
		return null
	}

	const after = lineText.slice(cursor)
	const querySuffix = /^[a-zA-Z0-9äöüÄÖÜß_-]*/.exec(after)?.[0] || ''
	const fullQuery = (prefix + querySuffix).toLocaleLowerCase('de')

	// Mid-line slash only opens the menu once at least one letter is typed after '/'
	if (!fullQuery || !/^[a-zA-ZäöüÄÖÜß]/.test(fullQuery)) {
		return null
	}

	return {
		inline: true,
		from: slashIndex,
		to: cursor + querySuffix.length,
		query: fullQuery,
	}
}

export function filterPaletteCommands(commands, query = '', categoryId = 'all') {
	const normalizedQuery = (query || '').trim().toLocaleLowerCase('de')
	return commands.filter(command => {
		if (categoryId !== 'all' && command.category !== categoryId) {
			return false
		}
		if (!normalizedQuery) return true
		const searchHaystack = `${command.id} ${command.title} ${command.detail || ''} ${command.keywords || ''} ${command.badge || ''}`.toLocaleLowerCase('de')
		return searchHaystack.includes(normalizedQuery)
	})
}

export function getCategoryCounts(commands, query = '') {
	const counts = {}
	for (const cat of COMMAND_CATEGORIES) {
		counts[cat.id] = 0
	}
	const normalizedQuery = (query || '').trim().toLocaleLowerCase('de')
	for (const command of commands) {
		if (normalizedQuery) {
			const haystack = `${command.id} ${command.title} ${command.detail || ''} ${command.keywords || ''} ${command.badge || ''}`.toLocaleLowerCase('de')
			if (!haystack.includes(normalizedQuery)) continue
		}
		counts.all = (counts.all || 0) + 1
		if (command.category && counts[command.category] !== undefined) {
			counts[command.category] += 1
		}
	}
	return counts
}
