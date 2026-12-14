import { translate as t } from '@nextcloud/l10n'
// Exact, offline conversion factors. Calendar periods deliberately have a
// separate dimension: a month is never approximated as a fixed number of days.
import { CURRENCY_CODES, currencyNames, EXACT_CASE_CURRENCY_CODES, isCurrencyCode } from './currencies.js'
const units = new Map()
function register(symbol, dimension, factor, aliases = []) {
	const entry = { symbol, dimensions: typeof dimension === 'object' ? dimension : dimension === 'area' ? { length: 2 } : dimension === 'volume' ? { length: 3 } : { [dimension]: 1 }, factor }
	for (const alias of [symbol, ...aliases]) units.set(alias, entry)
}
register('mm', 'length', '0.001', ['Millimeter'])
register('cm', 'length', '0.01', ['Zentimeter'])
register('m', 'length', '1', ['Meter', 'Metern'])
register('km', 'length', '1000', ['Kilometer', 'Kilometern'])
register('inch', 'length', '0.0254', ['Zoll', 'inches']) // "in" remains the conversion keyword
register('ft', 'length', '0.3048', ['Fuß', 'Fuss', 'foot', 'feet'])
register('yd', 'length', '0.9144', ['Yard', 'Yards'])
register('mi', 'length', '1609.344', ['Meile', 'Meilen', 'mile', 'miles'])
register('mg', 'mass', '0.000001', ['Milligramm'])
register('g', 'mass', '0.001', ['Gramm'])
register('kg', 'mass', '1', ['Kilogramm'])
register('t', 'mass', '1000', ['Tonne', 'Tonnen'])
register('lb', 'mass', '0.45359237', ['lbs', 'pound', 'pounds'])
register('oz', 'mass', '0.028349523125', ['ounce', 'ounces', 'Unze', 'Unzen'])
register('mm²', 'area', '0.000001', ['mm2'])
register('cm²', 'area', '0.0001', ['cm2'])
register('m²', 'area', '1', ['m2', 'Quadratmeter'])
register('km²', 'area', '1000000', ['km2'])
register('ha', 'area', '10000', ['Hektar'])
register('inch²', 'area', '0.00064516', ['inch2'])
register('ft²', 'area', '0.09290304', ['ft2'])
register('yd²', 'area', '0.83612736', ['yd2'])
register('ml', 'volume', '0.000001', ['Milliliter'])
register('cl', 'volume', '0.00001', ['Zentiliter'])
register('dl', 'volume', '0.0001', ['Deziliter'])
register('l', 'volume', '0.001', ['L', 'Liter', 'Litern'])
register('m³', 'volume', '1', ['m3', 'Kubikmeter'])
register('inch³', 'volume', '0.000016387064', ['inch3'])
register('ft³', 'volume', '0.028316846592', ['ft3'])
register('yd³', 'volume', '0.764554857984', ['yd3'])
register('ms', 'time', '0.001', ['Millisekunde', 'Millisekunden'])
register('s', 'time', '1', ['Sekunde', 'Sekunden', 'sec'])
register('min', 'time', '60', ['Minute', 'Minuten'])
register('h', 'time', '3600', ['Stunde', 'Stunden', 'Std', 'Arbeitsstunde', 'Arbeitsstunden'])
register('Tage', 'time', '86400', ['Tag', 'Tagen', 'd', 'day', 'days'])
register('Wochen', 'time', '604800', ['Woche', 'week', 'weeks'])
register('Monate', 'calendar', '1', ['Monat', 'Monaten', 'month', 'months'])
register('Jahre', 'calendar', '12', ['Jahr', 'Jahren', 'year', 'years'])
register('Arbeitstage', 'workday', '1', ['Arbeitstag', 'Arbeitstagen', 'workday', 'workdays', 'businessday', 'businessdays'])
register('°C', 'temperature', '1', ['Celsius', 'degC', '℃'])
register('°F', 'temperature', '1', ['Fahrenheit', 'degF', '℉'])
register('K', 'temperature', '1', ['Kelvin'])
register('bit', 'data', '1', ['b', 'Bits'])
register('B', 'data', '8', ['Byte', 'Bytes'])
for (const [prefix, name, factor, binary, binaryName, binaryFactor] of [
	['k', 'Kilo', '1000', 'Ki', 'Kibi', '1024'], ['M', 'Mega', '1000000', 'Mi', 'Mebi', '1048576'],
	['G', 'Giga', '1000000000', 'Gi', 'Gibi', '1073741824'], ['T', 'Tera', '1000000000000', 'Ti', 'Tebi', '1099511627776'],
]) {
	register(`${prefix}bit`, 'data', factor, [`${prefix}b`, ...(prefix === 'k' ? ['Kb'] : []), `${name}bit`, `${name}bits`])
	register(`${prefix}B`, 'data', String(BigInt(factor) * 8n), [...(prefix === 'k' ? ['KB'] : []), `${name}byte`, `${name}bytes`])
	register(`${binary}bit`, 'data', binaryFactor, [`${binary}b`, `${binaryName}bit`, `${binaryName}bits`])
	register(`${binary}B`, 'data', String(BigInt(binaryFactor) * 8n), [`${binaryName}byte`, `${binaryName}bytes`])
}
for (const [symbol, factor, aliases] of [['J', '1', ['Joule']], ['kJ', '1000', ['Kilojoule']], ['MJ', '1000000', ['Megajoule']], ['Wh', '3600', ['Wattstunde', 'Wattstunden']], ['kWh', '3600000', ['Kilowattstunde', 'Kilowattstunden']], ['MWh', '3600000000', ['Megawattstunde', 'Megawattstunden']]]) register(symbol, 'energy', factor, aliases)
for (const [symbol, factor, aliases] of [['W', '1', ['Watt']], ['kW', '1000', ['Kilowatt']], ['MW', '1000000', ['Megawatt']]]) register(symbol, { energy: 1, time: -1 }, factor, aliases)
for (const currency of CURRENCY_CODES) register(currency, `currency:${currency}`, '1', currencyNames[currency] || [])

