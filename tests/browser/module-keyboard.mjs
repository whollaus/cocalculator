import assert from 'node:assert/strict'
import { waitForSheetSave } from '../presentation-controls.mjs'
import { createDocument, setContainerText } from '../../src/document.js'
import { readHabitSource, writeHabitSource, toISODate } from '../../src/services/habit-rows.js'
import { emptyChart, chartSource } from '../../src/services/chart-rows.js'

// Upload this as a NEW local test sheet. Never replace an existing user sheet.
export function keyboardFixture() {
 const doc = createDocument()
 doc.title = 'Tastaturprüfung – Diagramme und Tracker'
 const today = toISODate(new Date()), prior = toISODate(new Date(Date.now() - 8 * 86400000))
 const tracker = (title, count, numeric) => writeHabitSource({ title, entries: count ? [0, 0, 0] : { [today]: numeric ? 12 : 1, [prior]: numeric ? 6 : 1 }, options: { mode: count ? 'count' : 'week', valueType: numeric ? 'number' : 'check', unit: numeric ? 'km' : 'Tage', target: numeric ? 20 : 5 } })
 const lines = [tracker('Kalender Häkchen', false, false), tracker('Kalender Zahlen', false, true), tracker('Liste Häkchen', true, false), tracker('Liste Zahlen', true, true)]
 setContainerText(doc.containers[0], lines.join('\n'))
 const ids = doc.containers[0].lineIds
 const base = { ...emptyChart(), sources: [{ id: ids[0] }], title: 'Vergleich' }
 lines.push(chartSource(base), chartSource({ ...base, title: 'Anteile', mode: 'share' }), chartSource({ ...base, title: 'Fortschritt', mode: 'progress' }), chartSource({ ...base, title: 'Zeiträume', periods: ['woche', 'vorwoche'] }), '// Ende der Tastaturprüfung')
 setContainerText(doc.containers[0], lines.join('\n'), [...ids, ...lines.slice(4).map(() => crypto.randomUUID())])
 return doc
}

