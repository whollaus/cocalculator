import { translate as t } from '@nextcloud/l10n'
import { calculationRows, isVariableBlock, readVariableBlock, variableEntryId } from './services/variable-blocks.js'
import { isChartExpression, readChartSource, chartSources, evaluateChart } from './services/chart-rows.js'
import { BAR_COLORS, barLabelParts, isBarExpression, readBarSource } from './services/bar-rows.js'
import { isCalloutExpression, isCalloutHeader, isCalloutContinuation, isQuoteStart } from './services/callout-rows.js'
import { isTocExpression } from './services/toc.js'
import { isCodeExpression, readCodeSource } from './services/code-rows.js'
import { isCounterExpression, readCounterSource } from './services/counter-rows.js'
import { ceilingMinutes, formatExactDuration, isTimerExpression, readTimerSource, timerElapsedMs } from './services/timer-rows.js'
import { isHabitExpression, readHabitSource, evaluateHabit, getHabitProperty, habitTitleToVariableName } from './services/habit-rows.js'
import { FOOTER_KINDS, footerSumCount, invalidTableMessage, isTableExpression, readTableSource, tableKeywordRole, tableSections } from './services/table-rows.js'
import Decimal from 'decimal.js'
import { MAX_CALC_LINES, MAX_CONTAINER_CHARS, MAX_LINE_CHARS, MAX_LINE_TOKENS, sheetTitle } from './document.js'
import { noteMarkdown } from './services/markdown.js'
import { isListValue, isMarkdownListNote, markdownList } from './services/markdown-lists.js'
import { isFootnoteDefinition } from './services/footnotes.js'
import { noteReferenceOccurrences, referenceOccurrences } from './services/line-references.js'
import { lineTags, maskTags, tagKey, trailingCommentIndex, uniqueTags } from './services/tags.js'
import { compoundUnitGroup, convertedNumber, isCurrency, isTemperature, multipliedQuantity, simpleUnit, timeUnit, unitInfo, unitLabel, validateTemperature } from './services/units.js'
import { calendarContext, calendarInformation, calendarPeriodText, calendarQuery, clockLiteral, combinedCalendarDuration, dateLiteral, expressionLabelIndex, implicitTemporalOrigin, inclusiveDateInterval, relativeTemporal, temporalName, temporalOperation, temporalText } from './services/calendar-calculations.js'
import { percentageCalculation } from './services/percentage-calculations.js'
import { workdayFunction, workdayQuery, workdaySpan } from './services/workdays.js'
import { roundToStep, roundingMode } from './services/rounding.js'
import { booleanLiteral, booleanValue, comparisonOperator, compareValues, conditionTruth } from './services/conditionals.js'
import { CURRENCY_CODES, isHighPrecisionCurrency } from './services/currencies.js'
import { currencyPair, validCurrencyRate } from './services/currency-rates.js'

const D = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_UP })
const currencies = new Set(CURRENCY_CODES)
const identifier = /^[\p{L}_][\p{L}\p{N}_]*$/u
const keywords = new Set(['if', 'then', 'else', 'elseif', 'wenn', 'dann', 'sonst', 'sonstwenn', 'and', 'or', 'not', 'und', 'oder', 'nicht', 'in', 'to', 'vor', 'nach', 'bis', 'seit', 'zwischen', 'von', 'plus', 'minus', 'pro', 'mit', 'als', 'auf'])
export function reservedVariableName(name) {
	return currencies.has(name.toUpperCase()) || keywords.has(name.toLowerCase()) || booleanLiteral(name) !== undefined || temporalName(name) || calendarQuery(name) || simpleUnit(name)
}
function fail(message, code) {
	const error = new Error(message)
	if (code) error.code = code
	throw error
}
function value(n, unit = '', percent = false, unitSingular) {
	const quantity = { n: new D(n), unit, percent }
	if (unitSingular) quantity.unitSingular = unitSingular
	return quantity
}
function withMagnitude(quantity, n) {
	return value(n, quantity.unit, quantity.percent, quantity.unitSingular)
}
const tagSummary = ast => ast.type === 'convert' ? tagSummary(ast.arg) : ast.type === 'call' && ['tagsum', 'tagaverage'].includes(ast.name)
const checked = v => {
	// Decimal's base-10 exponent bounds the magnitude for ordinary values.
	// At the inclusive limit the significand still determines the result.
	if (!v.n.isFinite() || v.n.e > 1000 || (v.n.e === 1000 && v.n.abs().gt('1e1000'))) fail(t('cocalculator', 'Result outside the supported range'))
	validateTemperature(v)
	return v
}

function tokenize(source, numberFormat) {
	if (source.length > MAX_LINE_CHARS) fail(t('cocalculator', 'This calculation row is too long (maximum 2,000 characters)'))
	const tokens = []
	const english = numberFormat === 'en-US'
	for (let i = 0; i < source.length;) {
		const rest = source.slice(i)
		const space = /^\s+/.exec(rest)
		if (space) { i += space[0].length; continue }
		const string = /^"(?:[^"\\\n]|\\[^\n])*"/.exec(rest)
		if (string) {
			let text
			try { text = JSON.parse(string[0]) } catch { fail(t('cocalculator', 'Invalid quoted text')) }
			tokens.push({ kind: 'string', text, raw: string[0], from: i, to: i + string[0].length }); i += string[0].length; continue
		}
		const lineReference = /^@\{([a-zA-Z0-9_-]{1,80})\}/.exec(rest)
		if (lineReference) { tokens.push({ kind: 'reference', text: lineReference[0], from: i, to: i + lineReference[0].length }); i += lineReference[0].length; continue }
		const input = /^\?\{([a-zA-Z0-9_-]{1,80})\}/.exec(rest)
		if (input) { tokens.push({ kind: 'input', text: input[1], from: i, to: i + input[0].length }); i += input[0].length; continue }
		const date = /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})(?=$|[\s+\-*/();?<>!=&|])/.exec(rest)
		if (date) { tokens.push({ kind: 'date', text: date[0] }); i += date[0].length; continue }
		const clock = /^\d{1,2}:\d{2}(?::\d{2})?(?=$|[\s+\-*/();?<>!=&|])/.exec(rest)
		if (clock) { tokens.push({ kind: 'clock', text: clock[0] }); i += clock[0].length; continue }
		const number = /^\d[\d.,]*(?:[eE][+-]?\d+)?/.exec(rest)
		if (number) {
			const raw = number[0]
			const match = /^(.*?)([eE][+-]?\d+)?$/.exec(raw)
			const mantissa = match[1]
			const exponent = match[2] || ''
			const valid = english
				? /^(?:\d+|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/.test(mantissa)
				: /^(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d+)?$/.test(mantissa)
			if (!valid) fail(english ? t('cocalculator', 'Unclear number: use a decimal point, e.g. 12.50') : t('cocalculator', 'Unclear number: use a decimal comma, e.g. 12,50'))
			const normalized = english ? mantissa.replaceAll(',', '') : mantissa.replaceAll('.', '').replace(',', '.')
			tokens.push({ kind: 'number', text: normalized + exponent.toLowerCase() })
			i += raw.length; continue
		}
		const temperature = /^(?:°\s*[CF]|℃|℉)/i.exec(rest)
		if (temperature) { tokens.push({ kind: 'name', text: temperature[0].replace(/\s/g, '').toUpperCase() }); i += temperature[0].length; continue }
		const currencyName = /^(?:US-Dollar|Schweizer\s+Franken|Bitcoin\s+Cash|Ethereum\s+Classic|USD\s+Coin|Feinunzen?\s+(?:Gold|Silber|Platin|Palladium))(?![\p{L}\p{N}_])/iu.exec(rest)
		if (currencyName) {
			tokens.push({ kind: 'name', text: simpleUnit(currencyName[0].replace(/\s+/g, ' ')).symbol, from: i, to: i + currencyName[0].length })
			i += currencyName[0].length; continue
		}
		const name = /^[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*[²³]?/u.exec(rest)
		const attachedUnit = tokens.at(-1)?.kind === 'number' && name && !simpleUnit(name[0]) && /^([\p{L}]+)(?=\d)/u.exec(name[0])
		if (attachedUnit && compoundUnitGroup(attachedUnit[1])) { tokens.push({ kind: 'name', text: attachedUnit[1] }); i += attachedUnit[1].length; continue }
		if (name) { tokens.push({ kind: 'name', text: name[0], from: i, to: i + name[0].length }); i += name[0].length; continue }
		if ('€$£₿'.includes(rest[0])) { tokens.push({ kind: 'name', text: { '€': 'EUR', '$': 'USD', '£': 'GBP', '₿': 'BTC' }[rest[0]], from: i, to: i + 1 }); i++; continue }
		const operator = /^(?:==|!=|>=|<=|&&|\|\|)/.exec(rest)
		if (operator) { tokens.push({ kind: operator[0], text: operator[0] }); i += operator[0].length; continue }
		if ('+-*/^();%?<>!='.includes(rest[0])) { tokens.push({ kind: rest[0], text: rest[0] }); i++; continue }
		fail(t('cocalculator', 'Unsupported character “{char}”', { char: rest[0] }, { escape: false, sanitize: false }))
	}
	if (tokens.length > MAX_LINE_TOKENS) fail(t('cocalculator', 'Too many calculation steps in one row'))
	tokens.push({ kind: 'end' })
	return tokens
}

