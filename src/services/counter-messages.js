import { translate as t } from '@nextcloud/l10n'

export function counterErrorMessage(error) {
	if (error instanceof SyntaxError) return t('cocalculator', 'Enter a valid number without thousands separators.')
	if (error instanceof RangeError) return t('cocalculator', 'Counters support up to 40 digits and 40 decimal places.')
	return error.message
}
