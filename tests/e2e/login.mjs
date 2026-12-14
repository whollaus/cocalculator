import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { open } from 'node:fs/promises'
import { serverLog, testOrigin } from './target.mjs'

// Account provisioning and first login both write to the local NC35 SQLite
// database. Retry only when the server log identifies this exact failed POST.
async function retryLockedLogin(route) {
	if (route.request().method() !== 'POST') return route.fallback()
	const log = await open(serverLog, 'r')
	try {
		for (let attempt = 0; ; attempt++) {
			const requestId = 'cocalc-login-' + randomBytes(10).toString('hex')
			const { size: start } = await log.stat()
			const response = await route.fetch({ maxRedirects: 0, headers: { ...route.request().headers(), 'X-Request-Id': requestId } })
			if (response.status() !== 500 || attempt >= 2) return await route.fulfill({ response })
			const { size: end } = await log.stat()
			let locked = false
			if (end > start) {
				const chunks = []
				for await (const chunk of log.createReadStream({ start, end: end - 1, autoClose: false })) chunks.push(chunk)
				locked = Buffer.concat(chunks).toString('utf8').trim().split('\n').some(line => {
					const entry = JSON.parse(line)
					return entry.clientReqId === requestId && entry.method === 'POST' && entry.url === '/index.php/login'
						&& entry.exception?.Message?.endsWith('SQLSTATE[HY000]: General error: 5 database is locked')
				})
			}
			if (!locked) return await route.fulfill({ response })
			console.log('Retrying NC35 fixture login after confirmed SQLite write lock (attempt ' + (attempt + 2) + '/3)')
			await response.dispose()
			await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 500))
		}
	} finally {
		await log.close()
	}
}

export async function loginToApp(page, user, password, path) {
	const login = new URL('/index.php/login', testOrigin)
	const endpoint = login.href
	login.searchParams.set('redirect_url', path)
	await page.goto(login.href)
	await page.locator('input[autocomplete="username"]').fill(user)
	await page.locator('input[type=password]').fill(password)
	await page.route(endpoint, retryLockedLogin)
	try {
		const [response] = await Promise.all([
			page.waitForResponse(r => r.url().split('?')[0] === endpoint && r.request().method() === 'POST'),
			page.locator('button[type=submit]').click(),
		])
		assert.ok(response.status() >= 300 && response.status() < 400, 'Local test login returned HTTP ' + response.status())
	} finally { await page.unroute(endpoint, retryLockedLogin) }
	await page.waitForURL(link => link.pathname.includes('/apps/cocalculator'))
	await page.waitForLoadState('domcontentloaded')
	// NC35 emits this activation script only when the signed-in user is due to
	// see its welcome wizard. The slideshow can appear after the editor is ready.
	if (await page.locator('script[src*="/firstrunwizard-activate."]').count()) {
		const wizard = page.locator('#firstrunwizard')
		const skip = wizard.getByRole('button', { name: /^(Skip|Überspringen)$/ })
		const close = wizard.getByRole('button', { name: /^(Close|Schließen)$/ })
		await skip.or(close).filter({ visible: true }).first().waitFor()
		if (await skip.isVisible()) {
			// Reduced motion can advance the intro on its own before the click.
			try { await skip.click({ timeout: 2000 }) } catch (error) { if (!await close.isVisible()) throw error }
		}
		const [dismissal] = await Promise.all([
			page.waitForResponse(r => r.request().method() === 'DELETE' && new URL(r.url()).pathname.endsWith('/apps/firstrunwizard/wizard')),
			close.click(),
		])
		assert.ok(dismissal.ok(), 'Closing the native first-run wizard returned HTTP ' + dismissal.status())
		await wizard.waitFor({ state: 'hidden' })
	}
}