export function parse(source, numberFormat = 'de-AT') {
	const tokens = tokenize(source, numberFormat)
	let position = 0, depth = 0
	const peek = () => tokens[position]
	const take = kind => { if (peek().kind !== kind) fail(t('cocalculator', 'Expected: {expected}', { expected: kind === 'end' ? t('cocalculator', 'end of calculation') : kind }, { escape: false, sanitize: false })); return tokens[position++] }
	const word = token => token?.kind === 'name' ? token.text.toLocaleLowerCase('de') : ''
	const startsOperand = token => ['number', 'string', 'date', 'clock', 'name', 'reference', 'input', '('].includes(token?.kind)
	const isPercent = token => token?.kind === '%' || word(token) === 'prozent'
	const percentFormat = () => ['in', 'als'].includes(word(peek())) && isPercent(tokens[position + 1])
	const takeWord = expected => { if (word(peek()) !== expected) fail(t('cocalculator', 'Expected “{expected}”', { expected }, { escape: false, sanitize: false })); position++ }
	const naturalConditional = () => {
		let level = 0
		for (const token of tokens.slice(position + 1)) {
			if (token.kind === '(') level++
			if (token.kind === ')') { if (level === 0) break; level-- }
			if (level === 0 && ['dann', 'then'].includes(word(token))) return true
			if (level === 0 && [';', 'end'].includes(token.kind)) break
		}
		return false
	}
	function decision(language) {
		if (++depth > 60) fail(t('cocalculator', 'Calculation nested too deeply'))
		const condition = expression()
		takeWord(language === 'wenn' ? 'dann' : 'then')
		const args = [condition, expression()]
		const next = word(peek()), otherwise = language === 'wenn' ? 'sonst' : 'else'
		if (next === (language === 'wenn' ? 'sonstwenn' : 'elseif') || next === otherwise && word(tokens[position + 1]) === language) {
			position += next === otherwise ? 2 : 1
			args.push(decision(language))
		} else if (next === otherwise) { position++; args.push(expression()) }
		depth--
		return { type: 'call', name: 'if', args }
	}
	function readSpan(left, percentOnly = false) {
		if (!percentOnly && word(peek()) === 'bis') {
			position++; return { type: 'binary', op: 'bis', left, right: expression(6) }
		}
		takeWord('auf'); const right = expression(6)
		if (!percentOnly && !percentFormat()) fail(t('cocalculator', 'Enter the percentage change as “von … auf … in Prozent”'))
		return { type: 'percentage', mode: 'change', left, right }
	}
	function targetUnit() {
		const unit = simpleUnit(take('name').text)
		if (!unit) fail(t('cocalculator', 'Unknown target unit'))
		let symbol = unit.symbol
		if ((peek().kind === '/' || word(peek()) === 'pro') && tokens[position + 1]?.kind === 'name' && simpleUnit(tokens[position + 1].text)) {
			position++; symbol += '/' + simpleUnit(take('name').text).symbol
		}
		return unitInfo(symbol, D).symbol
	}
	function conversionNode(arg) {
		const from = peek().from
		const unit = targetUnit()
		return { type: 'convert', arg, unit, from, to: tokens[position - 1].to }
	}
	function expression(min = 0) {
		if (++depth > 60) fail(t('cocalculator', 'Calculation nested too deeply'))
		let node
		const token = peek()
		const prefixOperand = startsOperand(tokens[position + 1]) || ['+', '-'].includes(tokens[position + 1]?.kind) && /^\s+[+-]/.test(source.slice(token.to))
		if (['wenn', 'if'].includes(word(token)) && naturalConditional()) {
			position++; node = decision(word(token))
		} else if (token.kind === '!' || ['nicht', 'not'].includes(word(token)) && startsOperand(tokens[position + 1])) {
			position++; node = { type: 'not', arg: expression(4) }
		} else if (workdayQuery(token.text || '') && ['in', 'bis', 'seit', 'von', 'zwischen'].includes(word(tokens[position + 1]))) {
			position += 2; const op = word(tokens[position - 1]), left = expression(6)
			if (['von', 'zwischen'].includes(op)) {
				takeWord(op === 'von' ? 'bis' : 'und')
				node = { type: 'work-span', mode: workdayQuery(token.text), op, left, right: expression(6), inclusive: false }
			} else node = { type: 'work-span', mode: workdayQuery(token.text), op, right: left, inclusive: false }
		} else if (calendarQuery(token.text || '') && !['(', '+', '-'].includes(tokens[position + 1]?.kind) && startsOperand(tokens[position + 1])) {
			position++
			if (['von', 'am'].includes(word(peek()))) position++
			node = { type: 'calendar-info', mode: calendarQuery(token.text), arg: expression(11) }
		} else if (token.kind === 'name' && timeUnit(token.text) && ['bis', 'seit', 'zwischen'].includes(word(tokens[position + 1]))) {
			position += 2; const op = word(tokens[position - 1])
			const left = expression(6)
			if (op === 'zwischen') {
				takeWord('und'); node = { type: 'convert', unit: simpleUnit(token.text).symbol, arg: { type: 'binary', op: 'bis', left, right: expression(6) } }
			} else node = { type: 'relative-interval', op, unit: simpleUnit(token.text).symbol, arg: left }
		} else if (word(token) === 'prozentänderung' && word(tokens[position + 1]) === 'von') {
			position += 2; node = readSpan(expression(6), true)
		} else if (['in', 'vor'].includes(word(token)) && prefixOperand) {
			position++; node = { type: 'relative-shift', op: word(token) === 'vor' ? '-' : '+', right: expression(11) }
		} else if (word(token) === 'von' && prefixOperand) {
			position++; node = readSpan(expression(6))
		} else if (token.kind === 'name' && isCurrency(simpleUnit(token.text)?.symbol) && tokens[position + 1]?.kind === 'number') {
			position++; node = { type: 'unit', unit: simpleUnit(token.text).symbol, arg: expression(41) }
		} else if (token.kind === '+' || token.kind === '-') { position++; node = { type: 'unary', op: token.kind, arg: expression(25) } }
		else if (token.kind === 'number' || token.kind === 'string') { position++; node = { type: token.kind, text: token.text, raw: token.raw, from: token.from, to: token.to } }
		else if (token.kind === 'date' || token.kind === 'clock') { position++; node = { type: token.kind, text: token.text } }
		else if (token.kind === '(') { position++; node = expression(); take(')') }
		else if (token.kind === 'reference') { position++; node = { type: 'ref', name: token.text, from: token.from, to: token.to } }
		else if (token.kind === 'input') { position++; node = { type: 'input', id: token.text, from: token.from, to: token.to } }
		else if (token.kind === 'name') {
			position++
			if (peek().kind === '(') {
				position++; const args = []
				if (peek().kind !== ')') {
					do { if (args.length) take(';'); args.push(expression()) } while (peek().kind === ';')
				}
				take(')'); node = { type: 'call', name: token.text.toLowerCase(), args }
				if (['balken', 'bar'].includes(node.name)) {
					if (args.length < 2 || args.length > 4 || args[1].type !== 'string' || (args[2] && (args[2].type !== 'string' || !BAR_COLORS.includes(args[2].text)))) fail(t('cocalculator', 'Progress bar: fill; label; color; value'))
					const color = args[2]?.text || 'blue'
					const valueArg = args[3] || null
					const valueParts = valueArg?.type === 'string' ? barLabelParts(valueArg) : []
					node = { type: 'bar', arg: args[0], parts: barLabelParts(args[1]), label: args[1].text, color, valueArg, valueParts }
				}
			} else node = { type: 'ref', name: token.text, from: token.from, to: token.to }
		} else fail(t('cocalculator', 'Incomplete calculation'))
		while (true) {
			const next = peek()
			if (min <= 5 && word(next) === 'auf') {
				position++; const step = expression(6), mode = word(peek())
				if (!['runden', 'aufrunden', 'abrunden'].includes(mode)) fail(t('cocalculator', 'After the rounding step, specify “runden”, “aufrunden” or “abrunden”'))
				position++; node = { type: 'call', name: mode === 'runden' ? 'roundto' : mode === 'aufrunden' ? 'ceilto' : 'floorto', args: [node, step] }; continue
			}
			if (min <= 40 && (isPercent(next) || next.kind === 'name' && simpleUnit(next.text))) {
				position++; node = { type: isPercent(next) ? 'percent' : 'unit', unit: simpleUnit(next.text)?.symbol, arg: node }; continue
			}
			const durationOffset = word(next) === 'und' ? 1 : 0
			const durationNumber = tokens[position + durationOffset], durationUnit = tokens[position + durationOffset + 1]
			if (min <= 40 && ['unit', 'duration'].includes(node.type) && compoundUnitGroup(node.unit) && durationNumber?.kind === 'number' && durationUnit?.kind === 'name' && compoundUnitGroup(durationUnit.text) === compoundUnitGroup(node.unit)) {
				position += durationOffset + 2
				node = { type: 'duration', left: node, right: { type: 'unit', unit: simpleUnit(durationUnit.text).symbol, arg: { type: 'number', text: durationNumber.text } }, unit: node.unit }
				continue
			}
			if (min <= 5 && percentFormat()) {
				position += 2; node = { type: 'percentage', mode: 'format', left: node }; continue
			}
			if (min <= 5 && word(next) === 'inklusive') {
				if (node.type === 'work-span') { position++; node = { ...node, inclusive: true }; continue }
				if (node.type !== 'binary' || node.op !== 'bis') fail(t('cocalculator', 'Use “inklusive” after a range written as “von … bis …”'))
				position++; node = { type: 'inclusive-span', left: node.left, right: node.right }; continue
			}
			if (min <= 5 && ['ist', 'sind'].includes(word(next))) {
				position++
				if (['wie', 'wieviel', 'wieviele'].includes(word(peek()))) {
					if (word(peek()) === 'wie') {
						position++
						if (!['viel', 'viele'].includes(word(peek()))) fail(t('cocalculator', 'Expected “viel” or “viele”'))
						position++
					} else position++
					if (peek().kind === 'name' && isCurrency(simpleUnit(peek().text)?.symbol)) node = conversionNode(node)
					else {
						if (!isPercent(peek())) fail(t('cocalculator', 'Expected “Prozent”, % or a currency'))
						position++; takeWord('von')
						node = { type: 'percentage', mode: 'ratio', left: node, right: expression(6) }
					}
				} else {
					const right = expression(21); let mode = 'base'
					if (['mehr', 'weniger'].includes(word(peek()))) {
						mode = word(peek()) === 'mehr' ? 'base-on' : 'base-off'; position++; takeWord('als')
					} else takeWord('von')
					takeWord('was'); node = { type: 'percentage', mode, left: node, right }
				}
				continue
			}
			if (min <= 20 && word(next) === 'von') {
				position++; node = { type: 'percentage', mode: 'of', left: node, right: expression(21) }; continue
			}
			if (min <= 10 && ['mit', 'nach'].includes(word(next))) {
				const op = word(next); position++; const right = expression(11)
				if (op === 'mit' || ['rabatt', 'aufschlag'].includes(word(peek()))) {
					if (!['rabatt', 'aufschlag'].includes(word(peek()))) fail(t('cocalculator', 'Enter “Rabatt” or “Aufschlag” after the percentage'))
					const off = word(peek()) === 'rabatt'; position++
					node = { type: 'percentage', mode: `${op === 'mit' ? 'apply' : 'base'}-${off ? 'off' : 'on'}`, left: node, right }
				} else node = { type: 'temporal-shift', op: '+', left: node, right }
				continue
			}
			const conversion = ['in', 'to'].includes(word(next)) && (word(next) === 'to' || tokens[position + 1]?.kind === 'name' && simpleUnit(tokens[position + 1].text))
			if (min <= 5 && conversion) {
				const workMode = workdayQuery(tokens[position + 1]?.text || '')
				if (workMode && (node.type === 'binary' && node.op === 'bis' || node.type === 'inclusive-span')) {
					position += 2; node = { type: 'work-span', mode: workMode, op: 'von', left: node.left, right: node.right, inclusive: node.type === 'inclusive-span' }; continue
				}
				position++; node = conversionNode(node); continue
			}
			if (min <= 10 && !conversion && !percentFormat() && ['in', 'vor'].includes(word(next))) {
				position++; node = { type: 'temporal-shift', op: word(next) === 'vor' ? '-' : '+', left: node, right: expression(11) }; continue
			}
			const op = { bis: 'bis', plus: '+', minus: '-', pro: '/', und: '&&', and: '&&', oder: '||', or: '||' }[word(next)] || (next.kind === '=' ? '==' : next.kind)
			const priority = { '||': 2, '&&': 3, '==': 4, '!=': 4, '>': 4, '<': 4, '>=': 4, '<=': 4, bis: 5, '+': 10, '-': 10, '*': 20, '/': 20, '^': 30 }[op]
			if (priority === undefined || priority < min) break
			position++; node = { type: 'binary', op, left: node, right: expression(priority + (op === '^' ? 0 : 1)) }
		}
		depth--; return node
	}
	const ast = expression(); if (ast.type === 'convert' && word(peek()) === 'umrechnen') position++; if (peek().kind === '?') position++; take('end'); return ast
}

export function expressionVariableReferences(source, settings = {}) {
	return astVariableReferences(parse(source, settings.numberFormat || 'de-AT'))
}

function astVariableReferences(ast) {
	const references = []
	function visit(node) {
		if (node.type === 'ref' && !node.name.startsWith('@{')) references.push({ name: node.name, from: node.from, to: node.to })
		if (node.arg) visit(node.arg)
		if (node.left) visit(node.left)
		if (node.right) visit(node.right)
		if (node.valueArg && node.valueArg.type !== 'string') visit(node.valueArg)
		for (const arg of node.args || []) visit(arg)
		for (const part of node.parts || []) if (part.type === 'ref') visit(part)
		for (const part of node.valueParts || []) if (part.type === 'ref') visit(part)
	}
	visit(ast)
	return references
}

function add(a, b, subtract = false) {
	if (!a.kind && !b.kind && !a.unit && !b.unit && a.percent === b.percent) {
		return checked(value(subtract ? a.n.minus(b.n) : a.n.plus(b.n), '', a.percent))
	}
	if (a.kind === 'empty' || b.kind === 'empty') fail(t('cocalculator', 'Condition is false. Provide an else value to use the result in calculations'))
	if (['boolean', 'text'].includes(a.kind) || ['boolean', 'text'].includes(b.kind)) fail(t('cocalculator', 'Text and boolean values are not numbers'))
	if (isTemperature(a.unit) || isTemperature(b.unit)) fail(t('cocalculator', 'Temperatures can be converted or compared with min/max, but cannot be added'))
	if (a.kind || b.kind || a.unit !== b.unit) {
		const period = combinedCalendarDuration(a, b, subtract, value, unitInfo, D)
		if (period) return checked(period)
	}
	if (b.percent && !a.percent) return checked(value(subtract ? a.n.minus(a.n.times(b.n)) : a.n.plus(a.n.times(b.n)), a.unit, false, a.unitSingular))
	if (a.kind || b.kind) fail(t('cocalculator', 'Dates and times cannot be added'))
	let right = b.n
	if (a.unit !== b.unit) {
		try { right = convertedNumber(b, a.unit, D) } catch { fail(t('cocalculator', 'Incompatible units: add them separately')) }
	}
	return checked(value(subtract ? a.n.minus(right) : a.n.plus(right), a.unit, a.percent && b.percent, a.unitSingular))
}

export const isSummableValue = v => Boolean(v && !v.kind && !isTemperature(v.unit))
function aggregate(values, omitTemporal = false) {
	if (omitTemporal) values = values.filter(isSummableValue)
	if (!values.length) return null
	if (values.some(v => v.kind || v.percent !== values[0].percent)) fail(t('cocalculator', 'Incompatible values: add them separately'))
	return values.reduce((sum, v) => add(sum, v), withMagnitude(values[0], 0))
}

