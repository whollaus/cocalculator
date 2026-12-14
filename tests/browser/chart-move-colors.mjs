import assert from 'node:assert/strict'
import { chartCopyFixture } from './chart-copy-colors.mjs'
export function chartMoveFixture() {
 const doc=chartCopyFixture();doc.title='Diagramme verschieben – Farben beibehalten'
 doc.containers[1].title='Zielabschnitt';return doc
}
export async function auditChartMoveColors(page) {
 await page.setViewportSize({width:1440,height:1600})
 const chart=page.locator('.chart-row[aria-label="Diagramm: Beständige Farben"]')
 await chart.waitFor();await page.waitForTimeout(400)
 const colors=()=>chart.locator('[data-ring-segment]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.getAttribute('aria-label').split(':')[0],getComputedStyle(node).stroke])))
 const originalClass=await page.evaluate(()=>document.documentElement.className)
 const theme=dark=>page.evaluate(dark=>{document.documentElement.classList.remove('cocalculator-theme-auto','cocalculator-theme-light','cocalculator-theme-dark');document.documentElement.classList.add(dark?'cocalculator-theme-dark':'cocalculator-theme-light')},dark)
 await theme(false);const light=await colors();await theme(true);const dark=await colors();await theme(false)
 const check=async()=>{await theme(false);assert.deepEqual(await colors(),light);await theme(true);assert.deepEqual(await colors(),dark);await theme(false)}
 const save=async action=>{const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/remote.php/dav/'));await action();const r=await response;assert(r.ok());await page.waitForTimeout(450);return r}
 const open=async number=>{
  const trigger=page.getByRole('button',{name:`Aktionen für Zeile ${number}`,exact:true}).first()
  await trigger.focus();await page.keyboard.press('Enter')
  const action=page.getByRole('menuitem',{name:'In anderen Bereich verschieben',exact:true});await action.focus();await page.keyboard.press('Enter')
  const dialog=page.getByRole('dialog',{name:'Zeilen verschieben',exact:true});await dialog.waitFor();await page.waitForTimeout(400);return dialog
 }
 let dialog=await open(5)
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await check()
 dialog=await open(5)
 const target=dialog.getByLabel('Zielbereich');await target.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Tab')
 assert(await dialog.getByRole('spinbutton',{name:'Einfügen vor Zeile',exact:true}).evaluate(el=>document.activeElement===el),'Tab from target reaches insertion position')
 await page.keyboard.press('Shift+Tab');assert(await target.evaluate(el=>document.activeElement===el))
 let response=await save(async()=>{await dialog.getByRole('button',{name:'Verschieben',exact:true}).focus();await page.keyboard.press('Enter')})
 await dialog.waitFor({state:'hidden'});await check()
 let stored=await(await page.request.get(response.url())).json();const registry=stored.chartColors
 assert(stored.containers[1].lineIds.includes('chart'));assert(!stored.containers[0].lineIds.includes('chart'))
 dialog=await open(2)
 response=await save(()=>dialog.getByRole('button',{name:'Verschieben',exact:true}).click());await dialog.waitFor({state:'hidden'});await check()
 stored=await(await page.request.get(response.url())).json();assert(stored.containers[1].lineIds.includes('b'));assert.deepEqual(stored.chartColors,registry)
 const mod=await page.evaluate(()=>/Mac/.test(navigator.platform)?'Meta':'Control')
 for(const direction of ['undo','undo','redo','redo']) {
  await page.locator('.cm-content').nth(direction==='undo'?1:0).focus()
  response=await save(()=>page.keyboard.press(direction==='undo'?`${mod}+z`:`${mod}+Shift+z`));await check()
  assert.deepEqual((await(await page.request.get(response.url())).json()).chartColors,registry)
 }
 await page.reload();await chart.waitFor();await check()
 stored=await(await page.request.get(response.url())).json();assert(stored.containers[1].lineIds.includes('chart')&&stored.containers[1].lineIds.includes('b'))
 await page.setViewportSize({width:390,height:844});await chart.scrollIntoViewIfNeeded()
 const sourceMenu=page.getByRole('button',{name:'Aktionen für Zeile 1',exact:true}).last()
 await sourceMenu.click();await page.getByRole('menuitem',{name:'In anderen Bereich verschieben',exact:true}).click()
 dialog=page.getByRole('dialog',{name:'Zeilen verschieben',exact:true});await dialog.waitFor();await page.waitForTimeout(400)
 const box=await dialog.boundingBox();assert(box.x>=0&&box.x+box.width<=390)
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await check()
 await page.evaluate(value=>{document.documentElement.className=value},originalClass)
 console.log('PASS move colors: diagram and source move, stable IDs/palette, light/dark, save/reload, undo/redo, dialog Tab/ShiftTab/arrows/Enter/Escape and mobile cancellation')
}
