import { testOrigin } from './target.mjs'

// The Chromium suite must protect WebDAV mutations before a test can navigate
// to an authenticated page. Intercept only DAV so unrelated Nextcloud modules
// keep normal HTTP/2 delivery and browser caching during long sessions.
export function guardFixtureWrites(context, allowed, origin = testOrigin) {
	const sessions = new WeakMap()
	const permits = input => {
		try {
			const url = new URL(input, origin)
			return url.origin === origin && allowed.has(decodeURIComponent(url.pathname))
		} catch { return false }
	}
	function attach(page) {
		if (!sessions.has(page)) sessions.set(page, (async () => {
			const client = await context.newCDPSession(page)
			client.on('Fetch.requestPaused', async ({ requestId, request }) => {
				const destination = Object.entries(request.headers).find(([name]) => name.toLowerCase() === 'destination')?.[1]
				const read = ['GET', 'HEAD', 'OPTIONS', 'PROPFIND', 'REPORT', 'SEARCH'].includes(request.method)
				const permit = read || permits(request.url) && (!destination || permits(destination))
				try {
					if (permit) await client.send('Fetch.continueRequest', { requestId })
					else await client.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
				} catch (error) {
					if (!page.isClosed() && !/target closed|session closed|invalid interceptionid/i.test(error.message)) throw error
				}
			})
			await client.send('Fetch.enable', { patterns: [{ urlPattern: '*/remote.php/dav/*', requestStage: 'Request' }] })
		})())
		return sessions.get(page)
	}
	context.on('page', page => { void attach(page).catch(() => page.close().catch(() => {})) })
	return async () => {
		const page = await context.newPage()
		await attach(page)
		return page
	}
}
