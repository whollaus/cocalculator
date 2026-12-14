import { translate as t } from '@nextcloud/l10n'
import { convertedNumber, isTemperature, unitInfo } from './units.js'

const modes = new Map([
	['roundto', 'nearest'], ['rundenauf', 'nearest'],
	['ceilto', 'up'], ['aufrundenauf', 'up'],
	['floorto', 'down'], ['abrundenauf', 'down'],
])
export const roundingMode = name => modes.get(name.toLowerCase())

// A unitless step uses the displayed unit, including percentage points. A
// quantity step is converted before rounding; temperatures are not intervals.
export function roundToStep(mode, amount, step, value, D) {
	if (amount.kind || step.kind || unitInfo(amount.unit, D).dimensions.calendar || unitInfo(step.unit, D).dimensions.calendar) throw new Error(t('cocalculator', 'Rounding steps require numbers or fixed units instead of dates or calendar periods'))
	let increment = step.n
	if (amount.percent) {
		if (step.unit) throw new Error(t('cocalculator', 'Round percentages using percentage points or a percentage'))
		if (!step.percent) increment = increment.div(100)
	} else {
		if (step.percent) throw new Error(t('cocalculator', 'A percentage step requires a percentage value'))
		if (step.unit) {
			if (isTemperature(step.unit)) throw new Error(t('cocalculator', 'For temperatures, enter a unitless rounding step'))
			increment = convertedNumber(step, amount.unit, D)
		}
	}
	if (!increment.isFinite() || increment.lte(0)) throw new Error(t('cocalculator', 'The rounding step must be greater than zero'))
	const quotient = amount.n.div(increment)
	const rounded = mode === 'up' ? quotient.ceil() : mode === 'down' ? quotient.floor() : quotient.toDecimalPlaces(0, D.ROUND_HALF_UP)
	return value(rounded.times(increment), amount.unit, amount.percent, amount.unitSingular)
}
