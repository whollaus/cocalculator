import assert from 'node:assert/strict'
import { chartCopyFixture } from './chart-copy-colors.mjs'
export function chartCutFixture() {
 const doc=chartCopyFixture();doc.title='Quellen ausschneiden – Diagrammverknüpfung und Farben'
 doc.containers[1].title='Zielabschnitt';return doc
}
export async function auditChartCutColors(page) {
 await page.setViewportSize({width:1440,height:1600})
 const chart=page.locator('.chart-row[aria-label="Diagramm: Beständige Farben"]')
 await chart.waitFor();await page.waitForTimeout(400)
 const mod=await page.evaluate(()=>/Mac/.test(navigator.platform)?'Meta':'Control')
 const colors=()=>chart.locator('[data-ring-segment]').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.getAttribute('aria-label'),getComputedStyle(n).stroke])))
 const originalClass=await page.evaluate(()=>document.documentElement.className)
 const theme=dark=>page.evaluate(dark=>{document.documentElement.classList.remove('cocalculator-theme-auto','cocalculator-theme-light','cocalculator-theme-dark');document.documentElement.classList.add(dark?'cocalculator-theme-dark':'cocalculator-theme-light')},dark)
 await theme(false);const light=await colors();await theme(true);const dark=await colors();await theme(false)
 const check=async()=>{await theme(false);assert.deepEqual(await colors(),light);await theme(true);assert.deepEqual(await colors(),dark);await theme(false)}
 const save=async action=>{const pending=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/remote.php/dav/'));await action();const r=await pending;assert(r.ok());await page.waitForTimeout(450);return r}
 const stored=async r=>(await page.request.get(r.url())).json()
 const menu=async(line,index=0)=>{const trigger=page.getByRole('button',{name:`Aktionen für Zeile ${line}`,exact:true}).nth(index);await trigger.focus();await page.keyboard.press('Enter');await page.waitForTimeout(250)}
 const checkIds=doc=>{const ids=doc.containers.flatMap(a=>a.lineIds);assert.equal(ids.length,new Set(ids).size);assert.deepEqual(doc.chartColors.chart,{b:3,d:0,a:2,c:1})}
 await menu(2)
 let response=await save(()=>page.getByRole('menuitem',{name:'Zeile ausschneiden',exact:true}).click())
 let doc=await stored(response);assert(!doc.containers.some(a=>a.lineIds.includes('b')));checkIds(doc)
 assert.equal(await page.getByRole('dialog').count(),0,'cut keeps references instead of opening destructive deletion confirmation')
 await menu(1,1)
 response=await save(()=>page.getByRole('menuitem',{name:'Zeile unterhalb einfügen',exact:true}).click())
 doc=await stored(response);assert(doc.containers[1].lineIds.includes('b'));checkIds(doc);await check()
 for(const direction of ['undo','undo','redo','redo']) {
  await page.locator('.cm-content').first().focus()
  response=await save(()=>page.keyboard.press(direction==='undo'?`${mod}+z`:`${mod}+Shift+z`));checkIds(await stored(response))
 }
 await check();console.log('PASS row-menu source cut/paste with original ID, chart link, colors and undo/redo')
 // A real native clipboard transfer of complete selected rows.
 await page.locator('.cm-content').nth(1).focus();await page.keyboard.press(`${mod}+a`)
 response=await save(()=>page.keyboard.press(`${mod}+x`));doc=await stored(response);assert(!doc.containers.some(a=>a.lineIds.includes('b')))
 await page.locator('.cm-content').first().focus();await page.keyboard.press(mod==='Meta'?'Meta+ArrowDown':'Control+End')
 response=await save(()=>page.keyboard.press(`${mod}+v`));doc=await stored(response);assert(doc.containers[0].lineIds.includes('b'));checkIds(doc);await check()
 for(const direction of ['undo','undo','redo','redo']) {
  await page.locator('.cm-content').first().focus()
  response=await save(()=>page.keyboard.press(direction==='undo'?`${mod}+z`:`${mod}+Shift+z`));checkIds(await stored(response))
 }
 await check();console.log('PASS native cut/paste and cross-area history')
 // Pasting again creates a copy instead of a second row with the source ID.
 await page.locator('.cm-content').first().focus();await page.keyboard.press(mod==='Meta'?'Meta+ArrowDown':'Control+End')
 response=await save(()=>page.keyboard.press(`${mod}+v`));doc=await stored(response);checkIds(doc)
 assert.equal(doc.containers.flatMap(a=>a.lineIds).filter(id=>id==='b').length,1)
 await save(()=>page.keyboard.press(`${mod}+z`));await check()
 await page.reload();await chart.waitFor();await check()
 await page.setViewportSize({width:390,height:844});await chart.scrollIntoViewIfNeeded();await check()
 await page.evaluate(value=>{document.documentElement.className=value},originalClass)
 console.log('PASS cut-source colors: repeated paste creates new IDs, saved references/palette, reload, light/dark and mobile rendering')
}
