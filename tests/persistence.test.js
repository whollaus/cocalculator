import test from 'node:test'
import assert from 'node:assert/strict'
import { createSaveCoordinator } from '../src/services/persistence.js'

function harness(overrides = {}) {
	const state = { dirty: false, blocked: false, ephemeral: false, revision: 0, writes: [], saving: [], ...overrides }
	const coordinator = createSaveCoordinator({
		isDirty: () => state.dirty,
		isBlocked: () => state.blocked,
		isEphemeral: () => state.ephemeral,
		getRevision: () => state.revision,
		clearEphemeral: () => { state.dirty = false },
		writeRevision: async revision => {
			state.writes.push(revision)
			state.dirty = false
			return true
		},
		onSaving: value => state.saving.push(value),
		...overrides.callbacks,
	})
	return { state, coordinator }
}

test('a clean save leaves the next restored or edited sheet able to save', async () => {
	const { state, coordinator } = harness()
	assert.equal(await coordinator.flush(), true)
	assert.equal(coordinator.isSaving(), false)
	state.dirty = true
	state.revision++
	assert.equal(await coordinator.flush(), true)
	assert.deepEqual(state.writes, [1])
	assert.equal(state.dirty, false)
	assert.equal(coordinator.isSaving(), false)
})

test('clearing an empty draft does not prevent the next populated sheet from saving', async () => {
	const { state, coordinator } = harness({ dirty: true, ephemeral: true })
	assert.equal(await coordinator.save(), true)
	assert.equal(state.dirty, false)
	assert.deepEqual(state.writes, [])
	state.ephemeral = false
	state.dirty = true
	state.revision++
	assert.equal(await coordinator.flush(), true)
	assert.deepEqual(state.writes, [1])
})

test('blocked recovery stays unsaved and can save after the conflict is resolved', async () => {
	const { state, coordinator } = harness({ dirty: true, blocked: true })
	assert.equal(await coordinator.flush(), false)
	assert.equal(state.dirty, true)
	assert.deepEqual(state.writes, [])
	assert.equal(coordinator.isSaving(), false)
	state.blocked = false
	assert.equal(await coordinator.flush(), true)
	assert.deepEqual(state.writes, [0])
})

test('navigation joins active writes and waits for edits made during the first save', async () => {
	let finishFirst
	const firstWrite = new Promise(resolve => { finishFirst = resolve })
	const { state, coordinator } = harness({ dirty: true, revision: 1, callbacks: {
		writeRevision: async revision => {
			state.writes.push(revision)
			if (revision === 1) await firstWrite
			if (revision === state.revision) state.dirty = false
			return true
		},
	} })
	const saving = coordinator.save()
	await Promise.resolve()
	assert.equal(coordinator.flush(), saving)
	state.revision++
	finishFirst()
	assert.equal(await saving, true)
	assert.deepEqual(state.writes, [1, 2])
	assert.equal(state.dirty, false)
	assert.deepEqual(state.saving, [true, false])
	assert.equal(coordinator.isSaving(), false)
})

test('failed writes retain pending edits and allow a later retry', async () => {
	let succeeds = false
	const { state, coordinator } = harness({ dirty: true, callbacks: {
		writeRevision: async revision => {
			state.writes.push(revision)
			if (succeeds) state.dirty = false
			return succeeds
		},
	} })
	assert.equal(await coordinator.save(), false)
	assert.equal(state.dirty, true)
	assert.equal(coordinator.isSaving(), false)
	succeeds = true
	assert.equal(await coordinator.flush(), true)
	assert.deepEqual(state.writes, [0, 0])
})

test('unexpected failures release the save lock', async () => {
	const { coordinator } = harness({ dirty: true, callbacks: {
		writeRevision: async () => { throw new Error('Network interrupted') },
	} })
	await assert.rejects(coordinator.flush(), /Network interrupted/)
	assert.equal(coordinator.isSaving(), false)
})

test('edits made during lock backoff are retried with a fresh snapshot', async () => {
	const delays = []
	const { state, coordinator } = harness({ dirty: true, callbacks: {
		waitForRetry: async delay => { delays.push(delay); state.revision++ },
		writeRevision: async revision => {
			state.writes.push(revision)
			if (revision < 2) throw Object.assign(new Error(), { status: 423 })
			state.dirty = false
			return true
		},
	} })
	assert.equal(await coordinator.save(), true)
	assert.deepEqual(delays, [250, 750])
	assert.deepEqual(state.writes, [0, 1, 2])
})

test('switching sheets during lock backoff cancels the retry', async () => {
	let identity = 'first'
	const { state, coordinator } = harness({ dirty: true, callbacks: {
		getIdentity: () => identity,
		waitForRetry: async () => { identity = 'second' },
		writeRevision: async revision => {
			state.writes.push(revision)
			throw Object.assign(new Error(), { status: 423 })
		},
	} })
	assert.equal(await coordinator.save(), false)
	assert.deepEqual(state.writes, [0])
})

test('a queued MOVE waits for PUT and the following save uses the new path and ETag', async () => {
	let releaseMove, startedMove
	const start = new Promise(resolve => { startedMove = resolve })
	const moving = new Promise(resolve => { releaseMove = resolve })
	let path = 'before', etag = 'initial'
	const { state, coordinator } = harness({ dirty: true, callbacks: {
		writeRevision: async () => {
			state.writes.push([path, etag])
			etag = 'saved'
			state.dirty = false
			return true
		},
	} })
	const move = coordinator.afterSave(async () => {
		assert.equal(etag, 'saved')
		startedMove()
		await moving
		path = 'after'
		etag = 'moved'
		return true
	})
	await start
	state.dirty = true
	const save = coordinator.flush()
	releaseMove()
	assert.equal(await move, true)
	assert.equal(await save, true)
	assert.deepEqual(state.writes, [['before', 'initial'], ['after', 'moved']])
})
