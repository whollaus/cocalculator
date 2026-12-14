import assert from 'node:assert/strict'

export async function nativeSheetControl(page, area) {
	await area.evaluate(el => {
		const row = el.querySelector('.cm-line').getBoundingClientRect()
		const control = document.createElement('div')
		control.id = 'cc-benchmark-control'
		control.contentEditable = 'true'
		control.textContent = 'Input '
		Object.assign(control.style, {
			position: 'fixed', top: row.top + 'px', left: row.left + 'px',
			background: 'white', color: 'black', zIndex: '100000',
			font: getComputedStyle(el.querySelector('.cm-content')).font, minWidth: '80px',
		})
		document.body.appendChild(control)
	})
	return page.locator('#cc-benchmark-control')
}

export async function waitForSheetSave(page) {
	await page.keyboard.press('Control+s')
	// The app cancels beforeunload while edits or uploads are pending.
	await page.waitForFunction(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })), null, { polling: 100 })
}

export async function confirmFixtureSaved(page, fixture, url) {
	await waitForSheetSave(page)
	const response = await page.context().request.get(url)
	assert.ok(response.ok())
	const stored = await response.json()
	assert.deepEqual(stored.containers.map(area => area.text), fixture.containers.map(area => area.text))
}
