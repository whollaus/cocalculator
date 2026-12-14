import { translate as t } from '@nextcloud/l10n'
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/heif', 'image/bmp', 'image/tiff']

function referenceNode(node) {
	const id = String(node?.fileid || '')
	if (node?.type !== 'file' || !/^[1-9]\d{0,14}$/.test(id)) return null
	return { id, label: node.basename || node.displayname || '' }
}

// Cancel resolves to null. A selection is an array, possibly empty after filtering.
export async function pickNextcloudFiles({ images = false } = {}) {
	const dialogs = await import('@nextcloud/dialogs')
	const builder = dialogs.getFilePickerBuilder(images ? t('cocalculator', 'Insert image') : t('cocalculator', 'Insert file'))
		.setMultiSelect(true)
		.allowDirectories(false)
		.setButtonFactory(nodes => [{
			label: t('cocalculator', 'Insert'),
			variant: 'primary',
			disabled: !nodes.some(referenceNode),
			callback: () => {},
		}])
	if (images) builder.setMimeTypeFilter(IMAGE_TYPES)
	try {
		const nodes = await builder.build().pickNodes()
		return nodes.flatMap(node => { const file = referenceNode(node); return file ? [file] : [] })
	} catch (error) {
		if (error instanceof dialogs.FilePickerClosed || /FilePicker/i.test(error?.message || '')) return null
		throw error
	}
}
