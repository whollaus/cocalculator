import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { reactive } from 'vue'
import { presetLayout } from '../src/services/area-layout.js'
import { ENGINE_VERSION, cloneDocument, createDocument, hasContent, parseDocument, safeFilename, serializeDocument, setContainerText, sheetTitle, snapshotDocument, validateDocument } from '../src/document.js'

test('import rejects inherited object keys before they can crash metadata lookup', () => {
	for (const id of [...Object.getOwnPropertyNames(Object.prototype), 'prototype']) {
		const document = createDocument()
		document.containers[0].text = '1 + 2'
		document.containers[0].lineIds = [id]
		assert.throws(() => parseDocument(JSON.stringify(document)), /Zeilenkennungen/, id)
	}
})

test('reactive sheets produce independent save snapshots and copies, including legacy migration', () => {
	const current = reactive(createDocument())
	setContainerText(current.containers[0], 'summe = subtotal()')
	const snapshot = snapshotDocument(current)
	const copy = cloneDocument(current)
	setContainerText(current.containers[0], 'Spätere Bearbeitung')
	assert.equal(snapshot.containers[0].text, 'summe = subtotal()')
	assert.equal(copy.containers[0].text, 'summe = subtotal()')
	assert.equal(snapshot.id, current.id)
	assert.notEqual(copy.id, current.id)
	current.engineVersion = 1
	current.settings.numberFormat = 'en-US'
	const migrated = snapshotDocument(current)
	assert.equal(migrated.engineVersion, ENGINE_VERSION)
	assert.equal(migrated.settings.numberFormat, 'de-AT')
	assert.equal(current.engineVersion, 1)
})

test('a saved row note or color on an otherwise empty sheet counts as content', () => {
	for (const [field, value] of [['lineNotes', 'Für später'], ['lineColors', 'blue']]) {
		const sheet = createDocument()
		const area = sheet.containers[0]
		area[field] = { [area.lineIds[0]]: value }
		assert.ok(hasContent(sheet))
		assert.deepEqual(parseDocument(serializeDocument(sheet)).containers[0][field], area[field])
	}
})

test('empty sheets stay ephemeral and populated sheets round-trip without derived results', () => {
	const document = createDocument()
	assert.equal(hasContent(document), false)
	setContainerText(document.containers[0], 'preis = 90 EUR\nHotel: 3 * preis')
	assert.equal(hasContent(document), true)
	const encoded = serializeDocument(document)
	assert.deepEqual(parseDocument(encoded), document)
	assert.equal(encoded.includes('result'), false)
})

test('sheet locks are explicit, retained by saves, recovery snapshots and copies, and compatible with existing sheets', () => {
	const document = createDocument()
	assert.equal(document.settings.formLocked, false)
	setContainerText(document.containers[0], '50*70')
	document.settings.formLocked = true
	for (const saved of [parseDocument(serializeDocument(document)), snapshotDocument(reactive(document)), cloneDocument(document)]) {
		assert.equal(saved.settings.formLocked, true)
		assert.equal(saved.containers[0].text, '50*70')
	}
	document.settings.formLocked = false
	assert.equal(parseDocument(serializeDocument(document)).settings.formLocked, false)
	delete document.settings.formLocked
	assert.equal(parseDocument(serializeDocument(document)).settings.formLocked === true, false)
})

test('invalid sheet-lock values are rejected instead of interpreted as a locked sheet', () => {
	for (const value of ['true', 'false', 0, 1, null, {}, []]) {
		const document = createDocument()
		document.settings.formLocked = value
		assert.throws(() => serializeDocument(document), /Blattsperre/)
	}
})

test('area-total visibility survives shared saves, recovery and copies without becoming calculation source', () => {
	const document = createDocument()
	assert.equal(document.containers[0].showTotal, false)
	document.containers[0].showTotal = true
	assert.equal(hasContent(document), false)
	setContainerText(document.containers[0], '10\n20\nsubtotal()\ntotal()')
	const second = createDocument().containers[0]
	second.alias = 'c2'
	document.containers.push(second)
	document.layout = presetLayout(document.containers.map(area => area.id))
	for (const saved of [parseDocument(serializeDocument(document)), snapshotDocument(reactive(document)), cloneDocument(document)]) {
		assert.deepEqual(saved.containers.map(area => area.showTotal), [true, false])
		assert.equal(saved.containers[0].text, document.containers[0].text)
		assert.equal(saved.containers[0].total, undefined)
	}
	delete document.containers[0].showTotal
	assert.equal(parseDocument(serializeDocument(document)).containers[0].showTotal === true, false)
})

