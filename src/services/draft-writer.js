// Encryption is asynchronous. A finished save/navigation must invalidate older
// draft jobs so they cannot resurrect recovery data after it was removed.
export function createDraftWriter() {
	let generation = 0
	return {
		invalidate() { generation++ },
		async write(prepare, commit) {
			const ticket = ++generation
			const prepared = prepare()
			// Plaintext recovery must reach storage synchronously during pagehide.
			const payload = typeof prepared?.then === 'function' ? await prepared : prepared
			if (ticket !== generation) return null
			return commit(payload)
		},
	}
}