// Byte/bit abbreviations are case-sensitive (MB ≠ Mb). Full names remain forgiving.
const exactSymbols = new Set(['J', 'kJ', 'MJ', 'Wh', 'kWh', 'MWh', 'W', 'kW', 'MW', 'K', ...EXACT_CASE_CURRENCY_CODES])
const aliases = new Map([...units].filter(([name]) => !exactSymbols.has(name) && !/^(?:[kKMGT]i?)?[Bb]$/.test(name)).map(([name, entry]) => [name.toLocaleLowerCase('de'), entry]))
export function simpleUnit(name) { return name ? units.get(name) || aliases.get(name.toLocaleLowerCase('de')) || null : null }
export const isTemperature = unit => Boolean(simpleUnit(unit)?.dimensions.temperature)
export function temperatureCelsius(quantity) {
	return quantity.unit === '°F' ? quantity.n.minus(32).div('1.8') : quantity.unit === 'K' ? quantity.n.minus('273.15') : quantity.n
}
export function validateTemperature(quantity) {
	if (isTemperature(quantity.unit) && temperatureCelsius(quantity).lt('-273.15')) throw new Error(t('cocalculator', 'Temperature below absolute zero'))
}
export const isCurrency = isCurrencyCode
const singularUnits = new Map([
	['Tage', 'Tag'],
	['Workouts', 'Workout'],
	['Einheiten', 'Einheit'],
	['Aufgaben', 'Aufgabe'],
	['Gläser', 'Glas'],
	['Seiten', 'Seite'],
	['Minuten', 'Minute'],
	['Stunden', 'Stunde'],
	['Schritte', 'Schritt'],
	['Kalorien', 'Kalorie'],
])
export function inflectedUnit(unit, amount, customSingular) {
	const singular = customSingular || singularUnits.get(unit)
	return singular && ['1', '-1'].includes(String(amount)) ? singular : unit
}

export const unitLabel = (unit, amount, customSingular) => unit === 'EUR' && !customSingular ? '€' : inflectedUnit(unit, amount, customSingular)
const dimensionKey = dimensions => Object.entries(dimensions).filter(([, exponent]) => exponent).sort().map(([name, exponent]) => `${name}:${exponent}`).join('|')
export const sameDimensions = (a, b) => dimensionKey(a.dimensions) === dimensionKey(b.dimensions)

