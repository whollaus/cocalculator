import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { calculate } from '../src/engine.js'
import { createDocument, setContainerText } from '../src/document.js'
import { presetLayout } from '../src/services/area-layout.js'
import { emptyChart, chartSource } from '../src/services/chart-rows.js'

export function largeSheetFixture() {
	const doc = createDocument()
	doc.title = 'Freigabeprüfung Performance ' + Date.now()
	doc.containers = Array.from({ length: 4 }, (_, index) => {
		const area = createDocument().containers[0]
		area.alias = 'c' + (index + 1)
		const rows = Array.from({ length: 1000 }, (_, i) => (i + 1) + ' * 1,2')
		rows[0] = '// Eingabe '
		rows[1] = 'preis = 20'
		rows[2] = 'preis * 2'
		rows[3] = 'tabellenkopf("Posten"; "Betrag")'
		rows[4] = 'tabellenzeile("A"; "10 €")'
		rows[5] = 'tabellensumme()'
		setContainerText(area, rows.join('\n'))
		rows[6] = chartSource({ ...emptyChart(), title: 'Preis', sources: [{ id: area.lineIds[2] }] })
		rows[7] = '@{' + area.lineIds[2] + '} + 1'
		setContainerText(area, rows.join('\n'), area.lineIds)
		return area
	})
	doc.layout = presetLayout(doc.containers.map(area => area.id), 'column')
	return doc
}

function percentile(samples, fraction) {
	const sorted = samples.toSorted((a, b) => a - b)
	return Math.round(sorted[Math.ceil(sorted.length * fraction) - 1] * 100) / 100
}

