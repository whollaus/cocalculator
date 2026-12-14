import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cloneDocument, createDocument, DOCUMENT_VERSION, hasContent, parseDocument, serializeDocument, setContainerText, snapshotDocument } from '../src/document.js'
import { PALETTE_COLORS } from '../src/services/color-palette.js'
import { LINE_COLORS } from '../src/services/line-colors.js'
import { DARK_SURFACE_COLORS, SURFACE_COLORS, effectiveAreaColor, navigationToggleDarkSurface, surfaceColorClass } from '../src/services/surface-colors.js'
import { decodeDraft, encodeDraft } from '../src/services/drafts.js'
import { presetLayout, placeLayoutArea } from '../src/services/area-layout.js'
import { planRowMove } from '../src/services/row-moves.js'
import { calculate } from '../src/engine.js'

test('area colors override sheet colors, neutral overrides stay neutral, and reset resumes inheritance', () => {
	assert.equal(LINE_COLORS, PALETTE_COLORS)
	for (const { id: sheet } of SURFACE_COLORS) {
		assert.equal(effectiveAreaColor(sheet, null), sheet)
		assert.equal(effectiveAreaColor(sheet, undefined), sheet)
		assert.equal(effectiveAreaColor(sheet, 'none'), null)
		for (const { id: area } of SURFACE_COLORS) assert.equal(effectiveAreaColor(sheet, area), area)
	}
	assert.equal(effectiveAreaColor(null, 'blue'), 'blue')
	assert.equal(effectiveAreaColor(null, null), null)
	assert.equal(effectiveAreaColor('red', 'unsafe'), 'red')
	const php = readFileSync(new URL('../lib/Service/SheetAppearanceService.php', import.meta.url), 'utf8')
	const ids = php.match(/public const COLORS = \[([^\]]+)\]/)[1].match(/'[a-z]+'/g).map(value => value.slice(1, -1))
	assert.deepEqual(ids, SURFACE_COLORS.map(choice => choice.id))
})

test('dark surfaces survive Files, copies and recovery without extending the row palette', () => {
	for (const { id } of DARK_SURFACE_COLORS) {
		const doc = createDocument()
		doc.color = id
		doc.containers[0].color = id
		setContainerText(doc.containers[0], '12 * 3', ['one'], {}, {}, { one: 'orange' })
		for (const saved of [parseDocument(serializeDocument(doc)), cloneDocument(doc), decodeDraft(encodeDraft(doc)).document]) {
			assert.equal(saved.color, id)
			assert.equal(saved.containers[0].color, id)
			assert.equal(saved.containers[0].text, '12 * 3')
			assert.equal(Object.values(saved.containers[0].lineColors)[0], 'orange')
		}
		assert.match(surfaceColorClass(id), / surface-dark$/)
		assert.equal(LINE_COLORS.some(choice => choice.id === id), false)
	}
})

test('sheet and area colors survive saves, recovery and independent copies without changing arithmetic or row colors', () => {
	const doc = createDocument(); doc.icon = 'travel'; doc.color = 'blue'; doc.settings.formLocked = true
	setContainerText(doc.containers[0], '0,1+0,2\nsubtotal()', ['one', 'two'], { one: 'Detail' }, {}, { one: 'orange' })
	doc.containers.push({ ...structuredClone(doc.containers[0]), id: 'area-two', alias: 'c2', color: 'green', lineIds: ['three', 'four'], lineNotes: {}, lineColors: {} })
	doc.containers.push({ id: 'area-three', alias: 'c3', title: '', color: 'none', text: '', lineIds: ['blank'] })
	doc.layout = presetLayout(doc.containers.map(area => area.id))
	const source = doc.containers.map(area => area.text), totals = calculate(doc.containers).map(area => area.totalText)
	for (const saved of [parseDocument(serializeDocument(doc)), snapshotDocument(doc), decodeDraft(encodeDraft(doc, { fileId: '42', baseEtag: 'same' })).document, cloneDocument(doc)]) {
		assert.equal(saved.color, 'blue'); assert.equal(saved.icon, 'travel')
		assert.deepEqual(saved.containers.map(area => area.color), [null, 'green', 'none'])
		assert.deepEqual(saved.containers.map(area => area.text), source)
		assert.deepEqual(calculate(saved.containers).map(area => area.totalText), totals)
		assert.equal(saved.settings.formLocked, true)
		assert.equal(saved.containers[0].lineColors[saved.containers[0].lineIds[0]], 'orange')
	}
	doc.layout = placeLayoutArea(doc.layout, doc.containers.map(area => area.id), 'area-two', 'area-three', 'above')
	assert.equal(doc.containers[1].color, 'green')
	const moved = planRowMove(doc, { sourceId: doc.containers[0].id, targetId: 'area-two', rowIds: ['one'], beforeLine: 1 })
	assert.deepEqual(moved.containers.map(area => area.color), [null, 'green', 'none'])
	assert.equal(moved.containers[1].lineColors.one, 'orange')
	setContainerText(doc.containers[1], '')
	assert.equal(doc.containers[1].color, 'green')
})

