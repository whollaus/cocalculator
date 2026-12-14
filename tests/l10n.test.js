import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { parse as parseComponent } from 'vue/compiler-sfc'

const root = new URL('../', import.meta.url)
const catalog = JSON.parse(readFileSync(new URL('l10n/de.json', root), 'utf8'))
// These are a mathematical symbol, file formats, key combinations, literal example formulas and a provider name.
const languageNeutralText = new Set([
	'Ø', 'PNG', 'SVG', 'CSV', '⌘X', '⌘C', '⌘V', '⌘⇧M', 'Frankfurter',
	'preis = 100 EUR', 'rate = 95 EUR', 'form()', 'form("Menge")', 'form("", 3)',
])
const visibleAttributes = new Set(['alt', 'aria-label', 'aria-description', 'title', 'placeholder', 'label', 'input-label', 'helper-text'])

function checkTemplateText(node, filename) {
	if (node.type === 2) {
		const text = node.content.trim()
		assert.ok(!/\p{L}/u.test(text) || languageNeutralText.has(text), filename + ': untranslated template text ' + text)
	}
	for (const prop of node.props || []) {
		if (prop.type !== 6 || !visibleAttributes.has(prop.name) || !prop.value) continue
		const text = prop.value.content.trim()
		if (node.tag === 'NcSelect' && prop.name === 'label' && text === 'label') continue // option property name
		if (prop.name === 'placeholder' && text === 'https://…') continue
		assert.ok(!/\p{L}/u.test(text), filename + ': untranslated ' + prop.name + ' ' + text)
	}
	for (const child of node.children || []) checkTemplateText(child, filename)
}

function checkSources(directory) {
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name)
		if (entry.isDirectory()) { checkSources(path); continue }
		if (!/\.(?:vue|js|php)$/.test(entry.name)) continue
		const source = readFileSync(path, 'utf8')
		if (entry.name.endsWith('.vue')) {
			const template = parseComponent(source, { filename: path }).descriptor.template
			if (template) checkTemplateText(template.ast, entry.name)
		}
		for (const [, singular] of source.matchAll(/\bt\('cocalculator', '([^'\\]+)'/g)) {
			assert.ok(typeof catalog.translations[singular] === 'string' && catalog.translations[singular].trim(), singular + ' in ' + entry.name)
		}
		for (const [, singular] of source.matchAll(/\$this->l10n->t\('([^'\\]+)'/g)) {
			assert.ok(catalog.translations[singular]?.trim(), singular + ' in ' + entry.name)
		}
		for (const [, singular, plural] of source.matchAll(/\bn\('cocalculator', '([^'\\]+)', '([^'\\]+)'/g)) {
			const forms = catalog.translations['_' + singular + '_::_' + plural + '_']
			assert.ok(forms?.length === 2 && forms.every(form => form.trim()), singular + ' in ' + entry.name)
		}
	}
}

test('German runtime translations match the catalog and cover extracted UI text', () => {
	let registration
	runInNewContext(readFileSync(new URL('l10n/de.js', root), 'utf8'), { OC: { L10N: { register: (...args) => { registration = args } } } })
	assert.deepEqual(JSON.parse(JSON.stringify(registration)), ['cocalculator', catalog.translations, catalog.pluralForm])
	checkSources(new URL('src/', root).pathname)
	checkSources(new URL('lib/', root).pathname)
})

test('German translations retain source placeholders and plural counts', () => {
	const placeholders = text => [...new Set(text.match(/\{[a-zA-Z]\w*\}|%n/g) || [])].sort()
	for (const [source, translation] of Object.entries(catalog.translations)) {
		if (typeof translation === 'string') {
			assert.deepEqual(placeholders(translation), placeholders(source), source)
			continue
		}
		const forms = /^_(.*?)_::_(.*?)_$/.exec(source)
		assert.ok(forms, 'Invalid plural key: ' + source)
		assert.equal(translation.length, 2, source)
		for (const [index, form] of translation.entries()) {
			assert.deepEqual(placeholders(form), placeholders(forms[index + 1]), source)
		}
	}
})

test('folded row counts use the singular and plural forms in both Nextcloud languages', async () => {
	const { getLanguage, register, setLanguage, translatePlural, unregister } = await import('@nextcloud/l10n')
	const original = getLanguage()
	const read = count => translatePlural('cocalculator', 'One row hidden. Click to expand.', '%n rows hidden. Click to expand.', count)
	try {
		setLanguage('en')
		assert.deepEqual([0, 1, 2].map(read), ['0 rows hidden. Click to expand.', 'One row hidden. Click to expand.', '2 rows hidden. Click to expand.'])
		setLanguage('de')
		register('cocalculator', catalog.translations)
		assert.deepEqual([0, 1, 2].map(read), ['0 Zeilen ausgeblendet · Klicken zum Ausklappen', '1 Zeile ausgeblendet · Klicken zum Ausklappen', '2 Zeilen ausgeblendet · Klicken zum Ausklappen'])
	} finally {
		unregister('cocalculator')
		setLanguage(original)
	}
})
