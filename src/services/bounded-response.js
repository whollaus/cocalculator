import { translate as t } from '@nextcloud/l10n'

// Enforce the byte limit during transfer, including stale or absent metadata.
export async function readBoundedText(response, maximumBytes) {
	const tooLarge = () => new Error(t('cocalculator', 'The file is too large to open.'))
	if (Number(response.headers.get('Content-Length')) > maximumBytes) {
		await response.body?.cancel().catch(() => {})
		throw tooLarge()
	}
	const reader = response.body?.getReader()
	if (!reader) throw new Error(t('cocalculator', 'Nextcloud did not return readable file content.'))
	const decoder = new TextDecoder('utf-8', { fatal: true })
	function decode(chunk, stream) {
		try { return decoder.decode(chunk, { stream }) }
		catch (cause) { throw new Error(t('cocalculator', 'The file does not contain valid UTF-8 text.'), { cause }) }
	}
	let size = 0, source = ''
	try {
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			size += value.byteLength
			if (size > maximumBytes) throw tooLarge()
			source += decode(value, true)
		}
		source += decode(undefined, false)
		return source
	} catch (error) {
		await reader.cancel().catch(() => {})
		throw error
	} finally { reader.releaseLock() }
}
