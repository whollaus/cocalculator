import { translate as t } from '@nextcloud/l10n'
import { lineTags, maskTags, quotedRanges, trailingCommentIndex } from './tags.js'
import { calendarQuery, expressionLabelIndex, temporalName } from './calendar-calculations.js'
import { simpleUnit } from './units.js'
import { workdayQuery } from './workdays.js'
import { booleanLiteral } from './conditionals.js'

import { isHabitExpression } from './habit-rows.js'

const HABIT_COMPLETION_PROPERTIES = [
	{ prop: 'monat', desc: t('cocalculator', 'Monthly total') },
	{ prop: 'woche', desc: t('cocalculator', 'Weekly total') },
	{ prop: 'heute', desc: t('cocalculator', 'Value today') },
	{ prop: 'gestern', desc: t('cocalculator', 'Value yesterday') },
	{ prop: 'serie', desc: t('cocalculator', 'Current streak') },
	{ prop: 'ziel', desc: t('cocalculator', 'Target value') },
	{ prop: 'offen', desc: t('cocalculator', 'Remaining to target') },
	{ prop: 'quote', desc: t('cocalculator', 'Target achieved (%)') },
	{ prop: 'schnitt', desc: t('cocalculator', 'Average') },
	{ prop: 'tage', desc: t('cocalculator', 'Days recorded') },
	{ prop: 'gesamt', desc: t('cocalculator', 'Total value') },
]

export function variableCompletion(text, cursor, symbolSource, areaAlias) {
	if (cursor < 0 || cursor > text.length) return null
	if (quotedRanges(text.slice(0, cursor) + '"').some(range => cursor > range.from && cursor < range.to)) return null
	const tags = lineTags(text)
	if (tags.some(tag => cursor > tag.from && cursor <= tag.to)) return null
	text = maskTags(text, tags)
	if (/^\s*(?:#+(?:\s|$)|\/\/|---(?:\s|$))/.test(text)) return null
	const comment = trailingCommentIndex(text)
	if (comment >= 0 && cursor > comment) return null
	const assignment = /^\s*[\p{L}_][\p{L}\p{N}_]*\s*=(?!=)/u.exec(text)
	if (assignment && cursor <= text.indexOf('=')) return null
	const label = expressionLabelIndex(text)
	if (label >= 0 && cursor <= label) return null
	const before = text.slice(0, cursor)
	const match = /([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?)$/u.exec(before)
	const qualifier = /([\p{L}_][\p{L}\p{N}_]*\.)$/u.exec(before)
	const prefix = qualifier?.[1] || match?.[1]
	if (!prefix || (!prefix.includes('.') && prefix.length < 2)) return null
	const from = cursor - prefix.length
	if (from > 0 && /[\p{L}\p{N}_.]/u.test(before[from - 1])) return null
	if (/^[\p{L}\p{N}_.]/u.test(text.slice(cursor))) return null
	const symbols = typeof symbolSource === 'function' ? symbolSource() : symbolSource
	const context = before.slice(0, from).trimEnd()
	if (context && !/[=:+\-*/^(;<>!&|]$/.test(context)) {
		const expression = context.slice(assignment ? assignment[0].length : label >= 0 ? label + 1 : 0).trim()
		const first = /^([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?)/u.exec(expression)?.[1]
		const knownName = name => name && (booleanLiteral(name) !== undefined || temporalName(name) || calendarQuery(name) || workdayQuery(name) || simpleUnit(name) || symbols.some(symbol => (symbol.alias === areaAlias ? symbol.name : `${symbol.alias}.${symbol.name}`) === name || `${symbol.alias}.${symbol.name}` === name))
		const known = knownName(first)
		const prefixOperand = /^(?:in|vor|von|Prozentänderung\s+von)\s+(\S+)/iu.exec(expression)?.[1]
		const knownPrefix = prefixOperand && (/^[\d(@?+-]/.test(prefixOperand) || knownName(prefixOperand))
		const wordContext = /(?:^|\s)(?:in|vor|nach|plus|minus|pro|bis|von|auf|mit|ist|sind|seit|zwischen|und|am|wenn|if|dann|then|sonst|else|sonstwenn|elseif|and|oder|or|nicht|not)$/iu.test(expression)
		const calculation = /^[\d(@?+-]/.test(expression) || /^(?:wenn|if|nicht|not)\b/iu.test(expression) || /^[\p{L}_][\p{L}\p{N}_]*\s*\(/u.test(expression) || known || knownPrefix || /^(?:in|vor|von)$/iu.test(expression)
		if (!wordContext || !calculation) return null
	}
	const options = symbols
		.flatMap(symbol => {
			const baseLabel = symbol.alias === areaAlias && !prefix.includes('.') ? symbol.name : `${symbol.alias}.${symbol.name}`
			const baseOption = {
				label: baseLabel,
				alias: symbol.alias,
				line: symbol.line,
				expression: symbol.source,
				source: t('cocalculator', '{area} · row {row}: {source}', { area: symbol.alias, row: symbol.line, source: symbol.source }, { escape: false, sanitize: false }),
				value: symbol.value,
				local: symbol.alias === areaAlias,
			}
			if (isHabitExpression(symbol.source)) {
				const habitTarget = symbol.alias === areaAlias && !prefix.includes('.') ? symbol.name : (symbol.alias === areaAlias ? symbol.name : `${symbol.alias}.${symbol.name}`)
				const propOptions = HABIT_COMPLETION_PROPERTIES.map(({ prop, desc }) => ({
					label: `${habitTarget}.${prop}`,
					alias: symbol.alias,
					line: symbol.line,
					expression: `${habitTarget}.${prop} (${desc})`,
					source: t('cocalculator', '{area} · row {row}: {source}', { area: symbol.alias, row: symbol.line, source: desc }, { escape: false, sanitize: false }),
					value: '',
					local: symbol.alias === areaAlias,
				}))
				return [baseOption, ...propOptions]
			}
			return [baseOption]
		})
		.filter(option => option.label.toLocaleLowerCase('de').startsWith(prefix.toLocaleLowerCase('de')))
		.sort((left, right) => Number(right.local) - Number(left.local) || left.label.localeCompare(right.label, 'de'))
		.slice(0, 8)
	return options.length ? { from, to: cursor, prefix, options } : null
}
