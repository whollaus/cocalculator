import { screenshotPath } from '../helpers/screenshot-path.mjs'
import assert from 'node:assert/strict'
import { chartCategoryFixture } from './chart-form-navigation.mjs'
import { setContainerText } from '../../src/document.js'
import { emptyChart, chartSource } from '../../src/services/chart-rows.js'

export function chartAppearanceFixture() {
 const doc = chartCategoryFixture(), area = doc.containers[0]
 doc.title = 'Diagrammbeispiele – Balken, Säulen und Ringe'
 const values = ['Reise = 120 €', 'Unterkunft = 300 €', 'Ersparnis = -80 €', 'Reserve = 0 €']
 const ids = values.map(() => crypto.randomUUID())
 const extra = [...values]
 for (const [mode, alternate] of [['compare','columns'],['share','donut'],['progress','rings']]) {
  const sources = ids.slice(0,mode==='compare'?4:2).map(id=>({id,...(mode==='progress'?{target:{value:'200 €'}}:{})}))
  for (const appearance of ['bars',alternate]) extra.push(chartSource({...emptyChart(),title:`${mode} – ${appearance}`, mode, appearance, sources}))
 }
 extra.push(chartSource({...emptyChart(),title:'Zeiträume als Säulen',appearance:'columns',sources:[{id:area.lineIds[0]}],periods:['woche','vorwoche']}))
 setContainerText(area,area.text+'\n'+extra.join('\n'),[...area.lineIds,...ids,...extra.slice(values.length).map(()=>crypto.randomUUID())])
 return doc
}

export async function auditChartAppearances(page) {
 const row=page.locator('.chart-row').first()
 await row.waitFor()
 const press=async(loc,key)=>{await loc.focus();await page.keyboard.press(key)}
 const active=loc=>loc.evaluate(el=>el===document.activeElement)
 for (const mobile of [false,true]) {
  for (const existing of [false,true]) {
   await page.setViewportSize({width:1440,height:1100})
   await press(row.locator(existing?'.chart-edit':'.chart-add-btn'),'Enter')
   const dialog=page.getByRole('dialog',{name:existing?'Diagramm bearbeiten':'Diagramm hinzufügen',exact:true})
   await dialog.waitFor();await page.waitForTimeout(400)
   if(mobile)await page.setViewportSize({width:390,height:844})
   if(!existing) {
    await press(dialog.getByRole('radio',{name:'Leeres Diagramm',exact:true}),'Enter')
    assert.equal(await dialog.locator('input[name="chart-appearance"]').count(),0,'appearance follows content choice')
    await press(dialog.getByRole('radio',{name:'Quellen vergleichen',exact:true}),'Enter')
    await press(dialog.getByRole('checkbox',{name:'Kalender Häkchen',exact:true}),'Space')
   }
   const selected=()=>dialog.locator('.chart-source-table input:checked').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')))
   for(const [mode, name, alternate, graphic] of [['compare','Vergleich','Säulen','.chart-items-columns'],['share','Anteile','Ringdiagramm','.chart-share-ring'],['progress','Fortschritt','Fortschrittsringe','.chart-progress-ring']]) {
    const content=dialog.getByRole('radio',{name,exact:true})
    await press(content,'Enter')
    const choices=dialog.locator('input[name="chart-appearance"]')
    assert.equal(await choices.count(),2,'only two suitable appearances')
    assert(await choices.first().isChecked(),'bars stay default')
    const labels=await dialog.locator('.chart-preview .chart-item-name').allTextContents(), sourceIds=await selected()
    await page.keyboard.press('Tab');assert(await active(choices.first()),'content Tab reaches appearance')
    await page.keyboard.press('Shift+Tab');assert(await active(content),'reverse Tab reaches content')
    await press(choices.first(),mobile?'ArrowDown':'ArrowRight')
    assert(await dialog.getByRole('radio',{name:alternate,exact:true}).isChecked(),'spatial arrow selects alternate')
    assert(await active(choices.last()),'spatial arrow focuses alternate')
    assert(await dialog.locator('.chart-preview '+graphic).first().isVisible(),'live preview changes')
    assert.deepEqual(await selected(),sourceIds,'appearance preserves sources')
    assert.deepEqual(await dialog.locator('.chart-preview .chart-item-name').allTextContents(),labels,'appearance preserves labels')
    await page.keyboard.press('ArrowDown');assert(await active(dialog.locator('.chart-source-sort').first()),'appearance Down reaches sources')
    await page.keyboard.press('ArrowUp');assert(await active(choices.last()),'sources Up reaches selected appearance')
    await press(choices.first(),'Space');assert(await choices.first().isChecked(),'Space selects bars')
    await press(choices.last(),'Enter');assert(await choices.last().isChecked(),'Enter selects alternate without saving')
    await dialog.locator('.chart-preview').scrollIntoViewIfNeeded()
    await page.screenshot({path:screenshotPath(`chart-appearance-${mode}-${mobile?'mobile':'desktop'}.png`)})
    await press(choices.first(),'Enter')
   }
   await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
   assert.equal(await row.locator('.chart-items-columns,.chart-ring').count(),0,'Escape discards appearance draft')
  }
 }
 // Persist one of each alternate appearance; exercise history and reload the sheet.
 await page.setViewportSize({width:1440,height:1100})
 for(const [index, appearance, graphic] of [[0,'Säulen','.chart-items-columns'],[1,'Ringdiagramm','.chart-share-ring'],[2,'Fortschrittsringe','.chart-progress-ring']]) {
  const target=page.locator('.chart-row').nth(index)
  await press(target.locator('.chart-edit'),'Enter')
  const dialog=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true});await dialog.waitFor()
  await press(dialog.getByRole('radio',{name:appearance,exact:true}),'Enter')
  await dialog.getByRole('button',{name:'Speichern',exact:true}).click();await dialog.waitFor({state:'hidden'})
  assert.equal(await target.locator(graphic).count(),1,'saved appearance renders in sheet')
  await press(target.locator('.chart-title'),'Control+z')
  assert.equal(await target.locator(graphic).count(),0,'undo appearance')
  await page.keyboard.press('Control+Shift+z')
  assert.equal(await target.locator(graphic).count(),1,'redo appearance')
 }
 await page.waitForTimeout(1200);await page.reload();await page.locator('.chart-row').first().waitFor()
 assert.equal(await page.locator('.chart-row').nth(0).locator('.chart-items-columns').count(),1,'columns survive reload')
 assert.equal(await page.locator('.chart-row').nth(1).locator('.chart-share-ring').count(),1,'donut survives reload')
 assert.equal(await page.locator('.chart-row').nth(2).locator('.chart-progress-ring').count(),1,'rings survive reload')
 await auditAppearanceGeometry(page)
 console.log('PASS appearances: six visuals, new/edit desktop/mobile, spatial arrows, Tab, Shift+Tab, Enter, Space, Escape, save, undo/redo and reload')
}

