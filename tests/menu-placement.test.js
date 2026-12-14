import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
	MOBILE_SHEET_BREAKPOINT,
	isMobileMenuViewport,
	menuPlacement,
	menuPlacementStyle,
	mobileSheetPlacement,
	shouldAvoidMobileAutoFocus,
} from '../src/services/menu-placement.js'

test('command and context menus stay inside desktop, phone and short viewports', () => {
	for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 320, height: 240 }]) {
		for (const y of [0, viewport.height * 0.45, viewport.height / 2, viewport.height - 1]) {
			for (const x of [0, viewport.width / 2, viewport.width - 1]) {
				for (const width of [300, 320]) {
					const p = menuPlacement({ left: x, top: y, bottom: y + 20 }, viewport, width)
					const top = p.top ?? viewport.height - p.bottom - p.maxHeight
					assert.ok(p.left >= 8 && p.left + p.width <= viewport.width - 8)
					assert.ok(top >= 8 && top + p.maxHeight <= viewport.height - 8)
					assert.ok(p.maxHeight > 0)
				}
			}
		}
	}
})

test('a middle-screen context menu uses available space rather than overflowing above', () => {
	const p = menuPlacement({ left: 736, top: 400, bottom: 400 }, { width: 1280, height: 720 }, 300, 4)
	assert.equal(p.bottom, 324)
	assert.equal(p.maxHeight, 388)
	assert.equal(720 - p.bottom - p.maxHeight, 8)
})

test('placement styles clear the opposite anchor when the menu changes direction', () => {
	const viewport = { width: 390, height: 844 }
	const below = menuPlacementStyle(menuPlacement({ left: 30, top: 50, bottom: 70 }, viewport))
	const above = menuPlacementStyle(menuPlacement({ left: 30, top: 800, bottom: 820 }, viewport))
	assert.equal(below.bottom, undefined)
	assert.equal(above.top, undefined)
	assert.match(above.maxHeight, /px$/)
	assert.equal(below.width, '320px')
})

test('fixed menus account for keyboard occlusion and visual viewport panning', () => {
	const viewport = { width: 320, height: 280, left: 20, top: 100, layoutHeight: 700 }
	for (const top of [120, 330]) {
		const p = menuPlacement({ left: 10, top, bottom: top + 20 }, viewport)
		const y = p.top ?? viewport.layoutHeight - p.bottom - p.maxHeight
		assert.equal(p.left, 28)
		assert.ok(y >= 108)
		assert.ok(y + p.maxHeight <= 372)
	}
})

test('mobile sheet detection, full-viewport geometry, and auto-focus suppression handle mobile and desktop viewports', () => {
	assert.equal(MOBILE_SHEET_BREAKPOINT, 768)
	assert.equal(isMobileMenuViewport(null), false)
	assert.equal(isMobileMenuViewport({ innerWidth: 390 }), true)
	assert.equal(isMobileMenuViewport({ innerWidth: 768 }), true)
	assert.equal(isMobileMenuViewport({ innerWidth: 769 }), false)
	assert.equal(isMobileMenuViewport({ innerWidth: 900, visualViewport: { width: 412 } }), true)

	assert.equal(shouldAvoidMobileAutoFocus(null), false)
	assert.equal(shouldAvoidMobileAutoFocus({ innerWidth: 390, matchMedia: () => ({ matches: false }) }), true)
	assert.equal(shouldAvoidMobileAutoFocus({ innerWidth: 1280, matchMedia: q => ({ matches: q === '(pointer: coarse)' }) }), true)
	assert.equal(shouldAvoidMobileAutoFocus({ innerWidth: 1280, matchMedia: () => ({ matches: false }) }), false)

	const full = mobileSheetPlacement({ left: 0, top: 0, width: 390, height: 844 })
	assert.deepEqual(full, { left: 0, top: 0, width: 390, height: 844, maxHeight: 844 })
	assert.deepEqual(menuPlacementStyle(full), {
		left: '0px', width: '390px', top: '0px', bottom: undefined, height: '844px', maxHeight: '844px',
	})

	const keyboardOpen = mobileSheetPlacement({ left: 10, top: 48, width: 390, height: 360 })
	assert.deepEqual(keyboardOpen, { left: 10, top: 48, width: 390, height: 360, maxHeight: 360 })
	assert.equal(menuPlacementStyle(menuPlacement({ left: 30, top: 50, bottom: 70 }, { width: 1280, height: 720 })).height, undefined)
})

