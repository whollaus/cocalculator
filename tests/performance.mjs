// Manual, reproducible CPU measurements; no hardware-dependent CI threshold.
// node tests/performance.mjs [absolute-path-to-baseline-engine.js]
import { pathToFileURL } from 'node:url'
import { reactive } from 'vue'
import { calculate, createLineParseCache } from '../src/engine.js'
import { noteMarkdown } from '../src/services/markdown.js'
import { lineTags } from '../src/services/tags.js'

const cache = createLineParseCache(8000)
const engines = { uncached: calculate, cached: containers => calculate(containers, {}, { parseCache: cache }) }
if (process.argv[2]) engines.baseline = (await import(pathToFileURL(process.argv[2]))).calculate
const median = samples => Number(samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)].toFixed(2))
const results = []
for (const rows of [100, 1000]) for (const areas of [1, 4]) {
	const containers = reactive(Array.from({ length: areas }, (_, area) => ({
		id: String(area), alias: `c${area + 1}`,
		text: Array.from({ length: rows }, (_, row) => `Posten ${row}: ${row + 1} EUR * 1,2`).join('\n'),
	})))
	const samples = Object.fromEntries(Object.keys(engines).map(name => [name, []]))
	for (let round = 0; round < 24; round++) {
		// Edit the same single line in both measurements while preserving all
		// cross-area evaluation and result formatting.
		containers[0].text = containers[0].text.replace(/^Posten 0: [^\n]+/, 'Posten 0: ' + (round + 2) + ' EUR * 1,2')
		const entries = Object.entries(engines)
		if (round % 2) entries.reverse()
		for (const [name, run] of entries) {
			const start = performance.now()
			run(containers)
			if (round >= 4) samples[name].push(performance.now() - start)
		}
	}
	results.push({ rows, areas, medianMs: Object.fromEntries(Object.entries(samples).map(([key, values]) => [key, median(values)])) })
}
for (const length of [30000, 100000]) {
	const start = performance.now()
	noteMarkdown('['.repeat(length))
	lineTags('`'.repeat(length) + ' #tag')
	results.push({ malformedCharacters: length, combinedMs: Number((performance.now() - start).toFixed(2)) })
}
console.log(JSON.stringify({ node: process.version, results }, null, 2))
