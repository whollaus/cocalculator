import { screenshotPath } from '../helpers/screenshot-path.mjs'
import assert from 'node:assert/strict'
import { createDocument, setContainerText } from '../../src/document.js'
import { chartSource, emptyChart } from '../../src/services/chart-rows.js'

export function chartRingFixture() {
 const doc=createDocument();doc.title='Ringdiagramme – flexibel und mit Segmentinfos'
 doc.containers.push(...[1,2].map(i=>({...createDocument().containers[0],alias:`c${i+1}`,title:`Abschnitt ${i+1}`})))
 for(const [i,area] of doc.containers.entries()) {
  const values=[`Freizeit = ${i === 1 ? 0 : 1}`,'Arbeit = 2','Lernen = 3'],ids=values.map(()=>crypto.randomUUID())
  setContainerText(area,[...values,chartSource({...emptyChart(),mode:'share',appearance:'donut',title:['Breites Diagramm','Linker Abschnitt','Rechter Abschnitt'][i],sources:ids.map(id=>({id}))})].join('\n'),[...ids,crypto.randomUUID()])
 }
 const area=i=>({type:'area',containerId:doc.containers[i].id})
 doc.layout={type:'tree',root:{type:'split',direction:'column',weights:[1,1],children:[area(0),{type:'split',direction:'row',weights:[1,1],children:[area(1),area(2)]}]}}
 return doc
}