export async function auditModuleKeyboard(page, { dialogs = true, inspectMobileDialog } = {}) {
 const errors = []
 page.on('pageerror', error => errors.push(error.message))
 const active = loc => loc.evaluate(el => el === document.activeElement)
 const press = async (loc, key) => { await loc.focus(); await page.keyboard.press(key) }
 const settled = async dialog => { await dialog.waitFor(); await page.waitForTimeout(400) }
 const chart = page.locator('.chart-row').first()
 const habits = page.locator('.cocalculator-habit-row')
 await chart.waitFor({ timeout: 30000 })
 await page.waitForTimeout(500)

 // Exercise the entire focus trap both ways, not just each component in isolation.
 async function tabCycle(dialog) {
  // A pointer left over a changing preview can open a hover tooltip and
  // temporarily suppress the modal close button while collecting tab stops.
  await page.mouse.move(0, 0); await page.waitForTimeout(200)
  const controls = await dialog.evaluate(el => [...el.querySelectorAll('input, select, textarea, button, a[href], summary, [tabindex]')].filter(e => e.tabIndex >= 0 && !e.disabled && e.checkVisibility({ visibilityProperty: true }) && (!e.closest('details:not([open])') || e.matches('details > summary'))).map((e, i) => {
   e.dataset.keyboardAudit = String(i)
   return { id: String(i), name: e.getAttribute('aria-label') || e.textContent.trim().slice(0, 45) || e.type }
  }))
  assert(controls.length > 2, 'dialog has controls')
  const start = dialog.locator('[data-keyboard-audit="0"]')
  for (const key of ['Tab', 'Shift+Tab']) {
   await start.focus()
   const seen = new Set(['0'])
   for (let i = 0; i < controls.length * 5 + 10; i++) {
    const leavingTooltip = await page.evaluate(() => Boolean(document.activeElement.closest('.chart-change-indicator, .chart-share-bar, .chart-ring, .chart-legend-entry')))
    await page.keyboard.press(key)
    // Segment tooltips keep Escape for 220 ms after blur. Let that guard release
    // before checking the modal's recreated close button and its Tab position.
    if (leavingTooltip) await page.waitForTimeout(300)
    assert(await dialog.evaluate(el => el.contains(document.activeElement)), `${key} stays inside dialog`)
    const id = await page.evaluate(controls => {
     const el = document.activeElement
     if (el.dataset.keyboardAudit !== undefined) return el.dataset.keyboardAudit
     // NcModal recreates its close button when the innermost tooltip releases
     // Escape handling; identify that replacement by its accessible name.
     const name = el.getAttribute('aria-label') || el.textContent.trim().slice(0, 45) || el.type
     const matches = controls.filter(control => control.name === name)
     return matches.length === 1 ? matches[0].id : undefined
    }, controls)
    seen.add(id)
    if (id === '0') break
   }
   assert.deepEqual(controls.filter(c => !seen.has(c.id)), [], `${key} reaches all controls`)
  }
 }
 async function checkTrackerHover(cell) {
  await cell.hover()
  const actual = await cell.evaluate(async el => {
   const probe = document.createElement('span')
   probe.style.color = 'var(--color-main-text)'
   el.after(probe)
   const expected = getComputedStyle(probe).color
   probe.remove()
   getComputedStyle(el).outlineColor
   await Promise.all(el.getAnimations().map(animation => animation.finished))
   const css = getComputedStyle(el)
   return { expected, color: css.outlineColor, style: css.outlineStyle }
  })
  assert.equal(actual.style, 'solid')
  assert.equal(actual.color, actual.expected)
 }
 async function titleAndCards(dialog, tracker, mobile) {
  const title = dialog.locator(tracker ? '.habit-dialog-title' : '.chart-dialog-title').getByRole('textbox', { name: tracker ? 'Beschriftung' : 'Beschriftung (optional)', exact: true })
  const group = tracker ? dialog.getByRole('radiogroup', { name: 'Art des Trackers' }) : dialog.locator('fieldset').filter({ has: page.locator('input[name="chart-scope"]') })
  const cards = tracker ? group.getByRole('radio') : group.locator('input')
  await title.focus(); await page.keyboard.press('ArrowDown'); assert(await active(cards.first()), 'title Down enters choices')
  await page.keyboard.press('ArrowUp'); assert(await active(title), 'choice Up returns title')
  await page.keyboard.press('Tab'); assert(await active(cards.first()), 'title Tab enters choices')
  await page.keyboard.press('Shift+Tab'); assert(await active(title), 'ShiftTab returns title')
  await cards.first().focus(); await page.keyboard.press(mobile ? 'ArrowDown' : 'ArrowRight'); assert(await active(cards.nth(1)), 'arrows follow rendered layout')
  await page.keyboard.press(mobile ? 'ArrowUp' : 'ArrowLeft'); assert(await active(cards.first()), 'arrows return spatially')
  await press(cards.nth(1), 'Enter')
  assert(tracker ? await cards.nth(1).getAttribute('aria-checked') === 'true' : await cards.nth(1).isChecked(), 'Enter selects')
  await press(cards.first(), 'Space')
  assert(tracker ? await cards.first().getAttribute('aria-checked') === 'true' : await cards.first().isChecked(), 'Space selects')
  await title.fill('Entwurf prüfen')
  await title.evaluate(el => el.setSelectionRange(4, 4)); await page.keyboard.press('ArrowLeft')
  assert(await active(title), 'caret stays in title'); assert.equal(await title.evaluate(el => el.selectionStart), 3)
  await title.evaluate(el => el.setSelectionRange(0, 0)); await page.keyboard.press('ArrowLeft'); assert(await active(cards.first()), 'boundary leaves title')
 }

 for (const mobile of dialogs ? [false, true] : []) {
  await page.setViewportSize({ width: 1440, height: 1100 })
  await press(chart.locator('.chart-title'), 'End')
  for (const selector of ['.chart-edit', '.chart-add-btn', '.chart-paragraph-btn', '.chart-delete']) { await page.keyboard.press('Tab'); assert(await active(chart.locator(selector)), `chart Tab ${selector}`) }
  for (const selector of ['.chart-paragraph-btn', '.chart-add-btn', '.chart-edit', '.chart-title']) { await page.keyboard.press('Shift+Tab'); assert(await active(chart.locator(selector)), `chart ShiftTab ${selector}`) }
  await press(chart.locator('.chart-add-btn'), 'Enter')
  const add = page.getByRole('dialog', { name: 'Diagramm hinzufügen', exact: true }); await settled(add)
  if (mobile) await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await add.getByRole('button', { name: 'Löschen', exact: true }).count(), 0)
  await tabCycle(add)
  // The current chart form opens directly on the title and scope choices.
  await titleAndCards(add, false, mobile)
  await tabCycle(add)
  await page.keyboard.press('Escape'); await add.waitFor({ state: 'hidden' })
  const addTrigger = chart.locator('.chart-add-btn')
  await page.waitForFunction(button => button === document.activeElement, await addTrigger.elementHandle(), { timeout: 5000 })
  assert(await active(addTrigger), 'chart add restores its trigger before the next keyboard action')


  for (let i = 0; i < 4; i++) {
   const row = page.locator('.chart-row').nth(i)
   await press(row.locator('.chart-edit'), 'Space')
   const edit = page.getByRole('dialog', { name: 'Diagramm bearbeiten', exact: true }); await settled(edit)
   if (mobile && i === 0) await inspectMobileDialog?.('chart-form', edit)
   await tabCycle(edit)
   if (i === 3) {
    await edit.getByRole('combobox', { name: 'Zeiträume vergleichen', exact: true }).selectOption('eigen')
    await tabCycle(edit)
    const swap = edit.locator('.chart-period-swap'); await press(swap, 'Space'); await press(swap, 'Enter')
   }
   await page.keyboard.press('Escape'); await edit.waitFor({ state: 'hidden' })
   await page.waitForFunction(button => button === document.activeElement, await row.locator('.chart-edit').elementHandle())
   assert(await active(row.locator('.chart-edit')), 'chart edit restores its trigger')
  }

  const period = chart.locator('.chart-period-select')
  await period.selectOption('eigen')
  const periodDialog = page.getByRole('dialog', { name: 'Diagramm-Zeitraum', exact: true }); await settled(periodDialog)
  await periodDialog.getByRole('button', { name: 'Speichern', exact: true }).waitFor()
  await tabCycle(periodDialog)
  await page.keyboard.press('Escape'); await periodDialog.waitFor({ state: 'hidden' })
  await page.waitForTimeout(400)
  assert(await active(period), 'period dialog restores dropdown focus')
  console.log(`PASS chart dialogs (${mobile ? "mobile" : "desktop"})`)
  const habit = habits.first()
  await press(habit.locator('.habit-title'), 'End')
  for (const selector of ['.habit-settings-btn', '.habit-info-btn', '.habit-add-btn', '.habit-paragraph-btn', '.habit-delete-btn']) { await page.keyboard.press('Tab'); assert(await active(habit.locator(selector)), `tracker Tab ${selector}`) }
  for (const selector of ['.habit-paragraph-btn', '.habit-add-btn', '.habit-info-btn', '.habit-settings-btn', '.habit-title']) { await page.keyboard.press('Shift+Tab'); assert(await active(habit.locator(selector)), `tracker ShiftTab ${selector}`) }
  for (const existing of [true, false]) {
   await press(habit.locator(existing ? '.habit-settings-btn' : '.habit-add-btn'), existing ? 'Enter' : 'Space')
   const dialog = page.getByRole('dialog', { name: existing ? 'Tracker bearbeiten' : 'Tracker hinzufügen', exact: true })
   await settled(dialog)
   assert.equal(await habits.count(), 4)
   if (!existing) assert.equal(await dialog.getByRole('button', { name: 'Löschen', exact: true }).count(), 0)
   if (mobile && existing) await inspectMobileDialog?.('habit-form', dialog)
   const enable = dialog.getByRole('switch', { name: 'Ziel festlegen' })
   assert.equal(await enable.isChecked(), existing)
   const amount = dialog.locator('#habit-target-value')
   if (existing) {
    assert.equal(await amount.inputValue(), '5')
    await press(enable, 'Space')
   }
   assert.equal(await amount.count(), 0)
   await press(enable, 'Space')
   await page.keyboard.press('Tab')
   assert(await active(amount))
   if (existing) assert.equal(await amount.inputValue(), '5')
   await titleAndCards(dialog, true, mobile)
   const capture = dialog.getByRole('radiogroup', { name: 'Art der Erfassung' }).getByRole('radio')
   await press(capture.nth(1), 'Enter'); assert.equal(await capture.nth(1).getAttribute('aria-checked'), 'true')
   await tabCycle(dialog)
   await press(capture.first(), 'Space'); await tabCycle(dialog)
   await dialog.getByRole('radiogroup', { name: 'Art des Trackers' }).getByRole('radio').nth(1).focus(); await page.keyboard.press('Space'); await tabCycle(dialog)
   if (!existing && mobile) await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click()
   else await page.keyboard.press('Escape')
   await dialog.waitFor({ state: 'hidden' }); await page.waitForTimeout(400)
   const opener = habit.locator(existing ? '.habit-settings-btn' : '.habit-add-btn')
   assert(await active(opener), 'Cancel returns focus to the tracker action')
   assert.equal(await habits.count(), 4)
   if (!existing) {
    await opener.click()
    await settled(dialog)
    const label = dialog.getByRole('textbox', { name: 'Beschriftung', exact: true })
    assert.equal(await label.inputValue(), 'Tracker', 'Cancelled settings are discarded')
    const add = dialog.getByRole('button', { name: 'Hinzufügen', exact: true })
    await label.fill('')
    assert(await add.isDisabled())
    await label.fill('Schwimmen')
    await enable.press('Space')
    await amount.fill('3')
    const [saved] = await Promise.all([
     page.waitForResponse(r => r.ok() && r.request().method() === 'PUT' && r.url().endsWith('.cocalc') && r.request().postData()?.includes('Schwimmen')),
     mobile ? add.click() : add.press('Enter'),
    ])
    const area = (await (await page.context().request.get(saved.url())).json()).containers[0]
    const stored = readHabitSource(area.text.split('\n')[1])
    assert.equal(stored.title, 'Schwimmen')
    assert.equal(stored.options.target, 3)
    await dialog.waitFor({ state: 'hidden' })
    const added = habits.nth(1)
    await added.locator('.habit-day-check:focus').waitFor()
    assert.equal(await habits.count(), 5)
    assert.equal(await added.locator('.habit-title').inputValue(), 'Schwimmen')
    await page.keyboard.press('ControlOrMeta+z')
    await page.waitForFunction(() => document.querySelectorAll('.cocalculator-habit-row').length === 4)
   }
  }
  console.log(`PASS tracker settings (${mobile ? "mobile" : "desktop"})`)
  if (mobile) {
   await habit.locator('.habit-title').focus()
   await habit.locator('.habit-info-btn').click()
  } else {
   await press(habit.locator('.habit-info-btn'), 'Enter')
  }
  const info = page.locator('.cocalculator-habit-info-modal[role="dialog"]'); await settled(info)
  assert(await active(info), 'Opening the tracker analysis focuses the dialog itself')
  assert.equal(await info.locator('tbody tr:focus-within').count(), 0)
  await page.keyboard.press('Tab')
  assert(await active(info.locator('.habit-info-code').first()), 'Tab reaches the first variable')
  await tabCycle(info)
  // Copy actions are keyboard reachable; avoid replacing the user's clipboard.
  assert.equal(await info.getByRole('columnheader').count(), 3)
  await press(info.getByRole('button', { name: 'Abbrechen', exact: true }), 'Enter'); await info.waitFor({ state: 'hidden' })
  await habit.locator('.habit-info-btn:focus').waitFor({ timeout: 2000 })
 }

 await page.setViewportSize({ width: 1440, height: 1100 }); await page.waitForTimeout(400)
 // Cross-row transitions must reach the adjacent row rather than the result gutter.
 const lastChart = page.locator('.chart-row[aria-label="Diagramm: Zeiträume"]')
 const lastChartControl = lastChart.locator('.chart-source-link').last()
 await press(lastChartControl, 'Tab')
 assert(await page.evaluate(() => document.activeElement.classList.contains('cm-content')), 'chart Tab reaches following text row')
 await page.keyboard.press('Shift+Tab'); assert(await active(lastChartControl), 'text ShiftTab returns to chart')
 await press(habits.nth(3).locator('.habit-add-count-btn'), 'Tab'); assert(await active(chart.locator('.chart-title')), 'last tracker control Tab reaches chart')
 // Calendar and list: native Enter/Space toggle exactly once each.
 for (const index of [0, 2]) {
  const row = habits.nth(index), cell = row.locator(index === 0 ? `.habit-day-check[data-iso="${toISODate(new Date())}"]` : '.habit-count-check').first()
  await checkTrackerHover(cell)
  const checked = await cell.evaluate(el => el.classList.contains('is-checked'))
  await press(cell, 'Enter'); await page.waitForTimeout(150)
  assert.notEqual(await cell.evaluate(el => el.classList.contains('is-checked')), checked, 'Enter toggles cell '+index)
  await press(cell, 'Space'); await page.waitForTimeout(150)
  assert.equal(await cell.evaluate(el => el.classList.contains('is-checked')), checked, 'Space toggles cell back')
  await press(cell, 'ArrowRight'); assert(!await active(cell), 'Right moves to next cell')
  await page.keyboard.press('ArrowLeft'); assert(await active(cell), 'Left returns to cell')
 }
 for (const index of [1, 3]) {
  const row = habits.nth(index), cell = row.locator(index === 1 ? `.habit-day-check[data-iso="${toISODate(new Date())}"]` : '.habit-count-check').first()
  await press(cell, 'Enter')
  const input = row.locator('.habit-day-inline-input'); await input.waitFor(); await input.fill('123')
  await input.evaluate(el => el.setSelectionRange(2, 2)); await page.keyboard.press('ArrowLeft'); assert(await active(input), 'number caret stays in field'); assert.equal(await input.evaluate(el => el.selectionStart), 1)
  await page.keyboard.press('Escape'); await input.waitFor({ state: 'hidden' }); assert(await active(cell), 'numeric Escape restores cell focus')
  await press(cell, 'Space'); await input.waitFor()
  await page.keyboard.press('Tab'); assert(await active(input), 'numeric Tab reaches next value')
  await page.keyboard.press('Shift+Tab'); assert(await active(input), 'numeric ShiftTab returns to value')
  const editing = row.locator('.habit-day-check.is-editing')
  assert(await editing.evaluate((el, expected) => expected === null ? el.dataset.index === '0' : el.dataset.iso === expected, index === 1 ? toISODate(new Date()) : null), 'numeric reverse returns correct cell')
  await input.evaluate(el => el.setSelectionRange(el.value.length, el.value.length)); await page.keyboard.press('ArrowRight'); assert(await active(input), 'numeric boundary Right reaches next value')
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Enter'); assert(await active(input), 'numeric Enter reaches next value')
  await page.keyboard.press('Escape'); await input.waitFor({ state: 'hidden' })
 }
 const calendar = habits.first()
 await press(calendar.locator('.habit-calendar-btn'), 'Enter')
 const month = page.locator('.cocalculator-habit-month-modal[role="dialog"]'); await settled(month)
 await tabCycle(month)
 for (const selector of ['.month-select', '.year-select']) {
  await month.locator(selector + ' input').click()
  const list = month.getByRole('listbox')
  await list.waitFor()
  await page.keyboard.press('Escape')
  await list.waitFor({ state: 'hidden' })
  assert(await month.isVisible(), 'Escape dismisses the dropdown first')
  await month.locator(selector + ' input').click()
  const options = list.getByRole('option')
  const label = await options.first().innerText()
  await options.first().click()
  assert.equal((await month.locator(selector + ' .vs__selected').innerText()).trim(), label.trim())
 }
 for (const monthName of ['September', 'Dezember']) {
  await month.locator('.month-select input').click()
  await month.getByRole('option', { name: monthName, exact: true }).click()
  for (const width of [1440, 390, 320]) {
   await page.setViewportSize({ width, height: 900 })
   for (const selector of ['.month-select', '.year-select']) {
    const metrics = await month.locator(selector + ' .vs__selected .name-parts__first').evaluate(el => {
     const range = document.createRange()
     range.selectNodeContents(el)
     const text = range.getBoundingClientRect()
     const box = el.getBoundingClientRect()
     const arrow = el.closest('.vs__dropdown-toggle').querySelector('.vs__actions').getBoundingClientRect()
     return { text: el.textContent, available: Math.min(box.right, arrow.left) - box.left, needed: text.width }
    })
    assert.ok(metrics.available + 1 >= metrics.needed, width + 'px: ' + JSON.stringify(metrics))
   }
  }
  await page.setViewportSize({ width: 1440, height: 1100 })
 }
 await checkTrackerHover(month.locator('.habit-day-check').first())
 const next = month.getByRole('button', { name: 'Nächster Monat' })
 const previous = month.getByRole('button', { name: 'Vorheriger Monat' })
 const background = button => button.evaluate(async el => {
  getComputedStyle(el).backgroundColor
  await Promise.all(el.getAnimations().map(animation => animation.finished))
  return getComputedStyle(el).backgroundColor
 })
 assert.equal(await background(next), 'rgba(0, 0, 0, 0)')
 await next.hover()
 assert.notEqual(await background(next), 'rgba(0, 0, 0, 0)')
 const firstDate = () => month.locator('.habit-day-check').first().getAttribute('data-iso')
 const start = await firstDate()
 await press(next, 'Enter'); assert.notEqual(await firstDate(), start)
 await press(previous, 'Space'); assert.equal(await firstDate(), start)
 const days = month.locator('.habit-day-check'); await press(days.nth(7), 'ArrowDown'); assert(await active(days.nth(14)), 'calendar Down moves a week')
 await page.keyboard.press('ArrowUp'); assert(await active(days.nth(7)), 'calendar Up moves a week')
 await page.keyboard.press('ArrowRight'); assert(await active(days.nth(8)), 'calendar Right moves one day')
 await page.keyboard.press('ArrowLeft'); assert(await active(days.nth(7)), 'calendar Left moves one day')
 await page.keyboard.press('Escape'); await month.waitFor({ state: 'hidden' })
 await press(habits.nth(1).locator('.habit-calendar-btn'), 'Enter'); await settled(month)
 // Today is also rendered in the underlying strip: focus must stay in the modal.
 const todayCell = month.locator(`.habit-day-check[data-iso="${toISODate(new Date())}"]`)
 await press(todayCell, 'Space')
 const numeric = month.locator('.habit-day-inline-input'); await numeric.waitFor()
 assert(await active(numeric), 'calendar numeric input receives focus instead of the underlying strip')
 await numeric.fill('999'); await page.keyboard.press('Escape'); await numeric.waitFor({ state: 'hidden' })
 assert(await month.isVisible(), 'first Escape cancels numeric draft, keeps calendar')
 assert(await active(todayCell), 'numeric calendar returns focus')
 await press(month.locator('.habit-day-check').first(), 'Enter'); await numeric.waitFor()
 await page.keyboard.press('Shift+Tab'); await numeric.waitFor({ state: 'hidden' })
 assert(await active(month.locator('.month-select input')), 'first calendar value ShiftTab stays inside modal')
 await press(month.locator('.habit-day-check').last(), 'Enter'); await numeric.waitFor()
 await page.keyboard.press('Tab'); await numeric.waitFor({ state: 'hidden' })
 assert(await active(month.locator('.dialog__actions button')), 'last calendar value Tab reaches Close')
 await page.keyboard.press('Escape'); await month.waitFor({ state: 'hidden' })
 await page.waitForFunction(() => document.querySelectorAll('.cocalculator-habit-row')[1]?.querySelector('.habit-calendar-btn') === document.activeElement, null, { timeout: 2000 })
 const trackerDialog = page.getByRole('dialog', { name: 'Tracker bearbeiten' })
 const enable = trackerDialog.getByRole('switch', { name: 'Ziel festlegen' })
 const amount = trackerDialog.locator('#habit-target-value')
 const openTarget = async () => {
  await press(calendar.locator('.habit-settings-btn'), 'Enter')
  await trackerDialog.waitFor()
 }
 const saveTarget = async () => {
  await trackerDialog.getByRole('button', { name: 'Speichern', exact: true }).click()
  await trackerDialog.waitFor({ state: 'hidden' })
  await waitForSheetSave(page)
  await page.reload()
  await openTarget()
 }
 await openTarget()
 await amount.fill('0')
 assert(await trackerDialog.getByRole('button', { name: 'Speichern', exact: true }).isDisabled())
 await press(enable, 'Space')
 await saveTarget()
 assert.equal(await enable.isChecked(), false)
 assert.equal(await amount.count(), 0)
 await press(enable, 'Space')
 await amount.fill('3')
 await saveTarget()
 assert(await enable.isChecked())
 assert.equal(await amount.inputValue(), '3')
 await trackerDialog.getByRole('button', { name: 'Abbrechen' }).click()
 if (dialogs) {
  const charts = page.locator('.chart-row')
  const count = await charts.count()
  await press(chart.locator('.chart-edit'), 'Enter')
  const edit = page.getByRole('dialog', { name: 'Diagramm bearbeiten', exact: true })
  await edit.getByRole('button', { name: 'Löschen', exact: true }).press('Space')
  await edit.waitFor({ state: 'hidden' })
  assert.equal(await charts.count(), count - 1)
  await page.locator('.calc-editor .cm-content:focus').waitFor()
  await page.keyboard.press('ControlOrMeta+z')
  await charts.nth(count - 1).waitFor()
  assert.equal(await chart.locator('.chart-title').inputValue(), 'Vergleich')
  const lastTracker = habits.last()
  const trackerCount = await habits.count()
  await press(lastTracker.locator('.habit-settings-btn'), 'Enter')
  await trackerDialog.getByRole('button', { name: 'Löschen', exact: true }).press('Enter')
  await trackerDialog.waitFor({ state: 'hidden' })
  await page.locator('.calc-editor .cm-content:focus').waitFor()
  assert.equal(await habits.count(), trackerCount - 1)
  await page.keyboard.press('ControlOrMeta+z')
  await habits.nth(trackerCount - 1).waitFor()
 }
 assert.deepEqual(errors, [], 'no browser errors')
 console.log('PASS '+(dialogs ? 'full module keyboard audit' : 'tracker cell audit')+': cells, numeric navigation/cancellation, calendar arrows and Escape')
}
