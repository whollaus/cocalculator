const lockDelays = [250, 750, 1500]
const waitForLock = delay => new Promise(resolve => setTimeout(resolve, delay * (0.9 + Math.random() * 0.2)))

export function createSaveCoordinator({
	isDirty,
	isBlocked,
	isEphemeral,
	getRevision,
	getIdentity = () => null,
	clearEphemeral,
	writeRevision,
	waitForRetry = waitForLock,
	onLocked = error => { throw error },
	onSaving = () => {},
	onInvariant = () => {},
}) {
	let tail = null
	let pendingSave = null

	async function drain(identity) {
		let locks = 0
		while (isDirty()) {
			if (identity !== getIdentity() || isBlocked()) return false
			if (isEphemeral()) {
				clearEphemeral()
				continue
			}
			const revision = getRevision()
			try {
				if (!await writeRevision(revision)) return false
			} catch (error) {
				if (Number(error?.status || error?.response?.status) !== 423 || error.pendingMeta) throw error
				if (identity !== getIdentity() || isBlocked()) return false
				if (locks === lockDelays.length) {
					onLocked(error)
					return false
				}
				await waitForRetry(lockDelays[locks++])
				continue
			}
			locks = 0
			if (isDirty() && getRevision() === revision) {
				onInvariant()
				return false
			}
		}
		return identity === getIdentity()
	}

	function enqueue(operation) {
		const identity = getIdentity()
		const run = async () => {
			onSaving(true)
			try {
				if (!await drain(identity)) return false
				return operation ? await operation() : true
			} finally {
				onSaving(false)
			}
		}
		const queued = (tail || Promise.resolve()).then(run, run).finally(() => {
			if (tail === queued) tail = null
			if (pendingSave === queued) pendingSave = null
		})
		tail = queued
		return queued
	}

	function save() {
		if (!pendingSave) pendingSave = enqueue()
		return pendingSave
	}

	return {
		save,
		flush: save,
		afterSave(operation) {
			pendingSave = null
			return enqueue(operation)
		},
		wait: () => tail || Promise.resolve(true),
		isSaving: () => Boolean(tail),
	}
}