test('mobile fullscreen sheet styles unify dialogs, popovers, and single-row quick-action icons', () => {
	const editorCss = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8')
	const overlaysCss = readFileSync(new URL('../src/styles/overlays.css', import.meta.url), 'utf8')
	const chartsCss = readFileSync(new URL('../src/styles/charts.css', import.meta.url), 'utf8')

	assert.match(editorCss, /\.cocalculator-line-menu:not\(\.cocalculator-mobile-sheet\)\s+\.line-menu-quick-actions\s*\{/)
	assert.match(editorCss, /@media\s*\(max-width:\s*347px\)\s*\{\s*\.cocalculator-line-menu\s+\.line-menu-quick-actions/)
	assert.match(editorCss, /body\s+\.cocalculator-mobile-sheet\s*\{/)
	assert.match(editorCss, /:is\(\.cocalculator-table-menu,\s*\.chart-info-content,\s*\.chart-export-content,\s*\.surface-color-choices\):not\(\.cocalculator-mobile-sheet\)\s*>\s*\.line-menu-scroll-content\s*\{\s*display:\s*contents;/)

	const mobileOverlayBlock = overlaysCss.match(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*$/)?.[0] || ''
	assert.match(mobileOverlayBlock, /\.modal-wrapper--small\s+\.modal-container/)
	assert.match(mobileOverlayBlock, /--cocalculator-visual-viewport-top/)
	assert.match(mobileOverlayBlock, /--cocalculator-visual-viewport-height/)
	assert.match(mobileOverlayBlock, /\.modal-container__close[\s\S]*min-width:\s*var\(--default-clickable-area,\s*44px\)/)
	assert.match(mobileOverlayBlock, /\.dialog__name[\s\S]*min-height:\s*52px[\s\S]*font-size:\s*16px\s*!important/)
	assert.match(mobileOverlayBlock, /\.dialog__content[\s\S]*overflow-y:\s*auto/)
	assert.match(mobileOverlayBlock, /\.dialog__actions:not\(:empty\)/)

	assert.match(chartsCss, /@media\s*\(min-width:\s*769px\)\s*\{\s*\.cocalculator-chart-dialog\b/)
})

test('mobile editor separates compact wrapped line-height from 44px touch row height', () => {
	const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
	const editorCss = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8')
	const mobileCss = readFileSync(new URL('../src/styles/mobile.css', import.meta.url), 'utf8')
	const calcEditorVue = readFileSync(new URL('../src/CalcEditor.vue', import.meta.url), 'utf8')

	assert.match(tokensCss, /--cocalculator-editor-line-height:\s*30px;/)
	assert.match(tokensCss, /--cocalculator-editor-text-line-height:\s*var\(--cocalculator-editor-line-height\);/)

	assert.match(
		editorCss,
		/#cocalculator-app\s+:where\(\.calc-editor\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\)\s*>\s*\.cm-line\s*\{[\s\S]*?padding-block:\s*calc\(\(var\(--cocalculator-editor-line-height\)\s*-\s*var\(--cocalculator-editor-text-line-height\)\)\s*\/\s*2\);[\s\S]*?line-height:\s*max\(var\(--cocalculator-editor-text-line-height\),\s*1\.35em\);/,
	)
	assert.match(editorCss, /#cocalculator-app\s+\.line-inline-annotated\s*\{\s*padding-block:\s*0;\s*line-height:\s*52px;/)
	assert.match(editorCss, /#cocalculator-app\s+\.section-divider\s*\{[\s\S]*?min-height:\s*var\(--cocalculator-editor-text-line-height\);/)
	assert.match(
		editorCss,
		/@media\s*\(pointer:\s*coarse\)\s*\{\s*#cocalculator-app\s*\{[\s\S]*?--cocalculator-editor-line-height:\s*44px;[\s\S]*?--cocalculator-editor-text-line-height:\s*24px;/,
	)
	assert.match(
		mobileCss,
		/@media\s*\(max-width:\s*768px\)\s*\{\s*#cocalculator-app\s*\{[\s\S]*?--cocalculator-editor-text-line-height:\s*24px;/,
	)
	assert.match(calcEditorVue, /const paddingTop = parseFloat\(style\.paddingTop\) \|\| 0/)
	assert.match(calcEditorVue, /lineRect\.top \+ paddingTop \+ breakIndex \* lineHeight \+ textPaddingTop/)
	assert.match(calcEditorVue, /lineRect\.top \+ paddingTop \+ sublineIndex \* lineHeight \+ textPaddingTop/)
})

test('mobile tables use full width, compact column & result sizing, and open via line numbers', () => {
	const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
	const mobileCss = readFileSync(new URL('../src/styles/mobile.css', import.meta.url), 'utf8')
	const tableRowVue = readFileSync(new URL('../src/TableRow.vue', import.meta.url), 'utf8')
	const lineMenuVue = readFileSync(new URL('../src/LineNumberMenu.vue', import.meta.url), 'utf8')
	const calcEditorVue = readFileSync(new URL('../src/CalcEditor.vue', import.meta.url), 'utf8')
	const catalogJs = readFileSync(new URL('../src/services/editor-catalog.js', import.meta.url), 'utf8')
	const deJson = JSON.parse(readFileSync(new URL('../l10n/de.json', import.meta.url), 'utf8')).translations
	const deJs = readFileSync(new URL('../l10n/de.js', import.meta.url), 'utf8')

	assert.match(tokensCss, /--cocalculator-table-cell-min-width:\s*100px;/)
	assert.match(
		mobileCss,
		/@media\s*\(max-width:\s*768px\)\s*\{\s*#cocalculator-app\s*\{[\s\S]*?--cocalculator-result-width:\s*104px;[\s\S]*?--cocalculator-table-cell-min-width:\s*76px;/,
	)
	assert.match(
		mobileCss,
		/@media\s*\(max-width:\s*414px\)\s*\{\s*#cocalculator-app\s*\{\s*--cocalculator-result-width:\s*92px;\s*\}/,
	)
	assert.match(mobileCss, /--table-end:\s*max\(100%,\s*var\(--table-min-width\)\);/)
	assert.match(mobileCss, /#cocalculator-app\s+\.calc-editor\.with-line-numbers\s+\.table-line\s*>\s*\.table-row-menu\s*\{\s*display:\s*none;\s*\}/)
	assert.match(mobileCss, /#cocalculator-app\s+\.calc-editor:not\(\.with-line-numbers\)\s+\.table-line\s*>\s*\.table-row-menu\s*\{/)

	assert.match(tableRowVue, /'--table-min-width':\s*`calc\(\$\{props\.columns \|\| 1\} \* var\(--cocalculator-table-cell-min-width,\s*\$\{TABLE_CELL_MIN_WIDTH\}px\)\)`/)
	assert.match(tableRowVue, /<template v-if="!mobileMenu">[\s\S]*?Change row width/)
	assert.match(tableRowVue, /@cocalculator-open-table-menu="openMenu"/)
	assert.match(tableRowVue, /@click="openRowActions"/)

	assert.match(lineMenuVue, /@click="handleTriggerClick"\s+@cocalculator-open-row-menu="shown = true"/)
	assert.match(calcEditorVue, /function openTableRowMenu\(id, returnFocus = null\)/)
	assert.match(calcEditorVue, /function openLineNumberMenuForId\(id\)/)
	assert.match(calcEditorVue, /onEditTable:\s*triggerEl\s*=>\s*openTableRowMenu\(this\.id,\s*triggerEl\)/)
	assert.match(calcEditorVue, /onRowActions:\s*\(\)\s*=>\s*openLineNumberMenuForId\(this\.spec\.id\)/)
	assert.match(catalogJs, /id:\s*'act_edit_table',\s*kind:\s*'action',\s*action:\s*'edit-table'/)

	for (const key of ['Edit table row', 'Open table row actions', 'More row actions']) {
		assert.ok(typeof deJson[key] === 'string' && deJson[key].length > 0, `Missing de.json translation for ${key}`)
		assert.match(deJs, new RegExp(`"${key}"\\s*:\\s*"[^"]+"`))
	}
})

test('mobile tracker evaluation modal removes wasted padding and settings closes mobile sidebar', () => {
	const dataTablesCss = readFileSync(new URL('../src/styles/data-tables.css', import.meta.url), 'utf8')
	const trackersCss = readFileSync(new URL('../src/styles/trackers.css', import.meta.url), 'utf8')
	const appVue = readFileSync(new URL('../src/App.vue', import.meta.url), 'utf8')

	assert.match(dataTablesCss, /@media\s*\(max-width:\s*768px\)\s*\{\s*\.cocalculator-data-table\s+:is\(th,\s*td\)\s*\{\s*padding:\s*6px\s+6px;/)
	assert.match(dataTablesCss, /\.cocalculator-data-table\s+:is\(th,\s*td\):first-child\s*\{\s*padding-inline-start:\s*0;/)

	for (const cls of ['.cocalculator-habit-month-modal', '.cocalculator-habit-value-modal', '.cocalculator-habit-info-modal']) {
		assert.match(trackersCss, new RegExp(`@media\\s*\\(min-width:\\s*769px\\)\\s*\\{\\s*\\${cls}\\s+\\.modal-container\\b`))
	}
	const mobileTrackers = trackersCss.slice(trackersCss.lastIndexOf('@media (max-width: 768px)'))
	assert.match(mobileTrackers, /\.habit-info-dialog-content\s*\{[\s\S]*?padding:\s*0;/)
	assert.match(mobileTrackers, /\.habit-info-table-wrap\s*\{\s*max-height:\s*none;\s*\}/)
	assert.match(mobileTrackers, /\.habit-info-table\s+thead\s+th\s*\{\s*overflow-wrap:\s*normal;\s*word-break:\s*normal;\s*\}/)

	const showPanelMatch = appVue.match(/async function showPanel\(name\)\s*\{[\s\S]*?\n\}/)?.[0] || ''
	assert.match(showPanelMatch, /const closeNavigation = isMobileNavigation\.value/)
	assert.match(showPanelMatch, /if \(closeNavigation\) emit\('toggle-navigation', \{ open: false \}\)/)

	const newSheetMatch = appVue.match(/async function newSheet\([^)]*\)\s*\{[\s\S]*?\n\}/)?.[0] || ''
	assert.match(
		newSheetMatch,
		/const closingMobileNavigation = isMobileNavigation\.value[\s\S]*?suppressTitleFocusOut = true[\s\S]*?emit\('toggle-navigation', \{ open: false \}\)[\s\S]*?await beginRename\(\)[\s\S]*?setTimeout\([\s\S]*?suppressTitleFocusOut = false[\s\S]*?if \(editingTitle\.value\) focusRenameInput\(titleInput\.value\)/,
	)
	const focusOutMatch = appVue.match(/function cancelTitleEditOnFocusOut\([^)]*\)\s*\{[\s\S]*?\n\}/)?.[0] || ''
	assert.match(focusOutMatch, /if \(suppressTitleFocusOut\) return/)
})

test('mobile editor narrows line numbers, lets TOC scroll horizontally, and frees prose end padding', () => {
	const mobileCss = readFileSync(new URL('../src/styles/mobile.css', import.meta.url), 'utf8')
	const contentsCss = readFileSync(new URL('../src/styles/contents.css', import.meta.url), 'utf8')

	assert.match(mobileCss, /--cocalculator-min-number-width:\s*36px;/)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+:where\(\.calc-editor\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\)\s*>\s*\.cm-line\s*\{\s*padding-inline:\s*calc\(var\(--default-grid-baseline,\s*4px\)\s*\*\s*2\.5\)\s*!important;\s*\}/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+:where\(\.calc-editor\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\)\s*>\s*\.cm-line:has\(\.row-note-widget\)\s*\{\s*padding-inline-end:\s*calc\(var\(--default-grid-baseline,\s*4px\)\s*\*\s*9\)\s*!important;\s*\}/,
	)

	const mobileToc = contentsCss.slice(contentsCss.lastIndexOf('@media (max-width: 768px)'))
	assert.match(mobileToc, /#cocalculator-app\s+\.toc-content\s*\{[\s\S]*?overflow-x:\s*auto;[\s\S]*?overscroll-behavior-x:\s*contain;[\s\S]*?scrollbar-color:\s*transparent\s+transparent;/)
	assert.match(mobileToc, /#cocalculator-app\s+\.cocalculator-toc-card:is\(:hover,\s*:focus-within\)\s+\.toc-content::-webkit-scrollbar-thumb\s*\{/)
	assert.match(mobileToc, /#cocalculator-app\s+\.toc-list\s*\{\s*width:\s*max-content;\s*min-width:\s*100%;\s*\}/)
	assert.match(mobileToc, /#cocalculator-app\s+\.toc-item-title\s*\{\s*overflow:\s*visible;\s*text-overflow:\s*clip;\s*white-space:\s*nowrap;\s*\}/)
})

test('long results stay bounded inside the result column with ellipsis', () => {
	const editorCss = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8')

	assert.match(
		editorCss,
		/#cocalculator-app\s+\.line-result-wrap\s*\{[\s\S]*?min-height:\s*var\(--cocalculator-editor-line-height\);[\s\S]*?overflow:\s*hidden;/,
	)
	assert.match(
		editorCss,
		/#cocalculator-app\s+\.line-result-wrap\s+\.line-result\s*\{[\s\S]*?display:\s*block;[\s\S]*?max-width:\s*100%;[\s\S]*?flex:\s*0\s+1\s+auto;[\s\S]*?overflow:\s*hidden;[\s\S]*?text-overflow:\s*ellipsis;/,
	)
	assert.match(
		editorCss,
		/@media\s*\(pointer:\s*coarse\)\s*\{[\s\S]*?#cocalculator-app\s+\.line-result-wrap:is\(:hover,\s*:focus-within,\s*:has\(:focus-visible\)\)\s*\{\s*width:\s*100%;\s*max-width:\s*100%;\s*\}/,
	)
})

test('mobile results wrap cleanly and open a theme-aware full-value sheet on tap', () => {
	const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
	const mobileCss = readFileSync(new URL('../src/styles/mobile.css', import.meta.url), 'utf8')
	const calcEditorVue = readFileSync(new URL('../src/CalcEditor.vue', import.meta.url), 'utf8')
	const deJson = JSON.parse(readFileSync(new URL('../l10n/de.json', import.meta.url), 'utf8')).translations
	const deJs = readFileSync(new URL('../l10n/de.js', import.meta.url), 'utf8')

	assert.match(tokensCss, /html\.cocalculator-theme-light\s+body\.cocalculator-page\s*>\s*:is\([^)]*\.cocalculator-result-sheet-backdrop/)
	assert.match(tokensCss, /html\.cocalculator-theme-dark\s+body\.cocalculator-page\s*>\s*:is\([^)]*\.cocalculator-result-sheet-backdrop/)

	assert.match(mobileCss, /@media\s*\(max-width:\s*414px\)[\s\S]*?#cocalculator-app\s+\.line-result-wrap\s+\.line-result\s*\{\s*font-size:\s*13px;\s*\}/)
	assert.match(mobileCss, /#cocalculator-app\s+\.line-result-wrap\s+\.line-result\s*\{[\s\S]*?white-space:\s*normal;[\s\S]*?overflow-wrap:\s*break-word;[\s\S]*?hyphens:\s*auto;/)
	assert.match(mobileCss, /#cocalculator-app\s+\.line-result-wrap:focus-within\s+\.line-result\s*\{\s*visibility:\s*visible;\s*\}/)
	assert.match(mobileCss, /\.cocalculator-result-sheet-backdrop\s*\{/)
	assert.match(mobileCss, /\.cocalculator-result-sheet\s*\{/)

	assert.match(calcEditorVue, /function openMobileResultSheet\(payload\)/)
	assert.match(calcEditorVue, /async function copyFromMobileResultSheet\(insert = false\)/)
	assert.match(calcEditorVue, /function insertReferenceFromMobileResultSheet\(\)/)
	assert.match(calcEditorVue, /class="cocalculator-result-sheet-backdrop"/)

	for (const key of ['Result (row {row})', 'Error (row {row})', 'Insert as live reference', 'Insert value on next row']) {
		assert.ok(typeof deJson[key] === 'string' && deJson[key].length > 0, `Missing de.json translation for ${key}`)
		assert.match(deJs, new RegExp(`"${key.replace(/[{}()]/g, '\\$&')}"\\s*:\\s*"[^"]+"`))
	}
})

test('mobile result-free blocks extend across the result column', () => {
	const mobileCss = readFileSync(new URL('../src/styles/mobile.css', import.meta.url), 'utf8')
	const calcEditorVue = readFileSync(new URL('../src/CalcEditor.vue', import.meta.url), 'utf8')

	assert.match(
		calcEditorVue,
		/else if \(row\.kind === 'note' && !row\.result && line\.text\.trim\(\)\.length > 0\) decorations\.push\(Decoration\.line\(\{ attributes: \{ class: 'line-no-result' \} \}\)\.range\(line\.from\)\)/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\s*\{\s*z-index:\s*auto;\s*min-width:\s*0;\s*\}/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-gutters-after\s*\{\s*z-index:\s*2;\s*pointer-events:\s*none;\s*\}/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-gutters-after\s+:is\(\.line-result-wrap,\s*\.result-action,\s*\.result-error\)\s*\{\s*pointer-events:\s*auto;\s*\}/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\s*>\s*\.cm-line:is\(\.line-toc,\s*\.line-variable-block,\s*\.line-callout,\s*\.line-chart,\s*\.line-code,\s*\.line-file-image\)\s*\{[\s\S]*?z-index:\s*4;[\s\S]*?width:\s*calc\(100%\s*\+\s*var\(--cocalculator-result-width\)\);[\s\S]*?margin-inline-end:\s*calc\(-1\s*\*\s*var\(--cocalculator-result-width\)\);[\s\S]*?background-color:\s*var\(--cocalculator-editor-background\);/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\s*>\s*\.cm-line:is\(\.line-heading,\s*\.line-section,\s*\.line-no-result\)\s*\{[\s\S]*?z-index:\s*4;[\s\S]*?width:\s*calc\(100%\s*\+\s*var\(--cocalculator-result-width\)\);[\s\S]*?margin-inline-end:\s*calc\(-1\s*\*\s*var\(--cocalculator-result-width\)\);/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\s*>\s*\.cm-line:is\(\.line-heading,\s*\.line-section,\s*\.line-no-result\):not\(\.row-colored\)::after\s*\{[\s\S]*?inset-inline-end:\s*calc\(var\(--cocalculator-result-width\)\s*-\s*1px\);[\s\S]*?background-color:\s*var\(--cocalculator-editor-background\);/,
	)
	assert.match(
		mobileCss,
		/#cocalculator-app\s+\.calc-editor\.has-results\s*>\s*\.cm-editor\s*>\s*\.cm-scroller\s*>\s*\.cm-content\s*>\s*\.cm-line:is\(\.line-heading,\s*\.line-section,\s*\.line-no-result\):has\(\.row-note-widget\)\s*\{\s*padding-inline-end:\s*calc\(var\(--default-grid-baseline,\s*4px\)\s*\*\s*9\)\s*!important;\s*\}/,
	)
	assert.match(mobileCss, /#cocalculator-app\s+\.result-section-gutter\s*\{\s*background:\s*none;\s*\}/)
})

test('heading, callout, variable block and TOC fold chevrons match style and align vertically', () => {
	const calcEditorVue = readFileSync(new URL('../src/CalcEditor.vue', import.meta.url), 'utf8')
	const editorCss = readFileSync(new URL('../src/styles/editor.css', import.meta.url), 'utf8')
	const contentsCss = readFileSync(new URL('../src/styles/contents.css', import.meta.url), 'utf8')
	const mobileCss = readFileSync(new URL('../src/styles/mobile.css', import.meta.url), 'utf8')

	assert.match(calcEditorVue, /function createChevronSvg\(collapsed\)[\s\S]*?svg\.setAttribute\('width',\s*'18'\)[\s\S]*?svg\.setAttribute\('height',\s*'18'\)/)
	assert.match(
		editorCss,
		/#cocalculator-app\s+\.heading-fold-btn\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?inset-inline-end:\s*28px;[\s\S]*?width:\s*28px;[\s\S]*?height:\s*28px;[\s\S]*?color:\s*var\(--color-main-text\);/,
	)
	assert.doesNotMatch(editorCss, /#cocalculator-app\s+\.heading-fold-btn\s*\{[^}]*opacity:\s*0\.35/)

	assert.match(contentsCss, /#cocalculator-app\s+:is\(\.toc-header,\s*\.variable-header\)\s*\{[^}]*padding-inline-end:\s*12px;/)
	assert.match(contentsCss, /#cocalculator-app\s+:is\(\.toc-fold-btn,\s*\.variable-fold\)\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px;[^}]*color:\s*var\(--color-main-text\);/)
	assert.doesNotMatch(contentsCss, /#cocalculator-app\s+(?:\.toc-fold-btn|\.variable-fold|:is\(\.toc-fold-btn,\s*\.variable-fold\))\s*\{[^}]*color:\s*var\(--color-text-maxcontrast\)/)

	const mobileMedia = mobileCss.slice(mobileCss.lastIndexOf('@media (max-width: 768px)'))
	assert.match(mobileMedia, /#cocalculator-app\s+\.heading-fold-btn\s*\{\s*inset-inline-end:\s*22px;\s*\}/)
	assert.match(mobileMedia, /padding-inline-end:\s*58px\s*!important;/)
	assert.match(mobileMedia, /padding-inline-end:\s*72px\s*!important;/)
})
