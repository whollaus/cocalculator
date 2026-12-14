import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { register, unregister } from '@nextcloud/l10n'
import { defaultTemplates, planTemplateSave, serializeTemplates } from '../src/services/calculation-templates.js'
import { templateForDisplay, templateDraftForStorage } from '../src/services/template-labels.js'

const supplied = defaultTemplates()
const english = ['Direct proportion', 'Inverse proportion', 'Percentage of a value', 'Discount', 'VAT: net to gross', 'VAT: gross to net']

test('all six supplied examples have English and German display labels and preserve exact source bytes', () => {
	const stored = serializeTemplates(supplied)
	const display = supplied.map(templateForDisplay)
	assert.deepEqual(display.map(template => template.title), english)
	assert.deepEqual(display.map(template => template.source), supplied.map(template => template.source))
	assert.ok(display.every((template, index) => template.description !== supplied[index].description))
	try {
		register('cocalculator', JSON.parse(readFileSync(new URL('../l10n/de.json', import.meta.url))).translations)
		assert.deepEqual(supplied.map(templateForDisplay), supplied)
	} finally { unregister('cocalculator') }
	assert.equal(serializeTemplates(supplied), stored)
})

test('a customized supplied example and a user-made copy retain every displayed field', () => {
	const original = supplied[0]
	for (const patch of [{ id: 'my-copy' }, { title: 'Kosten' }, { description: 'Custom text' }, { source: original.source + '\n7' }]) {
		const custom = { ...original, ...patch }
		assert.equal(templateForDisplay(custom), custom)
	}
})

test('edits in an English template dialog save only the fields the user actually changed', () => {
	const original = supplied[0]
	const visible = templateForDisplay(original)
	for (const patch of [{}, { source: original.source + '\n7' }, { title: 'Mein Preis' }, { description: 'Cost per item' }]) {
		const storedDraft = templateDraftForStorage(original, { ...visible, ...patch })
		const save = planTemplateSave(supplied, storedDraft)
		assert.equal(save.ok, true)
		assert.deepEqual(save.nextTemplates.find(template => template.id === original.id), { ...original, ...patch })
	}
})