export async function auditAppearanceGeometry(page) {
 // CodeMirror only mounts visible widgets; scroll the actual editor to reveal them.
 async function reveal(title) {
  const row=page.locator('.chart-row').filter({has:page.locator('.chart-title').filter({visible:true})}).filter({has:page.locator(`.chart-view[aria-label="${title}"]`)})
  const scroller=page.locator('#app-content-vue')
  for(let step=0;step<=20;step++) {
   await scroller.evaluate((el,portion)=>{el.scrollTop=(el.scrollHeight-el.clientHeight)*portion},step/20)
   await page.waitForTimeout(80)
   if(await row.count()) {await row.scrollIntoViewIfNeeded();return row}
  }
  throw new Error('Chart not found: '+title)
 }
 const negative=await reveal('compare – columns')
 const geometry=await negative.locator('.chart-column-track').evaluateAll(tracks=>tracks.map(track=>({zero:track.querySelector('.chart-column-zero').getBoundingClientRect().top,bar:track.querySelector('.chart-column-fill').getBoundingClientRect().toJSON()})))
 assert.equal(geometry.length,4)
 assert(geometry.every(item=>Math.abs(item.zero-geometry[0].zero)<1),'columns share common zero baseline')
 assert(geometry[2].bar.top>=geometry[2].zero-1,'negative column below baseline')
 assert(geometry[0].bar.bottom<=geometry[0].zero+2,'positive column above baseline')
 assert.equal(geometry[3].bar.height,0,'zero column has no height')
 await page.screenshot({path:screenshotPath('chart-negative-columns.png')})
 const shares=await reveal('share – donut')
 await page.screenshot({path:screenshotPath('chart-shares-donut.png')})
 assert.equal(await shares.locator('.chart-ring-fill').count(),2,'two share segments')
 const progress=await reveal('progress – rings')
 assert((await progress.locator('.chart-ring-center').allTextContents()).some(text=>text.includes('150')),'over-target value stays visible')
 assert((await progress.locator('.chart-ring-fill').all()).length===2,'one arc per progress item')
 await page.screenshot({path:screenshotPath('chart-progress-rings.png')})
 const period=await reveal('Zeiträume als Säulen')
 assert.equal(await period.locator('.chart-items-columns').count(),1,'period comparisons support columns')
 await period.scrollIntoViewIfNeeded();await page.screenshot({path:screenshotPath('chart-appearance-sheet.png')})
 console.log('PASS geometry: negative/zero columns, donut segments, over-target rings and period columns')
}
