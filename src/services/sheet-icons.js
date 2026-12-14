import { translate as t } from '@nextcloud/l10n'
export const DEFAULT_SHEET_ICON = 'page'

// Persist only these stable IDs, never component names, HTML or image URLs.
export const SHEET_ICONS = Object.freeze([
	{ id: 'page', get label() { return t('cocalculator', 'Blank page') } },
	{ id: 'calculator', get label() { return t('cocalculator', 'Calculator') } },
	{ id: 'euro', get label() { return t('cocalculator', 'Costs') } },
	{ id: 'chart', get label() { return t('cocalculator', 'Chart') } },
	{ id: 'briefcase', get label() { return t('cocalculator', 'Work') } },
	{ id: 'home', get label() { return t('cocalculator', 'Home') } },
	{ id: 'cart', get label() { return t('cocalculator', 'Shopping') } },
	{ id: 'car', get label() { return t('cocalculator', 'Car') } },
	{ id: 'travel', get label() { return t('cocalculator', 'Travel') } },
	{ id: 'clock', get label() { return t('cocalculator', 'Time') } },
	{ id: 'list', get label() { return t('cocalculator', 'List') } },
	{ id: 'star', get label() { return t('cocalculator', 'Star') } },
	{ id: 'calendar', get label() { return t('cocalculator', 'Calendar') } },
	{ id: 'heart', get label() { return t('cocalculator', 'Health') } },
	{ id: 'food', get label() { return t('cocalculator', 'Food') } },
	{ id: 'school', get label() { return t('cocalculator', 'Education') } },
	{ id: 'gift', get label() { return t('cocalculator', 'Gift') } },
	{ id: 'wrench', get label() { return t('cocalculator', 'Workshop') } },
])

export const isSheetIcon = icon => typeof icon === 'string' && SHEET_ICONS.some(choice => choice.id === icon)
export const sheetIcon = icon => isSheetIcon(icon) ? icon : DEFAULT_SHEET_ICON
