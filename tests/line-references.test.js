import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EditorState } from '@codemirror/state'
import { history, moveLineUp, moveLineDown, undo, redo } from '@codemirror/commands'
import { calculate } from '../src/engine.js'
import { cloneDocument, createDocument, parseDocument, remapDocumentLineIds, serializeDocument, setContainerText, validateDocument } from '../src/document.js'
import { lineIdentityExtension } from '../src/services/line-identities.js'
import { createReferenceIndex, collectReferenceTargets, referenceCompletion, referenceToken, survivingReferenceUses } from '../src/services/line-references.js'

function editor(text, ids) {
	const identity = lineIdentityExtension(ids)
	let state = EditorState.create({ doc: text, extensions: [identity.extension, history()] })
	return { get state() { return state }, get ids() { return state.field(identity.field) },
		dispatch: transaction => { state = transaction.state },
		update: spec => { state = state.update(spec).state },
	}
}

test('cached reference positions follow changed values, moved IDs and removed targets', () => {
	const area = createDocument().containers[0]
	setContainerText(area, '10\n20\n0')
	const [first] = area.lineIds
	const context = { literalRows: {}, deferPresentation: true }
	const result = () => calculate([area], {}, context)[0].rows.at(-1)
	area.text = '10\n20\n@{' + first + '}'
	assert.equal(result().result, '10')
	area.text = '30\n20\n@{' + first + '}'
	assert.equal(result().result, '30')
	;[area.lineIds[0], area.lineIds[1]] = [area.lineIds[1], area.lineIds[0]]
	assert.equal(result().result, '20')
	area.lineIds[1] = 'replacement'
	assert.ok(result().error)
})

test('line identities follow insertion, splitting, joining and deletion rather than visible numbers', () => {
	const e = editor('Hotel: 10\nTaxi: 20', ['hotel', 'taxi'])
	e.update({ changes: { from: 0, insert: 'Notiz\n' } })
	assert.deepEqual(e.ids.slice(1), ['hotel', 'taxi'])
	e.update({ changes: { from: 8, insert: '\n' } })
	assert.equal(e.ids[1], 'hotel')
	assert.equal(e.ids[3], 'taxi')
	const blank = editor('\nHotel: 10', ['empty', 'hotel'])
	blank.update({ changes: { from: 0, to: 1 } })
	assert.deepEqual(blank.ids, ['hotel'])
	const deleting = editor('Hotel: 10\nTaxi: 20', ['hotel', 'taxi'])
	deleting.update({ changes: { from: 0, to: 10 } })
	assert.deepEqual(deleting.ids, ['taxi'])
	deleting.update({ changes: { from: 0, insert: 'Hotel: 10\n' } })
	assert.notEqual(deleting.ids[0], 'hotel')
})

test('the real line move and history commands preserve source identities including duplicate text', () => {
	const e = editor('10\n10\n30', ['a', 'b', 'c'])
	e.update({ selection: { anchor: 3 } })
	assert.equal(moveLineUp(e), true)
	assert.deepEqual(e.ids, ['b', 'a', 'c'])
	assert.equal(undo(e), true)
	assert.deepEqual(e.ids, ['a', 'b', 'c'])
	assert.equal(redo(e), true)
	assert.deepEqual(e.ids, ['b', 'a', 'c'])
	assert.equal(moveLineDown(e), true)
	assert.deepEqual(e.ids, ['a', 'b', 'c'])
})

test('clearing a source retires its identity while undo restores it', () => {
	const e = editor('10 EUR', ['source'])
	e.update({ changes: { from: 0, to: 6 }, userEvent: 'delete.selection' })
	assert.notEqual(e.ids[0], 'source')
	assert.equal(undo(e), true)
	assert.deepEqual(e.ids, ['source'])
	assert.equal(redo(e), true)
	assert.notEqual(e.ids[0], 'source')
	e.update({ changes: { from: 0, insert: '20 EUR' }, userEvent: 'input' })
	assert.notEqual(e.ids[0], 'source')
})

test('grouped deletion and typing undo restores the oldest matching identity snapshot', () => {
	const e = editor(`10 EUR\n${referenceToken('source')}`, ['source', 'use'])
	e.update({ changes: { from: 0, to: 6 }, userEvent: 'delete.selection' })
	e.update({ changes: { from: 0, insert: '20 EUR' }, userEvent: 'input.type' })
	assert.equal(undo(e), true)
	assert.equal(e.state.doc.line(1).text, '10 EUR')
	assert.deepEqual(e.ids, ['source', 'use'])
	assert.equal(redo(e), true)
	assert.equal(e.state.doc.line(1).text, '20 EUR')
	assert.notEqual(e.ids[0], 'source')
})