function areaSummary(rows, numberFormat) {
	const calculations = rows.filter(row => row.kind === 'calculation')
	let total = null, error = null
	try {
		if (calculations.some(row => row.error)) fail(t('cocalculator', 'Total unavailable: a calculation row contains an error'))
		const timers = rows.filter(row => ['timer', 'counter'].includes(row.kind) && !row.error && row.value)
		total = aggregate([...calculations, ...timers].map(row => row.value), true)
	} catch (e) { error = e.message }
	return { total, error, totalText: formatValue(total, { numberFormat }), totalSource: formatSourceValue(total, { numberFormat }) }
}

// Transient selection summaries use the exact same unit, percentage and range
// checks as written sum() expressions, without creating source text.
export const sumValues = values => aggregate(values)

function nodeMatches(node, predicate) {
	if (!node || typeof node !== 'object') return false
	if (predicate(node)) return true
	if (nodeMatches(node.arg, predicate) || nodeMatches(node.left, predicate) || nodeMatches(node.right, predicate) || nodeMatches(node.valueArg, predicate)) return true
	return (node.args || []).some(item => nodeMatches(item, predicate)) || (node.parts || []).some(item => nodeMatches(item, predicate))
}

function barCaption(node, resolve, settings) {
	return node.parts.map(part => part.type === 'ref' ? formatValue(resolve(part.name), settings) : part.text).join('')
}

function evaluate(node, resolve, currentTemporal, resolveTag, depth = 0, currentSettings = {}) {
	if (depth > 100) fail(t('cocalculator', 'Too many dependent calculation steps'))
	const run = ast => evaluate(ast, resolve, currentTemporal, resolveTag, depth + 1, currentSettings)
	if (node.type === 'bar') {
		if (depth !== 0) fail(t('cocalculator', 'Put each progress bar on its own row'))
		const fill = run(node.arg)
		if (fill.kind || fill.unit) fail(t('cocalculator', 'The progress bar fill must be a number from 0 to 100'))
		const n = fill.percent ? fill.n.times(100) : fill.n
		if (n.lt(0) || n.gt(100)) fail(t('cocalculator', 'The progress bar fill must be between 0 and 100'))
		if (!node.label.trim() || /[\u0000-\u001f\u007f]/.test(node.label)) fail(t('cocalculator', 'Enter a single-line label'))
		const text = barCaption(node, resolve, currentSettings)
		let resultText = '', sourceValue = ''
		if (node.valueArg) {
			if (node.valueArg.type === 'string') {
				if (/[\u0000-\u001f\u007f]/.test(node.valueArg.text)) fail(t('cocalculator', 'Text results must fit on one line'))
				resultText = node.valueArg.text.trim() ? barCaption({ parts: node.valueParts, label: node.valueArg.text }, resolve, currentSettings) : ''
				sourceValue = resultText
			} else {
				const val = run(node.valueArg)
				resultText = formatValue(val, currentSettings)
				sourceValue = formatSourceValue(val, currentSettings)
			}
		}
		return { ...value(n), kind: 'bar', text, color: node.color, resultText, sourceValue }
	}
	if (node.type === 'number') return checked(value(node.text))
	if (node.type === 'string') {
		if (/[\u0000-\u001f\u007f]/.test(node.text)) fail(t('cocalculator', 'Text results must fit on one line'))
		return { ...value(0), kind: 'text', text: node.text }
	}
	if (node.type === 'not') return booleanValue(!conditionTruth(run(node.arg)), value)
	if (node.type === 'date') return { ...value(dateLiteral(node.text)), kind: 'date' }
	if (node.type === 'clock') return { ...value(clockLiteral(node.text)), kind: 'clock' }
	if (node.type === 'ref') return resolve(node.name)
	if (node.type === 'input') return resolve(null, node)
	if (node.type === 'unary') {
		const a = run(node.arg)
		if (a.kind === 'period') return { ...a, n: node.op === '-' ? a.n.neg() : a.n, seconds: node.op === '-' ? a.seconds.neg() : a.seconds }
		if (a.kind) fail(t('cocalculator', 'Dates, times and weekdays cannot take a sign'))
		return checked(withMagnitude(a, node.op === '-' ? a.n.neg() : a.n))
	}
	if (node.type === 'unit') { const a = run(node.arg); if (a.unit || a.percent || a.kind) fail(t('cocalculator', 'Attach a unit only to a plain number')); return checked(value(a.n, node.unit)) }
	if (node.type === 'percent') { const a = run(node.arg); if (a.unit || a.percent || a.kind) fail(t('cocalculator', 'A percentage requires a number without a unit')); return value(a.n.div(100), '', true) }
	if (node.type === 'convert') {
		const a = run(node.arg)
		const exchange = isCurrency(a.unit) && isCurrency(node.unit) && a.unit !== node.unit && !a.percent && !a.kind
		return checked(value(exchange ? currentSettings.currencyConvert(a, node.unit, node) : convertedNumber(a, node.unit, D), node.unit))
	}
	if (node.type === 'duration') return add(run(node.left), run(node.right))
	if (node.type === 'percentage') return checked(percentageCalculation(node.mode, run(node.left), node.right ? run(node.right) : null, value, D))
	if (node.type === 'calendar-info') return calendarInformation(node.mode, run(node.arg), value)
	if (node.type === 'inclusive-span') return inclusiveDateInterval(run(node.left), run(node.right), value)
	if (node.type === 'work-span') {
		const right = run(node.right), origin = node.left ? run(node.left) : currentTemporal('heute')
		const end = node.op === 'in' ? temporalOperation(origin, right, '+', value, unitInfo, D) : right
		return checked(workdaySpan(node.mode, node.op === 'seit' ? end : origin, node.op === 'seit' ? origin : end, node.inclusive, value, null, unitInfo, D))
	}
	if (node.type === 'relative-interval') {
		const date = run(node.arg)
		if (!['date', 'clock'].includes(date.kind)) fail(t('cocalculator', '“bis” and “seit” require a date or time'))
		const origin = currentTemporal(date.kind === 'date' ? 'heute' : 'jetzt')
		const interval = node.op === 'seit' ? temporalOperation(date, origin, 'bis', value, unitInfo, D) : temporalOperation(origin, date, 'bis', value, unitInfo, D)
		return checked(value(convertedNumber(interval, node.unit, D), node.unit))
	}
	if (node.type === 'relative-shift' || node.type === 'temporal-shift') {
		const b = run(node.right)
		const a = node.type === 'relative-shift' ? currentTemporal(implicitTemporalOrigin(b, unitInfo, D)) : run(node.left)
		if (!a.kind) fail(t('cocalculator', '“in”, “vor” and “nach” require a date or time'))
		return checked(temporalOperation(a, b, node.op, value, unitInfo, D))
	}
	if (node.type === 'binary') {
		const a = run(node.left)
		if (['&&', '||'].includes(node.op)) {
			const truth = conditionTruth(a)
			return booleanValue(node.op === '&&' ? truth && conditionTruth(run(node.right)) : truth || conditionTruth(run(node.right)), value)
		}
		const b = run(node.right)
		if (a.kind === 'empty' || b.kind === 'empty') fail(t('cocalculator', 'Condition is false. Provide an else value to use the result in calculations'))
		if (comparisonOperator(node.op)) return compareValues(node.op, a, b, value, D)
		if (['boolean', 'text'].includes(a.kind) || ['boolean', 'text'].includes(b.kind)) fail(t('cocalculator', 'Text and boolean values are not numbers'))
		if (['+', '-'].includes(node.op) && (a.kind === 'period' || b.kind === 'period') && a.kind !== 'date' && b.kind !== 'date') return add(a, b, node.op === '-')
		if ((a.kind === 'period' || b.kind === 'period') && ['*', '/'].includes(node.op)) {
			const period = a.kind === 'period' ? a : b, scalar = period === a ? b : a
			if (scalar.kind || scalar.unit || scalar.percent || node.op === '/' && period !== a) fail(t('cocalculator', 'Scale a calendar period only by a plain number'))
			if (node.op === '/' && scalar.n.isZero()) fail(t('cocalculator', 'Division by zero'))
			const n = node.op === '/' ? period.n.div(scalar.n) : period.n.times(scalar.n), seconds = node.op === '/' ? period.seconds.div(scalar.n) : period.seconds.times(scalar.n)
			if (!seconds.isFinite() || seconds.abs().gt('1e1000')) fail(t('cocalculator', 'Result outside the supported range'))
			return checked({ ...period, n, seconds })
		}
		const temporal = temporalOperation(a, b, node.op, value, unitInfo, D)
		if (temporal) return checked(temporal)
		if (node.op === 'bis') fail(t('cocalculator', '“bis” requires two dates or two times'))
		if (node.op === '+') return add(a, b)
		if (node.op === '-') return add(a, b, true)
		if (isTemperature(a.unit) || isTemperature(b.unit)) fail(t('cocalculator', 'Temperatures can be converted or compared with min/max, but cannot be multiplied or divided'))
		if (node.op === '*') {
			if (a.unit && b.unit) return checked(multipliedQuantity(a, b, false, D))
			return checked(value(a.n.times(b.n), a.unit || b.unit, false, a.unitSingular || b.unitSingular))
		}
		if (node.op === '/') {
			if (b.n.isZero()) fail(t('cocalculator', 'Division by zero'))
			if (b.unit) return checked(multipliedQuantity(a, b, true, D))
			return checked(value(a.n.div(b.n), a.unit, false, a.unitSingular))
		}
		if (a.unit || b.unit || !b.n.isInteger() || b.n.abs().gt(1000)) fail(t('cocalculator', 'Use a unitless integer exponent from −1000 to 1000'))
		return checked(value(a.n.pow(b.n)))
	}
	if (node.type === 'call') {
		if (['if', 'wenn'].includes(node.name)) {
			if (node.args.length < 2 || node.args.length > 3) fail(t('cocalculator', 'if(condition; then; else) expects two or three arguments'))
			const selected = node.args[conditionTruth(run(node.args[0])) ? 1 : 2]
			return selected ? run(selected) : { ...value(0), kind: 'empty' }
		}
		if (node.name === 'subtotal') fail(t('cocalculator', 'Put subtotal() on its own subtotal row'))
		if (node.name === 'total') fail(t('cocalculator', 'Put total() on its own grand total row'))
		if (['tagsum', 'tagaverage'].includes(node.name)) {
			if (node.args.length < 1 || node.args.length > 2 || node.args.some(arg => arg.type !== 'string')) fail(t('cocalculator', '{fn}("tag"; "c2") expects a quoted tag and an optional quoted calculation area', { fn: node.name }, { escape: false, sanitize: false }))
			return resolveTag(node.name, tagKey(node.args[0].text), node.args[1]?.text)
		}
		const args = node.args.map(run)
		if (roundingMode(node.name)) {
			if (args.length !== 2) fail(t('cocalculator', '{fn}(value; step) expects exactly two values', { fn: node.name }, { escape: false, sanitize: false }))
			return checked(roundToStep(roundingMode(node.name), args[0], args[1], value, D))
		}
		if (workdayQuery(node.name) || node.name === 'inclusiveworkdays') return checked(workdayFunction(node.name, args, value, unitInfo, D))
		if (calendarQuery(node.name)) {
			if (args.length > 1) fail(t('cocalculator', '{fn}() takes a date, or no argument for today', { fn: node.name }, { escape: false, sanitize: false }))
			return calendarInformation(calendarQuery(node.name), args[0] || currentTemporal('heute'), value)
		}
		if (['daysbetween', 'inclusivedays'].includes(node.name)) {
			if (args.length !== 2 || args.some(arg => arg.kind !== 'date')) fail(t('cocalculator', '{fn}() expects two dates', { fn: node.name }, { escape: false, sanitize: false }))
			return node.name === 'inclusivedays' ? inclusiveDateInterval(args[0], args[1], value) : value(args[1].n.minus(args[0].n), 'Tage')
		}
		if (args.some(arg => ['weekday', 'period', 'boolean', 'text', 'empty'].includes(arg.kind))) fail(t('cocalculator', 'This function requires numbers or comparable values'))
		if (['min', 'max'].includes(node.name)) {
			if (!args.length) fail(t('cocalculator', '{fn}() expects at least one value', { fn: node.name }, { escape: false, sanitize: false }))
			const normalized = args.map(arg => {
				if (arg.kind !== args[0].kind || arg.percent !== args[0].percent) fail(t('cocalculator', 'Incompatible values: compare them separately'))
				return arg.unit === args[0].unit ? arg : withMagnitude(args[0], convertedNumber(arg, args[0].unit, D))
			})
			return normalized.reduce((best, arg) => node.name === 'min' ? (arg.n.lt(best.n) ? arg : best) : (arg.n.gt(best.n) ? arg : best))
		}
		if (args.some(arg => arg.kind)) fail(t('cocalculator', 'This function requires numbers or durations instead of dates or times'))
		if (args.some(arg => isTemperature(arg.unit)) && !['ceil', 'floor', 'round', 'runden'].includes(node.name)) fail(t('cocalculator', 'Convert temperatures or compare them with min/max'))
		if (['abs', 'sqrt', 'ceil', 'floor'].includes(node.name)) {
			if (args.length !== 1) fail(t('cocalculator', '{fn}() expects exactly one value', { fn: node.name }, { escape: false, sanitize: false }))
			const arg = args[0]
			if (node.name === 'abs') return checked(withMagnitude(arg, arg.n.abs()))
			if (node.name === 'sqrt') {
				if (arg.unit || arg.percent) fail(t('cocalculator', 'sqrt() requires a number without a unit or percentage'))
				if (arg.n.isNegative()) fail(t('cocalculator', 'sqrt() requires a nonnegative number'))
				return checked(value(arg.n.sqrt()))
			}
			const scaled = arg.percent ? arg.n.times(100) : arg.n
			const rounded = node.name === 'ceil' ? scaled.ceil() : scaled.floor()
			return checked(withMagnitude(arg, arg.percent ? rounded.div(100) : rounded))
		}
		if (['sum', 'summe', 'average', 'mittelwert'].includes(node.name)) {
			const total = aggregate(args)
			if (!total) fail(t('cocalculator', 'Enter at least one value. Separate additional values with a semicolon'))
			return ['average', 'mittelwert'].includes(node.name) ? withMagnitude(total, total.n.div(args.length)) : total
		}
		if (['round', 'runden'].includes(node.name)) {
			if (args.length < 1 || args.length > 2) fail(t('cocalculator', 'round(value; places) expects one or two values'))
			const places = args[1] || value(2)
			if (places.unit || places.percent || !places.n.isInteger() || places.n.lt(0) || places.n.gt(12)) fail(t('cocalculator', 'Rounding supports 0 to 12 decimal places'))
			const number = args[0].percent ? args[0].n.times(100) : args[0].n
			const rounded = number.toDecimalPlaces(places.n.toNumber())
			return checked(withMagnitude(args[0], args[0].percent ? rounded.div(100) : rounded))
		}
		fail(t('cocalculator', 'Unknown function: {fn}', { fn: node.name }, { escape: false, sanitize: false }))
	}
	fail(t('cocalculator', 'Invalid calculation'))
}

