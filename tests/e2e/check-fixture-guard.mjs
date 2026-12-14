import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { guardFixtureWrites } from './fixture-guard.mjs'

export async function checkFixtureGuard(browser) {
	const writes = []
	const server = createServer((request, response) => {
		if (!['GET', 'HEAD'].includes(request.method)) writes.push([request.method, request.url])
		response.setHeader('Content-Type', 'text/html')
		response.end('OK')
	})
	await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
	const origin = 'http://127.0.0.1:' + server.address().port
	const folder = '/remote.php/dav/files/check/'
	const allowed = new Set([folder + 'owned'])
	const context = await browser.newContext()
	try {
		const newPage = guardFixtureWrites(context, allowed, origin)
		for (const attempt of [1, 2]) {
			const page = await newPage()
			await page.goto(origin)
			const send = (method, name, destination) => page.evaluate(async ({method, url, destination}) => {
				try { return (await fetch(url, { method, headers: destination ? { Destination: destination } : {} })).status }
				catch { return 'blocked' }
			}, { method, url: folder + name, destination: destination && origin + folder + destination })
			assert.equal(await send('GET', 'unowned'), 200)
			assert.equal(await send('PUT', 'unowned'), 'blocked')
			assert.equal(await send('MOVE', 'owned', 'unowned'), 'blocked')
			assert.equal(await send('COPY', 'unowned', 'owned'), 'blocked')
			assert.equal(await send('PUT', 'owned'), 200)
			allowed.add(folder + 'renamed')
			assert.equal(await send('MOVE', 'owned', 'renamed'), 200)
			assert.deepEqual(writes.slice((attempt - 1) * 2), [['PUT', folder + 'owned'], ['MOVE', folder + 'owned']])
			await page.close()
		}
	} finally {
		await context.close()
		await new Promise(resolve => server.close(resolve))
	}
}