export function unitInfo(symbol, D) {
	if (!symbol) return { symbol: '', dimensions: {}, factor: new D(1) }
	const simple = simpleUnit(symbol)
	if (simple) return { ...simple, factor: new D(simple.factor) }
	const parts = symbol.split('/')
	if (parts.length !== 2) throw new Error(t('cocalculator', 'Unsupported unit'))
	const numerator = simpleUnit(parts[0]), denominator = simpleUnit(parts[1])
	if (!numerator || !denominator || numerator.dimensions.calendar || denominator.dimensions.calendar || numerator.dimensions.temperature || denominator.dimensions.temperature) throw new Error(t('cocalculator', 'Unsupported rate'))
	const dimensions = { ...numerator.dimensions }
	for (const [name, exponent] of Object.entries(denominator.dimensions)) dimensions[name] = (dimensions[name] || 0) - exponent
	return { symbol: `${numerator.symbol}/${denominator.symbol}`, dimensions, factor: new D(numerator.factor).div(denominator.factor) }
}

export function convertedNumber(quantity, target, D) {
	const source = unitInfo(quantity.unit, D), destination = unitInfo(target, D)
	if (quantity.percent || quantity.kind || !sameDimensions(source, destination)) throw new Error(t('cocalculator', 'These units cannot be converted into each other'))
	if (source.dimensions.temperature) {
		const celsius = temperatureCelsius(quantity)
		return destination.symbol === '°F' ? celsius.times('1.8').plus(32) : destination.symbol === 'K' ? celsius.plus('273.15') : celsius
	}
	return quantity.n.times(source.factor).div(destination.factor)
}

// Only combinations with a supported, readable output unit are accepted.
// No arbitrary unit strings or unchecked dimensional powers are generated.
export function multipliedQuantity(a, b, divide, D) {
	const left = unitInfo(a.unit, D), right = unitInfo(b.unit, D)
	if (left.dimensions.temperature || right.dimensions.temperature) throw new Error(t('cocalculator', 'Temperatures can be converted or compared with min/max, but cannot be multiplied or divided'))
	const dimensions = { ...left.dimensions }
	for (const [name, exponent] of Object.entries(right.dimensions)) dimensions[name] = (dimensions[name] || 0) + (divide ? -exponent : exponent)
	const combined = { dimensions }
	const key = dimensionKey(dimensions)
	const n = divide ? a.n.times(left.factor).div(b.n.times(right.factor)) : a.n.times(left.factor).times(b.n).times(right.factor)
	if (!key) return { n, unit: '', percent: false }
	const candidates = []
	if (key === 'energy:1') candidates.push(...[a, b].map(q => simpleUnit(`${q.unit}h`)?.symbol).filter(Boolean), 'J')
	if (key === 'energy:1|time:-1') candidates.push(a.unit.endsWith('Wh') ? a.unit.slice(0, -1) : '', 'W')
	if (key === 'data:1') candidates.push(a.unit.split('/')[0], b.unit.split('/')[0], 'B')
	if (key === 'time:1' && left.dimensions.data) candidates.push('s')
	if (divide && a.unit && b.unit) candidates.push(`${a.unit}/${b.unit}`)
	if (!divide && a.unit === b.unit && left.dimensions.length) candidates.push(`${a.unit}²`)
	candidates.push(a.unit, b.unit, 'm²', 'm³', 'km/h', 'm/s', 'EUR', 'USD', 'CHF', 'GBP', 'm', 'kg', 'h', 'l')
	for (const symbol of candidates.filter(Boolean)) {
		let unit
		try { unit = unitInfo(symbol, D) } catch { continue }
		if (sameDimensions(combined, unit)) return { n: n.div(unit.factor), unit: unit.symbol, percent: false }
	}
	throw new Error(t('cocalculator', 'Unsupported unit combination'))
}

export const timeUnit = name => simpleUnit(name)?.dimensions.time === 1
export const durationUnit = name => timeUnit(name) || simpleUnit(name)?.dimensions.calendar === 1
export const compoundUnitGroup = name => durationUnit(name) ? 'duration' : simpleUnit(name)?.dimensions.length === 1 && Object.keys(simpleUnit(name).dimensions).length === 1 ? 'length' : null
