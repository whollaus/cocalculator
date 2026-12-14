import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { cloneDocument, createDocument, DOCUMENT_VERSION, ENGINE_VERSION, parseDocument, serializeDocument, setContainerText, sheetTitle, validateDocument } from '../src/document.js'
import { ceilingMinutes, formatExactDuration, readTimerSource, stoppedTimer, timerElapsedMs, timerSource, timersForIds, toggleTimer } from '../src/services/timer-rows.js'
import { selectionStatistics } from '../src/services/selection-statistics.js'

const now = new Date('2026-10-06T12:00:00.000Z')
const stopped = elapsedMs => ({ elapsedMs, startedAt: null })
const running = iso => ({ elapsedMs: 0, startedAt: iso })
const area = (text, timers = {}) => ({ id: 'a', alias: 'c1', text, lineIds: text.split('\n').map((_, index) => `l${index}`), timers })
const resultOf = (text, timers = {}) => calculate([area(text, timers)], {}, { now })[0]

test('minutes round up only after time has elapsed, and the exact clock does not wrap days', () => {
	assert.equal(ceilingMinutes(0), 0)
	assert.equal(ceilingMinutes(-1), 0)
	assert.equal(ceilingMinutes(Number.NaN), 0)
	assert.equal(ceilingMinutes(1), 1)
	assert.equal(ceilingMinutes(1000), 1)
	assert.equal(ceilingMinutes(60000), 1)
	assert.equal(ceilingMinutes(60001), 2)
	assert.equal(formatExactDuration(0), '0:00:00')
	assert.equal(formatExactDuration(1), '0:00:00')
	assert.equal(formatExactDuration((4 * 60 + 12) * 1000), '0:04:12')
	assert.equal(formatExactDuration((26 * 3600 + 3 * 60 + 1) * 1000), '26:03:01')
})

test('timer source keeps one JSON title and an optional note or tag suffix', () => {
	assert.deepEqual(readTimerSource('timer("")'), { title: '', prefix: '', suffix: '' })
	assert.deepEqual(readTimerSource('  timer("Besprechung") // intern'), { title: 'Besprechung', prefix: '  ', suffix: ' // intern' })
	assert.equal(readTimerSource('timer("a ")').title, 'a ')
	assert.equal(readTimerSource(`timer(${JSON.stringify('a'.repeat(180))})`).title.length, 180)
	for (const source of ['timer()', 'timer(1)', 'timer("a", "b")', 'timer("a"; "b")', 'timer("a"', 'timer("ab\n")', `timer(${JSON.stringify('a'.repeat(181))})`, 'Pause: timer("x")', 'dauer = timer("x")']) {
		assert.equal(readTimerSource(source), null, source)
	}
	assert.equal(timerSource('  Hallo  '), 'timer("  Hallo  ")')
})

test('a new timer stays at zero and any elapsed time ceilings to minutes', () => {
	const fresh = resultOf('timer("")')
	assert.equal(fresh.rows[0].kind, 'timer')
	assert.equal(fresh.rows[0].result, '0 min')
	assert.equal(fresh.rows[0].timer.exact, '0:00:00')
	assert.equal(fresh.rows[0].timer.running, false)
	assert.equal(fresh.totalText, '0 min')

	const second = resultOf('timer("Besprechung")', { l0: running('2026-10-06T11:59:59.000Z') })
	assert.equal(second.rows[0].result, '1 min')
	assert.equal(second.rows[0].timer.exact, '0:00:01')
	assert.equal(second.rows[0].timer.running, true)
	assert.equal(resultOf('timer("kurz")', { l0: running('2026-10-06T11:59:00.000Z') }).rows[0].result, '1 min')
	assert.equal(resultOf('timer("lang")', { l0: running('2026-10-06T11:58:59.000Z') }).rows[0].result, '2 min')
	assert.equal(resultOf('timer("später")', { l0: running('2026-10-06T12:00:05.000Z') }).rows[0].result, '0 min')
})

