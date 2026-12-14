import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export function summarizeCapture(csv, fps) {
	if (!Number.isFinite(fps) || fps <= 0) throw new Error('Provide the measured camera frame rate in frames per second.')
	const [header, ...records] = csv.trim().split(/\r?\n/)
	if (header !== 'kind,key_frame,visible_frame') throw new Error('Expected kind,key_frame,visible_frame.')
	const frames = { text: [], formula: [] }
	for (const [index, record] of records.entries()) {
		const match = /^(text|formula),(\d+),(\d+)$/.exec(record)
		if (!match) throw new Error('Invalid or incomplete observation on line ' + (index + 2))
		const first = Number(match[2]), last = Number(match[3])
		if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last < first) throw new Error('Invalid frame order on line ' + (index + 2))
		frames[match[1]].push(last - first)
	}
	const report = { fps, targetMs: 16, trials: {} }
	for (const [kind, intervals] of Object.entries(frames)) {
		if (!intervals.length) throw new Error('Missing observations for ' + kind)
		intervals.sort((a, b) => a - b)
		const p95 = intervals[Math.ceil(intervals.length * 0.95) - 1]
		// Each first-observed transition lies somewhere in the preceding frame
		// interval. The difference therefore carries one frame of uncertainty.
		const lower = Math.max(0, p95 - 1) * 1000 / fps
		const upper = (p95 + 1) * 1000 / fps
		report.trials[kind] = {
			count: intervals.length, p95Ms: p95 * 1000 / fps, lowerMs: lower, upperMs: upper,
			observation: upper < 16 ? 'below target' : lower >= 16 ? 'at or above target' : 'unresolved at this frame rate',
		}
	}
	return report
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	try {
		const [fps, csv] = process.argv.slice(2)
		if (!csv) throw new Error('Usage: node tests/physical-latency.mjs <camera-fps> <observations.csv>')
		console.log(JSON.stringify(summarizeCapture(await readFile(csv, 'utf8'), Number(fps)), null, 2))
	} catch (error) {
		console.error(error.message)
		process.exitCode = 1
	}
}