test('live references retain exact values, cross areas, and fail after deletion instead of adopting a new row', () => {
	const areas = [{ id: 'first', alias: 'c1', text: 'Hotel: 3 * 90 EUR', lineIds: ['hotel'] },
		{ id: 'second', alias: 'c2', text: `Anzahlung: ${referenceToken('hotel')} * 30%`, lineIds: ['deposit'] }]
	assert.equal(calculate(areas)[1].rows[0].result, '81,00 €')
	areas[0].text = 'Neue Notiz\nHotel: 3 * 100 EUR'
	areas[0].lineIds = ['note', 'hotel']
	assert.equal(calculate(areas)[1].rows[0].result, '90,00 €')
	areas[0].lineIds = ['note', 'replacement']
	assert.match(calculate(areas)[1].rows[0].error, /gelöscht|fehlt/)
	areas[0].lineIds[1] = 'hotel'
	areas[0].text = 'Neue Notiz\nKeine Rechnung'
	assert.match(calculate(areas)[1].rows[0].error, /keine Rechnung/)
})

test('referenced sums keep counting rules and cycles never expose a stale result', () => {
	const a = { id: 'a', alias: 'c1', text: '10 EUR\n20 EUR\nsubtotal()', lineIds: ['one', 'two', 'sum'] }
	const b = { id: 'b', alias: 'c2', text: `${referenceToken('sum')} * 2`, lineIds: ['use'] }
	const result = calculate([a, b])
	assert.equal(result[0].totalText, '30,00 €')
	assert.equal(result[1].totalText, '60,00 €')
	a.text = `${referenceToken('use')}\n20 EUR\nsubtotal()`
	assert.match(calculate([a, b])[1].rows[0].error, /Kreisbezug/)
})

test('document migration preserves old source and duplication remaps all internal reference targets', () => {
	const old = createDocument()
	old.version = 1
	old.layout = { type: 'grid', columns: 1 }
	old.engineVersion = 2
	delete old.containers[0].lineIds
	old.containers[0].text = 'Hotel: 10 EUR\n\n// unverändert'
	const migrated = validateDocument(old)
	assert.equal(migrated.containers[0].text, old.containers[0].text)
	assert.equal(migrated.containers[0].lineIds.length, 3)
	assert.equal(old.version, 1)
	setContainerText(migrated.containers[0], `10 EUR\n${referenceToken('source')} * 2`, ['source', 'use'])
	const saved = parseDocument(serializeDocument(migrated))
	assert.deepEqual(saved.containers[0].lineIds, ['source', 'use'])
	const copied = cloneDocument(saved)
	assert.notEqual(copied.containers[0].lineIds[0], 'source')
	assert.ok(copied.containers[0].text.includes(referenceToken(copied.containers[0].lineIds[0])))
	assert.equal(calculate(copied.containers)[0].rows[1].result, '20,00 €')
	copied.containers[0].lineIds[1] = copied.containers[0].lineIds[0]
	assert.throws(() => validateDocument(copied), /Zeilenkennungen/)
})

test('reference selection shows source hints, excludes itself and leaves notes and comments untouched', () => {
	const targets = [{ id: 'hotel', label: 'Hotel', alias: 'c1', line: 2, source: 'Hotel: 10 EUR', value: '10,00 €' }]
	const found = referenceCompletion('Anzahlung: @ho', 14, targets, 'use')
	assert.equal(found.options[0].insert, referenceToken('hotel'))
	assert.equal(found.options[0].label, 'Hotel: 10 EUR')
	assert.deepEqual([found.options[0].line, found.options[0].alias], [2, 'c1'])
	assert.match(found.options[0].source, /c1 · Zeile 2/)
	assert.equal(referenceCompletion('@', 1, targets, 'hotel'), null)
	assert.equal(referenceCompletion('# @', 3, targets, 'use'), null)
	assert.equal(referenceCompletion('10 // @', 7, targets, 'use'), null)
})

test('inline @ searches replace only the typed query at the cursor', () => {
	const targets = [{ id: 'basis', label: 'Basis', alias: 'c1', line: 1, source: 'Basis: 8', value: '8' }]
	for (const text of ['20% von @ba EUR', 'sum(1;@ba)', 'Preis @ba netto', '- [ ] Heute @ba Stück', 'Wert(@ba)', '5+@ba*2']) {
		const from = text.indexOf('@')
		const result = referenceCompletion(text, from + 3, targets, 'use')
		assert.deepEqual([result.from, result.to, result.options[0].insert], [from, from + 3, '@{basis}'], text)
	}
	for (const text of ['info@basis.at', 'https://example.test/@ba', 'Code `@ba`', 'if(true; "@ba"; 0)', '10 // @ba']) {
		assert.equal(referenceCompletion(text, text.indexOf('@') + 1, targets, 'use'), null, text)
	}
})