export async function auditTypingPerformance(page, directory) {
	await page.locator('.cm-content').first().waitFor()
	const assets = await page.evaluate(() => [...new Set(performance.getEntriesByType('resource')
		.map(entry => new URL(entry.name))
		.filter(url => url.origin === location.origin && (url.pathname.includes('/cocalculator/js/') || url.pathname.endsWith('/cocalculator-main.css')))
		.map(url => url.href))])
	const { firstLoad, warmLoad } = await measureAssetCache(page.context().browser(), new URL(page.url()).origin, assets)
	await page.reload()
	const lines = page.locator('.cm-content').first().locator('.cm-line')
	const firstLine = lines.filter({ hasText: /Eingabe/ }).first()
	await firstLine.waitFor()
	assert.match(await firstLine.innerText(), /Eingabe/)
	const surfaces = page.locator('.calculation-surface')
	assert.equal(await surfaces.count(), 4)
	assert.equal(await surfaces.locator(':scope > .area-heading ~ * .cm-editor').count(), 4, 'Each surface must contain its own heading before the editor')
	const cdp = await page.context().newCDPSession(page)
	await cdp.send('Performance.enable')
	const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(metric => [metric.name, metric.value]))
	const dom = await page.evaluate(() => ({
		elements: document.getElementsByTagName('*').length,
		navigationEntries: document.querySelectorAll('.sheet-navigation-item').length,
		renderedEditorLines: document.querySelectorAll('.cm-content > .cm-line').length,
	}))
	if (process.env.COCALC_CPU_PROFILE) {
		await cdp.send('Profiler.enable')
		await cdp.send('Profiler.start')
	}
	const timeline = []
	if (process.env.COCALC_TIMELINE) {
		cdp.on('Tracing.dataCollected', ({ value }) => timeline.push(...value))
		await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,toplevel,blink.user_timing' })
	}
	const task = [], input = [], paint = [], layout = [], styles = [], rowMetrics = {}
	await page.evaluate(() => {
		window.ccLongTasks = []
		window.ccObserver = new PerformanceObserver(list => window.ccLongTasks.push(...list.getEntries().map(entry => Math.round(entry.duration))))
		window.ccObserver.observe({ type: 'longtask' })
	})
	for (const [kind, line, key] of [['plain', firstLine, 'a'], ['formula', lines.filter({ hasText: /preis\s*=/ }).first(), '1']]) {
		if (kind === 'formula') {
			await page.keyboard.press('ControlOrMeta+Home')
			await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
		}
		assert.ok(await line.count(), kind + ' row is missing from the editor viewport: ' + JSON.stringify((await lines.allTextContents()).slice(0, 4)))
		await line.scrollIntoViewIfNeeded()
		await line.click({ position: { x: 24, y: 8 } })
		await page.keyboard.press('End')
		const before = (await line.innerText()).trimEnd()
		const formulaCaret = kind === 'formula' ? await page.evaluateHandle(() => getSelection().focusNode) : null

		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
		for (let i = 0; i < 15; i++) {
			await page.evaluate(({ kind, key }) => {
				window.ccFrame = new Promise(resolve => document.addEventListener('keydown', () => {
					const start = performance.now()
					const surface = document.querySelector('.calculation-surface')
					const typedLine = () => window.getSelection()?.focusNode?.parentElement?.closest('.cm-line')?.textContent
					const previousText = typedLine()
					const result = () => surface.querySelector('.line-result.result-calculation')?.textContent
					const previous = kind === 'formula' ? result() : null
					let updatedMs = null
					const changes = new MutationObserver(() => {
						const text = typedLine()
						if (text === previousText || !text?.trimEnd().endsWith(key) || (kind === 'formula' && result() === previous)) return
						updatedMs = performance.now() - start
						changes.disconnect()
					})
					changes.observe(surface, { subtree: true, childList: true, characterData: true })
					requestAnimationFrame(() => setTimeout(() => {
						changes.disconnect()
						resolve([performance.now() - start, updatedMs])
					}, 0))
				}, { once: true, capture: true }))
			}, { kind, key })
			const traceSelector = process.env.COCALC_SELECTOR_PROFILE && kind === 'plain' && i === 1
			const selectorEvents = []
			if (traceSelector) {
				cdp.on('Tracing.dataCollected', ({ value }) => {
					for (const event of value) if (/Selector.*Stat|InvalidationTracking/i.test(event.name)) {
						const data = event.args?.data
						if (data) selectorEvents.push({ type: event.name, reason: data.reason, nodeName: data.nodeName,
							changedClass: data.changedClass, changedAttribute: data.changedAttribute, subtree: data.subtree })
						else if (event.args?.selector_stats) selectorEvents.push(event.args)
					}
				})
				await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-blink.debug,disabled-by-default-devtools.timeline.invalidationTracking' })
			}
			if (process.env.COCALC_TIMELINE) await page.evaluate(label => performance.mark(label), 'cc-key-' + kind + '-' + i)
			const start = await metrics()
			await page.keyboard.press(key)
			const [frameMs, updatedMs] = await page.evaluate(() => window.ccFrame)
			assert.ok(updatedMs !== null, kind + ' input and its dependent result must reach the editor DOM before the frame probe completes')
			paint.push(frameMs)
			input.push(updatedMs)
			const end = await metrics()
			if (traceSelector) {
				const finished = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve))
				await cdp.send('Tracing.end')
				await finished
				await writeFile(process.env.COCALC_SELECTOR_PROFILE, JSON.stringify(selectorEvents))
			}
			task.push((end.TaskDuration - start.TaskDuration) * 1000)
			if (process.env.COCALC_TIMELINE) await page.evaluate(label => performance.mark(label), 'cc-done-' + kind + '-' + i)
			layout.push((end.LayoutDuration - start.LayoutDuration) * 1000)
			styles.push((end.RecalcStyleDuration - start.RecalcStyleDuration) * 1000)
		}
		const lineRect = await line.boundingBox()
		assert.ok(lineRect && lineRect.y >= 0 && lineRect.y + lineRect.height <= page.viewportSize().height, kind + ' row scrolled out of view during typing')
		const displayed = await line.innerText()
		assert.ok(displayed.trimEnd().startsWith(before) && displayed.trimEnd().endsWith(key.repeat(15)), kind + ' input missed the end of its target row: ' + JSON.stringify(displayed.slice(0, 100)))
		if (kind === 'formula') {
			assert.ok(await formulaCaret.evaluate(node => node !== null && node === getSelection().focusNode),
				'Editing the value must retain the caret text node across result refreshes')
			await formulaCaret.dispose()
			const [{ rows }] = calculate([{ id: 'check', alias: 'c1', text: displayed.trim() + '\npreis * 2' }])
			const dependent = page.locator('.calculation-surface').first().locator('.line-result.result-calculation').first()
			assert.equal(await dependent.textContent(), rows[1].result, 'The dependent result must already reflect the typed variable')
		}
		rowMetrics[kind] = { mainThreadP95: percentile(task.slice(-15), 0.95), keyToDomP95: percentile(input.slice(-15), 0.95), keyToFrameP95: percentile(paint.slice(-15), 0.95) }
	}
	const longTasks = await page.evaluate(() => {
		window.ccLongTasks.push(...window.ccObserver.takeRecords().map(entry => Math.round(entry.duration)))
		window.ccObserver.disconnect()
		return window.ccLongTasks
	})
	for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowDown')
	if (process.env.COCALC_CPU_PROFILE) {
		const { profile } = await cdp.send('Profiler.stop')
		await writeFile(process.env.COCALC_CPU_PROFILE, JSON.stringify(profile))
	}
	if (process.env.COCALC_TIMELINE) {
		const finished = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve))
		await cdp.send('Tracing.end')
		await finished
		// Record timing and event names only. Trace arguments can contain sheet text or request URLs.
		await writeFile(process.env.COCALC_TIMELINE, JSON.stringify(timeline.map(({ name, ts, dur, tid, pid, args }) =>
			({ name, ts, dur, tid, pid, type: name === 'EventDispatch' ? args?.data?.type : undefined }))))
	}
	await cdp.detach()
	// Calibrate the frame clock on this same page after editing. The post-frame
	// latency also includes waiting for the browser to schedule its next frame.
	const frameIntervals = await page.evaluate(() => new Promise(resolve => {
		const samples = []
		let previous
		function sample(now) {
			if (previous !== undefined) samples.push(now - previous)
			previous = now
			if (samples.length === 30) resolve(samples)
			else requestAnimationFrame(sample)
		}
		requestAnimationFrame(sample)
	}))
	// Measure the initial JavaScript entry, measured in decoded bytes.
	const baselineEntryBytes = 2.56 * 1024 * 1024
	const entryReductionPercent = 100 * (1 - firstLoad.entry.decoded / baselineEntryBytes)
	const result = { browser: page.context().browser().version(), areas: 4, rowsPerArea: 1000, keystrokes: 30, cursorMoves: 20,
		firstLoad, warmLoad, entryReductionPercent: Math.round(entryReductionPercent * 100) / 100, cachePolicy: 'Public app assets fetched twice with default HTTP caching in a new browser context, without request interception.', dom, rowMetrics,
		layoutMs: { median: percentile(layout, 0.5), p95: percentile(layout, 0.95) },
		recalculateStyleMs: { median: percentile(styles, 0.5), p95: percentile(styles, 0.95) },
		mainThreadMs: { median: percentile(task, 0.5), p95: percentile(task, 0.95) },
		frameIntervalMs: { median: percentile(frameIntervals, 0.5), p95: percentile(frameIntervals, 0.95) },
		keyToFrameMs: { median: percentile(paint, 0.5), p95: percentile(paint, 0.95) }, longTasks }
	const profilePath = process.env.COCALC_CPU_PROFILE || process.env.COCALC_SELECTOR_PROFILE || process.env.COCALC_TIMELINE
	const output = profilePath ? profilePath + '.timings.json' : new URL('browser-performance.json', directory)
	await writeFile(output, JSON.stringify(result, null, 2) + '\n')
	await checkOffscreenNavigation(page)
	assert.ok(firstLoad.entry.decoded > 0 && entryReductionPercent >= 30, 'Initial entry must shrink by at least 30% from 2.56 MiB')
	assert.ok(Object.values(rowMetrics).every(row => row.mainThreadP95 < 16 && row.keyToDomP95 < 16) && !longTasks.length, 'Large sheet typing exceeded the 16 ms P95 / zero long-task target: ' + JSON.stringify(result))
}

