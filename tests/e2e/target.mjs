import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const instance = process.env.COCALC_TEST_INSTANCE || '35'
const url = process.env.COCALC_TEST_URL && new URL(process.env.COCALC_TEST_URL)
if (url && (url.protocol !== 'https:' || url.href !== url.origin + '/')) {
	throw new Error('COCALC_TEST_URL must be an HTTPS origin')
}
export const testOrigin = url?.origin
export const serverLog = process.env.COCALC_TEST_LOG

export function testPassword(user) {
	if (!testOrigin) throw new Error('Set COCALC_TEST_URL to a dedicated Nextcloud test instance')
	const variables = { admin: 'COCALC_ADMIN_PASSWORD', testuser: 'COCALC_READER_PASSWORD' }
	const password = process.env[variables[user]]
	if (!password) throw new Error('Missing credentials for the requested test account')
	return password
}

const reports = new URL('../../.internal/docs/acceptance/', import.meta.url)
export const acceptanceDirectory = process.env.COCALC_REPORT_DIR
	? pathToFileURL(resolve(process.env.COCALC_REPORT_DIR) + sep)
	: instance === '35-fresh' ? new URL('package-35/', reports) : reports
