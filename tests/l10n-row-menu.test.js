import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'

// The command catalog initializes after the account's translations load in Nextcloud.
// Open a fresh module graph for each language, as a new browser session would.
const inspectMenu = `
import { readFileSync } from 'node:fs'
import { register, setLanguage } from '@nextcloud/l10n'
const language = process.argv[1]
setLanguage(language)
if (language === 'de') register('cocalculator', JSON.parse(readFileSync('l10n/de.json', 'utf8')).translations)
const catalog = await import('./src/services/editor-catalog.js')
const { commands } = await import('./src/services/editor-commands.js')
const { COMMAND_CATEGORIES } = await import('./src/services/command-palette.js')
const entries = [...catalog.BLOCK_ITEMS, ...catalog.FUNCTION_CATEGORIES.flatMap(category => category.items),
  ...catalog.TOTAL_ITEMS, ...catalog.DATA_ITEMS, ...catalog.PLACEHOLDER_ITEMS, ...catalog.INLINE_FORMAT_ITEMS]
const results = (query, id) => catalog.searchLineMenuCatalog(query, { canDelete: true }).find(item => item.id === id)?.label
process.stdout.write(JSON.stringify({ insertions: entries.map(({id,snippet,key,customAction,wrapOpen,wrapClose}) => ({id,snippet,key,customAction,wrapOpen,wrapClose})),
  palette: commands.map(({id,insert,placeholder,table,category}) => ({id,insert,placeholder,table,category})),
  section: commands.find(command => command.id === 'abschnitt').title, allCommands: COMMAND_CATEGORIES[0].title,
  heading: results('/h1','tr_heading1'), cut: results(language === 'de' ? 'Zeile ausschneiden' : 'Cut row','act_cut'),
  firstFunctionCategory: catalog.FUNCTION_CATEGORIES[0].title,
  date: catalog.PLACEHOLDER_ITEMS[0].label, code: results('/php','code_lang_php') }))
`

test('row menu searches in either language keep the same insertion syntax and action identifiers', () => {
	const results = ['en', 'de'].map(language => {
		const processResult = spawnSync(process.execPath, ['--input-type=module', '-e', inspectMenu, language], {
			cwd: new URL('../', import.meta.url), encoding: 'utf8',
		})
		assert.equal(processResult.status, 0, processResult.stderr)
		return JSON.parse(processResult.stdout)
	})
	const [en, de] = results
	assert.deepEqual(en.insertions, de.insertions)
	assert.deepEqual(en.palette, de.palette)
	assert.deepEqual([en.section, de.section], ['Separate sections', 'Abschnitt trennen'])
	assert.deepEqual([en.allCommands, de.allCommands], ['All commands', 'Alle Befehle'])
	assert.deepEqual([en.heading, de.heading], ['Heading 1 (H1)', 'Überschrift 1 (H1)'])
	assert.deepEqual([en.cut, de.cut], ['Cut row', 'Zeile ausschneiden'])
	assert.deepEqual([en.firstFunctionCategory, de.firstFunctionCategory], ['Math & rounding', 'Mathematik & Runden'])
	assert.deepEqual([en.date, de.date], ['Placeholder {{datum}}', 'Platzhalter {{datum}}'])
	assert.deepEqual([en.code, de.code], ['Code block: PHP', 'Code-Block: PHP'])
})