export async function auditChartRingDetails(page) {
 await page.setViewportSize({width:1440,height:1100})
 const wide=page.locator('.chart-row[aria-label="Diagramm: Breites Diagramm"]')
 await wide.waitFor();await page.waitForTimeout(400)
 const layout=async row=>row.evaluate(el=>{
  const ring=el.querySelector('.chart-share-ring').getBoundingClientRect(),legend=el.querySelector('.chart-items-wrapper').getBoundingClientRect()
  return {ring:{x:ring.x,y:ring.y,right:ring.right,bottom:ring.bottom,width:ring.width},legend:{x:legend.x,y:legend.y,right:legend.right,bottom:legend.bottom},width:el.getBoundingClientRect().width}
 })
 let positions=await layout(wide)
 assert(!await wide.locator('.chart-items-wrapper').isVisible(),'legend is hidden initially')
 const toggle=wide.locator('.chart-legend-toggle')
 assert.equal(await toggle.getAttribute('aria-expanded'),'false')
 await toggle.click()
 positions=await layout(wide)
 assert(positions.legend.y>=positions.ring.bottom,'wide diagram: expanded legend below ring')
 await toggle.click()
 assert(!await wide.locator('.chart-row-heading').innerText().then(text=>text.includes('Gesamt')),'no repeated total in heading')
 assert.equal(await wide.locator('.chart-ring-center').innerText(),'Gesamt\n6')
 const tooltip=page.locator('.chart-segment-tooltip:visible')
 const expected=[['Freizeit','1 · 16,7 %'],['Arbeit','2 · 33,3 %'],['Lernen','3 · 50 %']]
 let offset=0
 const widths=[100/6,100/3,50]
 for(let i=0;i<3;i++) {
  const box=await wide.locator('.chart-ring svg').boundingBox(),angle=(offset+widths[i]/2)/100*Math.PI*2-Math.PI/2
  await page.mouse.move(box.x+box.width/2+Math.cos(angle)*box.width*.4,box.y+box.height/2+Math.sin(angle)*box.height*.4)
  await tooltip.getByText(expected[i][0],{exact:true}).waitFor()
  assert.equal(await tooltip.locator('strong').innerText(),expected[i][0],'hover maps to actual segment')
  assert.equal((await tooltip.locator('span').allTextContents()).join(' · '),expected[i][1],'tooltip shows value and share')
  const center=await wide.locator('.chart-ring-center').boundingBox(),tip=await tooltip.boundingBox()
  assert(tip.x>=center.x-1&&tip.y>=center.y-1&&tip.x+tip.width<=center.x+center.width+1&&tip.y+tip.height<=center.y+center.height+1,'segment information stays in the ring center')
  offset+=widths[i]
 }
 await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden',timeout:3000})
 await page.mouse.move(0,0)
 assert.equal(await wide.locator('.chart-ring-center').innerText(),'Gesamt\n6','dismiss restores total')
 const segments=wide.locator('[data-ring-segment]')
 await wide.locator('.chart-info-btn').focus();await page.keyboard.press('Tab');assert(await toggle.evaluate(el=>document.activeElement===el));await page.keyboard.press('Tab')
 assert(await segments.last().evaluate(el=>document.activeElement===el),'Tab from info reaches active ring segment')
 await page.keyboard.press('Shift+Tab');assert(await toggle.evaluate(el=>document.activeElement===el));await page.keyboard.press('Shift+Tab');assert(await wide.locator('.chart-info-btn').evaluate(el=>document.activeElement===el),'reverse Tab returns to info')
 await segments.first().focus();await tooltip.waitFor()
 await page.keyboard.press('ArrowRight');assert(await segments.nth(1).evaluate(el=>document.activeElement===el),'Right focuses next segment')
 await page.keyboard.press('ArrowLeft');assert(await segments.first().evaluate(el=>document.activeElement===el),'Left returns')
 await page.keyboard.press('End');assert(await segments.last().evaluate(el=>document.activeElement===el),'End reaches last segment')
 await page.keyboard.press('Home');assert(await segments.first().evaluate(el=>document.activeElement===el),'Home returns first')
 await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden',timeout:3000})
 await page.keyboard.press('Enter');await tooltip.waitFor()
 await page.keyboard.press('Escape');await page.keyboard.press('Space');await tooltip.waitFor()
 await page.keyboard.press('Shift+Tab');await tooltip.waitFor({state:'hidden',timeout:3000})
 assert(await toggle.evaluate(el=>document.activeElement===el),'ShiftTab from ring reaches legend toggle')
 await page.keyboard.press('Enter');assert(await wide.locator('.chart-items-wrapper').isVisible(),'Enter opens legend')
 await page.keyboard.press('Space');assert(!await wide.locator('.chart-items-wrapper').isVisible(),'Space hides legend')
 await page.keyboard.press('Tab');await page.keyboard.press('Tab');assert(!await wide.evaluate(el=>el.contains(document.activeElement)),'Tab through segment leaves chart')
 await page.keyboard.press('Shift+Tab');assert(await segments.first().evaluate(el=>document.activeElement===el),'ShiftTab from next line returns to ring')
 await page.keyboard.press('Shift+Tab');await page.keyboard.press('ArrowRight');assert(await segments.first().evaluate(el=>document.activeElement===el),'Right returns to ring')
 await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');assert(await segments.first().evaluate(el=>document.activeElement===el),'ShiftTab returns to ring')
 await page.keyboard.press('Escape')
 await page.screenshot({path:screenshotPath('chart-ring-wide.png')})
 const left=page.locator('.chart-row[aria-label="Diagramm: Linker Abschnitt"]')
 await left.scrollIntoViewIfNeeded()
 assert(!await left.locator('.chart-items-wrapper').isVisible(),'split legend initially hidden')
 await left.locator('.chart-legend-toggle').click()
 positions=await layout(left)
 assert(positions.width<520,'split section remains narrow on desktop')
 assert(positions.legend.y>=positions.ring.bottom,'split section stacks despite wide screen')
 await page.screenshot({path:screenshotPath('chart-ring-split.png')})
 await left.locator('.chart-legend-toggle').click()
 // Tooltip Escape must not discard the editor draft; a second Escape closes it.
 await page.mouse.move(0,0)
 await wide.scrollIntoViewIfNeeded();await wide.locator('.chart-edit').focus();await page.keyboard.press('Enter')
 const dialog=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true});await dialog.waitFor();await page.waitForTimeout(400)
 assert(!await dialog.locator('.chart-preview .chart-heading').innerText().then(text=>text.includes('Gesamt')),'preview heading has no repeated total')
 const previewToggle=dialog.locator('.chart-legend-toggle')
 assert(!await dialog.locator('.chart-preview .chart-items-wrapper').isVisible(),'preview starts with hidden legend')
 await previewToggle.focus();await page.keyboard.press('Space')
 assert(await dialog.locator('.chart-preview .chart-items-wrapper').isVisible(),'preview legend can be expanded')
 await page.keyboard.press('Enter')
 assert(!await dialog.locator('.chart-preview .chart-items-wrapper').isVisible(),'preview legend can be collapsed')
 const previewSegments=dialog.locator('[data-ring-segment]')
 await previewSegments.first().focus();await tooltip.waitFor()
 await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden',timeout:3000});assert(await dialog.isVisible(),'first Escape closes tooltip only')
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
 await page.setViewportSize({width:390,height:844})
 await wide.scrollIntoViewIfNeeded();positions=await layout(wide)
 assert(!await wide.locator('.chart-items-wrapper').isVisible(),'mobile remains compact')
 assert(positions.ring.right<390,'mobile ring fits')
 const ring=wide.locator('.chart-ring svg'),box=await ring.boundingBox()
 // Click a painted point, like tapping on a touchscreen.
 await page.mouse.click(box.x+box.width*.7,box.y+box.height*.1536)
 await tooltip.waitFor();assert.equal(await tooltip.locator('strong').innerText(),'Freizeit')
 const tipBox=await tooltip.boundingBox();assert(tipBox.x>=0&&tipBox.x+tipBox.width<=390,'mobile tooltip fits')
 await page.screenshot({path:screenshotPath('chart-ring-mobile.png')})
 await page.keyboard.press('Escape')
 await wide.locator('.chart-legend-toggle').click();positions=await layout(wide)
 assert(positions.legend.y>=positions.ring.bottom,'mobile expanded legend below ring')
 assert.equal(await wide.locator('.chart-item').count(),3,'all sources in expanded legend')
 await wide.locator('.chart-legend-toggle').click()
 console.log('PASS ring details: correct segment hit testing, names/values/percentages, one total, centered details, hidden/collapsible legend on wide and split layouts, mobile tap, arrows, Tab/ShiftTab, Enter/Space and nested Escape')
}

