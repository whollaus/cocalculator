import { translate as t } from '@nextcloud/l10n'
import { convertedNumber } from './units.js'

const literals = new Map([['true', true], ['wahr', true], ['false', false], ['falsch', false]])
export const booleanLiteral = name => literals.get(name.toLocaleLowerCase('de'))
export const booleanValue = (result, value) => ({ ...value(result ? 1 : 0), kind: 'boolean' })
export const comparisonOperator = op => ['==', '!=', '>', '<', '>=', '<='].includes(op)

export function conditionTruth(quantity) {
	if (quantity.kind !== 'boolean') throw new Error(t('cocalculator', 'The condition requires a comparison or boolean value'))
	return !quantity.n.isZero()
}

// Compare exact, typed values. Units convert before comparison; text and
// booleans support equality only. Calendar periods have no fixed ordering.
export function compareValues(op, left, right, value, D) {
	if (left.kind !== right.kind || left.percent !== right.percent) throw new Error(t('cocalculator', 'Compare values of the same kind'))
	let comparison
	if (['boolean', 'text'].includes(left.kind)) {
		if (!['==', '!='].includes(op)) throw new Error(t('cocalculator', 'Compare text or booleans using == or !='))
		comparison = left.kind === 'text' ? (left.text === right.text ? 0 : 1) : left.n.cmp(right.n)
	} else {
		if (left.kind && !['date', 'clock'].includes(left.kind)) throw new Error(t('cocalculator', 'Calendar periods and weekdays cannot be compared directly'))
		comparison = left.n.cmp(left.unit === right.unit ? right.n : convertedNumber(right, left.unit, D))
	}
	const result = { '==': comparison === 0, '!=': comparison !== 0, '>': comparison > 0, '<': comparison < 0, '>=': comparison >= 0, '<=': comparison <= 0 }[op]
	return booleanValue(result, value)
}
