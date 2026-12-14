import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

test('malformed Markdown at the document limit cannot monopolize the parser', () => {
	// A subprocess timeout also stops synchronous regex backtracking. The budget
	// is deliberately generous for CI; this is a denial-of-service regression.
	const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
		import assert from 'node:assert/strict'
		import { noteMarkdown } from './src/services/markdown.js'
		import { lineTags, trailingCommentIndex } from './src/services/tags.js'
		for (const source of ['['.repeat(99000), '[x]('.repeat(24000), '\u0060'.repeat(99000)]) {
			assert.equal(noteMarkdown(source).links.length, 0)
			assert.deepEqual(lineTags(source + ' #real').map(tag => tag.name), ['real'])
			assert.equal(trailingCommentIndex(source + ' // comment'), source.length + 1)
		}
	`], { cwd: new URL('..', import.meta.url), timeout: 5000, encoding: 'utf8' })
	assert.equal(result.error, undefined, result.error?.message)
	assert.equal(result.status, 0, result.stderr)
})