// Run after auditChartRingDetails on a dedicated new fixture. Leaves its first
// legend visible as a saved example; never use a user document for this audit.
export async function auditLegendPersistence(page) {
 await page.setViewportSize({width:1440,height:1100})
 const row=page.locator('.chart-row[aria-label="Diagramm: Breites Diagramm"]')
 const toggle=row.locator('.chart-legend-toggle'),legend=row.locator('.chart-items-wrapper')
 const saved=async action=>{
  const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/remote.php/dav/')&&r.ok())
  await action();return await response
 }
 await row.scrollIntoViewIfNeeded()
 await saved(async()=>{await toggle.focus();await page.keyboard.press('Enter')})
 await legend.waitFor({state:'visible'})
 assert(await toggle.evaluate(el=>document.activeElement===el),'toggle retains focus after document update')
 await saved(()=>page.keyboard.press('Control+z'));await legend.waitFor({state:'hidden'})
 assert(await toggle.evaluate(el=>document.activeElement===el),'undo retains legend focus')
 const response=await saved(()=>page.keyboard.press('Control+Shift+z'));await legend.waitFor({state:'visible'})
 const stored=await (await page.request.get(response.url())).json()
 assert(stored.containers[0].text.includes('"legendVisible":true'),'visibility saved to the actual sheet file')
 assert(!stored.containers[2].text.includes('"legendVisible":true'),'other chart stays independent')
 await page.reload();await row.waitFor();await legend.waitFor({state:'visible'})
 const openEditor=async()=>{
  await row.locator('.chart-edit').focus();await page.keyboard.press('Enter')
  const dialog=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true})
  await dialog.waitFor();await page.waitForTimeout(400);return dialog
 }
 let dialog=await openEditor()
 assert(await dialog.locator('.chart-preview .chart-items-wrapper').isVisible(),'preview uses saved visibility')
 await dialog.locator('.chart-legend-toggle').click()
 await dialog.getByRole('button',{name:'Abbrechen',exact:true}).click();await dialog.waitFor({state:'hidden'})
 assert(await legend.isVisible(),'cancel discards legend draft')
 dialog=await openEditor();await dialog.locator('.chart-legend-toggle').click()
 await saved(()=>dialog.getByRole('button',{name:'Speichern',exact:true}).click())
 await dialog.waitFor({state:'hidden'});await legend.waitFor({state:'hidden'})
 await page.reload();await row.waitFor();assert(!await legend.isVisible(),'collapsed state survives reopening')
 await saved(()=>toggle.click())
 await page.reload();await row.waitFor();await legend.waitFor({state:'visible'})
 console.log('PASS legend persistence: saved file, reopen expanded/collapsed, independent charts, undo/redo with focus, preview cancel/save')
}

