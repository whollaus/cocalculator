import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cloneDocument, createDocument, DOCUMENT_VERSION, hasContent, parseDocument, serializeDocument, setContainerText, snapshotDocument } from '../src/document.js'
import { decodeDraft, encodeDraft } from '../src/services/drafts.js'
import { DEFAULT_SHEET_ICON, isSheetIcon, SHEET_ICONS, sheetIcon } from '../src/services/sheet-icons.js'

test('a blank page is always present, and icon-only empty sheets remain ephemeral', () => {
	const doc = createDocument()
	assert.equal(doc.icon, DEFAULT_SHEET_ICON)
	assert.equal(hasContent(doc), false)
	doc.icon = 'travel'
	assert.equal(hasContent(doc), false)
	assert.equal(SHEET_ICONS.length, 18)
	assert.equal(new Set(SHEET_ICONS.map(choice => choice.id)).size, SHEET_ICONS.length)
	const php = readFileSync(new URL('../lib/Service/SheetAppearanceService.php', import.meta.url), 'utf8')
	const ids = php.match(/public const ICONS = \[([^\]]+)\]/)[1].match(/'[a-z]+'/g).map(id => id.slice(1, -1))
	assert.deepEqual(ids, SHEET_ICONS.map(choice => choice.id), 'Server and browser share the same stable palette')
	const componentSource = readFileSync(new URL('../src/SheetIcon.vue', import.meta.url), 'utf8')
	for (const choice of SHEET_ICONS) {
		assert.match(componentSource, new RegExp(`\\b${choice.id}:\\s*\\w+`), `SheetIcon.vue maps ${choice.id}`)
	}
})

test('icons survive Files saves, isolated drafts and duplicates without modifying source or identities', () => {
	const doc = createDocument()
	setContainerText(doc.containers[0], '0,1+0,2 #Todo\nsubtotal()', ['one', 'two'])
	doc.settings.formLocked = true
	for (const choice of SHEET_ICONS) {
		doc.icon = choice.id
		for (const saved of [parseDocument(serializeDocument(doc)), snapshotDocument(doc), decodeDraft(encodeDraft(doc, { fileId: '42', baseEtag: 'old' })).document]) {
			assert.equal(saved.icon, choice.id)
			assert.equal(saved.id, doc.id)
			assert.deepEqual(saved.containers, doc.containers)
			assert.equal(saved.settings.formLocked, true)
		}
		const copy = cloneDocument(doc)
		assert.equal(copy.icon, choice.id)
		assert.equal(copy.containers[0].text, doc.containers[0].text)
		assert.notEqual(copy.id, doc.id)
	}
})

test('version 8 sheets gain a default icon while retaining all original metadata and source', () => {
	const legacy = createDocument(); legacy.version = 8; delete legacy.icon
	setContainerText(legacy.containers[0], '10\n20', ['one', 'two'], { one: 'Detail' }, {}, { two: 'blue' })
	const source = JSON.stringify(legacy), migrated = parseDocument(source)
	assert.equal(migrated.version, DOCUMENT_VERSION)
	assert.equal(migrated.icon, 'page')
	assert.equal(migrated.engineVersion, legacy.engineVersion)
	assert.deepEqual(migrated.containers, legacy.containers)
	assert.deepEqual(migrated.layout, legacy.layout)
	assert.equal(JSON.stringify(legacy), source)
})

test('invalid icon metadata is rejected and display fallbacks cannot inject components or URLs', () => {
	for (const icon of [undefined, null, '', 'none', '__proto__', '../File.vue', 'https://example.test/icon.svg', '<svg onload=alert(1)>', 1, {}, []]) {
		const doc = createDocument(); doc.icon = icon
		assert.equal(isSheetIcon(icon), false)
		assert.equal(sheetIcon(icon), 'page')
		assert.throws(() => serializeDocument(doc), /Blatt-Icon/)
	}
})
