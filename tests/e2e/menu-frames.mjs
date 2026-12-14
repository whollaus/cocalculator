import assert from 'node:assert/strict'

// Start before the interaction so a menu briefly painted at (0, 0) is observable.
export async function observeMenuOpening(page, selector) {
	const trace = await page.evaluateHandle(selector => {
		const trace = { frames: [], id: 0 }
		function sample() {
			const menu = document.querySelector(selector)
			if (menu) {
				const panel = menu.closest('.v-popper__popper') || menu
				const style = getComputedStyle(panel)
				const rect = panel.getBoundingClientRect()
				if (rect.width && rect.height && style.visibility === 'visible' && Number(style.opacity) > 0) {
					const viewport = window.visualViewport
					const fullScreen = panel.classList.contains('cocalculator-mobile-sheet') && viewport
						&& Math.abs(rect.x - viewport.offsetLeft) <= 1 && Math.abs(rect.y - viewport.offsetTop) <= 1
						&& Math.abs(rect.width - viewport.width) <= 1 && Math.abs(rect.height - viewport.height) <= 1
					trace.frames.push({ x: rect.x, y: rect.y, fullScreen, placement: panel.getAttribute('data-popper-placement') })
				}
			}
			trace.id = requestAnimationFrame(sample)
		}
		sample()
		return trace
	}, selector)
	return async () => {
		const frames = await trace.evaluate(async trace => {
			await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
			cancelAnimationFrame(trace.id)
			return trace.frames
		})
		await trace.dispose()
		assert.ok(frames.length, 'Expected visible frames for ' + selector)
		const settled = frames.at(-1)
		for (const frame of frames) {
			assert.ok(frame.fullScreen || (frame.placement !== '' && (Math.abs(frame.x) > 1 || Math.abs(frame.y) > 1)),
				'Menu painted before positioning: ' + selector + ' ' + JSON.stringify(frame))
			assert.ok(Math.abs(frame.x - settled.x) <= 1 && Math.abs(frame.y - settled.y) <= 1,
				'Menu moved during opening: ' + selector + ' ' + JSON.stringify([frame, settled]))
		}
	}
}