export async function auditLegendInteraction(page) {
 await page.setViewportSize({width:1440,height:1100})
 const row=page.locator('.chart-row[aria-label="Diagramm: Breites Diagramm"]')
 await row.scrollIntoViewIfNeeded()
 const toggle=row.locator('.chart-legend-toggle'), entries=row.locator('.chart-legend-entry')
 assert.equal((await toggle.innerText()).trim(),'','toggle is icon only')
 assert.equal(await toggle.getAttribute('aria-label'),'Legende ausblenden','icon has accessible name')
 const geometry=()=>row.evaluate(el=>{
  const legend=el.querySelector('.chart-share-legend').getBoundingClientRect(),ring=el.querySelector('.chart-share-ring').getBoundingClientRect(),button=el.querySelector('.chart-legend-toggle').getBoundingClientRect(),bounds=el.getBoundingClientRect()
  return {width:legend.width,center:legend.x+legend.width/2,ringCenter:ring.x+ring.width/2,buttonTop:button.y-bounds.y,aboveRing:button.bottom<=ring.top,aligned:button.x>=el.querySelector('.chart-info-btn').getBoundingClientRect().right&&Math.abs(button.y-el.querySelector('.chart-info-btn').getBoundingClientRect().y)<2,legendBelow:legend.y>=ring.bottom}
 })
 const before=await geometry()
 assert(before.width<=520&&Math.abs(before.center-before.ringCenter)<2&&before.legendBelow,'bounded legend centered below ring')
 const entryBox=await entries.first().boundingBox()
 assert(Math.abs(entryBox.width-before.width)<2,'legend entries use the full bounded width')
 assert.equal(await entries.first().evaluate(el=>getComputedStyle(el).fontWeight),'400','legend uses normal-weight text')
 assert(before.aboveRing&&before.aligned,'toggle sits right of info above ring')
 await toggle.click();assert(Math.abs((await geometry()).buttonTop-before.buttonTop)<2,'collapsing does not move toggle')
 await toggle.click()
 const tooltip=row.locator('.chart-segment-tooltip'),arcs=row.locator('[data-ring-segment]')
 for(let i=0;i<3;i++) {
  await entries.nth(i).hover();await tooltip.getByText(['Freizeit','Arbeit','Lernen'][i],{exact:true}).waitFor()
  assert.equal(await tooltip.locator('strong').innerText(),['Freizeit','Arbeit','Lernen'][i])
  assert(await arcs.nth(i).evaluate(el=>el.classList.contains('is-active')),'legend highlights matching arc')
 }
 await page.mouse.move(0,0);await tooltip.waitFor({state:'hidden'})
 assert.equal(await row.locator('.chart-ring-center').innerText(),'Gesamt\n6')
 await toggle.focus();await page.keyboard.press('Tab');await page.keyboard.press('Tab')
 assert(await entries.first().evaluate(el=>document.activeElement===el),'Tab reaches first visible legend entry')
 await page.keyboard.press('ArrowDown');assert(await entries.nth(1).evaluate(el=>document.activeElement===el),'Down follows legend entries')
 await page.keyboard.press('End');assert(await entries.last().evaluate(el=>document.activeElement===el),'End reaches last entry')
 await page.keyboard.press('Tab');assert(!await row.evaluate(el=>el.contains(document.activeElement)),'Tab leaves expanded legend')
 await page.keyboard.press('Shift+Tab');assert(await entries.last().evaluate(el=>document.activeElement===el),'reverse Tab returns to legend')
 await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden'})
 await page.keyboard.press('Enter');await tooltip.waitFor()
 await page.keyboard.press('Escape');await page.keyboard.press('Space');await tooltip.waitFor()
 await page.keyboard.press('Home');await page.keyboard.press('ArrowUp')
 assert(await toggle.evaluate(el=>document.activeElement===el),'Up from first entry returns to toggle')
 await page.screenshot({path:screenshotPath('chart-legend-linked-desktop.png')})
 const left=page.locator('.chart-row[aria-label="Diagramm: Linker Abschnitt"]')
 await left.scrollIntoViewIfNeeded()
 if (await left.locator('.chart-legend-toggle').getAttribute('aria-expanded') !== 'true') await left.locator('.chart-legend-toggle').click()
 await left.locator('.chart-legend-entry').first().hover()
 await left.locator('.chart-segment-percent').getByText('0 %',{exact:true}).waitFor()
 assert.equal((await left.locator('.chart-segment-tooltip span').allTextContents()).join(' · '),'0 · 0 %','zero source details visible')
 assert.equal(await left.locator('.chart-ring-fill.is-active').count(),0,'zero source never highlights another segment')
 await left.locator('.chart-legend-entry').nth(1).hover()
 assert(await left.locator('[data-ring-segment]').first().evaluate(el=>el.classList.contains('is-active')),'source mapping survives filtered zero segment')
 await left.locator('.chart-legend-toggle').click()
 await page.setViewportSize({width:390,height:844});await row.scrollIntoViewIfNeeded()
 await entries.nth(1).click();await tooltip.getByText('Arbeit',{exact:true}).waitFor()
 assert.equal(await tooltip.locator('strong').innerText(),'Arbeit','tap links legend to center')
 const mobile=await geometry();assert(mobile.width<=390&&Math.abs(mobile.center-mobile.ringCenter)<2,'mobile legend fits and remains centered')
 assert(mobile.aboveRing&&mobile.aligned,'mobile toggle right of info')
 await page.screenshot({path:screenshotPath('chart-legend-linked-mobile.png')})
 await page.keyboard.press('Escape')
 console.log('PASS legend interaction: linked hover/tap/focus, zero values, icon position, bounded centered layout, Tab/ShiftTab/arrows/Enter/Space/Escape')
}

