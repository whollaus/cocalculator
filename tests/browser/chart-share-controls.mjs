import { screenshotPath } from '../helpers/screenshot-path.mjs'
import assert from 'node:assert/strict'
import { chartRingFixture } from './chart-ring-details.mjs'
import { readChartSource, chartSource } from '../../src/services/chart-rows.js'
export function chartShareFixture() {
 const doc=chartRingFixture();doc.title='Anteile – gemeinsame Legende und Detailanzeige'
 for(const area of doc.containers.slice(1)) {
  const lines=area.text.split('\n'),config=readChartSource(lines[3]);lines[3]=chartSource({...config,appearance:'bars'});area.text=lines.join('\n')
 }
 return doc
}
export async function auditShareControls(page) {
 await page.setViewportSize({width:1440,height:1100})
 const row=title=>page.locator(`.chart-row[aria-label="Diagramm: ${title}"]`)
 const ring=row('Breites Diagramm'),bar=row('Rechter Abschnitt'),zero=row('Linker Abschnitt')
 await ring.waitFor();await page.waitForTimeout(400)
 const save=async action=>{const pending=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/remote.php/dav/'));await action();const response=await pending;assert(response.ok());await page.waitForTimeout(350);return response}
 const aligned=async chart=>assert(await chart.evaluate(el=>{const info=el.querySelector('.chart-info-btn').getBoundingClientRect(),toggle=el.querySelector('.chart-legend-toggle').getBoundingClientRect();return toggle.x>=info.right&&Math.abs(toggle.y-info.y)<2&&Math.abs(toggle.height-info.height)<2}),'legend icon is directly right of info in the same line')
 const details=async(chart,title,value,percent)=>{
  const tip=chart.locator('.chart-segment-tooltip:visible');await tip.getByText(title,{exact:true}).waitFor()
  assert.equal(await tip.locator('.chart-segment-value').innerText(),value);assert.equal(await tip.locator('.chart-segment-percent').innerText(),percent)
  assert(await tip.evaluate(el=>{const r=[...(el.querySelector('.chart-bar-details') || el).children].filter(n=>!n.hasAttribute('aria-hidden')).map(n=>n.getBoundingClientRect());return r.length===3&&r[1].top>=r[0].bottom&&r[2].top>=r[1].bottom}),'title, value and percent occupy separate lines')
  if(await chart.locator('.chart-share-bar').count()) {
   await page.waitForTimeout(60)
   assert(await chart.locator('.chart-share-bar').evaluate(el=>{
    const track=el.querySelector('svg').getBoundingClientRect(),tip=el.querySelector('[role=tooltip]'),box=tip.getBoundingClientRect(),style=getComputedStyle(tip),segment=el.querySelector('.is-active'),pointer=tip.querySelector('.chart-bar-pointer'),coordinates=pointer.querySelector('path').getAttribute('d').split(' '),point=new DOMPoint(Number(coordinates[4]),Number(coordinates[5])).matrixTransform(pointer.getScreenCTM())
    const anchor=segment?.getBoundingClientRect()
    const placed=tip.dataset.placement==='top'?box.bottom<track.top:box.top>track.bottom
    return placed&&(!anchor||Math.abs(point.x-anchor.x-anchor.width/2)<2)&&style.transform==='none'&&style.boxShadow==='none'&&[...el.querySelectorAll('[data-chart-segment]')].every(n=>getComputedStyle(n).filter==='none')
   }),'bar details point at the active source above or below the bar with unfiltered edges')
  }

 }
 for(const chart of [ring,bar]) {
  console.log('Checking',await chart.getAttribute('aria-label'));await chart.scrollIntoViewIfNeeded();await aligned(chart)
  const toggle=chart.locator('.chart-legend-toggle'),segments=chart.locator('[data-chart-segment]'),legend=chart.locator('.chart-share-legend')
  assert(!await legend.isVisible());assert.equal((await toggle.innerText()).trim(),'')
  await chart.locator('.chart-info-btn').focus();await page.keyboard.press('Tab');assert(await toggle.evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Shift+Tab');assert(await chart.locator('.chart-info-btn').evaluate(el=>document.activeElement===el))
  await page.keyboard.press('ArrowRight');assert(await toggle.evaluate(el=>document.activeElement===el))
  await page.keyboard.press('ArrowRight');assert(await segments.first().evaluate(el=>document.activeElement===el))
  await details(chart,'Freizeit','1','16,7 %')
  await page.keyboard.press('ArrowRight');await details(chart,'Arbeit','2','33,3 %')
  await page.keyboard.press('End');await details(chart,'Lernen','3','50 %')
  await page.keyboard.press('Home');await page.keyboard.press('Escape');await chart.locator('[role=tooltip]').waitFor({state:'hidden'})
  await page.keyboard.press('Enter');await details(chart,'Freizeit','1','16,7 %')
  await page.keyboard.press('Escape');await page.keyboard.press('Space');await details(chart,'Freizeit','1','16,7 %')
  await page.keyboard.press('Shift+Tab');assert(await toggle.evaluate(el=>document.activeElement===el))
  console.log('Segment keys passed; saving legend');const response=await save(()=>page.keyboard.press('Enter'));assert(await legend.isVisible())
  await page.keyboard.press('Tab');assert(await segments.first().evaluate(el=>document.activeElement===el))
  await page.keyboard.press('Tab');assert(await chart.locator('.chart-legend-entry').first().evaluate(el=>document.activeElement===el))
  await page.keyboard.press('ArrowDown');await details(chart,'Arbeit','2','33,3 %')
  assert(await segments.nth(1).evaluate(el=>el.classList.contains('is-active')))
  await page.keyboard.press('Home');await page.keyboard.press('ArrowUp');assert(await toggle.evaluate(el=>document.activeElement===el))
  await save(()=>page.keyboard.press('Space'));assert(!await legend.isVisible())
  console.log('Legend keys passed; checking history');await page.keyboard.press('Control+z');await legend.waitFor({state:'visible'})
  await page.keyboard.press('Control+Shift+z');await legend.waitFor({state:'hidden'})
  await page.waitForTimeout(1100)
  const stored=await(await page.request.get(response.url())).json();assert(stored.containers.some(a=>a.text.includes('diagramm(')))
 }
 console.log('History passed');
 // Actual pointer hit testing, not only focus-driven details.
 await bar.scrollIntoViewIfNeeded()
 const track=bar.locator('.chart-share-track'),box=await track.boundingBox()
 await page.mouse.move(box.x+box.width*.1,box.y+box.height/2);await details(bar,'Freizeit','1','16,7 %')
 await bar.locator('[role=tooltip]').evaluate(el=>el.dataset.stableSurface='yes')
 await page.mouse.move(box.x+box.width*.3,box.y+box.height/2);await details(bar,'Arbeit','2','33,3 %')
 assert.equal(await bar.locator('[role=tooltip]').getAttribute('data-stable-surface'),null,'each source receives an independently positioned tooltip')
 await page.mouse.move(0,0);await bar.locator('[role=tooltip]').waitFor({state:'hidden'})
 await save(()=>zero.locator('.chart-legend-toggle').click());await zero.locator('.chart-legend-entry').first().hover();await details(zero,'Freizeit','0','0 %')
 assert.equal(await zero.locator('.chart-share-segment.is-active').count(),0)
 await save(()=>bar.locator('.chart-legend-toggle').click());await page.reload();await bar.waitFor();assert(await bar.locator('.chart-share-legend').isVisible());assert(!await ring.locator('.chart-share-legend').isVisible())
 // The editor preview shares controls and Escape dismisses only its active details.
 await bar.locator('.chart-edit').focus();await page.keyboard.press('Enter')
 const dialog=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true});await dialog.waitFor();await page.waitForTimeout(400)
 await aligned(dialog);await dialog.locator('[data-chart-segment]').first().focus();await details(dialog,'Freizeit','1','16,7 %')
 await page.keyboard.press('Escape');await dialog.locator('[role=tooltip]').waitFor({state:'hidden'});assert(await dialog.isVisible())
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
 const originalClass=await page.evaluate(()=>document.documentElement.className)
 for(const width of [1440,390]) {
  await page.setViewportSize({width,height:1100})
  for(const dark of [false,true]) {
   await page.evaluate(dark=>{document.documentElement.classList.remove('cocalculator-theme-auto','cocalculator-theme-light','cocalculator-theme-dark');document.documentElement.classList.add(dark?'cocalculator-theme-dark':'cocalculator-theme-light')},dark)
   await bar.scrollIntoViewIfNeeded();await aligned(bar)
   await bar.locator('.chart-legend-entry').nth(1).click();await details(bar,'Arbeit','2','33,3 %')
   const bounds=await bar.locator('[role=tooltip]').boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width)
   const palette=await bar.evaluate(el=>({segments:[...el.querySelectorAll('.chart-share-segment')].map(n=>getComputedStyle(n).fill),dots:[...el.querySelectorAll('.chart-dot')].map(n=>getComputedStyle(n).backgroundColor)}));assert.deepEqual(palette.segments,palette.dots)
   await page.waitForTimeout(250);await page.screenshot({path:screenshotPath(`chart-share-${width}-${dark?'dark':'light'}.png`)})
   await page.keyboard.press('Escape')
  }
 }
 await page.evaluate(value=>{document.documentElement.className=value},originalClass)
 console.log('PASS unified share controls: heading icons, three-line details, ring/bar keyboard and pointer interaction, linked/zero legends, persisted toggle, undo/redo, preview Escape, light/dark and mobile')
}

