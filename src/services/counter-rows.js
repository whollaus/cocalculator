import Decimal from 'decimal.js'

// Decimal strings are canonical source data, not floating-point JS numbers.
const CounterDecimal = Decimal.clone({ precision: 100 })
export const MAX_COUNTER_TITLE = 180
export const isCounterExpression = source => /^(?:zaehler|zähler|counter)\s*\(/iu.test(String(source || '').trim())
export const counterTitle = title => String(title ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_COUNTER_TITLE)

export function counterNumber(input) {
	const text = String(input ?? '').trim()
	if (text.length > 85 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw new SyntaxError('Bitte eine gültige Zahl ohne Tausendertrennzeichen eingeben.')
	const number = new CounterDecimal(text)
	if (!number.isFinite() || number.sd() > 40 || (!number.isZero() && (number.e > 39 || number.e < -40)) || number.dp() > 40) throw new RangeError('Der Zähler unterstützt maximal 40 Ziffern und 40 Nachkommastellen.')
	return number.isZero() ? '0' : number.toFixed()
}
export function counterInput(input) {
	return counterNumber(String(input ?? '').trim().replace(/^−/, '-').replace(',', '.'))
}
export function counterDisplay(input, numberFormat = 'de-AT') {
	return numberFormat.startsWith('en') ? input : input.replace('.', ',')
}
export function incrementCounter(config) {
	return counterNumber(new CounterDecimal(config.value).plus(config.step).toFixed())
}
export function counterSource({ title = '', value = '0', step = '1' } = {}) {
	return `zaehler(${JSON.stringify({ title: counterTitle(title), value: counterNumber(value), step: counterNumber(step) })})`
}
export function readCounterSource(source) {
	const match = /^(\s*)(?:zaehler|zähler|counter)\s*\((\{.*\})\)(\s*(?:(?:\/\/|#).*)?)$/iu.exec(String(source || ''))
	if (!match) return null
	try {
		const config = JSON.parse(match[2])
		if (!config || typeof config !== 'object' || Array.isArray(config) || Object.keys(config).some(key => !['title', 'value', 'step'].includes(key))) return null
		if (typeof config.title !== 'string' || counterTitle(config.title) !== config.title || typeof config.value !== 'string' || typeof config.step !== 'string') return null
		return { title: config.title, value: counterNumber(config.value), step: counterNumber(config.step), prefix: match[1], suffix: match[3] }
	} catch { return null }
}