export async function auditRingMotion(page) {
 await page.setViewportSize({width:1440,height:1100})
 const row=page.locator('.chart-row[aria-label="Diagramm: Breites Diagramm"]')
 await row.scrollIntoViewIfNeeded();await page.mouse.move(0,0);await page.keyboard.press('Escape');await page.waitForTimeout(350)
 const ring=row.locator('.chart-share-ring'), arc=row.locator('[data-ring-segment]').first()
 assert.equal(await row.locator('.chart-legend-actions').count(),0,'no separate icon row')
 assert.equal(await row.locator('.chart-row-heading .chart-legend-toggle').count(),1,'toggle in heading')
 const box=await ring.boundingBox()
 await page.mouse.move(box.x+box.width*.7,box.y+box.height*.1536)
 await page.waitForTimeout(70)
 const width=await arc.evaluate(el=>parseFloat(getComputedStyle(el).strokeWidth))
 assert(width>12&&width<15,'highlight grows gradually instead of jumping')
 await row.locator('.chart-segment-tooltip').getByText('Freizeit',{exact:true}).waitFor()
 await page.waitForTimeout(300)
 await page.mouse.move(0,0);await page.waitForTimeout(60)
 assert(await row.locator('.chart-segment-tooltip').isVisible(),'brief pointer exit keeps details stable')
 await row.locator('.chart-segment-tooltip').waitFor({state:'hidden'})
 await page.emulateMedia({reducedMotion:'reduce'})
 assert.equal(await arc.evaluate(el=>getComputedStyle(el).transitionDuration),'0s','reduced motion disables ring animation')
 await arc.focus();await row.locator('.chart-segment-tooltip').getByText('Freizeit',{exact:true}).waitFor()
 await page.keyboard.press('Escape');await row.locator('.chart-segment-tooltip').waitFor({state:'hidden'})
 await page.emulateMedia({reducedMotion:'no-preference'})
 console.log('PASS ring motion: compact icon spacing, gradual highlight, stable pointer exit, reduced motion and Escape')
}

