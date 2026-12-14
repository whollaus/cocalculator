import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

export function screenshotPath(filename) {
	return resolve(process.env.COCALC_SCREENSHOTS || tmpdir(), filename)
}
