import { nativeSheetControl } from './presentation-controls.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const traceNames = new Set(['Paint', 'ProxyMain::BeginMainFrame', 'AnimationFrame', 'AnimationFrame::Presentation'])
const captureOrder = [false, true, true, false, true, false, false, true]
const insertionsPerBlock = 20

function observeEdits(surface, kind) {
	const text = kind !== 'formula'
	const native = kind === 'nativeControl' || kind === 'nativeInSheet'
	const container = native ? surface : surface.querySelector(text ? '.cm-content' : '.result-gutter')
	const selector = native ? '[contenteditable]' : text ? '.cm-line' : '.line-result.result-calculation'
	let count = 0
	const targets = []
	const onKey = event => {
		if (event.key === 'Backspace') {
			performance.mark('cc-release-' + count, { startTime: event.timeStamp })
		} else if (event.key === (text ? 'W' : '1')) {
			performance.mark('cc-press-' + ++count, { startTime: event.timeStamp })
		}
	}
	const observer = new MutationObserver(() => {
		if (!count || targets[count - 1]) return
		const target = native ? container : container.querySelector(selector)
		if (text ? target.textContent.trimEnd().endsWith('W') : target.textContent === '402') {
			targets[count - 1] = text ? target : target.closest('.line-result-wrap')
			performance.mark('cc-update-' + count)
		}
	})
	document.addEventListener('keydown', onKey, true)
	observer.observe(container, { subtree: true, childList: true, characterData: true })
	window.ccFrameProbe = {
		targets,
		close() {
			document.removeEventListener('keydown', onKey, true)
			observer.disconnect()
			for (let i = 1; i <= count; i++) {
				for (const type of ['press', 'update', 'release']) performance.clearMarks('cc-' + type + '-' + i)
			}
			delete window.ccFrameProbe
		},
	}
}

// Use the node that actually displayed the changed value. The result gutter
// can replace this node before the next key, so keep its identity per insertion.
async function paintNodeId(cdp, index) {
	const { result } = await cdp.send('Runtime.evaluate', {
		expression: 'window.ccFrameProbe.targets[' + index + ']', objectGroup: 'cc-frame-probe',
	})
	assert.ok(result.objectId, 'Missing updated target for insertion ' + (index + 1))
	const { node } = await cdp.send('DOM.describeNode', { objectId: result.objectId })
	return node.backendNodeId
}

function measureFrame(events, index, nodeId) {
	const mark = type => events.find(e => e.name === 'cc-' + type + '-' + (index + 1))
	const key = mark('press'), update = mark('update'), release = mark('release')
	assert.ok(key && update && release && key.ts <= update.ts && update.ts < release.ts, 'Missing input or DOM transition')
	const mainThread = events.filter(e => e.pid === key.pid && e.tid === key.tid)
	const paint = mainThread.find(e => e.name === 'Paint' && e.args.data.nodeId === nodeId && e.ts >= update.ts && e.ts < release.ts)
	assert.ok(paint, 'No paint of the updated target for insertion ' + (index + 1))
	const main = mainThread.find(e => e.name === 'ProxyMain::BeginMainFrame' && e.ts <= paint.ts && paint.ts < e.ts + e.dur)
	assert.ok(main, 'Target paint is missing its main frame')
	const renders = mainThread.filter(e => e.name === 'AnimationFrame' && e.ph === 'b'
		&& e.args.animation_frame_timing_info.begin_frame_id.sequence_number === main.args.begin_frame_id
		&& e.ts <= paint.ts)
	assert.equal(renders.length, 1, 'Expected one animation frame for target paint')
	const [render] = renders
	const output = mainThread.find(e => e.name === 'AnimationFrame::Presentation' && e.args.id === render.args.id)
	assert.ok(output && output.ts >= paint.ts && output.ts < release.ts, 'Missing presentation feedback before Backspace')
	const ms = event => Number(((event.ts - key.ts) / 1000).toFixed(2))
	return { domMs: ms(update), paintMs: ms(paint), presentationMs: ms(output) }
}