// Exercise actual app/Nextcloud/system theme selectors without saving user settings.
export async function auditChartColors(page) {
 await page.setViewportSize({width:1440,height:1100})
 const row=page.locator('.chart-row[aria-label="Diagramm: Breites Diagramm"]')
 await row.scrollIntoViewIfNeeded()
 const theme=await page.evaluate(()=>({classes:document.documentElement.className,themes:document.body.getAttribute('data-themes')}))
 const setTheme=async(app, nextcloud=null)=>page.evaluate(({app,nextcloud})=>{
  const html=document.documentElement
  html.classList.remove('cocalculator-theme-light','cocalculator-theme-dark','cocalculator-theme-auto');html.classList.add(`cocalculator-theme-${app}`)
  if(nextcloud===null)document.body.removeAttribute('data-themes');else document.body.setAttribute('data-themes',nextcloud)
 },{app,nextcloud})
 const read=()=>row.evaluate(el=>({
  strokes:[...el.querySelectorAll('[data-ring-segment]')].map(node=>getComputedStyle(node).stroke),
  dots:[...el.querySelectorAll('.chart-dot')].map(node=>({color:getComputedStyle(node).backgroundColor,width:getComputedStyle(node).width})),
  boundaries:[...el.querySelectorAll('.chart-ring-boundary')].map(node=>({stroke:getComputedStyle(node).stroke,events:getComputedStyle(node).pointerEvents})),
 }))
 try {
  if(await row.locator('.chart-legend-toggle').getAttribute('aria-expanded')!=='true')await row.locator('.chart-legend-toggle').click()
  await page.mouse.move(0,0)
  await setTheme('light','dark');const light=await read()
  assert.equal(new Set(light.strokes).size,3)
  assert.deepEqual(light.dots.map(dot=>dot.color),light.strokes,'legend and ring colors agree')
  assert(light.dots.every(dot=>dot.width==='14px'),'larger legend markers')
  assert.equal(light.boundaries.length,3)
  assert(light.boundaries.every(line=>line.events==='none'),'boundaries cannot steal hover or clicks')
  await row.screenshot({path:screenshotPath('chart-colors-light.png')})
  await setTheme('dark','light');const dark=await read()
  assert(dark.strokes.every((stroke,i)=>stroke!==light.strokes[i]),'explicit dark mode uses brighter colors even with a light Nextcloud theme')
  assert.deepEqual(dark.dots.map(dot=>dot.color),dark.strokes)
  await row.screenshot({path:screenshotPath('chart-colors-dark.png')})
  const vision=await page.context().newCDPSession(page)
  for(const type of ['deuteranopia','protanopia','tritanopia']) {
   await vision.send('Emulation.setEmulatedVisionDeficiency',{type})
   await row.screenshot({path:screenshotPath(`chart-colors-${type}.png`)})
  }
  await vision.send('Emulation.setEmulatedVisionDeficiency',{type:'none'});await vision.detach()
  await setTheme('auto','dark');assert.deepEqual((await read()).strokes,dark.strokes)
  await setTheme('auto','light');assert.deepEqual((await read()).strokes,light.strokes)
  await setTheme('auto');await page.emulateMedia({colorScheme:'dark'});assert.deepEqual((await read()).strokes,dark.strokes)
  await page.emulateMedia({colorScheme:'light'});assert.deepEqual((await read()).strokes,light.strokes)
  await setTheme('dark')
  const segments=row.locator('[data-ring-segment]'),tooltip=row.locator('.chart-segment-tooltip')
  await row.locator('.chart-legend-toggle').focus();await segments.first().focus();await tooltip.waitFor()
  await page.keyboard.press('ArrowRight');assert(await segments.nth(1).evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden'})
  await page.keyboard.press('Space');await tooltip.waitFor()
  await page.keyboard.press('Shift+Tab');assert(await row.locator('.chart-legend-toggle').evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Tab');assert(await segments.nth(1).evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Escape')
  await page.mouse.move(0,0)
  await row.locator('.chart-edit').focus();await page.keyboard.press('Enter')
  const dialog=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true});await dialog.waitFor();await page.waitForTimeout(400)
  assert.deepEqual(await dialog.locator('.chart-preview [data-ring-segment]').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).stroke)),dark.strokes,'dark palette also applies in teleported preview')
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
  await page.setViewportSize({width:390,height:844});await row.scrollIntoViewIfNeeded()
  const box=await row.boundingBox();assert(box.x>=0&&box.x+box.width<=390,'dark chart fits mobile')
  await row.screenshot({path:screenshotPath('chart-colors-dark-mobile.png')})
  console.log('PASS chart colors: matching 14px markers, boundaries, explicit/Nextcloud/system light and dark modes, preview, mobile and keyboard')
 } finally {
  await page.evaluate(theme=>{document.documentElement.className=theme.classes;if(theme.themes===null)document.body.removeAttribute('data-themes');else document.body.setAttribute('data-themes',theme.themes)},theme)
  await page.emulateMedia({colorScheme:null});await page.setViewportSize({width:1440,height:1100})
 }
}
