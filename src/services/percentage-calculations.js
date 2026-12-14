import { translate as t } from '@nextcloud/l10n'
import { convertedNumber, isTemperature } from './units.js'

const fail = message => { throw new Error(message) }
const amount = v => { if (v.kind || v.percent || isTemperature(v.unit)) fail(t('cocalculator', 'This percentage calculation requires numbers or amounts')) }

// Decimal values and dimensions are kept throughout; displayed percentages
// never replace the operands used by dependent rows.
export function percentageCalculation(mode, a, b, value, D) {
	if (mode === 'format') {
		if (a.kind || a.unit) fail(t('cocalculator', 'Only a unitless number can be displayed as a percentage'))
		return value(a.n, '', true)
	}
	if (mode === 'ratio' || mode === 'change') {
		amount(a); amount(b)
		const right = b.unit === a.unit ? b.n : convertedNumber(b, a.unit, D)
		const denominator = mode === 'ratio' ? right : a.n
		if (denominator.isZero()) fail(t('cocalculator', 'The base of a percentage calculation must be nonzero'))
		return value((mode === 'ratio' ? a.n : right.minus(a.n)).div(denominator), '', true)
	}
	const percent = mode === 'of' ? a : b, base = mode === 'of' ? b : a
	amount(base)
	if (!percent.percent || percent.kind || percent.unit) fail(t('cocalculator', 'Specify the percentage with % or “Prozent”'))
	if (mode === 'of') return value(base.n.times(percent.n), base.unit)
	const factor = ['base-off', 'apply-off'].includes(mode) ? new D(1).minus(percent.n) : ['base-on', 'apply-on'].includes(mode) ? new D(1).plus(percent.n) : percent.n
	if (mode.startsWith('apply-')) return value(base.n.times(factor), base.unit)
	if (factor.isZero()) fail(t('cocalculator', 'This percentage does not determine a unique starting value'))
	return value(base.n.div(factor), base.unit)
}
