import { translate as t } from '@nextcloud/l10n'
import { defaultTemplates } from './calculation-templates.js'

const defaults = new Map(defaultTemplates().map(template => [template.id, template]))
const labels = {
	'dreisatz-direkt': () => ({
		title: t('cocalculator', 'Direct proportion'),
		description: t('cocalculator', 'Find the value for a different quantity. For example, if 3 items cost 12, how much do 5 items cost?'),
	}),
	'dreisatz-umgekehrt': () => ({
		title: t('cocalculator', 'Inverse proportion'),
		description: t('cocalculator', 'More people take less time. For example, if 3 people take 8 hours, how long do 6 people take?'),
	}),
	'prozentwert': () => ({
		title: t('cocalculator', 'Percentage of a value'),
		description: t('cocalculator', 'Find a percentage of an amount. For example, 20% of 150 is 30. Enter the percentage without the % sign.'),
	}),
	'rabatt': () => ({
		title: t('cocalculator', 'Discount'),
		description: t('cocalculator', 'Find the price after a percentage discount. For example, 80 with a 10% discount is 72.'),
	}),
	'mwst-brutto': () => ({
		title: t('cocalculator', 'VAT: net to gross'),
		description: t('cocalculator', 'Add tax to a net amount. For example, 100 plus 20% tax is 120. Enter the applicable tax rate.'),
	}),
	'mwst-netto': () => ({
		title: t('cocalculator', 'VAT: gross to net'),
		description: t('cocalculator', 'Find the net amount before tax. For example, 120 including 20% tax is 100 before tax.'),
	}),
}

// A supplied ID can survive an edit. Match all editable fields before substituting display text.
export function templateForDisplay(template) {
	const supplied = defaults.get(template.id)
	if (!supplied || supplied.title !== template.title || supplied.description !== template.description || supplied.source !== template.source) return template
	return { ...template, ...labels[template.id]() }
}

export function templateDraftForStorage(original, draft) {
	if (!original) return draft
	const display = templateForDisplay(original)
	if (display === original) return draft
	return {
		...draft,
		title: draft.title === display.title ? original.title : draft.title,
		description: draft.description === display.description ? original.description : draft.description,
	}
}
