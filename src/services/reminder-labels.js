import { getCanonicalLocale, translate as t } from '@nextcloud/l10n'
import { reminderPresets } from './reminders.js'

const labels = {
	'later-today': t('cocalculator', 'Later today'),
	'tomorrow': t('cocalculator', 'Tomorrow'),
	'this-weekend': t('cocalculator', 'This weekend'),
	'next-week': t('cocalculator', 'Next week'),
}

export function localizedReminderPresets(now = new Date()) {
	return reminderPresets(now, getCanonicalLocale()).map(preset => ({ ...preset, label: labels[preset.id] }))
}