async function measureBlock(page, cdp, area, kind, capture, block) {
	const events = []
	const collect = ({ value }) => {
		for (const event of value) if (traceNames.has(event.name) || event.name.startsWith('cc-')) events.push(event)
	}
	await area.evaluate(observeEdits, kind)
	cdp.on('Tracing.dataCollected', collect)
	try {
		await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing,cc' })
		if (capture) await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: page.viewportSize().width, maxHeight: page.viewportSize().height })
		for (let i = 0; i < insertionsPerBlock; i++) {
			const phase = block * insertionsPerBlock + i
			await delay(115 + 37 * phase % 59)
			await page.keyboard.press(kind === 'formula' ? '1' : 'W')
			await delay(121 + 29 * phase % 67)
			await page.keyboard.press('Backspace')
		}
		await delay(180)
		if (capture) await cdp.send('Page.stopScreencast')
		const finished = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve))
		await cdp.send('Tracing.end')
		await finished
		events.sort((a, b) => a.ts - b.ts)
		const samples = []
		for (let i = 0; i < insertionsPerBlock; i++) samples.push(measureFrame(events, i, await paintNodeId(cdp, i)))
		return samples
	} finally {
		cdp.off('Tracing.dataCollected', collect)
		await page.evaluate(() => window.ccFrameProbe.close())
		await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'cc-frame-probe' })
	}
}

export async function auditFrameFeedback(page, directory, headed, confirmSave) {
	assert.ok(headed, 'Frame feedback requires a visible browser')
	assert.equal(await page.locator('.cm-content').count(), 4)
	await page.bringToFront()
	const cdp = await page.context().newCDPSession(page)
	let frames = 0
	cdp.on('Page.screencastFrame', frame => {
		frames++
		void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
	})
	const report = { browser: page.context().browser().version(), areas: 4, rowsPerArea: 1000,
		method: 'Injected keydown to Chromium presentation feedback for the main frame that painted the changed text line or dependent result wrapper. Both modes use tracing. No physical input or optical measurements.', captureOrder, insertionsPerBlock, trials: {} }
	try {
		for (const kind of ['text', 'formula', 'nativeInSheet', 'nativeControl']) {
			let area = page.locator('.calculation-surface').first()
			let line = area.locator('.cm-line').filter({ hasText: kind === 'text' ? /Eingabe/ : /preis\s*=/ }).first()
			if (kind === 'nativeInSheet') {
				await confirmSave()
				line = await nativeSheetControl(page, area)
				area = line
			}
			if (kind === 'nativeControl') {
				await page.goto('about:blank')
				// Give the native field a stacking context so the paint trace
				// identifies this node independently of the page background.
				await page.setContent('<div contenteditable="true" style="position:relative;z-index:1">Input </div>')
				line = page.locator('[contenteditable]')
				area = line
			}
			await line.click()
			await page.keyboard.press('End')
			const target = kind === 'formula' ? area.locator('.line-result.result-calculation').first() : line
			assert.ok(await target.evaluate(el => {
				const box = el.getBoundingClientRect()
				return box.width > 0 && box.height > 0 && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
			}), 'The measured target must be visible')
			const baseline = await line.innerText()
			const modes = { captureOff: [], captureOn: [] }
			for (const [block, capture] of captureOrder.entries()) {
				const previous = frames
				const samples = await measureBlock(page, cdp, area, kind, capture, block)
				assert.equal(frames > previous, capture)
				assert.equal(await line.innerText(), baseline)
				if (kind === 'formula') assert.equal(await area.locator('.line-result.result-calculation').first().innerText(), '40')
				modes[capture ? 'captureOn' : 'captureOff'].push(...samples)
			}
			report.trials[kind] = Object.fromEntries(Object.entries(modes).map(([name, samples]) => {
				const p95 = field => samples.map(sample => sample[field]).sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]
				return [name, { samples, domP95Ms: p95('domMs'), paintP95Ms: p95('paintMs'), presentationP95Ms: p95('presentationMs') }]
			}))
		}
		await writeFile(new URL('browser-frame-feedback.json', directory), JSON.stringify(report, null, 2) + '\n')
	} finally { await cdp.detach() }
}
