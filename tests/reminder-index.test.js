import test from 'node:test'
import assert from 'node:assert/strict'
import { createReminderIndex } from '../src/services/reminder-index.js'

const due = '2027-01-03T11:00:00+00:00'
const file = (fileid, date = due, basename = 'Budget.cocalc') => ({ basename, props: { fileid, 'reminder-due-date': date } })

test('visible sheets share one DAV lookup per folder and ignore unrelated files and invalid dates', async () => {
	const requests = []
	const index = createReminderIndex(async path => {
		requests.push(path)
		if (path === '/unavailable') throw new Error('offline')
		return [file(21), file('32', due, 'Plan.COCALC'), file('0'), file(3, 'bad'), file(4, due, 'other.pdf'), file(5, ''), file(Number.MAX_SAFE_INTEGER + 1)]
	})
	index.requestFolder('/unavailable')
	const pending = index.requestFolder('/Projects')
	index.requestFolder('/Projects')
	await pending
	assert.deepEqual(requests, ['/unavailable', '/Projects'])
	assert.deepEqual([...index.dates], [['21', due], ['32', due]])
})

test('personal reminders survive late folder and file reads after edits or removal', async () => {
	const index = createReminderIndex(async () => [file(1), file(2)], async () => due)
	const folder = index.requestFolder('/Projects')
	const direct = index.requestFile('1')
	index.set('1', '')
	index.set('2', '2027-02-01T10:00:00Z')
	await Promise.all([folder, direct])
	assert.equal(index.dates.get('1'), '')
	assert.equal(index.dates.get('2'), '2027-02-01T10:00:00Z')
})

test('direct links resolve by file ID and a new listing cancels obsolete reads', async () => {
	let signal
	const index = createReminderIndex(async (path, requestSignal) => {
		signal = requestSignal
		return [file(20)]
	}, async id => id === '12' ? due : null)
	await index.requestFile('12')
	assert.equal(index.dates.get('12'), due)
	const pending = index.requestFolder('/Projects')
	await Promise.resolve()
	index.dispose()
	await pending
	assert.ok(signal.aborted)
	assert.equal(index.dates.has('20'), false)
	const other = createReminderIndex(async () => [], async () => null)
	await other.requestFile('12')
	assert.equal(other.dates.get('12'), '')
})