test('row references in prose and checklist text retain exact source positions and skip literals', () => {
	const area = createDocument().containers[0]
	const lines = ['Basis: 8', '5+@{basis}*2', 'Heute @{basis} Stück // @{ignored}', '- [ ] Noch @{basis} Stück', 'Siehe `@{ignored}` und "@{ignored}"']
	setContainerText(area, lines.join('\n'), ['basis', 'formula', 'note', 'checklist', 'literal'])
	const rows = calculate([area])[0].rows
	assert.equal(rows[1].result, '21')
	for (const row of rows.slice(2, 4)) {
		assert.equal(row.kind, 'note')
		assert.deepEqual(row.references.map(ref => [ref.id, ref.sourceFrom]), [['basis', row.source.indexOf('@')]])
	}
	assert.deepEqual(rows[4].references, [])
})

test('reference suggestions retain full source titles and search readable calculations without exposing source IDs', () => {
	const expression = 'Anzahlung für Hotel und Reisekosten: ' + '10 + '.repeat(30) + referenceToken('hotel')
	const targets = [
		{ id: 'hotel', label: 'Hotel', alias: 'c1', line: 2, source: 'Hotel: 10 EUR', value: '10,00 €' },
		{ id: 'deposit', label: 'Anzahlung', alias: 'c2', line: 8, source: expression, value: '310,00 €' },
	]
	const choice = referenceCompletion('@reisekosten', 12, targets, 'use').options[0]
	assert.equal(choice.label, expression.replace(referenceToken('hotel'), '[Hotel]'))
	assert.equal(choice.expression, choice.label)
	assert.equal(choice.insert, referenceToken('deposit'))
	assert.equal(choice.value, '310,00 €')
	assert.ok(choice.label.length > 80)
	assert.equal(referenceCompletion('@10', 3, targets, 'deposit').options[0].insert, referenceToken('hotel'))
})

test('conflict-copy remapping retains rows and reference edits made during the write', () => {
	const sheet = createDocument()
	setContainerText(sheet.containers[0], '10 EUR', ['source'])
	const copy = cloneDocument(sheet)
	const remappedIds = new Map([['source', copy.containers[0].lineIds[0]]])
	setContainerText(sheet.containers[0], `12 EUR\n${referenceToken('source')} * 2`, ['source', 'new-use'])
	remapDocumentLineIds(sheet, remappedIds)
	assert.deepEqual(sheet.containers[0].lineIds, [copy.containers[0].lineIds[0], 'new-use'])
	assert.equal(calculate(parseDocument(serializeDocument(sheet)).containers)[0].rows[1].result, '24,00 €')
})

test('deletion warns only for reference uses that survive the same edit', () => {
	const uses = [{ id: 'use', containerId: 'c1', targetId: 'hotel' }, { id: 'external', containerId: 'c2', targetId: 'hotel' }]
	assert.equal(survivingReferenceUses(uses, ['hotel'], 'c1', referenceToken('hotel'), ['use']).length, 2)
	assert.equal(survivingReferenceUses(uses, ['hotel'], 'c1', '', ['empty']).length, 1)
	assert.equal(survivingReferenceUses(uses, [], 'c1', '', ['empty']).length, 0)
})

test('reference targets include formatted table footer cells at their stable source positions', () => {
	const doc = createDocument()
	const area = doc.containers[0]
	area.title = 'Budget'
	setContainerText(area, 'tabellenkopf("Posten"; "Betrag")\ntabellenzeile("A"; "10 €")\ntabellensumme()')
	const evaluated = calculate(doc.containers, doc.settings)
	const targets = collectReferenceTargets(evaluated, doc.containers, value => value.n.toString())
	const amount = targets.find(target => target.id === area.lineIds[2] + '_c2')
	assert.equal(amount.containerId, area.id)
	assert.equal(amount.areaTitle, 'Budget')
	assert.equal(amount.line, 3)
	assert.equal(amount.label, 'Summe Betrag')
	assert.match(amount.value, /10/)
})

test('lazy source lookups include table columns and preserve picker order across areas', () => {
	const doc = createDocument()
	const a = doc.containers[0]
	setContainerText(a, 'tableheader("Title"; "Cost")\ntablerow("A"; "5")\ntablefooter()', ['head', 'row', 'footer'])
	const b = { ...createDocument().containers[0], alias: 'c2', title: 'Result' }
	setContainerText(b, '@{footer_c2} + 1', ['use'])
	doc.containers.push(b)
	const areas = calculate(doc.containers)
	const format = value => String(value.n)
	const expected = collectReferenceTargets(areas, doc.containers, format)
	const index = createReferenceIndex(areas, doc.containers, format)
	assert.deepEqual(index.get('footer_c2'), expected.find(target => target.id === 'footer_c2'))
	assert.equal(index.get('missing'), undefined)
	assert.deepEqual([...index.values()], expected)
	assert.deepEqual(referenceCompletion('@', 1, index, 'use'), referenceCompletion('@', 1, expected, 'use'))
})
