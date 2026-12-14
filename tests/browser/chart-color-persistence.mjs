import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'
export function chartColorFixture() {
 const doc=createDocument();doc.title='Diagrammfarben – Quellen ergänzen und entfernen'
 setContainerText(doc.containers[0],['Alpha = 1','Beta = 2','Gamma = 3','Delta = 4',chartSource({...emptyChart(),title:'Beständige Farben',mode:'share',appearance:'donut',legendVisible:true,sources:[{id:'b'},{id:'d'}]})].join('\n'),['a','b','c','d','chart'])
 return doc
}
export async function auditChartColorPersistence(page) {
 const row=page.locator('.chart-row[aria-label="Diagramm: Beständige Farben"]')
 await row.waitFor();await page.waitForTimeout(400)
 const colors=locator=>locator.locator('[data-ring-segment]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.getAttribute('aria-label').split(':')[0],getComputedStyle(node).stroke])))
 const baseline=await colors(row)
 const stable=(actual, previous)=>{for(const [name,color] of Object.entries(previous))assert.equal(actual[name],color,`${name} retains color`)}
 const open=async()=>{await page.mouse.move(0,0);await row.locator('.chart-edit').focus();await page.keyboard.press('Enter');const d=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true});await d.waitFor();await page.waitForTimeout(400);return d}
 const toggle=async(d,name,key='Space')=>{await d.getByRole('checkbox',{name,exact:true}).focus();await page.keyboard.press(key);await page.waitForTimeout(100)}
 const saved=async action=>{const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/remote.php/dav/'));await action();const r=await response;assert(r.ok());await page.waitForTimeout(200);return r}
 let d=await open();await toggle(d,'Alpha','Enter')
 stable(await colors(d.locator('.chart-preview')),baseline)
 await toggle(d,'Beta');assert.equal((await colors(d.locator('.chart-preview'))).Delta,baseline.Delta)
 await toggle(d,'Beta');stable(await colors(d.locator('.chart-preview')),baseline)
 const added=await colors(d.locator('.chart-preview'));assert.equal(new Set(Object.values(added)).size,3)
 let response=await saved(()=>d.getByRole('button',{name:'Speichern',exact:true}).click());await d.waitFor({state:'hidden'});stable(await colors(row),added)
 let stored=await(await page.request.get(response.url())).json();assert.deepEqual(stored.chartColors.chart,{b:0,d:1,a:2},'legacy colors retained and new source appended')
 await row.locator('.chart-legend-toggle').focus();await saved(()=>page.keyboard.press('Control+z'));assert.deepEqual(await colors(row),baseline)
 await saved(()=>page.keyboard.press('Control+Shift+z'));stable(await colors(row),added)
 await page.reload();await row.waitFor();stable(await colors(row),added)
 d=await open();await toggle(d,'Alpha');await saved(()=>d.getByRole('button',{name:'Speichern',exact:true}).click());await d.waitFor({state:'hidden'})
 await page.reload();await row.waitFor();assert.deepEqual(await colors(row),baseline)
 d=await open();await toggle(d,'Gamma');await toggle(d,'Alpha','Enter')
 const restored=await colors(d.locator('.chart-preview'));stable(restored,added);assert.equal(new Set(Object.values(restored)).size,4)
 response=await saved(()=>d.getByRole('button',{name:'Speichern',exact:true}).click());await d.waitFor({state:'hidden'})
 stored=await(await page.request.get(response.url())).json();assert.deepEqual(stored.chartColors.chart,{b:0,d:1,a:2,c:3})
 await page.reload();await row.waitFor();assert.deepEqual(await colors(row),restored)
 // Draft changes and cancellation must not mutate persisted assignments.
 d=await open();await toggle(d,'Delta');await d.getByRole('button',{name:'Abbrechen',exact:true}).click();await d.waitFor({state:'hidden'})
 assert.deepEqual(await colors(row),restored)
 assert.deepEqual((await(await page.request.get(response.url())).json()).chartColors,stored.chartColors)
 const previousClass=await page.evaluate(()=>document.documentElement.className)
 await page.evaluate(()=>{document.documentElement.classList.remove('cocalculator-theme-light','cocalculator-theme-auto');document.documentElement.classList.add('cocalculator-theme-dark')})
 const dark=await colors(row);d=await open();await toggle(d,'Alpha');const fewer=await colors(d.locator('.chart-preview'));delete dark.Alpha;assert.deepEqual(fewer,dark)
 await toggle(d,'Alpha');await d.getByRole('button',{name:'Abbrechen',exact:true}).click();await d.waitFor({state:'hidden'})
 await page.evaluate(value=>{document.documentElement.className=value},previousClass)
 console.log('PASS source colors: legacy mapping, keyboard add/remove/re-add, save/reload, undo/redo, cancelled drafts, reserved colors and dark mode')
}
