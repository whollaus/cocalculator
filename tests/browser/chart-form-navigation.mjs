import { screenshotPath } from '../helpers/screenshot-path.mjs'
import assert from 'node:assert/strict'
import { keyboardFixture } from './module-keyboard.mjs'
import { setContainerText } from '../../src/document.js'

export function chartCategoryFixture() {
 const doc = keyboardFixture(), area = doc.containers[0]
 doc.title = 'Tastaturprüfung – Diagramm-Quellen und Übergänge'
 const extra = ['timer("Planung")', 'timer("Umsetzung")', 'tabellenkopf("Kosten")', 'tabellenzeile("40 €")', 'tabellensumme()', 'budget = 100 €']
 setContainerText(area, area.text + '\n' + extra.join('\n'), [...area.lineIds, ...extra.map(() => crypto.randomUUID())])
 return doc
}

export async function auditChartFormNavigation(page) {
 const row = page.locator('.chart-row').first()
 await row.waitFor({timeout:30000}); await page.waitForTimeout(400)
 const active = locator => locator.evaluate(el => el === document.activeElement)
 const press = async (locator, key) => { await locator.focus(); await page.keyboard.press(key) }
 for (const mobile of [false, true]) {
  for (const existing of [false, true]) {
   await page.setViewportSize({width:1440,height:1100})
   const originalTitle = await row.locator('.chart-title').inputValue()
   const originalCount = await page.locator('.chart-row').count()
   await press(row.locator(existing ? '.chart-edit' : '.chart-add-btn'), 'Enter')
   const dialog = page.getByRole('dialog',{name:existing ? 'Diagramm bearbeiten' : 'Diagramm hinzufügen',exact:true})
   await dialog.waitFor(); await page.waitForTimeout(400)
   if (mobile) await page.setViewportSize({width:390,height:844})
   if (!existing) await press(dialog.getByRole('radio',{name:'Leeres Diagramm',exact:true}), 'Enter')
   const scope = dialog.locator('input[name="chart-scope"]')
   const display = dialog.locator('input[name="chart-display"]')
   const table = dialog.getByRole('table',{name:'Quellen auswählen'})
   const sources = table.locator('input[type="checkbox"]')
   const headers = table.locator('.chart-source-sort')
   const save = dialog.getByRole('button',{name:existing ? 'Speichern' : 'Hinzufügen',exact:true})
   assert.equal(await dialog.locator('input[name="chart-source-category"]').count(),0,'no source categories')
   assert.equal(await dialog.getByRole('textbox',{name:'Quelle suchen',exact:true}).count(),0,'no source search')
   assert.deepEqual(await table.locator('thead th').allTextContents(),['Auswahl','Beschriftung','Aktueller Wert','Typ','Zeile','Spalte'])
   assert(await sources.count() >= 8,'all source types visible together')
   const dimensions = await table.evaluate(el=>{ const modal=el.closest('.modal-container').getBoundingClientRect(), bounds=el.getBoundingClientRect(); return { modal:modal.width, title:el.querySelector('tbody th').getBoundingClientRect().width, right:bounds.right, modalRight:modal.right, viewport:innerWidth, oneLine:[...el.querySelectorAll('tbody th .chart-source-title')].every(span=>span.getClientRects().length===1) } })
   if(!mobile) {
    assert(dimensions.modal>=800 && dimensions.modal<=841,'desktop editor is wider')
    assert(dimensions.title>=280 && dimensions.oneLine,'added width keeps fixture source titles on one line')
    assert(dimensions.right<=dimensions.modalRight,'wide content fits inside the modal')
   } else assert(dimensions.modal<=dimensions.viewport,'narrow dialog fits the viewport')
   assert.equal(await table.getByRole('row').filter({has:page.getByRole('checkbox',{name:'Zeile 13',exact:true})}).getByRole('rowheader').innerText(),'–','unnamed source shows a dash rather than repeating its line number')
   const types = await table.locator('tbody .chart-source-type').allTextContents()
   for (const type of ['Tracker','Timer','Tabellensumme','Tabellenspaltensumme','Variable']) assert(types.includes(type), 'source type '+type)
   if (!existing) {
    assert.equal(await dialog.locator('input:checked').count(),0,'blank chart has no defaults')
    assert(await save.isDisabled(),'incomplete chart cannot be inserted')
    await dialog.locator('.chart-dialog-title').getByRole('textbox',{name:'Beschriftung (optional)',exact:true}).focus()
    await page.keyboard.press('Control+Enter')
    assert(await dialog.isVisible(),'keyboard save respects incomplete selections')
    // Tab reaches every unselected group without implicitly choosing a radio.
    await page.keyboard.press('Tab'); assert(await active(scope.first()),'title Tab reaches empty evaluation')
    await page.keyboard.press('Tab'); assert(await active(display.first()),'Tab reaches empty display')
    await page.keyboard.press('Tab'); assert(await active(headers.first()),'Tab reaches source table headings')
    await page.keyboard.press('Shift+Tab'); assert(await active(display.first()),'reverse Tab enters empty display')
    await page.keyboard.press('Shift+Tab'); assert(await active(scope.first()),'reverse Tab enters empty evaluation')
    assert.equal(await dialog.locator('input:checked').count(),0,'focus alone selects nothing')
   }
   await scope.last().focus(); await page.keyboard.press('ArrowDown')
   assert(await active(display.first()),'evaluation edge Down reaches display')
   await page.keyboard.press('ArrowUp'); assert(await active(scope.first()),'display Up reaches evaluation Tab stop')
   await display.last().focus(); await page.keyboard.press('ArrowDown')
   const appearance = dialog.locator('input[name="chart-appearance"]:checked')
   if (await appearance.count()) {
    assert(await active(appearance),'display edge Down reaches appearance')
    await page.keyboard.press('Tab'); assert(await active(headers.first()),'appearance Tab reaches table')
    await page.keyboard.press('Shift+Tab'); assert(await active(appearance),'reverse Tab reaches appearance')
    await dialog.locator('input[name="chart-appearance"]').last().focus()
    await page.keyboard.press('ArrowDown'); assert(await active(headers.first()),'appearance bottom edge Down reaches table')
    await page.keyboard.press('ArrowUp'); assert(await active(appearance),'table Up reaches appearance')
   } else assert(await active(headers.first()),'unselected display Down reaches table')
   await page.keyboard.press('ArrowUp'); assert(await active(display.first()),'Up reaches display Tab stop')
   await headers.first().focus(); await page.keyboard.press('ArrowRight'); assert(await active(headers.nth(1)),'Right moves between headers')
   await page.keyboard.press('ArrowLeft'); assert(await active(headers.first()),'Left returns to previous header')
   await page.keyboard.press('ArrowDown'); assert(await active(sources.first()),'header Down reaches first checkbox')
   await page.keyboard.press('ArrowUp'); assert(await active(headers.first()),'first checkbox Up returns to header')
   for (let i=0;i<5;i++) { await headers.nth(i).focus(); await page.keyboard.press('Tab'); assert(await active(i===4?sources.first():headers.nth(i+1)), 'Tab follows headers into sources'); await page.keyboard.press('Shift+Tab'); assert(await active(headers.nth(i)), 'reverse Tab follows headers') }
   await sources.first().focus(); await page.keyboard.press('ArrowDown')
   assert(await active(sources.nth(1)),'Down follows source rows')
   await page.keyboard.press('ArrowUp'); assert(await active(sources.first()),'Up returns source row')
   const timer = table.getByRole('checkbox',{name:'Planung',exact:true})
   const variable = table.getByRole('checkbox',{name:'budget',exact:true})
   await press(timer,'Enter'); assert(await timer.isChecked(),'Enter toggles source')
   await press(variable,'Space'); assert(await variable.isChecked(),'Space toggles another source type')
   assert(await timer.isChecked(),'selections across types preserved')
   await page.keyboard.press('Space'); assert(!await variable.isChecked(),'Space deselects')
   await timer.focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); assert(await active(timer),'table Tab reversal')
   await table.getByRole('row').filter({has:page.getByRole('checkbox',{name:'budget',exact:true})}).getByRole('rowheader').click()
   assert(await variable.isChecked(),'clicking a source title toggles its checkbox once')
   await page.keyboard.press('Space'); assert(!await variable.isChecked(),'row click places focus on checkbox')
   if (!existing) {
    assert(await save.isDisabled(),'source alone does not choose evaluation/display')
    await press(scope.first(),'Enter'); assert(await save.isDisabled(),'display must also be chosen')
    await press(display.first(),'Space'); assert(!await save.isDisabled(),'explicit choices enable insert')
   }
   // Show all source rows without an inner vertical scrollbar; keep checkbox cells pinned horizontally.
   const scroll = dialog.locator('.chart-source-scroll')
   await scroll.scrollIntoViewIfNeeded()
   const metrics = await scroll.evaluate(el => {
    const cell=el.querySelector('tbody .chart-source-check')
    const x=cell.getBoundingClientRect().left
    el.scrollLeft=el.scrollWidth
    const after=cell.getBoundingClientRect().left
    el.scrollTop=el.scrollHeight
    return {x,after,left:el.scrollLeft,scrollTop:el.scrollTop,fullHeight:el.scrollHeight<=el.clientHeight+1,headerHeight:el.querySelector('thead').getBoundingClientRect().height,rowHeight:el.querySelector('tbody tr').getBoundingClientRect().height}
   })
   assert(Math.abs(metrics.x-metrics.after)<2,'checkbox column sticks horizontally')
   assert(metrics.fullHeight && metrics.scrollTop===0,'all sources fit without vertical table scrolling')
   assert(metrics.headerHeight>=44,'sortable headers use the Files table row height')
   assert(await table.locator('tbody .chart-source-line').evaluateAll(cells=>cells.every(cell=>/^\d+$/.test(cell.textContent.trim()))),'line numbers have their own column')
   assert(await table.locator('tbody th').evaluateAll(cells=>cells.every(cell=>!cell.querySelector('small')?.textContent.includes('Zeile '))),'line location no longer repeats below title')
   assert(metrics.rowHeight<=64,'source rows are compact')
   assert(await table.locator('.chart-source-position').evaluateAll(cells=>cells.every(cell=>getComputedStyle(cell).textAlign==='center')), 'position headings and values are centered')
   assert(await table.locator('tbody .chart-source-line').first().evaluate(cell=>cell.getBoundingClientRect().width<=72), 'line column is narrower')
   assert(await table.locator('tbody tr').evaluateAll(rows=>rows.every(row=>{ const type=row.querySelector('.chart-source-type').textContent.trim();const column=row.querySelector('.chart-source-column').textContent.trim();return type==='Tabellenspaltensumme'?/^\d+$/.test(column):column==='' })), 'column numbers only appear for table columns')
   assert(await table.locator('tbody th').evaluateAll(cells=>cells.every(cell=>!cell.querySelector('small')?.textContent.includes('Spalte '))), 'column number no longer repeats in the title')
   assert(await table.locator('tbody th, tbody td').evaluateAll(cells=>cells.every(cell=>cell.scrollWidth<=cell.clientWidth)), 'long labels stay inside table cells')
   if(mobile) assert(metrics.left>0,'narrow table can scroll horizontally')
   else assert.equal(metrics.left,0,'desktop table fits without horizontal scrolling')
   await scroll.evaluate(el=>{el.scrollLeft=0;el.scrollTop=0})
   await page.screenshot({path:screenshotPath(`chart-table-${mobile?'mobile':'desktop'}-${existing?'edit':'new'}.png`)})
   const checkedNames = () => table.locator('input:checked').evaluateAll(items=>items.map(el=>el.getAttribute('aria-label')).sort())
   const selection = await checkedNames()
   const labels = () => table.locator('tbody th .chart-source-title').allTextContents()
   const collator = new Intl.Collator('de-AT',{numeric:true,sensitivity:'base'})
   await headers.nth(0).click()
   const ascending = await labels()
   assert.deepEqual(ascending,[...ascending].sort(collator.compare),'title click sorts ascending')
   assert.equal(await table.locator('thead th').nth(1).getAttribute('aria-sort'),'ascending')
   await page.keyboard.press('Enter')
   assert.deepEqual(await labels(),[...ascending].reverse(),'Enter toggles descending')
   assert(await active(headers.nth(0)),'sorting retains header focus')
   await press(headers.nth(2),'Space')
   const sortedTypes = await table.locator('tbody .chart-source-type').allTextContents()
   assert.deepEqual(sortedTypes,[...sortedTypes].sort(collator.compare),'Space sorts types')
   await headers.nth(1).click()
   assert.equal(await table.locator('thead th').nth(2).getAttribute('aria-sort'),'descending')
   assert.equal((await labels())[0],'budget','largest value first (100 before 40)')
   await headers.nth(1).click()
   assert.equal(await table.locator('thead th').nth(2).getAttribute('aria-sort'),'ascending')
   assert.equal((await labels()).at(-1),'budget','second click reverses numeric order')
   await headers.nth(3).click()
   const lines = (await table.locator('tbody .chart-source-line').allTextContents()).map(Number)
   assert.deepEqual(lines,[...lines].sort((a,b)=>a-b),'line column sorts numerically')
   assert(await table.locator('.chart-source-sort-label').evaluateAll(labels=>labels.every(label=>label.scrollWidth<=label.clientWidth)), 'short column headings remain readable with sort indicator')
   await headers.nth(4).click()
   assert.equal((await table.locator('tbody .chart-source-column').allTextContents())[0],'1','table columns sort before sources without column numbers')
   assert.deepEqual(await checkedNames(),selection,'sorting preserves selected sources')
   await page.screenshot({path:screenshotPath(`chart-sort-${mobile?'mobile':'desktop'}-${existing?'edit':'new'}.png`)})
   if (!existing) {
    // No tracker is selected, so changing evaluation must not pick one for us.
    await press(scope.last(),'Enter')
    assert.equal(await sources.count(),2,'period comparisons show only dated trackers')
    assert.equal(await table.locator('input:checked').count(),0,'period source has no implicit default')
    assert(await save.isDisabled(),'period chart waits for its source')
    await press(sources.first(),'Space'); assert(!await save.isDisabled(),'explicit period source enables chart')
    await press(sources.nth(1),'Enter'); assert(!await sources.first().isChecked(),'period source is singular')
    assert(await sources.nth(1).isChecked(),'new period source chosen')
    await press(sources.nth(1),'Enter'); assert.equal(await table.locator('input:checked').count(),0,'period source can be deselected')
    // Templates remain intentionally preconfigured; returning to a different blank starter resets choices.
    await press(dialog.getByRole('button',{name:'Zurück',exact:true}),'Enter')
    await press(dialog.getByRole('radio',{name:/^Timer vergleichen/}),'Enter')
    assert(await scope.first().isChecked(),'template evaluation retained')
    assert(await display.first().isChecked(),'template display retained')
    assert.equal(await table.locator('input:checked').count(),2,'template timer sources retained')
    await press(dialog.getByRole('button',{name:'Zurück',exact:true}),'Enter')
    await press(dialog.getByRole('radio',{name:'Leeres Diagramm',exact:true}),'Enter')
    assert.equal(await dialog.locator('input:checked').count(),0,'new blank draft resets all choices')
   }
   await sources.last().focus()
   let actions=false
   for(let i=0;i<30;i++) {
    if(await dialog.locator('.dialog__actions').evaluate(el=>el.contains(document.activeElement))) {actions=true;break}
    // Native dropdowns retain Up/Down; use Right to leave when one is present.
    await page.keyboard.press(await page.evaluate(()=>document.activeElement.tagName==='SELECT')?'ArrowRight':'ArrowDown')
   }
   assert(actions,'table arrows continue to dialog actions')
   await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'}); await page.waitForTimeout(400)
   assert.equal(await row.locator('.chart-title').inputValue(),originalTitle,'cancel preserves chart title')
   assert.equal(await page.locator('.chart-row').count(),originalCount,'drafts do not insert charts')
  }
 }
 console.log('PASS source table: empty defaults, explicit templates, all source types, single period source, all rows without vertical scrolling, separate line column, compact sortable headers and keyboard transitions, create/edit and desktop/mobile')
}
