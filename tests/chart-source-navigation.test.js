import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EditorState, Transaction } from '@codemirror/state'
import { history, undoDepth } from '@codemirror/commands'
import { highlightSource, sourceHighlight } from '../src/services/source-highlight.js'
import { calculate } from '../src/engine.js'
import { chartSource, emptyChart } from '../src/services/chart-rows.js'
import { writeHabitSource } from '../src/services/habit-rows.js'
import { parseReferenceId } from '../src/services/line-references.js'

test('chart navigation retains source identities for periods and table columns', () => {
	const sources = { id: 'sources', alias: 'c1', title: 'Quellen', lineIds: ['tracker', 'head', 'values', 'footer'], text: [
		writeHabitSource({ title: 'Strecke', entries: { '2026-10-19': 10 }, options: { valueType: 'number', unit: 'km', target: 100 } }),
		'tabellenkopf("Name"; "Betrag")', 'tabellenzeile("A"; "10 €")', 'tabellensumme()',
	].join('\n') }
	const charts = { id: 'charts', alias: 'c2', title: 'Diagramme', lineIds: ['periods', 'table'], text: [
		chartSource({ ...emptyChart(), sources: [{ id: 'tracker' }], periods: ['woche', 'vorwoche'] }),
		chartSource({ ...emptyChart(), sources: [{ id: 'footer_c2' }] }),
	].join('\n') }
	const rows = calculate([sources, charts], {}, { now: new Date('2026-10-19T12:00:00Z') })[1].rows
	assert.equal(rows[0].chart.error, '')
	assert.deepEqual(rows[0].chart.items.map(item => item.sourceId), ['tracker', 'tracker'])
	assert.notEqual(rows[0].chart.items[0].id, rows[0].chart.items[0].sourceId)
	assert.equal(rows[1].chart.error, '')
	assert.equal(rows[1].chart.items[0].sourceId, 'footer_c2')
})

test('source highlighting does not edit text or create undo steps', () => {
	let state = EditorState.create({ doc: 'A = 10\nB = 20', extensions: [sourceHighlight, history()] })
	state = state.update({ effects: highlightSource.of(7), annotations: Transaction.addToHistory.of(false) }).state
	assert.equal(state.field(sourceHighlight).size, 1)
	assert.equal(state.field(sourceHighlight).iter().from, 7)
	assert.equal(state.doc.toString(), 'A = 10\nB = 20')
	assert.equal(undoDepth(state), 0)
	state = state.update({ effects: highlightSource.of(null) }).state
	assert.equal(state.field(sourceHighlight).size, 0)
	state = state.update({ effects: highlightSource.of(0) }).state
	state = state.update({ changes: { from: 0, insert: '// New\n' } }).state
	assert.equal(state.field(sourceHighlight).size, 0, 'Editing clears stale destination markers')
})

test('source jumps resolve current targets and reveal collapsed areas without saving', async () => {
	const app = fs.readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')
	const body = app.slice(app.indexOf('function jumpToReference('), app.indexOf('\nfunction requestVariableRename('))
	const target = { id: 'footer_c2', containerId: 'moved-area', line: 7 }
	const referenceTargetMap = { value: new Map([[target.id, target]]) }, panel = { value: 'info' }, activeContainer = { value: 'chart-area' }
	const sourceExpandedAreas = { value: new Set() }, jumps = [], notices = [], pending = []
	let saved = 0
	const jump = new Function('referenceTargetMap', 'showInfo', 'panel', 'activeContainer', 'isAreaCollapsed', 'sourceExpandedAreas', 'toggleAreaCollapse', 'nextTick', 'editors', 'parseReferenceId', 't', `${body}; return jumpToReference`)(
		referenceTargetMap, message => notices.push(message), panel, activeContainer, () => true, sourceExpandedAreas,
		() => saved++, callback => pending.push(callback), new Map([['moved-area', { jump: (...args) => jumps.push(args) }]]), parseReferenceId, (_app, message) => message)
	jump('footer_c2', { highlight: true })
	assert.equal(activeContainer.value, 'moved-area')
	assert.equal(panel.value, '')
	assert(sourceExpandedAreas.value.has('moved-area'))
	assert.equal(saved, 0)
	assert.equal(jumps.length, 0, 'Wait for the source area to become visible')
	pending.shift()()
	assert.deepEqual(jumps, [[7, { highlight: true, column: 2 }]])
	jump('missing', { highlight: true })
	assert.deepEqual(notices, ['The source row for this reference is no longer available.'])
	assert.equal(jumps.length, 1, 'Missing sources never jump to an unrelated row')
})
