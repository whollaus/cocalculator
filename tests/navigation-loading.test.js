import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcileSheetListing, hydrateSheetAppearances } from '../src/services/navigation-loading.js'
const sheet = (id, extra = {}) => ({ fileId: String(id), etag: 'one', path: `/CoCalculator/${id}.cocalc`, ...extra })

test('late lists preserve local create/save/move/delete and still remove remotely absent unchanged sheets', () => {
 const baseline = [1, 2, 3, 4, 5].map(id => sheet(id))
 const current = [sheet(6), sheet(1, { etag: 'saved' }), sheet(2, { path: '/CoCalculator/Moved.cocalc' }), sheet(4), sheet(5)]
 const incoming = [sheet(1), sheet(2), sheet(3), sheet(4, { writable: false }), sheet(7)]
 const result = reconcileSheetListing(baseline, current, incoming)
 assert.deepEqual(result.map(s => s.fileId), ['6', '1', '2', '4', '7'])
 assert.equal(result[1].etag, 'saved'); assert.equal(result[2].path, '/CoCalculator/Moved.cocalc')
 assert.equal(result[3].writable, false)
})

test('cold metadata retains appearance only for the same revision; remote changes cannot reuse private previews', () => {
 const old = sheet(1, { icon: 'star', firstAreaNote: 'old note' })
 assert.equal(reconcileSheetListing([old], [old], [sheet(1)])[0].icon, 'star')
 assert.equal(reconcileSheetListing([old], [old], [sheet(1, { etag: 'new' })])[0].firstAreaNote, undefined)
})

test('500 cold sheets hydrate in sequential bounded batches, and warm sheets cause no reads', async () => {
 let active = 0, maximum = 0, calls = 0, applied = 0
 const sheets = Array.from({ length: 501 }, (_, i) => sheet(i + 1, { appearancePending: i < 500 }))
 await hydrateSheetAppearances(sheets, { signal: new AbortController().signal,
  load: async ids => { calls++; active++; maximum = Math.max(maximum, active); assert.ok(ids.length <= 16); await new Promise(r => setImmediate(r)); active--; return ids.map(id => sheet(id)) },
  apply: () => applied++,
 })
 assert.equal(calls, 32); assert.equal(maximum, 1); assert.equal(applied, 500)
})

test('superseding navigation cancels late hydration without applying stale metadata', async () => {
 const controller = new AbortController(); let applied = 0, calls = 0
 await hydrateSheetAppearances([sheet(1, { appearancePending: true })], { signal: controller.signal,
  load: async () => { calls++; controller.abort(); return [sheet(1)] }, apply: () => applied++,
 })
 assert.equal(calls, 1); assert.equal(applied, 0)
})

test('an offline hydration request stops without retry storms or touching the editor', async () => {
 let calls = 0
 await hydrateSheetAppearances(Array.from({ length: 500 }, (_, i) => sheet(i + 1, { appearancePending: true })), {
  signal: new AbortController().signal, load: async () => { calls++; throw new TypeError('offline') }, apply: () => assert.fail('must not apply'),
 })
 assert.equal(calls, 1)
})
