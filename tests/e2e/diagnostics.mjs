import { serverLog } from './target.mjs'
import { open } from 'node:fs/promises'

// Only inspect entries appended during this run. Keep server messages and
// request data out of the acceptance artifacts.
export async function serverDiagnostics() {
	const handle = await open(serverLog, 'r')
	const { size: start } = await handle.stat()
	return async () => {
		try {
			const { size } = await handle.stat()
			if (size < start) throw new Error('Nextcloud log rotated during the run')
			if (size === start) return { errors: 0 }
			const chunks = []
			for await (const chunk of handle.createReadStream({ start, end: size - 1, autoClose: false })) chunks.push(chunk)
			const text = Buffer.concat(chunks).toString('utf8')
			const errors = text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
				.filter(entry => entry.level >= 3 && (['PHP', 'cocalculator'].includes(entry.app)
					|| /\/apps\/cocalculator(?:\/|\?|$)/.test(entry.url || '')))
			return { errors: errors.length }
		} finally { await handle.close() }
	}
}

export function browserDiagnostics(context, expectedFailures = new Set(), checkpoint = () => '') {
	const errors = []
	context.on('page', page => {
		if (process.env.COCALC_RESOURCE_TRACE) void traceResourceFailures(page, checkpoint)
		page.on('pageerror', error => errors.push(error.name))
		page.on('console', event => {
			if (event.type() !== 'error') return
			const status = /^Failed to load resource:.*?\b(\d{3})\b/.exec(event.text())?.[1]
			if (status && expectedFailures.has(status + ' ' + new URL(event.location().url).pathname)) return
			if (event.location().url.endsWith('/Vorlagen.cocalc-templates.json') && /^Failed to load resource:.*\b404\b/.test(event.text())) return
			const kind = status ? 'HTTP ' + status : event.text().match(/\b(?:net::ERR_[A-Z_]+|TypeError|RangeError|AbortError|ChunkLoadError|NotAllowedError|ResizeObserver|AxiosError|NetworkError)\b/)?.[0] || 'console.error'
			const { url, lineNumber, columnNumber } = event.location()
			const source = new URL(url || page.url()).pathname.split('/').pop() + ':' + (lineNumber + 1) + ':' + (columnNumber + 1)
			const locations = [...event.text().matchAll(/(cocalculator-[\w.-]+\.js)(?:\?[^)\s]*?)?(:\d+:\d+)/g)]
				.slice(0, 6).map(match => match[1] + match[2])
			// Keep app stack positions for source maps without recording request
			// parameters, sheet contents or the account's console message.
			errors.push([kind, source, checkpoint(), ...locations].filter(Boolean).join(' · '))
		})
	})
	return errors
}

// Record only public static filenames, Chromium failure reasons and document
// identities. URLs may otherwise expose account names or WebDAV request data.
async function traceResourceFailures(page, checkpoint) {
	const session = await page.context().newCDPSession(page)
	const assets = new Map()
	let currentDocument, pendingNavigation = false, committed = 0
	session.on('Page.frameStartedNavigating', () => { pendingNavigation = true })
	session.on('Network.requestWillBeSent', event => {
		const name = new URL(event.request.url).pathname.split('/').pop()
		if (/^[a-zA-Z0-9._-]+\.(?:m?js|css)$/.test(name)) {
			assets.set(event.requestId, { name, loader: event.loaderId, start: event.timestamp, navigation: pendingNavigation, document: committed, initiator: event.initiator.type, resource: event.type, startedAt: checkpoint() })
		}
	})
	session.on('Page.frameNavigated', ({ frame }) => { if (!frame.parentId) { currentDocument = frame.loaderId; pendingNavigation = false; committed++ } })
	session.on('Network.responseReceived', event => {
		const asset = assets.get(event.requestId)
		if (asset) asset.status = event.response.status
	})
	session.on('Network.loadingFinished', event => assets.delete(event.requestId))
	session.on('Network.loadingFailed', event => {
		const asset = assets.get(event.requestId)
		if (!asset) return
		console.log('Static resource failure', JSON.stringify({ name: asset.name, kind: event.errorText, canceled: event.canceled,
			blocked: event.blockedReason, cors: event.corsErrorStatus?.corsError, resource: asset.resource, initiator: asset.initiator, pendingNavigation, navigationAtStart: asset.navigation, document: asset.document, status: asset.status, activeDocument: currentDocument === asset.loader,
			ms: Math.round((event.timestamp - asset.start) * 1000), startedAt: asset.startedAt, endedAt: checkpoint() }))
		assets.delete(event.requestId)
	})
	await Promise.all([session.send('Page.enable'), session.send('Network.enable')])
}