function formatNumber(raw, numberFormat, grouping) {
	const match = /^(-?)(\d+)(?:\.(\d+))?([eE][+-]?\d+)?$/.exec(raw)
	if (!match) return raw
	const [, sign, integer, fraction, exponent = ''] = match
	const decimal = numberFormat === 'en-US' ? '.' : ','
	const group = numberFormat === 'en-US' ? ',' : '.'
	const whole = grouping && !exponent ? integer.replace(/\B(?=(\d{3})+(?!\d))/g, group) : integer
	return sign + whole + (fraction === undefined ? '' : decimal + fraction) + exponent.toLowerCase()
}

function formatExponential(n, maxDecimals = 4) {
	return n.toExponential(maxDecimals).replace(/(?:\.0+|(\.\d*?[1-9])0+)(?=[eE])/, (_, keep = '') => keep)
}

export function formatSourceValue(v, settings = {}) {
	if (!v) return ''
	if (v.kind === 'empty') return 'if(false; 0)'
	if (v.kind === 'boolean') return v.n.isZero() ? 'false' : 'true'
	if (v.kind === 'bar') return ''
	if (v.kind === 'text') return JSON.stringify(v.text)
	if (v.kind === 'weekday') return `weekday(${temporalText({ ...v, kind: 'date' }, true)})`
	if (v.kind === 'period') return calendarPeriodText(v, n => formatNumber(n.toString(), settings.numberFormat || 'de-AT', false), true)
	if (v.kind) return temporalText(v, true)
	const n = v.percent ? v.n.times(100) : v.n
	const raw = formatNumber(n.toString(), settings.numberFormat || 'de-AT', false)
	return raw + (v.percent ? ' %' : v.unit ? ' ' + unitLabel(v.unit, n, v.unitSingular) : '')
}

// Fields accept a signed number in the sheet's format, never formula source.
export function numericInputValue(source, settings = {}) {
	if (!source.trim()) fail(t('cocalculator', 'Missing input'))
	if (source.length > 120) fail(t('cocalculator', 'Number is too long'))
	const tokens = tokenize(source.trim(), settings.numberFormat || 'de-AT')
	const signed = ['+', '-'].includes(tokens[0].kind)
	if (tokens.length !== (signed ? 3 : 2) || tokens[signed ? 1 : 0].kind !== 'number') fail(t('cocalculator', 'Enter a number'))
	return checked(value((signed && tokens[0].kind === '-' ? '-' : '') + tokens[signed ? 1 : 0].text))
}

function fieldValue(field, settings) {
	try { return numericInputValue(field.value, settings) }
	catch (error) { fail(`${error.message}${field.title.trim() ? `: ${field.title}` : ''}`) }
}

// Diagram targets accept a literal quantity, never an arbitrary formula.
export function chartTargetValue(source, settings = {}) {
	if (!source.trim() || source.length > 120) fail(t('cocalculator', 'Enter a target value with a compatible unit.'))
	const ast = parse(source, settings.numberFormat || 'de-AT')
	const literal = node => node.type === 'number' || ['unit', 'percent', 'unary'].includes(node.type) && literal(node.arg)
	if (!literal(ast)) fail(t('cocalculator', 'Enter a target value or select a source as the target.'))
	return evaluate(ast)
}

export function numericInputError(source, settings = {}) {
	try { numericInputValue(source, settings); return '' } catch (error) { return error.message }
}

export function formatValue(v, settings = {}) {
	if (!v) return '—'
	if (v.kind === 'empty') return ''
	if (v.kind === 'boolean') return v.n.isZero() ? 'Nein' : 'Ja'
	if (v.kind === 'bar') return v.text
	if (v.kind === 'text') return v.text
	if (v.kind === 'period') return calendarPeriodText(v, n => formatNumber(n.toDecimalPlaces(4).toString(), settings.numberFormat || 'de-AT', true))
	if (v.kind) return temporalText(v, settings.numberFormat === 'en-US')
	const n = v.percent ? v.n.times(100) : v.n
	const highPrecisionCurrency = isHighPrecisionCurrency(v.unit)
	const fixedCurrency = isCurrency(v.unit) && !highPrecisionCurrency
	const digits = fixedCurrency ? 2 : highPrecisionCurrency ? 8 : 4
	const rounded = n.toDecimalPlaces(digits)
	const useExponential = rounded.abs().gte('1e15') || (!fixedCurrency && rounded.isZero() && !n.isZero())
	let raw = useExponential ? formatExponential(n, 4) : rounded.toFixed(fixedCurrency ? 2 : undefined)
	raw = formatNumber(raw, settings.numberFormat || 'de-AT', true)
	return raw + (v.percent ? ' %' : v.unit ? ' ' + unitLabel(v.unit, n, v.unitSingular) : '')
}

function splitTrailingComment(source) {
	const marker = trailingCommentIndex(source)
	return marker >= 0
		? { code: source.slice(0, marker).trim(), commentFrom: marker }
		: { code: source.trim(), commentFrom: -1 }
}

function freezeSyntax(value) {
	if (value && typeof value === 'object' && !Object.isFrozen(value)) {
		for (const child of Object.values(value)) freezeSyntax(child)
		Object.freeze(value)
	}
	return value
}

export function createLineParseCache(maxEntries = 4000) {
	const entries = new Map()
	return {
		get(key, build) {
			if (entries.has(key)) {
				const result = entries.get(key)
				entries.delete(key)
				entries.set(key, result)
				return result
			}
			const result = freezeSyntax(build())
			if (entries.size >= maxEntries) entries.delete(entries.keys().next().value)
			if (maxEntries > 0) entries.set(key, result)
			return result
		},
		clear: () => entries.clear(),
	}
}

function calloutRow({ source, tags, commentFrom }, index, kind) {
	return { source, tags, index, kind, ...(commentFrom >= 0 ? { commentFrom } : {}) }
}

// Fold only expressions whose value is completely determined by the stored
// literals. Currency conversions, names, references and dates use live context.
function isConstantArithmetic(node) {
	if (node.type === 'number') return true
	if (['unary', 'unit', 'percent'].includes(node.type)) return isConstantArithmetic(node.arg)
	return node.type === 'binary' && ['+', '-', '*', '/', '^'].includes(node.op)
		&& isConstantArithmetic(node.left) && isConstantArithmetic(node.right)
}
const literalDisplays = new WeakMap()

function blockDefinition(entry, owner) {
	const { expression, name: raw } = entry
	const name = raw.trim()
	const validName = identifier.test(name) && !reservedVariableName(name)
	const definition = {
		index: owner.index, id: variableEntryId(owner.id ?? owner.index, entry.id), entryId: entry.id, ownerId: owner.id,
		source: raw + ' = ' + expression, expression, expressionFrom: raw.length + 3,
		kind: 'definition', name: validName ? name : undefined, nameFrom: raw.indexOf(name), explicitName: true,
		inputs: [], currencyConversions: owner.currencyConversions,
	}
	if (!name && !expression.trim()) definition.kind = 'blank'
	else if (!identifier.test(name)) definition.error = t('cocalculator', 'Start with a letter or _. Digits are allowed after the first character. Spaces are not allowed.')
	else if (!validName) definition.error = t('cocalculator', '“{name}” is used by a function or unit. Choose a different name.', { name }, { escape: false })
	else if (!expression.trim()) definition.error = t('cocalculator', 'Enter a number, a formula or text in double quotes.')
	else if (expression.trim() === 'total()') definition.kind = 'total'
	else if (expression.trim() === 'subtotal()') definition.kind = 'subtotal'
	return definition
}

export function classifyLine(source) {
	if (isVariableBlock(source)) {
		const block = readVariableBlock(source)
		return { source, kind: 'variable-block', tags: [], block, ...(!block && { error: t('cocalculator', 'Invalid variable block') }) }
	}
	const tags = lineTags(source), masked = maskTags(source, tags), text = masked.trim()
	const { code, commentFrom } = splitTrailingComment(masked)
	const base = { source, tags, ...(commentFrom >= 0 ? { commentFrom } : {}) }
	const heading = /^#+(?:\s|$)/.test(code || source.trim())
	if (isCalloutExpression(text) || isCalloutHeader(text)) return { ...base, kind: 'callout' }
	if (isTocExpression(text)) return { ...base, kind: 'toc' }
	if (!code || heading || isFootnoteDefinition(code)) return { ...base, kind: heading ? 'heading' : 'note' }
	if (/^---(?:\s|$)/.test(code)) return { ...base, kind: 'section' }
	if (markdownList(code)) return { ...base, kind: 'list-candidate', expression: code, expressionFrom: masked.indexOf(code), commentFrom }
	if (isChartExpression(code)) return { ...base, kind: 'chart', expression: code, expressionFrom: masked.indexOf(code) }
	const assignment = /^([\p{L}_][\p{L}\p{N}_]*)\s*=(?!=)\s*([\s\S]*)$/u.exec(code)
	if (assignment) {
		const expression = assignment[2]
		const kind = expression === 'subtotal()' ? 'subtotal' : expression === 'total()' ? 'total' : isHabitExpression(expression) ? 'habit' : 'definition'
		const parsed = kind === 'habit' ? readHabitSource(expression) : null
		const invalidTracker = kind === 'habit' && !parsed
		return { ...base, kind, name: assignment[1], explicitName: true, habitTitle: parsed?.title || '', nameFrom: masked.indexOf(assignment[1]), expression, expressionFrom: masked.indexOf(expression, masked.indexOf('=') + 1), commentFrom, ...(invalidTracker ? { invalidTracker } : {}) }
	}
	if (isHabitExpression(code)) {
		const parsed = readHabitSource(code)
		const invalidTracker = !parsed
		const derivedName = parsed?.title ? habitTitleToVariableName(parsed.title) : ''
		return { ...base, kind: 'habit', name: derivedName || undefined, explicitName: false, habitTitle: parsed?.title || '', expression: code, expressionFrom: masked.indexOf(code), labeled: false, commentFrom, ...(invalidTracker ? { invalidTracker } : {}) }
	}
	const colon = expressionLabelIndex(code)
	const expression = colon >= 0 ? code.slice(colon + 1).trim() : code
	return { ...base, kind: 'candidate', expression, expressionFrom: masked.indexOf(expression, colon >= 0 ? masked.indexOf(code) + colon + 1 : 0), labeled: colon >= 0, commentFrom }
}