// The compact link for a distant sheet stays in the tab order. On keyboard
// focus it must hand off to the same sheet's native link, including its menu.
async function checkOffscreenNavigation(page) {
	const preview = page.locator('.navigation-sheet-preview > a').last()
	if (!await preview.count()) return
	const name = await preview.textContent()
	await page.keyboard.press('Tab')
	await preview.focus()
	await page.waitForFunction(title => {
		const link = document.activeElement
		return link?.matches('.sheet-navigation-item a.app-navigation-entry-link')
			&& link.textContent.trim() === title
			&& link.closest('.sheet-navigation-item').querySelector('button[aria-haspopup]')
	}, name)
}
async function measureAssetCache(browser, origin, assets) {
	assert.ok(assets.some(url => new URL(url).pathname.endsWith('/cocalculator-main.js')))
	assert.ok(assets.some(url => new URL(url).pathname.endsWith('/cocalculator-main.css')))
	const context = await browser.newContext()
	try {
		const probe = await context.newPage()
		// An inert same-origin resource gives the probe a clean cache without
		// loading the app, executing a bundle, or accessing an account.
		await probe.goto(origin + '/robots.txt')
		const measure = () => probe.evaluate(async urls => {
			performance.clearResourceTimings()
			await Promise.all(urls.map(async url => {
				const response = await fetch(url, { credentials: 'omit' })
				if (!response.ok) throw new Error('Public asset returned HTTP ' + response.status)
				await response.arrayBuffer()
			}))
			const entries = performance.getEntriesByType('resource').filter(entry => urls.includes(entry.name))
			if (entries.length !== urls.length || entries.some(entry => !entry.decodedBodySize)) throw new Error('Incomplete asset timing entries')
			const sizes = items => items.reduce((sum, entry) => ({
				decoded: sum.decoded + entry.decodedBodySize, transferred: sum.transferred + entry.transferSize,
			}), { decoded: 0, transferred: 0 })
			const scripts = entries.filter(entry => new URL(entry.name).pathname.includes('/cocalculator/js/'))
			return { entry: sizes(scripts.filter(entry => new URL(entry.name).pathname.endsWith('/cocalculator-main.js'))),
				scripts: sizes(scripts), stylesheet: sizes(entries.filter(entry => new URL(entry.name).pathname.endsWith('/cocalculator-main.css'))) }
		}, assets)
		const firstLoad = await measure()
		const warmLoad = await measure()
		return { firstLoad, warmLoad }
	} finally { await context.close() }
}
