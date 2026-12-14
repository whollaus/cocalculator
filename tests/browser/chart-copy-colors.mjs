import assert from 'node:assert/strict'
import { chartColorFixture } from './chart-color-persistence.mjs'
import { createDocument } from '../../src/document.js'
import { presetLayout } from '../../src/services/area-layout.js'
export function chartCopyFixture() {
 const doc=chartColorFixture();doc.title='Diagramme kopieren – Farben beibehalten'
 doc.chartColors={chart:{b:3,d:0,a:2,c:1}}
 doc.containers.push({...createDocument().containers[0],alias:'c2',title:'Kopien per Tastatur'})
 doc.layout=presetLayout(doc.containers.map(area=>area.id),'column')
 return doc
}
export async function auditChartCopyColors(page) {
 await page.setViewportSize({width:1440,height:2200})
 const mod=await page.evaluate(()=>/Mac/.test(navigator.platform)?'Meta':'Control')
 const rows=page.locator('.chart-row[aria-label="Diagramm: Beständige Farben"]')
 await rows.first().waitFor();await page.waitForTimeout(400)
 const colors=row=>row.locator('[data-ring-segment]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.getAttribute('aria-label').split(':')[0],getComputedStyle(node).stroke])))
 const expected=await colors(rows.first())
 const save=async action=>{const wait=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/remote.php/dav/'));await action();const r=await wait;assert(r.ok());await page.waitForTimeout(200);return r}
 const menu=page.getByRole('button',{name:'Aktionen für Zeile 5',exact:true}).first()
 await menu.focus();await page.keyboard.press('Enter')
 await page.getByRole('menuitem',{name:'Zeile kopieren',exact:true}).click()
 await menu.focus();await page.keyboard.press('Enter')
 let response=await save(()=>page.getByRole('menuitem',{name:'Zeile unterhalb einfügen',exact:true}).click())
 assert.equal(await rows.count(),2);assert.deepEqual(await colors(rows.nth(1)),expected)
 let stored=await(await page.request.get(response.url())).json()
 assert.deepEqual(stored.chartColors[stored.containers[0].lineIds[5]],stored.chartColors.chart,'row menu transports reserved colors too')
 await page.locator('.cm-content').first().focus()
 await save(()=>page.keyboard.press(`${mod}+z`));assert.equal(await rows.count(),1)
 await save(()=>page.keyboard.press(`${mod}+Shift+z`));assert.equal(await rows.count(),2)
 await page.reload();await rows.nth(1).waitFor();assert.deepEqual(await colors(rows.nth(1)),expected)
 console.log('PASS row menu copy, undo/redo and reload')
 // Use real copy/paste shortcuts and the browser clipboard between two areas.
 await page.locator('.cm-content').first().focus();await page.keyboard.press(`${mod}+a`)
 await page.keyboard.press(`${mod}+c`)
 await page.locator('.cm-content').nth(1).focus()
 response=await save(()=>page.keyboard.press(`${mod}+v`))
 await rows.nth(3).waitFor();assert.equal(await rows.count(),4)
 for(let i=0;i<4;i++)assert.deepEqual(await colors(rows.nth(i)),expected)
 stored=await(await page.request.get(response.url())).json()
 for(const area of stored.containers)for(const [i,line] of area.text.split('\n').entries())if(line.startsWith('diagramm('))assert.deepEqual(stored.chartColors[area.lineIds[i]],stored.chartColors.chart)
 await page.reload();await rows.nth(3).waitFor()
 for(let i=0;i<4;i++)assert.deepEqual(await colors(rows.nth(i)),expected)
 console.log('PASS native clipboard copy across areas and reload')
 // Whole-sheet duplication remaps both source references and chart identities.
 const before=page.url()
 await page.getByRole('button',{name:'Aktionen für c1',exact:true}).click()
 const duplicate=page.getByRole('menuitem',{name:'Blatt duplizieren',exact:true})
 await duplicate.click();await page.waitForURL(url=>url.toString()!==before)
 await rows.nth(3).waitFor()
 for(let i=0;i<4;i++)assert.deepEqual(await colors(rows.nth(i)),expected)
 await page.reload();await rows.nth(3).waitFor()
 for(let i=0;i<4;i++)assert.deepEqual(await colors(rows.nth(i)),expected)
 console.log('PASS chart copy colors: row menu, undo/redo, native keyboard clipboard across areas, reserved slots, whole-sheet duplication and reload')
}