// Keep positions, never values, across independent-area recalculations. A
// reordered or replaced ID invalidates the index, including in-place changes.
function lineTargetLookup(scopes, localCache) {
	if (localCache && scopes.size === 1) {
		const [scope] = scopes.values()
		const { rows } = scope
		let index = localCache.lineIndex
		if (!index || rows.length !== index.ids.length || rows.some((row, i) => row.id !== index.ids[i])) {
			const ids = rows.map(row => row.id)
			const positions = new Map()
			ids.forEach((id, i) => { if (id) positions.set(id, i) })
			index = localCache.lineIndex = { ids, positions }
		}
		return id => {
			const position = index.positions.get(id)
			if (position !== undefined) return { scope, row: rows[position] }
		}
	}
	const targets = new Map()
	for (const scope of scopes.values()) for (const row of scope.rows) {
		if (row.id) targets.set(row.id, { scope, row })
	}
	return id => targets.get(id)
}

function rowReferences(row) {
	if (!row.source.includes('@{')) return []
	if (row.listValue || ['calculation', 'definition', 'subtotal', 'total', 'bar'].includes(row.kind)) {
		return referenceOccurrences(row.expression || '').map(ref => ({ ...ref, sourceFrom: row.expressionFrom + ref.from }))
	}
	if (row.kind === 'note' && row.expression) {
		const text = row.commentFrom >= 0 ? row.source.slice(0, row.commentFrom) : row.source
		return noteReferenceOccurrences(text).map(ref => ({ ...ref, sourceFrom: ref.from }))
	}
	if (row.kind.startsWith('table-')) return referenceOccurrences(row.source).map(ref => ({ ...ref, sourceFrom: ref.from }))
	return []
}

