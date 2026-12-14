import test from 'node:test'
import assert from 'node:assert/strict'
import { createRevisionChannel } from '../src/services/revision-channel.js'

test('revision channel publishes only metadata and isolates accounts and sessions', () => {
	let endpoint
	class Channel {
		constructor() { endpoint = this }
		postMessage(message) { this.onmessage({ data: message }) }
	}
	const seen = []
	const channel = createRevisionChannel('alice', 'tab-a', hint => seen.push(hint), Channel)
	channel.publish({ fileId: '4', etag: 'fresh', document: 'private' })
	assert.deepEqual(seen, [])
	const hint = { accountId: 'bob', sessionId: 'tab-b', fileId: '4', etag: 'next' }
	endpoint.postMessage(hint)
	assert.deepEqual(seen, [])
	endpoint.postMessage({ ...hint, accountId: 'alice' })
	assert.equal(seen.length, 1)
	endpoint.postMessage = data => assert.deepEqual(Object.keys(data).sort(), ['accountId', 'contentHash', 'etag', 'fileId', 'path', 'sessionId', 'title'])
	channel.publish({ fileId: '4', etag: 'next', document: 'private' })
})
