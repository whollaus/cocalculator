import { nativeSheetControl } from './presentation-controls.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'

const { PNG } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle')

function pixelMask(first, second, box) {
	const mask = []
	for (let y = Math.ceil(box.y); y < Math.floor(box.y + box.height); y++) {
		for (let x = Math.ceil(box.x); x < Math.floor(box.x + box.width); x++) {
			const i = 4 * (y * first.width + x)
			if (Math.abs(first.data[i] - second.data[i]) > 80) mask.push(i)
		}
	}
	assert.ok(mask.length >= 5, 'The target glyph needs a distinguishable pixel mask')
	return mask
}

function percentile(values, fraction) {
	return values.toSorted((a, b) => a - b)[Math.ceil(values.length * fraction) - 1]
}

export async function auditPresentation(page, directory, headed, confirmSave) {
	const cdp = await page.context().newCDPSession(page)
	const area = page.locator('.calculation-surface').first()
	const lines = area.locator('.cm-content .cm-line')
	await lines.first().waitFor()
	const layerTrial = process.env.COCALC_LAYER_TRIAL === '1'
	const measurePhases = process.env.COCALC_PHASES === '1'
	const containLayout = process.env.COCALC_CONTAIN_LAYOUT === '1'
	if (containLayout) {
		await page.addStyleTag({ content: '#cocalculator-app .editor-wrap { contain: layout; }' })
		assert.equal(await area.locator('.editor-wrap').evaluate(el => getComputedStyle(el).contain), 'layout')
	}
	if (layerTrial) await area.locator('.cm-scroller').first().evaluate(el => { el.style.willChange = 'transform' })

	assert.equal(await page.locator('.cm-content').count(), 4)
	const report = { browser: page.context().browser().version(), headless: !headed, areas: 4, rowsPerArea: 1000,
		method: 'Epoch timestamp of injected keydown to timestamp of first sampled Chromium screencast frame matching the new glyph pixels. PNG frames sampled through CDP, device scale 1. Capture is a browser-output proxy and can add latency. Physical key actuation, scanout and panel response are unmeasured.', trials: {} }
	await page.bringToFront()
	report.frameIntervalMs = await page.evaluate(() => new Promise(resolve => {
		const intervals = []
		let previous
		function tick(time) {
			if (previous !== undefined) intervals.push(time - previous)
			previous = time
			if (intervals.length < 120) requestAnimationFrame(tick)
			else {
				intervals.sort((a, b) => a - b)
				resolve({ median: Number(intervals[59].toFixed(2)), p95: Number(intervals[113].toFixed(2)) })
			}
		}
		requestAnimationFrame(tick)
	}))
	const frames = []
	cdp.on('Page.screencastFrame', frame => {
		void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
		frames.push({ time: frame.metadata.timestamp * 1000, data: frame.data })
	})
	try {
		const kinds = ['text', 'formula']
		if (measurePhases) kinds.push('nativeInSheet')
		kinds.push('nativeControl')
		for (const kind of kinds) {
			const plain = kind !== 'formula'
			let line = lines.filter({ hasText: plain ? /Eingabe/ : /preis\s*=/ }).first()
			if (kind === 'nativeInSheet' || kind === 'nativeControl' && !measurePhases) await confirmSave()
			if (kind === 'nativeInSheet') {
				line = await nativeSheetControl(page, area)
			}
			if (kind === 'nativeControl') {
				await page.goto('about:blank')
				await page.setContent('<div contenteditable="true">Input </div>')
				line = page.locator('[contenteditable]')
			}
			const target = plain ? line : area.locator('.line-result.result-calculation').first()
			const key = plain ? 'W' : '1'
			await line.click()
			await page.keyboard.press('End')
			const baseline = (await target.innerText()).trim()
			if (kind === 'formula') assert.equal(baseline, '40')
			await page.keyboard.press(key)
			if (kind === 'formula') await page.waitForFunction(() => document.querySelector('.line-result.result-calculation')?.textContent === '402')
			else assert.ok((await target.innerText()).trimEnd().endsWith('W'))
			const box = await target.evaluate((el, plain) => {
				const range = document.createRange()
				if (plain) {
					const selection = window.getSelection()
					range.setStart(selection.focusNode, selection.focusOffset - 1)
					range.setEnd(selection.focusNode, selection.focusOffset)
				} else range.selectNodeContents(el)
				const { x, y, width, height } = range.getBoundingClientRect()
				// Exclude the two possible caret positions beside the inserted glyph.
				return { x: x + (plain ? 2 : 0), y, width: width - (plain ? 4 : 0), height }
			}, plain)
			assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= page.viewportSize().width && box.y + box.height <= page.viewportSize().height)
			const captureOptions = { format: 'png', everyNthFrame: 1, maxWidth: page.viewportSize().width, maxHeight: page.viewportSize().height }
			const screenshot = async () => {
				await delay(200)
				const captured = new Promise((resolve, reject) => {
					const timeout = setTimeout(() => reject(new Error('Chromium returned no calibration frame')), 10000)
					cdp.once('Page.screencastFrame', frame => {
						clearTimeout(timeout)
						resolve(frame)
					})
				})
				await cdp.send('Page.startScreencast', captureOptions)
				const { data } = await captured
				await cdp.send('Page.stopScreencast')
				return PNG.sync.read(Buffer.from(data, 'base64'))
			}
			const on = await screenshot()
			await page.keyboard.press('Backspace')
			assert.equal((await target.innerText()).trim(), baseline)
			const off = await screenshot()
			assert.equal(off.width, page.viewportSize().width)
			assert.equal(off.height, page.viewportSize().height)
			const mask = pixelMask(off, on, box)
			await page.evaluate(() => {
				window.ccPixelKeys = []
				window.ccPixelListener = e => window.ccPixelKeys.push({ key: e.key, time: performance.timeOrigin + e.timeStamp })
				document.addEventListener('keydown', window.ccPixelListener, true)
			})
			if (measurePhases) {
				// Result nodes and CodeMirror lines can be replaced during an edit.
				const probe = kind === 'formula' ? area.locator('.result-gutter') : kind === 'text' ? area.locator('.cm-content') : line
				await probe.evaluate((element, kind) => {
					window.ccPixelObserver = new MutationObserver(() => {
						const event = window.ccPixelKeys.at(-1)
						if (!event || event.key === 'Backspace' || event.dom !== undefined) return
						let target = element
						if (kind === 'formula') target = element.querySelector('.line-result.result-calculation')
						if (kind === 'text') target = element.querySelector('.cm-line')
						const value = target?.textContent
						if (kind === 'formula' ? value === '402' : value?.trimEnd().endsWith('W')) {
							event.dom = performance.timeOrigin + performance.now()
						}
					})
					window.ccPixelObserver.observe(element, { subtree: true, childList: true, characterData: true })
				}, kind)
			}
			frames.length = 0
			await cdp.send('Page.startScreencast', captureOptions)
			// Interleave phases independently of the compositor clock. Each insertion
			// gets a new baseline via Backspace; only insertions enter the typing P95.
			for (let i = 0; i < 80; i++) {
				await delay(115 + (37 * i % 59))
				await page.keyboard.press(key)
				await delay(121 + (29 * i % 67))
				await page.keyboard.press('Backspace')
			}
			await delay(180)
			await cdp.send('Page.stopScreencast')
			const keys = await page.evaluate(() => {
				window.ccPixelObserver?.disconnect()
				document.removeEventListener('keydown', window.ccPixelListener, true)
				return window.ccPixelKeys
			})
			assert.equal(keys.length, 160)
			const states = frames.map(({ time, data }) => {
				const image = PNG.sync.read(Buffer.from(data, 'base64'))
				assert.equal(image.width, off.width)
				assert.equal(image.height, off.height)
				const matches = ref => mask.filter(i => Math.abs(image.data[i] - ref.data[i]) < 30).length / mask.length >= 0.9
				return { time, state: matches(on) ? 'edited' : matches(off) ? 'baseline' : 'other' }
			})
			const samples = []
			const keyToDomMs = []
			const domToFrameMs = []
			for (let i = 0; i < keys.length; i += 2) {
				assert.equal(keys[i].key.toLowerCase(), key.toLowerCase())
				assert.equal(keys[i + 1].key, 'Backspace')
				const previous = states.filter(s => s.time < keys[i].time).at(-1)
				assert.equal(previous?.state, 'baseline', kind + ' trial ' + (i / 2 + 1) + ': previous captured pixels must match the unedited glyph')
				const frame = states.find(s => s.state === 'edited' && s.time >= keys[i].time && s.time < keys[i+1].time)
				assert.ok(frame, kind + ' trial ' + (i / 2 + 1) + ': missing frame with edited glyph')
				if (measurePhases) {
					assert.ok(keys[i].dom >= keys[i].time, kind + ': missing target DOM update')
					keyToDomMs.push(Number((keys[i].dom - keys[i].time).toFixed(2)))
					domToFrameMs.push(Number((frame.time - keys[i].dom).toFixed(2)))
				}
				samples.push(Number((frame.time - keys[i].time).toFixed(2)))
			}
			report.trials[kind] = { changedContent: plain ? key : '40 to 402', samplesMs: samples, medianMs: percentile(samples, 0.5), p95Ms: percentile(samples, 0.95) }
			if (measurePhases) Object.assign(report.trials[kind], { keyToDomMs, domToFrameMs })
			frames.length = 0
		}
		const mode = headed ? '-headed' : ''
		const variant = (layerTrial ? '-layer' : '') + (measurePhases ? '-phases' : '') + (containLayout ? '-contain' : '')
		if (layerTrial) report.experiment = 'Active editor scroller with will-change: transform'
		if (containLayout) report.experiment = 'CSS layout containment on each editor wrapper'
		await writeFile(new URL('browser-presentation' + mode + variant + '.json', directory), JSON.stringify(report, null, 2) + '\n')
	} finally { await cdp.detach() }
}