test('version 9 migrates to neutral sheet colors and inherited area colors while preserving icons and source', () => {
	const legacy = createDocument(); legacy.version = 9; legacy.icon = 'home'; delete legacy.color
	delete legacy.containers[0].color
	setContainerText(legacy.containers[0], '10 #Todo\nsubtotal()', ['one', 'two'], { one: 'Source' }, {}, { two: 'blue' })
	const before = JSON.stringify(legacy), saved = parseDocument(before)
	assert.equal(saved.version, DOCUMENT_VERSION); assert.equal(saved.engineVersion, legacy.engineVersion)
	assert.equal(saved.icon, 'home'); assert.equal(saved.color, null); assert.equal(saved.containers[0].color, null)
	assert.deepEqual({ ...saved.containers[0], color: undefined }, { ...legacy.containers[0], color: undefined })
	assert.equal(JSON.stringify(legacy), before)
	const empty = createDocument(); empty.color = 'blue'; empty.containers[0].color = 'green'
	assert.equal(hasContent(empty), false)
})

test('unknown colors and CSS payloads are rejected; display classes cannot inject style or components', () => {
	for (const color of ['#fff', 'url(x)', 'blue; color:red', '<svg>', '__proto__', '', 1, {}, []]) {
		const doc = createDocument(); doc.color = color
		assert.throws(() => serializeDocument(doc), /Blattfarbe/)
		doc.color = null; doc.containers[0].color = color
		assert.throws(() => serializeDocument(doc), /Bereichsfarbe/)
		assert.equal(surfaceColorClass(color), '')
	}
	const doc = createDocument(); doc.color = 'none'
	assert.throws(() => serializeDocument(doc), /Blattfarbe/)
	assert.equal(surfaceColorClass('blue'), 'surface-colored surface-color-blue')
})

test('navigation toggle contrast follows the top-left surface unless blocked by a notice, panel, or lock', () => {
	for (const { id } of DARK_SURFACE_COLORS) {
		assert.equal(navigationToggleDarkSurface({ sheetColor: null, topLeftAreaColor: id }), true)
		assert.equal(navigationToggleDarkSurface({ sheetColor: 'blue', topLeftAreaColor: id }), true)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: null }), true)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: undefined }), true)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: 'none' }), false)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: 'blue' }), false)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: id, panel: 'settings' }), false)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: id, locked: true }), false)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: id, ready: false }), false)
		assert.equal(navigationToggleDarkSurface({ sheetColor: id, topLeftAreaColor: 'none', hasTopNotice: true }), true)
		assert.equal(navigationToggleDarkSurface({ sheetColor: null, topLeftAreaColor: id, hasTopNotice: true }), false)
	}
	assert.equal(navigationToggleDarkSurface({ sheetColor: null, topLeftAreaColor: null }), false)
	assert.equal(navigationToggleDarkSurface({ sheetColor: null, topLeftAreaColor: 'blue' }), false)
})

test('explicit light/dark themes cover shell, blur/contrast tokens, and all teleported overlays', () => {
	const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
	const shellCss = readFileSync(new URL('../src/styles/shell.css', import.meta.url), 'utf8')

	const requiredSelectors = [
		'#cocalculator-app',
		'.modal-mask',
		'.dialog__modal',
		'.v-popper__popper',
		'.action-item__popper',
		'.cocalculator-line-menu',
		'.cocalculator-mobile-sheet',
		'.cocalculator-command-menu',
		'.cocalculator-note-preview',
		'.toastify.dialogs',
		'.dp__outer_menu_wrap',
	]

	for (const [themeClass, bgBlur, contrast, warningHover, invertDark] of [
		['html.cocalculator-theme-light', '#fff', '#626262', '#ffe199', 'no'],
		['html.cocalculator-theme-dark', '#171717', '#b7b7b7', '#524016', 'invert\\(100%\\)'],
	]) {
		const block = tokensCss.match(new RegExp(`${themeClass}\\s+#content\\.app-cocalculator\\s+#cocalculator-app[\\s\\S]*?\\n\\}`))?.[0] || ''
		const selectorPart = block.split('{')[0] || ''
		for (const selector of requiredSelectors) {
			assert.ok(selectorPart.includes(selector), `${themeClass} must cover ${selector}`)
		}
		assert.match(block, /color:\s*var\(--color-main-text\);/)
		assert.match(block, new RegExp(`--color-main-background-blur:\\s*${bgBlur}\\b`))
		assert.match(block, /--filter-background-blur:\s*none\b/)
		assert.match(block, new RegExp(`--color-text-maxcontrast-default:\\s*${contrast}\\b`))
		assert.match(block, new RegExp(`--color-text-maxcontrast-background-blur:\\s*${contrast}\\b`))
		assert.match(block, new RegExp(`--color-warning-hover:\\s*${warningHover}\\b`))
		assert.match(block, new RegExp(`--background-invert-if-dark:\\s*${invertDark}`))

		const selectBlock = tokensCss.match(new RegExp(`${themeClass}\\s+#cocalculator-app\\s+\\.cocalculator-native-select[\\s\\S]*?\\n\\}`))?.[0] || ''
		assert.ok(selectBlock.includes(':is(.modal-mask, .dialog__modal) .cocalculator-native-select'), `${themeClass} NcSelect must cover modal selects`)
		assert.ok(selectBlock.includes('body.cocalculator-page > :is(.vs__dropdown-menu, .nc-select__dropdown)'), `${themeClass} NcSelect must cover teleported dropdown menus`)
	}

	assert.match(shellCss, /html:is\(\.cocalculator-theme-light,\s*\.cocalculator-theme-dark\)\s+#cocalculator-app\s+\.cocalculator-content[\s\S]*?\.app-navigation[\s\S]*?\.cocalculator-app-content[\s\S]*?background-color:\s*var\(--color-main-background\)\s*!important/)
})