test('invalid area-total visibility values cannot silently enable a summary', () => {
	for (const value of ['true', 'false', 0, 1, null, {}, []]) {
		const document = createDocument()
		document.containers[0].showTotal = value
		assert.throws(() => serializeDocument(document), /Gesamtsumme/)
	}
})

test('area collapsed state survives shared saves, recovery and copies', () => {
	const document = createDocument()
	assert.equal(document.containers[0].collapsed, false)
	document.containers[0].collapsed = true
	const second = createDocument().containers[0]
	second.alias = 'c2'
	second.collapsed = false
	document.containers.push(second)
	document.layout = presetLayout(document.containers.map(area => area.id))
	for (const saved of [parseDocument(serializeDocument(document)), snapshotDocument(reactive(document)), cloneDocument(document)]) {
		assert.deepEqual(saved.containers.map(area => area.collapsed), [true, false])
	}
	delete document.containers[0].collapsed
	assert.equal(parseDocument(serializeDocument(document)).containers[0].collapsed === true, false)
})

test('invalid area collapsed values are rejected', () => {
	for (const value of ['true', 'false', 0, 1, null, {}, []]) {
		const document = createDocument()
		document.containers[0].collapsed = value
		assert.throws(() => serializeDocument(document), /Einklappen/)
	}
})

test('area notes are independent content retained by saves, recovery, copies and source clearing', () => {
	const document = createDocument()
	assert.equal(document.containers[0].note, '')
	assert.equal(hasContent(document), false)
	document.containers[0].note = '# Bereich\n- [ ] Eintrag\n**Beschreibung**'
	assert.equal(hasContent(document), true)
	setContainerText(document.containers[0], '5+5')
	const second = createDocument().containers[0]
	second.alias = 'c2'; second.note = 'Zweiter Bereich'
	document.containers.push(second)
	document.layout = presetLayout(document.containers.map(area => area.id))
	setContainerText(document.containers[0], '')
	for (const saved of [parseDocument(serializeDocument(document)), snapshotDocument(reactive(document)), cloneDocument(document)]) {
		assert.deepEqual(saved.containers.map(area => area.note), ['# Bereich\n- [ ] Eintrag\n**Beschreibung**', 'Zweiter Bereich'])
		assert.equal(saved.containers[0].text, '')
	}
	delete document.containers[0].note
	assert.doesNotThrow(() => serializeDocument(document))
})

test('invalid or oversized area notes are rejected before persistence', () => {
	for (const note of [null, false, 3, {}, [], 'a'.repeat(10_001)]) {
		const document = createDocument()
		document.containers[0].note = note
		assert.throws(() => serializeDocument(document), /Bereichsnotiz/)
	}
})

test('human-readable titles and safe filenames are inferred from source', () => {
	const document = createDocument()
	setContainerText(document.containers[0], 'preis = 90 EUR\nsubtotal()\nBereichssumme: total()\n--- Unterwegs\n# Reise nach Wien\nHotel: 3 * preis')
	assert.equal(sheetTitle(document), 'Reise nach Wien')
	document.title = '  Kunde / September  '
	assert.equal(sheetTitle(document), 'Kunde / September')
	assert.equal(safeFilename(sheetTitle(document)), 'Kunde - September.cocalc')
})

test('duplicates receive new identities while retaining calculation source', () => {
	const original = createDocument()
	original.title = 'Reise'
	setContainerText(original.containers[0], '3 * 90 EUR')
	const copy = cloneDocument(original)
	assert.notEqual(copy.id, original.id)
	assert.notEqual(copy.containers[0].id, original.containers[0].id)
	assert.equal(copy.containers[0].text, original.containers[0].text)
	assert.equal(copy.title, 'Reise – Kopie')
})

test('unknown versions, duplicate aliases and oversized source are rejected', () => {
	const unknown = { ...createDocument(), version: 99 }
	assert.throws(() => validateDocument(unknown), /unbekannt|beschädigt/)
	const duplicate = createDocument()
	duplicate.containers.push({ ...duplicate.containers[0], id: 'other' })
	assert.throws(() => validateDocument(duplicate), /Rechenbereich/)
	const oversized = createDocument()
	setContainerText(oversized.containers[0], '1'.repeat(100_001))
	assert.throws(() => validateDocument(oversized), /Größe/)
})