// Run after auditShareControls on its dedicated fixture. Change only the view.
export async function auditBarPlacement(page) {
 const row=page.locator('.chart-row[aria-label="Diagramm: Rechter Abschnitt"]'),bar=row.locator('.chart-share-bar'),tip=bar.locator('[role=tooltip]')
 for(const width of [1440,390]) {
  await page.setViewportSize({width,height:600});await row.scrollIntoViewIfNeeded()
  for(const index of [0,1,2]) {
   await bar.locator('[data-chart-segment]').nth(index).focus();await tip.waitFor();await page.waitForTimeout(300)
   const position=await bar.evaluate(el=>{const segment=el.querySelector('.is-active').getBoundingClientRect(),panel=el.querySelector('[role=tooltip]').getBoundingClientRect(),arrow=el.querySelector('.chart-bar-pointer'),coordinates=arrow.querySelector('path').getAttribute('d').split(' '),point=new DOMPoint(Number(coordinates[4]),Number(coordinates[5])).matrixTransform(arrow.getScreenCTM());return {anchor:segment.x+segment.width/2,center:panel.x+panel.width/2,arrow:point.x,left:panel.left,right:panel.right}})
   assert(Math.abs(position.anchor-position.center)<2,'tooltip centered on each source segment')
   assert(Math.abs(position.anchor-position.arrow)<2,'arrow points at source center')
   assert(position.left>=0&&position.right<=width,'tooltip fits viewport')
  }
  // Scroll the real containing surface so the bar sits just inside its top edge.
  const scroller=await bar.evaluateHandle(el=>{let node=el.parentElement;while(node){if(/auto|scroll|hidden/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight)return node;node=node.parentElement}throw Error('No scroll surface')})
  // Allow scrolling past the last chart, as in a longer sheet; restore below.
  const padding=await scroller.evaluate(node=>{const previous=node.style.position;if(getComputedStyle(node).position==='static')node.style.position='relative';const space=document.createElement('div');space.dataset.tooltipTestSpace='';space.style.cssText=`position:absolute;top:${node.scrollHeight+500}px;left:0;width:1px;height:1px;pointer-events:none`;node.append(space);return previous})
  await scroller.evaluate((node)=>{const track=node.querySelector('.chart-row[aria-label="Diagramm: Rechter Abschnitt"] .chart-share-track').getBoundingClientRect();node.scrollTop+=track.top-node.getBoundingClientRect().top-30})
  await page.waitForTimeout(200)
  assert.equal(await tip.getAttribute('data-placement'),'bottom','scrolling near top flips below bar')
  const bounds=await tip.boundingBox(),track=await bar.locator('.chart-share-track').boundingBox()
  assert(bounds.y>=track.y+track.height,'tooltip below bar')
  assert(await tip.locator('.chart-bar-pointer').evaluate(el=>el.querySelector('path').getAttribute('d').split(' ')[5]==='0'),'arrow faces upwards')
  await page.screenshot({path:screenshotPath(`chart-tooltip-flipped-${width}.png`)})
  await scroller.evaluate(node=>{node.scrollTop=Math.max(0,node.scrollTop-240)})
  await page.waitForTimeout(200);assert.equal(await tip.getAttribute('data-placement'),'top','scrolling back restores above-bar placement')
  await page.keyboard.press('Escape');await tip.waitFor({state:'hidden'})
  await scroller.evaluate((node,padding)=>{node.querySelector('[data-tooltip-test-space]')?.remove();node.style.position=padding},padding)
  await scroller.dispose()
 }
 await page.setViewportSize({width:1440,height:900});await row.locator('.chart-edit').focus();await page.keyboard.press('Enter')
 const dialog=page.getByRole('dialog',{name:'Diagramm bearbeiten',exact:true});await dialog.waitFor();await page.waitForTimeout(350)
 const preview=dialog.locator('.chart-share-bar');await preview.locator('[data-chart-segment]').first().focus()
 const surface=await preview.evaluateHandle(el=>{for(let n=el.parentElement;n;n=n.parentElement)if(/auto|scroll|hidden/.test(getComputedStyle(n).overflowY)&&n.scrollHeight>n.clientHeight)return n;throw Error('No preview scroll surface')})
 const padding=await surface.evaluate(node=>{const previous=node.style.position;if(getComputedStyle(node).position==='static')node.style.position='relative';const space=document.createElement('div');space.dataset.tooltipTestSpace='';space.style.cssText=`position:absolute;top:${node.scrollHeight+500}px;left:0;width:1px;height:1px;pointer-events:none`;node.append(space);return previous})
 await surface.evaluate(node=>{const track=node.querySelector('.chart-share-track').getBoundingClientRect();node.scrollTop+=track.top-node.getBoundingClientRect().top-30})
 await page.waitForTimeout(200)
 assert.equal(await preview.locator('[role=tooltip]').getAttribute('data-placement'),'bottom','preview also respects its scrolling boundary')
 await page.screenshot({path:screenshotPath('chart-tooltip-flipped-preview.png')})
 await page.keyboard.press('Escape');assert(await dialog.isVisible(),'tooltip Escape retains editor')
 await surface.evaluate((node,padding)=>{node.querySelector('[data-tooltip-test-space]')?.remove();node.style.position=padding},padding);await surface.dispose()
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
 console.log('PASS source-centered tooltip placement, arrow alignment and scroll-driven top/bottom flipping on desktop/mobile and in preview')
}

