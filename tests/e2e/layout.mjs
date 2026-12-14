import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function checkGrid(page, directory, stem, { area, probe, geometry } = {}) {
	const tools = process.env.COCALC_GRID_TOOLS
	if (!tools) throw new Error('Set COCALC_GRID_TOOLS to the grid checker directory')
	const { collectLayout } = await import(pathToFileURL(resolve(tools, 'grid-probe.mjs')))
	const layout = await page.evaluate(collectLayout)
	if (area) {
		layout.areas = layout.areas.filter(item => item.name === area)
		layout.probes = layout.probes.filter(item => item.area === area)
		assert.ok(layout.areas.length, 'Missing grid area ' + area)
	}
	if (probe) assert.ok(layout.probes.some(item => item.name === probe), 'Missing grid probe ' + probe)
	const file = new URL(stem + '.json', directory)
	await writeFile(file, JSON.stringify({ ...layout, geometry }, null, 2) + '\n')
	execFileSync('python3', [resolve(tools, 'check-layout.py'), file.pathname], { stdio: 'inherit' })
}
