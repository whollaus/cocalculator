import { DefaultType, registerFileAction } from '@nextcloud/files'
import { t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'

const icon = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M5 2h14a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2m1 3v4h12V5H6m1 7v2h2v-2H7m4 0v2h2v-2h-2m4 0v2h2v-2h-2m-8 4v2h2v-2H7m4 0v2h2v-2h-2m4 0v2h2v-2h-2Z"/></svg>'

registerFileAction({
	id: 'cocalculator-open',
	displayName: () => t('cocalculator', 'Open in CoCalculator'),
	title: () => t('cocalculator', 'Edit calculations and notes'),
	iconSvgInline: () => icon,
	enabled: ({ nodes }) => nodes.length === 1 && nodes[0].extension?.replace(/^\./, '').toLocaleLowerCase('de') === 'cocalc',
	default: DefaultType.DEFAULT,
	order: -50,
	exec: async ({ nodes }) => {
		const fileId = nodes[0].id || nodes[0].fileid
		if (!fileId) return false
		window.location.assign(`${generateUrl('/apps/cocalculator/')}?fileId=${encodeURIComponent(fileId)}`)
		return true
	},
})