export function chartBarEdgeFixture() {
 const doc=chartShareFixture();doc.title='Balkendiagramm – kleine Randabschnitte und sanfter Hover'
 const area=doc.containers[2]
 area.text=area.text.replace('Freizeit = 1','Sehr_lange_Bezeichnung_am_linken_Rand = 1').replace('Arbeit = 2','Arbeit = 999998').replace('Lernen = 3','Sehr_lange_Bezeichnung_am_rechten_Rand = 1')
 return doc
}
export async function auditBarEdgesAndMotion(page) {
 const row=page.locator('.chart-row[aria-label="Diagramm: Rechter Abschnitt"]'),bar=row.locator('.chart-share-bar'),tip=bar.locator('[role=tooltip]')
 await row.waitFor()
 const originalClass=await page.evaluate(()=>document.documentElement.className)
 for(const width of [1440,390]) {
  await page.setViewportSize({width,height:1000});await row.scrollIntoViewIfNeeded()
  for(const dark of [false,true]) {
   await page.evaluate(dark=>{document.documentElement.classList.remove('cocalculator-theme-auto','cocalculator-theme-light','cocalculator-theme-dark');document.documentElement.classList.add(dark?'cocalculator-theme-dark':'cocalculator-theme-light')},dark)
   for(const index of [0,2]) {
    await bar.locator('[data-chart-segment]').nth(index).focus();await tip.waitFor();await page.waitForTimeout(350)
    const result=await bar.evaluate(el=>{
     const segment=el.querySelector('.is-active').getBoundingClientRect(),tooltip=el.querySelector('[role=tooltip]').getBoundingClientRect(),arrow=el.querySelector('.chart-bar-pointer'),coordinates=arrow.querySelector('path').getAttribute('d').split(' '),point=new DOMPoint(Number(coordinates[4]),Number(coordinates[5])).matrixTransform(arrow.getScreenCTM())
     let left=0,right=innerWidth
     for(let n=el.parentElement;n;n=n.parentElement)if((/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowX)||n.matches('.cm-content, .chart-preview'))){const r=n.getBoundingClientRect();left=Math.max(left,r.left);right=Math.min(right,r.right)}
     return {left:tooltip.left,right:tooltip.right,clipLeft:left,clipRight:right,anchor:segment.x+segment.width/2,pointer:point.x,center:tooltip.x+tooltip.width/2,segmentWidth:segment.width}
    })
    assert(result.segmentWidth<1,'fixture has subpixel-sized edge segments')
    assert(result.left>=result.clipLeft&&result.right<=result.clipRight,'tooltip stays entirely inside visible horizontal boundaries')
    assert(Math.abs(result.pointer-result.anchor)<.1,'pointer tip stays exactly on tiny source center after shifting')
    assert(Math.abs(result.center-result.anchor)>10,'edge tooltip shifts away from the source to fit')
    await page.screenshot({path:screenshotPath(`chart-tooltip-edge-${width}-${dark?'dark':'light'}-${index}.png`)})
   }
  }
 }
 await page.evaluate(value=>{document.documentElement.className=value},originalClass)
 await page.setViewportSize({width:1440,height:1000});await row.scrollIntoViewIfNeeded()
 await page.keyboard.press('Escape');await page.mouse.move(0,0);await row.locator('.chart-legend-toggle').focus();await page.waitForTimeout(300)
 const segment=bar.locator('[data-chart-segment]').nth(1),track=await bar.locator('.chart-share-track').boundingBox()
 await page.mouse.move(track.x+track.width/2,track.y+track.height/2);await page.waitForTimeout(60)
 const stroke=await segment.evaluate(el=>parseFloat(getComputedStyle(el).strokeWidth));assert(stroke>0&&stroke<2,'segment outline eases in instead of appearing instantly')
 await page.waitForTimeout(250)
 await bar.locator('[data-chart-segment]').first().focus()
 const fade=await tip.evaluate(el=>({className:el.className,duration:getComputedStyle(el).transitionDuration}))
 assert(fade.className.includes('leave-active')&&fade.duration==='0.1s','the old tooltip fades out in place at the same pace as the ring')
 await page.waitForTimeout(350)
 await page.emulateMedia({reducedMotion:'reduce'})
 assert.equal(await segment.evaluate(el=>getComputedStyle(el).transitionDuration),'0s','reduced motion disables highlight animation')
 await page.keyboard.press('ArrowRight');await page.waitForTimeout(50)
 assert.equal(await tip.locator('.chart-bar-details').evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
 await page.keyboard.press('Escape');await tip.waitFor({state:'hidden'})
 await page.emulateMedia({reducedMotion:'no-preference'})
 console.log('PASS tiny left/right sources: visible shifted boxes, precise pointer tips, smooth outlines/details, reduced motion, light/dark and mobile')
}