test('subtotal, total, area total, selection and row references use the ceiling minutes', () => {
	const timers = { l0: stopped(20000), l1: stopped(20000), l2: stopped(20000) }
	const result = resultOf('timer("a")\ntimer("b")\ntimer("c")\nsubtotal()\ntotal()', timers)
	assert.deepEqual(result.rows.slice(0, 3).map(row => row.result), ['1 min', '1 min', '1 min'])
	assert.equal(result.rows[3].result, '3 min')
	assert.equal(result.rows[4].result, '3 min')
	assert.equal(result.totalText, '3 min')
	assert.equal(result.error, null)
	assert.equal(selectionStatistics(result.rows, result.rows.slice(0, 3).map(row => ({ id: row.id, source: row.source }))).sumText, '3 min')
	assert.equal(resultOf('timer("a")\n@{l0}', { l0: stopped(20000) }).rows[1].result, '1 min')
})

test('an invalid timer stays on its row, and mixed units leave the sum open', () => {
	const broken = resultOf('timer(\n10 EUR')
	assert.equal(broken.rows[0].error, 'Der Timer ist ungültig')
	assert.equal(broken.rows[0].kind, 'timer')
	assert.equal(broken.totalText, '10,00 €')
	assert.equal(broken.error, null)
	const mixed = resultOf('10 EUR\ntimer("Anruf")', { l1: stopped(60000) })
	assert.match(mixed.error, /Unterschiedliche Einheiten/)
	const tagged = resultOf('timer("nur Timer") #Reise\ntagsum("Reise")', { l0: stopped(60000) })
	assert.equal(tagged.rows[1].result, '0')
})

test('stored timer state survives a round trip, drops stale rows and stops on a sheet copy', () => {
	const document = createDocument()
	const startedAt = '2020-01-01T00:00:00.000Z'
	setContainerText(document.containers[0], 'timer("Besprechung")\n10', ['timer', 'amount'], {}, {}, {}, {
		timer: { elapsedMs: 0, startedAt },
		amount: stopped(5),
		missing: stopped(5),
	})
	assert.deepEqual(document.containers[0].timers, { timer: { elapsedMs: 0, startedAt } })
	assert.equal(sheetTitle(document), 'Besprechung')
	const saved = parseDocument(serializeDocument(document))
	assert.equal(saved.version, DOCUMENT_VERSION)
	assert.equal(saved.engineVersion, ENGINE_VERSION)
	assert.deepEqual(saved.containers[0].timers, document.containers[0].timers)
	assert.equal(saved.containers[0].text, 'timer("Besprechung")\n10')

	const copy = cloneDocument(document)
	assert.equal(copy.containers[0].timers[Object.keys(copy.containers[0].timers)[0]].startedAt, null)
	assert.ok(copy.containers[0].timers[Object.keys(copy.containers[0].timers)[0]].elapsedMs >= 20000)
	const sample = '2026-10-06T11:59:40.000Z'
	assert.equal(timerElapsedMs({ elapsedMs: 0, startedAt: sample }, now), 20000)
	assert.deepEqual(stoppedTimer({ elapsedMs: 0, startedAt: sample }, now), { elapsedMs: 20000, startedAt: null })
	assert.equal(toggleTimer(stopped(20000), now).startedAt, now.toISOString())
	assert.deepEqual(toggleTimer({ elapsedMs: 20000, startedAt: sample }, now), { elapsedMs: 40000, startedAt: null })
})

test('older sheets migrate to document 12 with an empty timer map and reject damaged timer state', () => {
	const legacy = createDocument()
	legacy.version = 11
	delete legacy.containers[0].timers
	const migrated = parseDocument(JSON.stringify(legacy))
	assert.equal(migrated.version, 12)
	assert.equal(migrated.engineVersion, ENGINE_VERSION)
	assert.deepEqual(migrated.containers[0].timers, {})

	const damaged = createDocument()
	setContainerText(damaged.containers[0], 'timer("a")', ['timer'])
	for (const timers of [null, [], { other: stopped(1) }, { timer: { elapsedMs: -1, startedAt: null } }, { timer: { elapsedMs: 1, startedAt: 'gestern', extra: true } }]) {
		damaged.containers[0].timers = timers
		assert.throws(() => validateDocument(damaged), /gespeicherten Timer/)
	}
	assert.deepEqual(timersForIds({ timer: stopped(1), gone: stopped(1) }, ['timer'], ['10']), {})
})