export function calculate(containers, settings = {}, context = {}) {
	const tableCellCache = new Map()
	const rowFailures = new WeakMap()
	const numberFormat = settings.numberFormat || 'de-AT'
	const parseExpression = source => context.parseCache
		? context.parseCache.get('ast:' + numberFormat + ':' + source, () => parse(source, numberFormat))
		: parse(source, numberFormat)
	let temporalContext
	const currentTemporal = name => relativeTemporal(name, temporalContext ||= calendarContext(settings, context.now || new Date()), value)
	const scopes = new Map()
	const scopeLookup = new Map()
	for (const c of containers) {
		const lines = c.text.split('\n')
		const limitError = c.text.length > MAX_CONTAINER_CHARS || lines.length > MAX_CALC_LINES
			? t('cocalculator', 'Calculation limit: up to 100,000 characters and 1,000 rows per area. The source is preserved.')
			: ''
		let inCallout = false
		const lineIds = c.lineIds ? [...c.lineIds] : []
		const notesById = new Map(Object.entries(c.inlineNotes || {}))
		const previous = context.literalRows?.numberFormat === numberFormat ? context.literalRows.rows : null
		const rows = lines.map((source, index) => {
			if (limitError) return { index, source, kind: 'note' }
			const prior = previous?.[index]
			// A digit-leading constant cannot open a quote or continue a callout.
			// Annotations and row identity belong to this particular occurrence.
			if (prior && prior.source === source && prior.id === lineIds[index] && !notesById.has(prior.id)) {
				inCallout = false
				return prior
			}
			const syntax = context.parseCache ? context.parseCache.get('line:' + source, () => classifyLine(source)) : classifyLine(source)
			// Quote blocks depend on the preceding line and stay outside the cache.
			if (syntax.kind === 'callout' || (!inCallout && isQuoteStart(lines, index))) {
				inCallout = true
				return calloutRow(syntax, index, 'callout')
			}
			if (inCallout && isCalloutContinuation(maskTags(source, syntax.tags).trim())) return calloutRow(syntax, index, 'callout-body')
			inCallout = false
			if (syntax.invalidTracker) return { ...syntax, index, error: t('cocalculator', 'Invalid tracker') }
			return { ...syntax, index }
		})
		// Reused constant rows already have their expression, value and display
		// metadata. Aggregation and reference lookup still see the complete area.
		const freshRows = previous ? rows.filter((row, index) => row !== previous[index]) : rows
		const definitions = new Map()
		const fieldDefinitions = new Map()
		// In the editor these collections are Vue reactive. Iterating once
		// avoids tracking a missing annotation property for every sheet row.
		for (const row of freshRows) {
			row.id = lineIds[row.index] || null
			row.currencyConversions = []
			if (row.block) row.definitions = row.block.entries.map(entry => blockDefinition(entry, row))
			row.inputs = notesById.get(row.id)?.filter(note => note.type === 'input') || []
			for (const field of row.inputs) {
				const name = field.title.trim()
				if (!identifier.test(name) || reservedVariableName(name)) continue
				const key = name.toLowerCase(), previous = fieldDefinitions.get(key)
				if (previous) {
					previous.ambiguous = true
					previous.error = t('cocalculator', 'Variable “{name}” is defined more than once', { name: previous.name }, { escape: false, sanitize: false })
					continue
				}
				// Bind the field value independently of the expression on its owning row.
				const definition = { name, id: row.id, index: row.index, fieldId: field.id, source: field.value, evaluated: true }
				try { definition.value = fieldValue(field, settings) }
				catch (error) { definition.error = error.message }
				fieldDefinitions.set(key, definition)
			}
		}
		for (const row of calculationRows(rows).filter(r => r.name)) {
			if (currencies.has(row.name)) row.error = t('cocalculator', 'This name is reserved for a currency')
			const previous = definitions.get(row.name)
			if (previous) {
				if (row.explicitName || previous.explicitName) {
					if (previous.entryId) previous.nameError = true
					if (row.entryId) row.nameError = true
					previous.error = row.error = t('cocalculator', 'Variable “{name}” is defined more than once', { name: row.name }, { escape: false, sanitize: false })
				}
			} else {
				definitions.set(row.name, row)
			}
		}
		const normalizedDefinitions = new Map()
		for (const [name, row] of definitions) {
			const keys = [name.toLowerCase()]
			if (row.habitTitle) keys.push(habitTitleToVariableName(row.habitTitle), row.habitTitle.toLowerCase())
			for (const key of keys) if (!normalizedDefinitions.has(key)) normalizedDefinitions.set(key, row)
		}
		const scopeObj = { ...c, rows, freshRows: calculationRows(freshRows), lines, definitions, normalizedDefinitions, fieldDefinitions, limitError }
		scopes.set(c.alias, scopeObj)
		scopeLookup.set(c.alias, scopeObj)
		scopeLookup.set(c.alias.toLowerCase(), scopeObj)
		if (c.title && typeof c.title === 'string' && c.title.trim()) {
			const cleanTitle = c.title.trim()
			scopeLookup.set(cleanTitle, scopeObj)
			scopeLookup.set(cleanTitle.toLowerCase(), scopeObj)
			const varTitle = habitTitleToVariableName(cleanTitle)
			if (varTitle) scopeLookup.set(varTitle, scopeObj)
		}
	}
	let lookupTarget
	function lineTarget(id) {
		lookupTarget ??= lineTargetLookup(scopes, context.literalRows)
		return lookupTarget(id)
	}
	for (const scope of scopes.values()) {
		if (scope.limitError) continue
		for (const row of scope.freshRows) {
			if (row.kind === 'list-candidate') {
				const masked = maskTags(row.source, row.tags)
				row.kind = isMarkdownListNote(masked, name => Boolean(findDefinition(scope, name))) ? 'note' : 'candidate'
				if (row.kind === 'note') {
					const list = markdownList(row.expression)
					// Only a standalone value evaluates the entire list item.
					if (isListValue(list.content)) {
						row.listValue = true
						row.expression = list.content
						row.expressionFrom += list.to
					}
				}
			}
			if (row.kind !== 'candidate') continue
			if (isCodeExpression(row.source)) {
				row.kind = 'code'
				if (!readCodeSource(row.source)) row.error = t('cocalculator', 'Invalid code block')
				continue
			}
			const exp = row.expression
			if (/^\d/.test(exp)) { row.kind = 'calculation'; continue }
			const identifierOperator = /^([\p{L}_][\p{L}\p{N}_]*)(\s*)([+*/^%<>=!&|-])(\s*)([\s\S]*)$/u.exec(exp)
			const identifierCalculation = () => {
				if (!identifierOperator) return false
				const varName = identifierOperator[1]
				const spaceBefore = identifierOperator[2]
				const op = identifierOperator[3]
				const spaceAfter = identifierOperator[4]
				const rest = identifierOperator[5]
				const trimmedRest = rest.trim()

				if (op === '*' && !findDefinition(scope, varName)) {
					const opIndex = varName.length + spaceBefore.length
					if (noteMarkdown(exp).formats.some(format => ['bold', 'italic'].includes(format.type) && format.from === opIndex)) {
						return false
					}
				}

				const isBuiltinName = name => Boolean(
					name && (
						currencies.has(name) ||
						simpleUnit(name) ||
						temporalName(name) ||
						booleanLiteral(name) !== undefined ||
						calendarQuery(name) ||
						workdayQuery(name)
					)
				)

				const leftDef = findDefinition(scope, varName)
				const isLeftKnown = Boolean(leftDef || isBuiltinName(varName))

				const rightWord = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(trimmedRest)?.[0]
				const rightDef = rightWord ? findDefinition(scope, rightWord) : null
				const isRightKnown = Boolean(rightDef || isBuiltinName(rightWord))
				const isRightValue = /^[\d(€$£₿"?!@+-]/.test(trimmedRest)

				const isWordJoin = !spaceBefore && !spaceAfter && /^\p{L}/u.test(rest)

				if (isWordJoin) {
					if (leftDef && rightDef) return true
					return false
				}

				if (isLeftKnown) return true
				if (isRightValue || isRightKnown) return true
				return false
			}
			const wordOperator = /^([\p{L}_][\p{L}\p{N}_]*)\s+(in|to|bis|seit|zwischen|vor|nach|plus|minus|pro|mit|von|als|auf|und|and|oder|or)\s/iu.exec(exp)
			const percentageQuestion = /^([\p{L}_][\p{L}\p{N}_]*)\s+(?:ist|sind)\s+(?:wie\s+viele?|wieviele?)\s/iu.exec(exp)
				|| /^([\p{L}_][\p{L}\p{N}_]*)\s+(?:ist|sind)\s+[\s\S]+\s+(?:von\s+was|(?:mehr|weniger)\s+als\s+was)\s*\??$/iu.exec(exp)
			const naturalPrefix = /^(?:in|vor|von)\s+([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*|[\d(@?+-])/iu.exec(exp)
			const intervalOperand = wordOperator && (/^(?:bis|seit|zwischen)$/iu.test(wordOperator[2]) || workdayQuery(wordOperator[1])) ? exp.slice(wordOperator[0].length) : null
			const unitWordCalculation = wordOperator && (simpleUnit(wordOperator[1]) || workdayQuery(wordOperator[1])) && (intervalOperand === null || /^[\d(@?+-]/.test(intervalOperand) || temporalName(intervalOperand.split(/\s/)[0]) || Boolean(findDefinition(scope, intervalOperand.split(/\s/)[0])) || /^[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)+/u.test(intervalOperand))
			const calendarPrefix = /^([\p{L}_][\p{L}\p{N}_]*)\s+([\s\S]+)$/u.exec(exp)
			const calendarQuestion = calendarPrefix && calendarQuery(calendarPrefix[1]) && (/^(?:von|am)\s/iu.test(calendarPrefix[2]) || /^[\d(@?]/.test(calendarPrefix[2]) || temporalName(calendarPrefix[2]) || Boolean(findDefinition(scope, calendarPrefix[2])))
			const negation = /^(?:nicht|not)\s+(\S+)/iu.exec(exp)
			const literalUnit = /^(?:true|false|wahr|falsch)\s+(\S+)/iu.exec(exp)
			const multiWordCurrency = /^(?:US-Dollar|Schweizer\s+Franken|Bitcoin\s+Cash|Ethereum\s+Classic|USD\s+Coin|Feinunzen?\s+(?:Gold|Silber|Platin|Palladium))\s+(?:(?:in|to)\s+\S|(?:ist|sind)\s+(?:wie\s+viele?|wieviele?)\s)/iu.test(exp)
			const recognizable = /^(?:[\d(€$£₿+-]|[@?]\{|["!])/.test(exp) || booleanLiteral(exp) !== undefined || /^(?:wenn\b[\s\S]+\bdann\b|if\b[\s\S]+\bthen\b)/iu.test(exp) || negation && (/^[\d("!]/.test(negation[1]) || booleanLiteral(negation[1]) !== undefined || Boolean(findDefinition(scope, negation[1])) || /[<>=!]/.test(exp)) || ['subtotal()', 'total()'].includes(exp) || temporalName(exp) || calendarQuery(exp) || calendarQuestion || /^prozentänderung\s+von\s/iu.test(exp) || /^[\p{L}_][\p{L}\p{N}_]*\s*\(/u.test(exp) || /^[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)+/u.test(exp) || Boolean(findDefinition(scope, exp)) || identifierCalculation()
				|| multiWordCurrency
				|| (literalUnit && simpleUnit(literalUnit[1]))
				|| (wordOperator && (Boolean(findDefinition(scope, wordOperator[1])) || temporalName(wordOperator[1]) || booleanLiteral(wordOperator[1]) !== undefined || unitWordCalculation))
				|| (percentageQuestion && (Boolean(findDefinition(scope, percentageQuestion[1])) || temporalName(percentageQuestion[1]) || simpleUnit(percentageQuestion[1])))
				|| (naturalPrefix && (/^[\d(@?+-]/.test(naturalPrefix[1]) || temporalName(naturalPrefix[1]) || Boolean(findDefinition(scope, naturalPrefix[1])) || naturalPrefix[1].includes('.')))
			if (!recognizable || /^https?:\/\//.test(row.source.trim())) { row.kind = 'note'; continue }
			if (isCounterExpression(exp)) {
				row.kind = 'counter'
				if (!readCounterSource(exp)) row.error = t('cocalculator', 'Invalid counter')
				continue
			}
			if (isTimerExpression(exp)) {
				row.kind = 'timer'
				if (!readTimerSource(exp)) row.error = t('cocalculator', 'Invalid timer')
				continue
			}
			if (isHabitExpression(exp)) {
				row.kind = 'habit'
				if (!readHabitSource(exp)) row.error = t('cocalculator', 'Invalid tracker')
				continue
			}
			if (!row.labeled && isTableExpression(exp)) {
				const parsed = readTableSource(row.source)
				const role = parsed?.role || tableKeywordRole(exp) || 'row'
				row.kind = role === 'header' ? 'table-header' : role === 'footer' ? 'table-footer' : 'table-row'
				if (!parsed) row.error = invalidTableMessage(role)
				continue
			}
			row.kind = isBarExpression(exp) ? 'bar' : exp === 'subtotal()' ? 'subtotal' : exp === 'total()' ? 'total' : 'calculation'
		}
		for (const row of scope.freshRows) {
			row.references = rowReferences(row)
			if (!['calculation', 'definition', 'bar'].includes(row.kind)) continue
			try {
				row.ast = parseExpression(row.expression)
				if (row.ast.type === 'bar' && row.kind !== 'bar') fail(t('cocalculator', 'Put each progress bar on its own row'))
				if (tagSummary(row.ast)) row.kind = 'tag-summary'
				if (context.parseCache && row.kind === 'calculation') {
					if (!literalDisplays.has(row.ast)) {
						let display = null
						if (isConstantArithmetic(row.ast)) {
							const literal = evaluate(row.ast)
							if (!literal.kind) display = { value: literal, result: formatValue(literal, settings), sourceValue: formatSourceValue(literal, settings) }
						}
						literalDisplays.set(row.ast, display)
					}
					const display = literalDisplays.get(row.ast)
					if (display) {
						row.value = value(display.value.n, display.value.unit, display.value.percent)
						row.result = display.result
						row.sourceValue = display.sourceValue
						row.evaluated = true
					}
				}
			} catch (error) { row.error ||= error.message }
		}
	}
	function evaluateRow(scope, row, trail = []) {
		if (row.error) throw rowFailures.get(row) || new Error(row.error)
		if (row.evaluated) return row.value
		const address = `${scope.alias}:${row.index}${row.entryId ? ':v:' + row.entryId : ''}`
		if (trail.includes(address)) fail(t('cocalculator', 'Circular reference at {area}.{name}', { area: scope.alias, name: row.name || t('cocalculator', 'Row {row}', { row: row.index + 1 }, { escape: false, sanitize: false }) }, { escape: false, sanitize: false }), 'cycle')
		if (trail.length > 60) fail(t('cocalculator', 'Too many dependent variables'))
		const nextTrail = [...trail, address]
		try {
			if (row.kind === 'habit') {
				const parsed = readHabitSource(row.expression || '')
				if (!parsed) fail(t('cocalculator', 'Invalid tracker'))
				const evaluated = evaluateHabit(parsed, context.now || new Date())
				row.habit = evaluated
				row.value = value(evaluated.valueNumber, evaluated.unit, false, evaluated.unitSingular)
				row.evaluated = true
				return row.value
			}
			if (row.kind === 'counter') {
				const parsed = readCounterSource(row.expression || '')
				if (!parsed) fail(t('cocalculator', 'Invalid counter'))
				row.counter = parsed
				row.value = value(parsed.value)
				row.evaluated = true
				return row.value
			}
			if (row.kind === 'timer') {
				const parsed = readTimerSource(row.expression || '')
				if (!parsed) fail(t('cocalculator', 'Invalid timer'))
				const stored = scope.timers?.[row.id]
				const elapsed = timerElapsedMs(stored, context.now || new Date())
				const minutes = ceilingMinutes(elapsed)
				row.timer = { title: parsed.title, elapsedMs: elapsed, exact: formatExactDuration(elapsed), running: Boolean(stored?.startedAt), minutes }
				row.value = value(minutes, 'min')
				row.evaluated = true
				return row.value
			}
			if (row.kind === 'subtotal' || row.kind === 'total') {
				let start = 0
				if (row.kind === 'subtotal') {
					for (let index = row.index - 1; index >= 0; index--) {
						if (scope.rows[index].kind === 'section') { start = index + 1; break }
					}
				}
				const sources = scope.rows.slice(start, row.kind === 'subtotal' ? row.index : undefined).filter(item => item.kind === 'calculation' || ['timer', 'counter'].includes(item.kind) && !item.error)
				const values = sources.map(item => {
					try { return evaluateRow(scope, item, nextTrail) }
					catch (error) {
						if (error.code === 'cycle') throw error
						fail(row.kind === 'subtotal' ? t('cocalculator', 'A calculation row in this section contains an error') : t('cocalculator', 'A calculation row in this area contains an error'))
					}
				})
				row.value = aggregate(values, true)
			} else {
				row.value = evaluate(row.ast || parseExpression(row.expression), (ref, input) => {
					if (!input) return resolve(scope, ref, nextTrail)
					const field = row.inputs.find(field => field.id === input.id && field.from === row.expressionFrom + input.from && field.to === row.expressionFrom + input.to)
					if (!field) fail(t('cocalculator', 'Missing input field'))
					return fieldValue(field, settings)
				}, currentTemporal, (mode, key, alias = scope.alias) => {
					if (alias !== scope.alias) context.requireSheet?.()
					const target = scopes.get(alias)
					if (!target) fail(t('cocalculator', 'Calculation area “{area}” is missing', { area: alias }, { escape: false, sanitize: false }))
					if (target.limitError) fail(target.limitError)
					const sources = target.rows.filter(item => item !== row && item.kind === 'calculation' && item.tags?.some(tag => tag.key === key))
					const values = sources.map(item => {
						try { return evaluateRow(target, item, nextTrail) }
						catch (error) {
							if (error.code === 'cycle') throw error
							fail(t('cocalculator', 'A calculation row with #{tag} contains an error ({area}, row {row})', { tag: key, area: alias, row: item.index + 1 }, { escape: false, sanitize: false }))
						}
					}).filter(isSummableValue)
					if (!values.length) {
						if (mode === 'tagaverage') fail(t('cocalculator', 'No calculation rows with #{tag} to average', { tag: key }, { escape: false, sanitize: false }))
						return value(0)
					}
					const total = aggregate(values)
					return mode === 'tagaverage' ? checked(withMagnitude(total, total.n.div(values.length))) : checked(total)
				}, 0, { ...settings, currencyConvert: (amount, quote, node) => {
					const base = amount.unit, pair = currencyPair(base, quote)
					const stored = context.currencyRates?.[row.ownerId ?? row.id]?.[pair]
					const rate = validCurrencyRate(stored, pair) ? stored : null
					row.currencyConversions.push({ base, quote, pair, rate, from: row.expressionFrom + node.from, to: row.expressionFrom + node.to })
					if (!rate) fail(context.currencyErrors?.[pair] || t('cocalculator', 'Loading exchange rate …'))
					if (rate.stale) row.currencyWarning = t('cocalculator', 'Using an older exchange rate from {date}', { date: rate.date }, { escape: false, sanitize: false })
					return amount.n.times(new D(rate.rate))
				} })
			}
			row.evaluated = true
			return row.value
		} catch (error) {
			rowFailures.set(row, error)
			row.error = error.message
			throw error
		}
	}
	function findDefinition(targetScope, varName) {
		if (!targetScope || !varName) return null
		if (targetScope.definitions.has(varName)) return targetScope.definitions.get(varName)
		const lower = varName.toLowerCase()
		if (targetScope.definitions.has(lower)) return targetScope.definitions.get(lower)
		return targetScope.normalizedDefinitions.get(lower) || targetScope.fieldDefinitions.get(lower) || null
	}

	function findScope(scopeName) {
		context.requireSheet?.()
		if (!scopeName) return null
		if (scopeLookup.has(scopeName)) return scopeLookup.get(scopeName)
		const lower = scopeName.toLowerCase()
		if (scopeLookup.has(lower)) return scopeLookup.get(lower)
		for (const [key, s] of scopeLookup) {
			if (key.toLowerCase() === lower) return s
			if (s.title && s.title.toLowerCase() === lower) return s
		}
		return null
	}

	function resolveSymbolReference(currentScope, fullName) {
		const parts = fullName.split('.')
		let target = currentScope
		let row = null
		let habitProp = null

		if (parts.length === 1) {
			row = findDefinition(target, fullName)
		} else if (parts.length === 2) {
			const foundScope = findScope(parts[0])
			if (foundScope) {
				target = foundScope
				row = findDefinition(target, parts[1])
				if (!row) {
					const habits = target.rows.filter(r => r.kind === 'habit')
					if (habits.length === 1 && getHabitProperty(habits[0].habit || habits[0], parts[1])) {
						row = habits[0]
						habitProp = parts[1]
					} else if (habits.length > 1 && getHabitProperty(habits[0].habit || habits[0], parts[1])) {
						fail(t('cocalculator', 'Multiple trackers in “{area}”. Specify the tracker name (e.g. {alias}.{tracker}.{prop})', { area: parts[0], alias: parts[0], tracker: habits[0].name || 'tracker', prop: parts[1] }, { escape: false, sanitize: false }))
					}
				}
			} else {
				const def = findDefinition(currentScope, parts[0])
				if (def && !def.fieldId) {
					target = currentScope
					row = def
					if (row.kind === 'habit') {
						habitProp = parts[1]
					}
				} else if (['tracker', 'habit', 'gewohnheit'].includes(parts[0].toLowerCase())) {
					const habits = currentScope.rows.filter(r => r.kind === 'habit')
					if (habits.length === 1 && getHabitProperty(habits[0].habit || habits[0], parts[1])) {
						target = currentScope
						row = habits[0]
						habitProp = parts[1]
					} else if (habits.length > 1 && getHabitProperty(habits[0].habit || habits[0], parts[1])) {
						fail(t('cocalculator', 'Multiple trackers. Specify the tracker name (e.g. {tracker}.{prop})', { tracker: habits[0].name || 'tracker', prop: parts[1] }, { escape: false, sanitize: false }))
					}
				}
			}
		} else if (parts.length === 3) {
			if (['tracker', 'habit', 'gewohnheit'].includes(parts[0].toLowerCase()) && findDefinition(currentScope, parts[1])) {
				target = currentScope
				row = findDefinition(currentScope, parts[1])
				if (row?.kind === 'habit') {
					habitProp = parts[2]
				}
			} else {
				const foundScope = findScope(parts[0])
				if (foundScope) {
					target = foundScope
					row = findDefinition(target, parts[1])
					if (row?.kind === 'habit') {
						habitProp = parts[2]
					}
				}
			}
		}
		if (row?.fieldId && parts.length > 2) row = null
		return { target, row, habitProp, parts }
	}

	function resolve(scope, name, trail = []) {
		if (name.startsWith('@{')) {
			const refId = name.slice(2, -1)
			let target = lineTarget(refId)
			if (!target) context.requireSheet?.()
			let tableCol = null
			if (!target) {
				const colMatch = /^(.*)_c(\d+)$/.exec(refId)
				if (colMatch) {
					target = lineTarget(colMatch[1])
					tableCol = Number(colMatch[2]) - 1
				}
			}
			if (!target) fail(t('cocalculator', 'The source row for this reference was deleted or is missing'))
			if (target.scope.limitError) fail(target.scope.limitError)
			if (target.row.kind === 'table-footer') {
				if (!target.row.table) applyTables(target.scope, trail)
				const cells = target.row.table?.cells || []
				const colIndex = tableCol !== null ? tableCol : cells.length === 1 ? 0 : -1
				if (colIndex < 0 || colIndex >= cells.length) fail(tableCol !== null ? t('cocalculator', 'The referenced table column is missing') : t('cocalculator', 'Specify a column for the table total'))
				const address = `${target.scope.alias}:${target.row.index}:c${colIndex}`
				if (trail.includes(address)) fail(t('cocalculator', 'Circular reference at {area}.{name}', { area: target.scope.alias, name: target.row.name || t('cocalculator', 'Table total row {row}', { row: target.row.index + 1 }, { escape: false, sanitize: false }) }, { escape: false, sanitize: false }), 'cycle')
				if (trail.length > 60) fail(t('cocalculator', 'Too many dependent variables'))
				const cell = cells[colIndex]
				if (cell.error) fail(t('cocalculator', 'Table total contains an error: {error}', { error: cell.error }, { escape: false, sanitize: false }))
				if (!cell.value) fail(t('cocalculator', 'The referenced table total has no values yet'))
				return cell.value
			}
			if (target.row.kind === 'table-row') {
				if (tableCol !== null) {
					const cells = readTableSource(target.row.source)?.cells || []
					if (tableCol < 0 || tableCol >= cells.length) fail(t('cocalculator', 'The referenced table column is missing'))
					const address = `${target.scope.alias}:${target.row.index}:c${tableCol}`
					if (trail.includes(address)) fail(t('cocalculator', 'Circular reference at {area}.{name}', { area: target.scope.alias, name: target.row.name || t('cocalculator', 'Table cell row {row}', { row: target.row.index + 1 }, { escape: false, sanitize: false }) }, { escape: false, sanitize: false }), 'cycle')
					if (trail.length > 60) fail(t('cocalculator', 'Too many dependent variables'))
					const cell = evaluateTableDataCell(target.scope, target.row, tableCol, trail)
					if (cell.error) fail(t('cocalculator', 'Table cell contains an error: {error}', { error: cell.error }, { escape: false, sanitize: false }))
					if (!cell.value) fail(t('cocalculator', 'The referenced table cell has no calculation yet'))
					return cell.value
				}
				const address = `${target.scope.alias}:${target.row.index}:row`
				if (trail.includes(address)) fail(t('cocalculator', 'Circular reference at {area}.{name}', { area: target.scope.alias, name: target.row.name || t('cocalculator', 'Table row {row}', { row: target.row.index + 1 }, { escape: false, sanitize: false }) }, { escape: false, sanitize: false }), 'cycle')
				if (trail.length > 60) fail(t('cocalculator', 'Too many dependent variables'))
				if (target.row.error) fail(t('cocalculator', 'Table row contains an error: {error}', { error: target.row.error }, { escape: false, sanitize: false }))
				const sum = sumTableRow((readTableSource(target.row.source)?.cells || []).map((_, column) => evaluateTableDataCell(target.scope, target.row, column, [...trail, address])))
				if (sum.error) fail(t('cocalculator', 'Table row contains an error: {error}', { error: sum.error }, { escape: false, sanitize: false }))
				if (!sum.value) fail(t('cocalculator', 'The referenced table row has no calculated values yet'))
				return sum.value
			}
			if (tableCol !== null) fail(t('cocalculator', 'The source row for this reference is not a table'))
			if (!['calculation', 'definition', 'subtotal', 'total', 'tag-summary', 'timer', 'counter', 'habit'].includes(target.row.kind)) fail(t('cocalculator', 'The source row for this reference no longer contains a calculation'))
			const result = evaluateRow(target.scope, target.row, trail)
			if (!result) fail(t('cocalculator', 'The referenced total has no calculation rows yet'))
			return result
		}
		const { target, row, habitProp, parts } = resolveSymbolReference(scope, name)
		if (target?.limitError) fail(target.limitError)

		if (!row) {
			if (parts.length === 1 && booleanLiteral(name) !== undefined) return booleanValue(booleanLiteral(name), value)
			if (parts.length === 1 && temporalName(name)) return currentTemporal(name)
			if (parts.length === 1 && calendarQuery(name)) return calendarInformation(calendarQuery(name), currentTemporal('heute'), value)
			const unit = parts.length === 1 && simpleUnit(name)
			if (unit) return value(1, unit.symbol)
			if (parts.length >= 2 && !findScope(parts[0]) && !findDefinition(scope, parts[0])) {
				fail(t('cocalculator', 'Calculation area or variable “{name}” is missing', { name: parts[0] }, { escape: false, sanitize: false }))
			}
			fail(t('cocalculator', 'Undefined variable “{name}”', { name }, { escape: false, sanitize: false }), 'undefined-variable')
		}
		const result = evaluateRow(target, row, trail)
		if (!result) fail(t('cocalculator', 'Total “{name}” has no calculation rows yet', { name: row.name || name }, { escape: false, sanitize: false }))
		if (habitProp) {
			if (!row.habit) fail(t('cocalculator', 'Tracker “{name}” has not been calculated yet', { name: row.name || row.habitTitle || 'tracker' }, { escape: false, sanitize: false }))
			const prop = getHabitProperty(row.habit, habitProp)
			if (!prop) {
				fail(t('cocalculator', 'Tracker “{name}” has no property “{prop}”. Available: woche, monat, heute, gestern, serie, ziel, offen, quote, schnitt, gesamt, tage', { name: row.name || row.habitTitle || 'tracker', prop: habitProp }, { escape: false, sanitize: false }))
			}
			return value(prop.value, prop.unit, prop.isPercent, prop.unitSingular)
		}
		return result
	}
	function interpretTableCell(scope, row, source, trail = []) {
		const text = String(source ?? '')
		const content = text.trim()
		const literal = { source: text, result: content ? text : '', error: '', value: null }
		const formula = content.startsWith('=')
		// Plain numbers (including quantities and percentages) contribute to totals.
		// Only explicit formulas can perform operations or resolve names.
		if (!formula && !/^(?:[+-]?\d|(?:[€$£₿]|[a-z]{3})\s*\d)/i.test(content)) return literal
		let ast
		try {
			ast = parseExpression(formula ? content.slice(1) : content)
		} catch (error) {
			return formula ? { source: text, result: '', error: error.message, value: null } : literal
		}
		if (!formula) {
			const amount = ast.type === 'unary' ? ast.arg : ast
			const magnitude = ['unit', 'percent'].includes(amount.type) ? amount.arg : amount
			if (magnitude.type !== 'number') return literal
		}
		if (nodeMatches(ast, node => node.type === 'input')) return { source: text, result: '', error: t('cocalculator', 'Put input fields on their own row.'), value: null }
		if (nodeMatches(ast, node => node.type === 'convert' && isCurrency(node.unit))) return { source: text, result: '', error: t('cocalculator', 'Put currency conversions on their own row.'), value: null }
		if (nodeMatches(ast, node => node.type === 'bar' || node.type === 'call' && ['balken', 'bar'].includes(node.name))) return { source: text, result: '', error: t('cocalculator', 'Put progress bars on their own row.'), value: null }
		if (nodeMatches(ast, node => node.type === 'call' && ['tagsum', 'tagaverage'].includes(node.name))) return { source: text, result: '', error: t('cocalculator', 'Put tag calculations on their own row.'), value: null }
		try {
			const evaluated = evaluate(ast, (name, input) => {
				if (input) fail(t('cocalculator', 'Put input fields on their own row.'))
				return resolve(scope, name, [...trail, `${scope.alias}:${row.index}:cell`])
			}, currentTemporal, () => fail(t('cocalculator', 'Put tag calculations on their own row.')), 0, settings)
			if (evaluated?.kind === 'text') return { source: text, result: evaluated.text, sourceValue: evaluated.text, error: '', value: null }
			return { source: text, result: formatValue(evaluated, settings), sourceValue: formatSourceValue(evaluated, settings), error: '', value: evaluated }
		} catch (error) {
			return { source: text, result: '', sourceValue: '', error: error.message, value: null }
		}
	}
	function evaluateTableColumn(interpreted, column, kind = 'sum', header = '') {
		const values = []
		for (const cells of interpreted) {
			const entry = cells[column]
			if (!entry) continue
			if (entry.error) return { source: '', result: '', sourceValue: '', error: entry.error, value: null, header }
			if (entry.value && isSummableValue(entry.value)) values.push(entry.value)
		}
		if (!values.length) return { source: '', result: '', sourceValue: '', error: '', value: null, header }
		try {
			let total = null
			if (kind === 'average') {
				const agg = aggregate(values)
				total = agg ? checked(withMagnitude(agg, agg.n.div(values.length))) : null
			} else if (kind === 'median') {
				const unit = values[0].unit
				const percent = values[0].percent
				if (values.some(v => v.kind || v.percent !== percent)) fail(t('cocalculator', 'Incompatible values: calculate them separately'))
				const sorted = values.map(v => {
					let num = v.n
					if (v.unit !== unit) {
						try { num = convertedNumber(v, unit, D) } catch { fail(t('cocalculator', 'Incompatible units: calculate them separately')) }
					}
					return num
				}).sort((a, b) => a.comparedTo(b))
				const mid = Math.floor(sorted.length / 2)
				const med = sorted.length % 2 === 1 ? sorted[mid] : sorted[mid - 1].plus(sorted[mid]).div(2)
				total = checked(withMagnitude(values[0], med))
			} else if (kind === 'min' || kind === 'max') {
				const unit = values[0].unit
				const percent = values[0].percent
				if (values.some(v => v.kind || v.percent !== percent)) fail(t('cocalculator', 'Incompatible values: compare them separately'))
				let extreme = null
				for (const v of values) {
					let num = v.n
					if (v.unit !== unit) {
						try { num = convertedNumber(v, unit, D) } catch { fail(t('cocalculator', 'Incompatible units: compare them separately')) }
					}
					if (extreme === null) extreme = num
					else if (kind === 'min' ? num.lt(extreme) : num.gt(extreme)) extreme = num
				}
				total = checked(withMagnitude(values[0], extreme))
			} else if (kind === 'count') {
				total = checked(value(values.length))
			} else {
				total = aggregate(values)
			}
			return { source: '', result: total ? formatValue(total, settings) : '', sourceValue: total ? formatSourceValue(total, settings) : '', error: '', value: total, header }
		} catch (error) { return { source: '', result: '', sourceValue: '', error: error.message, value: null, header } }
	}
	const sumTableColumn = (interpreted, column, header = '') => evaluateTableColumn(interpreted, column, 'sum', header)
	function sumTableRow(cells) {
		const values = []
		for (const entry of cells) {
			if (!entry) continue
			if (entry.error) return { result: '', sourceValue: '', error: entry.error, value: null }
			if (entry.value && isSummableValue(entry.value)) values.push(entry.value)
		}
		if (!values.length) return { result: '', sourceValue: '', error: '', value: null }
		try {
			const total = aggregate(values)
			return {
				result: total ? formatValue(total, settings) : '',
				sourceValue: total ? formatSourceValue(total, settings) : '',
				error: '',
				value: total,
			}
		} catch (error) {
			return { result: '', sourceValue: '', error: error.message, value: null }
		}
	}
	function evaluateTableDataCell(scope, row, column, trail = []) {
		const address = `${scope.alias}:${row.index}:c${column}`
		if (trail.includes(address)) fail(t('cocalculator', 'Circular reference at table cell in {area}, row {row}', { area: scope.alias, row: row.index + 1 }, { escape: false, sanitize: false }), 'cycle')
		if (trail.length > 60) fail(t('cocalculator', 'Too many dependent variables'))
		if (!tableCellCache.has(address)) {
			const source = readTableSource(row.source)?.cells[column] ?? ''
			tableCellCache.set(address, interpretTableCell(scope, row, source, [...trail, address]))
		}
		return tableCellCache.get(address)
	}
	function applyTables(scope, trail = []) {
		if (scope.tablesEvaluated) return
		if (scope.tablesEvaluating) fail(t('cocalculator', 'Circular reference at table in {area}', { area: scope.alias }, { escape: false, sanitize: false }), 'cycle')
		scope.tablesEvaluating = true
		try {
			const sources = scope.lines
			for (const section of tableSections(sources)) {
				const headerCells = section.header != null ? (readTableSource(sources[section.header])?.cells || []) : []
				if (section.header != null) {
					const header = readTableSource(sources[section.header])
					const cells = (header?.cells || []).map(source => ({ source, result: '', error: '' }))
					scope.rows[section.header].table = { role: 'header', columns: cells.length, cells, warning: '', hint: '' }
				}
				const interpreted = section.rows.map(index => {
					const parsed = readTableSource(sources[index])
					const cells = (parsed?.cells || []).map((_, column) => evaluateTableDataCell(scope, scope.rows[index], column, trail))
					scope.rows[index].table = { role: 'row', columns: cells.length, cells, warning: '', hint: '' }
					const rowSum = sumTableRow(cells)
					scope.rows[index].result = rowSum.result
					scope.rows[index].sourceValue = rowSum.sourceValue
					scope.rows[index].value = rowSum.value
					return cells
				})
				const footers = section.footers?.length ? section.footers : (section.footer != null ? [section.footer] : [])
				if (!footers.length) continue
				const activeFooters = footers.map(idx => readTableSource(sources[idx])?.kind || 'sum')
				const col0HasCalc = interpreted.some(rowCells => Boolean(rowCells[0]?.value && isSummableValue(rowCells[0].value)))
				for (const footerIndex of footers) {
					const parsed = readTableSource(sources[footerIndex])
					const kind = parsed?.kind || 'sum'
					const span = parsed?.cells?.length || footerSumCount(section, sources)
					const footer = scope.rows[footerIndex]
					const cells = section.rows.length && span ? Array.from({ length: span }, (_, column) => {
						if (column === 0 && !col0HasCalc) {
							return { source: '', result: '', sourceValue: '', error: '', value: null, header: headerCells[0] || '', isLabel: true, label: FOOTER_KINDS[kind]?.label || 'Summe' }
						}
						return evaluateTableColumn(interpreted, column, kind, headerCells[column] || '')
					}) : []
					const rowSum = sumTableRow(cells)
					footer.result = rowSum.result
					footer.sourceValue = rowSum.sourceValue
					footer.value = rowSum.value
					footer.table = {
						role: 'footer',
						kind,
						columns: cells.length || 1,
						cells,
						activeFooters,
						hasCol0Calc: col0HasCalc,
						warning: '',
						hint: cells.length ? '' : t('cocalculator', 'No rows to sum.')
					}
				}
			}
			scope.tablesEvaluated = true
		} finally {
			scope.tablesEvaluating = false
		}
	}
	const calculated = [...scopes.values()].map(scope => {
		if (scope.limitError) return { id: scope.id, alias: scope.alias, rows: scope.rows, symbols: [], total: null, totalText: '—', totalSource: '', error: scope.limitError, issueCount: 1 }
		applyTables(scope)
		for (const row of scope.freshRows) {
			if (row.kind === 'calculation' && row.result !== undefined) continue
			if (row.kind === 'table-header') {
				row.result = ''
				row.sourceValue = ''
				continue
			}
			if (row.kind === 'table-footer') {
				continue
			}
			if (row.kind === 'table-row') {
				continue
			}
			if (['definition', 'calculation', 'subtotal', 'total', 'tag-summary', 'bar', 'timer', 'counter', 'habit'].includes(row.kind)) {
				try { evaluateRow(scope, row) } catch (error) { row.error = error.message }
			}
			if (row.kind === 'bar') {
				const config = readBarSource(row.expression)
				let label = row.value?.text
				if (label === undefined && row.ast?.type === 'bar') { try { label = barCaption(row.ast, name => resolve(scope, name), settings) } catch { /* Retain the written caption when its source is unavailable. */ } }
				row.bar = { label: label || config?.label || 'Balken', fill: row.error ? null : row.value?.n.toNumber() ?? null, color: row.value?.color || config?.color || 'blue' }
			}
			if (row.error) {
				row.result = ['bar', 'definition'].includes(row.kind) ? '' : '!'
				row.sourceValue = ''
			} else if (row.kind === 'bar') {
				row.result = row.value?.resultText || ''
				row.sourceValue = row.value?.sourceValue || ''
			} else {
				row.result = row.habit ? row.habit.resultText : row.value ? formatValue(row.value, settings) : ['subtotal', 'total'].includes(row.kind) ? '—' : ''
				row.sourceValue = row.habit ? row.habit.resultText : row.value ? formatSourceValue(row.value, settings) : ''
			}
		}
		let summary
		const getSummary = () => summary ??= areaSummary(scope.rows, numberFormat)
		if (!context.deferPresentation) getSummary()
		const symbols = [], tags = [], chartRows = [], currencyRows = []
		let issueCount = 0
		for (const row of scope.rows) {
			if (row.error) issueCount++
			if (row.tags?.length) tags.push(...row.tags)
			for (const definition of row.definitions || [row]) {
				if (definition.entryId && definition.error) issueCount++
				if (definition.name && definition.value && !definition.error) symbols.push({ name: definition.name, alias: scope.alias, line: row.index + 1, source: definition.source.trim(), value: formatValue(definition.value, settings) })
			}
			if (row.kind === 'chart') chartRows.push(row)
			if (row.currencyConversions?.length) currencyRows.push(row)
		}
		for (const field of scope.fieldDefinitions.values()) {
			if (field.ambiguous || findDefinition(scope, field.name) !== field) continue
			const row = scope.rows[field.index]
			row.namedInputIds ??= new Set()
			row.namedInputIds.add(field.fieldId)
			if (!field.error) symbols.push({ name: field.name, alias: scope.alias, line: field.index + 1, source: field.source, value: formatValue(field.value, settings) })
		}
		// These indexes point into rows. Keep them out of serialized results.
		return Object.defineProperties({ id: scope.id, alias: scope.alias, rows: scope.rows, tags: uniqueTags(tags), symbols, get total() { return getSummary().total }, get totalText() { return getSummary().totalText }, get totalSource() { return getSummary().totalSource }, get error() { return getSummary().error }, issueCount }, {
			chartRows: { value: chartRows }, currencyRows: { value: currencyRows },
		})
	})
	const chartSheetTitle = context.sheetTitle || sheetTitle({ title: '', containers })
	const sourceOptions = { reuseRowResults: true, includeAreaLabels: context.includeAreaLabels ?? calculated.length > 1 }
	const chartDate = context.now || new Date()
	const formatChartValue = v => formatValue(v, { numberFormat })
	const charts = []
	const selectedIds = new Set()
	let automatic = false
	const sourceAreas = calculated.map((area, index) => {
		const title = index === 0 ? chartSheetTitle : containers[index].title?.trim() || t('cocalculator', 'Area {area}', { area: index + 1 })
		const sourceArea = { id: area.id, title, rows: calculationRows(area.rows) }
		let allSources
		// The source picker needs every row. A chart with explicit source IDs
		// only needs its selected values, comparison targets and reference.
		Object.defineProperty(area, 'chartSources', { enumerable: true, get() {
			return allSources ??= chartSources([sourceArea], formatChartValue, chartDate, sourceOptions)
		} })
		if (!context.deferPresentation) void area.chartSources
		for (const row of area.chartRows || []) {
			const config = readChartSource(row.expression)
			charts.push({ area, row, config })
			if (!config) continue
			if (config.selection !== 'selected') automatic = true
			for (const choice of config.sources || []) {
				selectedIds.add(choice.id)
				if (choice.target?.id) selectedIds.add(choice.target.id)
			}
			if (config.reference?.id) selectedIds.add(config.reference.id)
		}
		return sourceArea
	})
	if (charts.length) {
		let sources
		if (automatic) sources = calculated.flatMap(area => area.chartSources)
		else {
			const byArea = new Map()
			const include = target => {
				if (!target) return
				if (!byArea.has(target.scope.alias)) byArea.set(target.scope.alias, new Set())
				byArea.get(target.scope.alias).add(target.row)
			}
			for (const id of selectedIds) {
				if (id.includes(':')) {
					const parent = lineTarget(id.split(':')[0])
					const definition = parent?.row.definitions?.find(entry => entry.id === id)
					if (definition) include({ scope: parent.scope, row: definition })
					continue
				}
				include(lineTarget(id))
				const footerId = id.replace(/_c\d+$/, '')
				if (id !== footerId) {
					const target = lineTarget(footerId)
					if (target?.row.kind === 'table-footer') include(target)
				}
			}
			// Use the existing row-ID index and preserve visible source order.
			const selectedAreas = sourceAreas.map((area, index) => ({
				...area, rows: [...(byArea.get(calculated[index].alias) || [])].sort((a, b) => a.index - b.index),
			}))
			sources = chartSources(selectedAreas, formatChartValue, chartDate, sourceOptions)
		}
		const sourcesById = new Map(sources.map(source => [source.id, source]))
		if (automatic || [...selectedIds].some(id => !sourcesById.has(id))) context.requireSheet?.()
		for (const { area, row, config } of charts) {
			const hadError = Boolean(row.error)
			row.chart = evaluateChart(config, sources, { sourcesById, colorAssignments: Object.hasOwn(context.chartColors || {}, row.id) ? context.chartColors[row.id] : {}, format: formatChartValue, parseValue: text => chartTargetValue(text, settings), now: chartDate })
			row.error = row.chart.error || undefined
			area.issueCount += Number(Boolean(row.error)) - Number(hadError)
			row.result = ''; row.sourceValue = ''
		}
	}
	// Display metadata is derived only after every scope has been evaluated. It
	// never substitutes formatted values into the stored or evaluated expression.
	for (const scope of scopes.values()) {
		if (scope.limitError) continue
		for (const row of scope.freshRows) {
			if (row.evaluated && row.variableReferences && row.ast && literalDisplays.get(row.ast)) continue
			row.variableReferences = []
			if (!row.listValue && !['calculation', 'definition', 'subtotal', 'total', 'tag-summary', 'bar'].includes(row.kind)) continue
			// A closed arithmetic expression has no variable or area references.
			// Its display was already resolved from the immutable syntax tree.
			if (row.ast && literalDisplays.get(row.ast)) continue
			let references
			try { references = row.ast ? astVariableReferences(row.ast) : expressionVariableReferences(row.expression, settings) } catch { continue }
			row.variableReferences = references.map(reference => {
				let resolved
				try {
					resolved = resolveSymbolReference(scope, reference.name)
				} catch (error) {
					if (row.listValue) return null
					throw error
				}
				const { target, row: definition, habitProp, parts } = resolved
				if (row.listValue && !definition) return null
				if (!definition && parts.length === 1 && (booleanLiteral(reference.name) !== undefined || temporalName(reference.name) || calendarQuery(reference.name) || simpleUnit(reference.name))) return null
				let error = ''
				let refValue = null
				if (!target) {
					error = t('cocalculator', 'Calculation area or variable “{name}” is missing', { name: parts[0] }, { escape: false, sanitize: false })
				} else if (target.limitError) {
					error = target.limitError
				} else if (!definition) {
					error = t('cocalculator', 'Undefined variable “{name}”', { name: reference.name }, { escape: false, sanitize: false })
				} else if (definition.error) {
					error = definition.error
				} else if (habitProp) {
					const prop = getHabitProperty(definition.habit, habitProp)
					if (!prop) {
						error = t('cocalculator', 'Tracker “{name}” has no property “{prop}”', { name: definition.name, prop: habitProp }, { escape: false, sanitize: false })
					} else {
						refValue = value(prop.value, prop.unit, prop.isPercent, prop.unitSingular)
					}
				} else if (!definition.value) {
					error = t('cocalculator', 'Total “{name}” has no calculation rows yet', { name: reference.name }, { escape: false, sanitize: false })
				} else {
					refValue = definition.value
				}
				return { ...reference, sourceFrom: row.expressionFrom + reference.from, sourceTo: row.expressionFrom + reference.to,
					alias: target?.alias || parts[0], line: definition ? definition.index + 1 : null, id: definition?.id || null,
					...(definition?.fieldId ? { fieldId: definition.fieldId } : {}), source: definition?.source || '', value: error ? '' : formatValue(refValue, settings), error }
			}).filter(Boolean)
		}
	}
	if (context.literalRows && calculated.length === 1) {
		const previous = context.literalRows.numberFormat === numberFormat ? context.literalRows.rows : null
		context.literalRows.numberFormat = numberFormat
		context.literalRows.rows = calculated[0].rows.map((row, index) => {
			if (row === previous?.[index]) return row
			return row.kind === 'calculation' && /^\d/.test(row.source) && !row.error && !row.inputs?.length
				&& row.ast && literalDisplays.get(row.ast) ? row : null
		})
	}
	return calculated
}