// Sample visible animation frames, not only the final position after hover.
export async function auditBarLegendTransitions(page) {
 const row=page.locator('.chart-row[aria-label="Diagramm: Rechter Abschnitt"]'),bar=row.locator('.chart-share-bar'),tip=bar.locator('[role=tooltip]'),entries=row.locator('.chart-legend-entry')
 await row.waitFor()
 if(await row.locator('.chart-legend-toggle').getAttribute('aria-expanded')!=='true')await row.locator('.chart-legend-toggle').click()
 const originalClass=await page.evaluate(()=>document.documentElement.className)
 for(const width of [1440,390])for(const dark of [false,true]) {
  await page.setViewportSize({width,height:1100})
  await page.evaluate(dark=>{document.documentElement.classList.remove('cocalculator-theme-auto','cocalculator-theme-light','cocalculator-theme-dark');document.documentElement.classList.add(dark?'cocalculator-theme-dark':'cocalculator-theme-light')},dark)
  await row.scrollIntoViewIfNeeded();await entries.first().hover();await tip.getByText('Freizeit',{exact:true}).waitFor();await page.waitForTimeout(300)
  await bar.evaluate(el=>{
   const roots=new WeakMap(),frames=[],anchors={};let count=0
   el.querySelectorAll('[data-chart-segment]').forEach((segment,i)=>{const r=segment.getBoundingClientRect();anchors[['Freizeit','Arbeit','Lernen'][i]]=r.x+r.width/2})
   const capture=()=>{
    if(!el.__capture)return
    const visible=[]
    for(const panel of el.querySelectorAll('[role=tooltip]')) {
     const style=getComputedStyle(panel)
     if(style.visibility==='hidden'||Number(style.opacity)<.01)continue
     if(!roots.has(panel))roots.set(panel,++count)
     const arrow=panel.querySelector('.chart-bar-pointer'),parts=arrow.querySelector('path').getAttribute('d').split(' '),point=new DOMPoint(Number(parts[4]),Number(parts[5])).matrixTransform(arrow.getScreenCTM()),r=panel.getBoundingClientRect()
     visible.push({root:roots.get(panel),source:panel.dataset.sourceId,label:panel.querySelector('strong').textContent,value:panel.querySelector('.chart-segment-value').textContent,percent:panel.querySelector('.chart-segment-percent').textContent,x:r.x,y:r.y,tip:point.x})
    }
    frames.push(visible);requestAnimationFrame(capture)
   }
   el.__capture={frames,anchors};capture()
  })
  await entries.nth(1).hover();await page.waitForTimeout(35)
  await entries.nth(2).hover();await page.waitForTimeout(350)
  await entries.first().hover();await page.waitForTimeout(350)
  await entries.nth(1).hover();await page.waitForTimeout(350)
  const trace=await bar.evaluate(el=>{const trace=el.__capture;delete el.__capture;return trace})
  const roots=new Map(),expected={Freizeit:['1','16,7 %'],Arbeit:['2','33,3 %'],Lernen:['3','50 %']}
  assert(trace.frames.length>25,'sampled intermediate browser frames')
  for(const frame of trace.frames) {
   assert(frame.length<=1,'old and new tooltip do not overlap')
   for(const panel of frame) {
    assert.deepEqual([panel.value,panel.percent],expected[panel.label],'label/value/percentage always belong to one source')
    assert(Math.abs(panel.tip-trace.anchors[panel.label])<1,'every visible frame points at its own source, never the previous position')
    if(roots.has(panel.root)) {
     const original=roots.get(panel.root)
     assert.equal(panel.source,original.source);assert.equal(panel.label,original.label,'a tooltip never adopts another source')
     assert(Math.abs(panel.x-original.x)<1&&Math.abs(panel.y-original.y)<1,'a fading tooltip stays in place')
    } else roots.set(panel.root,panel)
   }
  }
  assert(roots.size>=3,'separate tooltips were created for subsequent sources')
  await entries.nth(2).hover();await page.waitForTimeout(25);await page.keyboard.press('Escape');await page.waitForTimeout(350)
  assert(!await tip.isVisible(),'Escape cancels pending tooltip entry during a source transition')
 }
 await page.evaluate(value=>{document.documentElement.className=value},originalClass)
 console.log('PASS frame-by-frame legend transitions: separate source lifecycles, fixed exit positions, correctly positioned entry, rapid switching and Escape on desktop/mobile light/dark')
}
