// Treat broadcasts as hints. The recipient always reads the revision and
// permissions from Nextcloud before changing the open sheet.
export function createRevisionChannel(accountId, sessionId, receive, Channel = globalThis.BroadcastChannel) {
	if (!Channel || !accountId) return null
	const channel = new Channel('cocalculator.revisions.v1:' + accountId)
	channel.onmessage = ({ data }) => {
		if (data?.accountId === accountId && data.sessionId !== sessionId && typeof data.fileId === 'string' && data.etag) receive(data)
	}
	return {
		publish({ fileId, etag, contentHash, path, title }) {
			if (fileId && etag) channel.postMessage({ accountId, sessionId, fileId, etag, contentHash, path, title })
		},
		close: () => channel.close(),
	}
}
