import './helpers/german-diagnostics.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/engine.js'
import { CODE_LANGUAGES, DEFAULT_CODE_LANGUAGE, codeHighlightRanges, codeLanguageFromQuery, codeSource, highlightCode, readCodeSource, parseFencedCodeBlock, transformFencedCodeBlocks } from '../src/services/code-rows.js'

const area = text => ({ id: 'a', alias: 'c1', text, lineIds: text.split('\n').map((_, index) => `l${index}`) })
const resultOf = text => calculate([area(text)], {})[0]

test('code source keeps the language, the text and an optional note', () => {
	const text = 'echo "hi"\n\techo done'
	assert.equal(DEFAULT_CODE_LANGUAGE, 'plain')
	assert.equal(codeSource('bash', text).includes('\n'), false)
	assert.deepEqual(readCodeSource(codeSource('JavaScript', 'const a = 1')), { language: 'js', text: 'const a = 1', prefix: '', suffix: '' })
	assert.deepEqual(readCodeSource(`  ${codeSource('shell', text)} // intern`), { language: 'shell', text, prefix: '  ', suffix: ' // intern' })
	assert.deepEqual(readCodeSource(codeSource('ruby', 'puts 1')), { language: 'ruby', text: 'puts 1', prefix: '', suffix: '' })
	assert.deepEqual(readCodeSource(codeSource('standard', 'x = 1')), { language: 'plain', text: 'x = 1', prefix: '', suffix: '' })
	assert.equal(readCodeSource('code("php", "echo 1;")').language, 'php')
	for (const source of ['code()', 'code("js")', 'code("unknown", "x")', 'code("js", "x", "y")', 'code("js", "a"', 'Hinweis: code("js", "x")', 'name = code("js", "x")']) {
		assert.equal(readCodeSource(source), null, source)
	}
	assert.equal(codeLanguageFromQuery('php'), 'php')
	assert.equal(codeLanguageFromQuery('javascript'), 'js')
	assert.equal(codeLanguageFromQuery('html'), 'html')
	assert.equal(codeLanguageFromQuery('css'), 'css')
	assert.equal(codeLanguageFromQuery('typescript'), 'ts')
	assert.equal(codeLanguageFromQuery('python'), 'py')
	assert.equal(codeLanguageFromQuery('sql'), 'sql')
	assert.equal(codeLanguageFromQuery('code'), 'plain')
	assert.equal(codeLanguageFromQuery(''), 'plain')
	assert.equal(codeLanguageFromQuery('standard'), 'plain')
	assert.equal(codeLanguageFromQuery('default'), 'plain')
})

test('highlighting covers all supported languages without dropping characters', () => {
	const samples = {
		plain: 'const a = 1 // note\n# comment\n/* block */\n$val = 10',
		html: '<p class="x">Hi</p>\n<!-- n -->',
		css: 'body { color: #fff !important; margin: 0; }',
		js: 'const a = "hi" // note\nlet n = 12',
		ts: 'type Item = string;\ninterface User { name: string; }',
		json: '{\n  "name": "CoCalc",\n  "count": 42,\n  "ok": true\n}',
		php: '<?php\necho $name;',
		sql: 'SELECT id, name FROM users WHERE active = 1 ORDER BY id DESC;',
		py: 'def run():\n    """doc"""\n    return 42',
		shell: 'echo "hi" # note\nls',
		xml: '<root><item id="1">Text</item></root>',
		yaml: 'version: 1\nservices:\n  web:\n    image: nginx # note',
		go: 'package main\nfunc main() {\n\tvar x = 1\n}',
		java: 'public class App {\n\tpublic static void main(String[] args) {}\n}',
		ruby: 'def greet\n\tputs "hello"\nend',
	}
	for (const { id } of CODE_LANGUAGES) {
		const sample = samples[id]
		assert.ok(sample, `Sample exists for language: ${id}`)
		const tokens = highlightCode(id, sample)
		assert.equal(tokens.map(token => token.text).join(''), sample, id)
	}
	const plain = highlightCode('plain', samples.plain)
	assert.ok(plain.some(token => token.type === 'comment'))
	assert.ok(plain.some(token => token.type === 'variable'))

	const css = highlightCode('css', samples.css)
	assert.ok(css.some(token => token.type === 'keyword' && token.text === '!important'))
	assert.ok(css.some(token => token.type === 'number'))

	const ts = highlightCode('ts', samples.ts)
	assert.ok(ts.some(token => token.type === 'keyword' && token.text === 'type'))

	const json = highlightCode('json', samples.json)
	assert.ok(json.some(token => token.type === 'attr' && token.text === '"name"'))
	assert.ok(json.some(token => token.type === 'number' && token.text === '42'))
	assert.ok(json.some(token => token.type === 'keyword' && token.text === 'true'))

	const sql = highlightCode('sql', samples.sql)
	assert.ok(sql.some(token => token.type === 'keyword' && token.text.toLowerCase() === 'select'))

	const py = highlightCode('py', samples.py)
	assert.ok(py.some(token => token.type === 'keyword' && token.text === 'def'))
	assert.ok(py.some(token => token.type === 'string' && token.text === '"""doc"""'))

	const shell = highlightCode('shell', samples.shell)
	assert.ok(shell.some(token => token.type === 'tag' && token.text === 'echo'))
	assert.ok(shell.some(token => token.type === 'string' && token.text === '"hi"'))
	assert.ok(shell.some(token => token.type === 'comment' && token.text === '# note'))

	const html = highlightCode('html', samples.html)
	assert.ok(html.some(token => token.type === 'tag' && token.text === '<p'))
	assert.ok(html.some(token => token.type === 'attr' && token.text === 'class'))
	assert.ok(html.some(token => token.type === 'string' && token.text === '"x"'))

	const js = highlightCode('js', samples.js)
	assert.ok(js.some(token => token.type === 'keyword' && token.text === 'const'))
	assert.ok(js.some(token => token.type === 'number' && token.text === '12'))

	const php = highlightCode('php', samples.php)
	assert.ok(php.some(token => token.type === 'tag' && token.text.toLowerCase() === '<?php'))
	assert.ok(php.some(token => token.type === 'keyword' && token.text === 'echo'))
	assert.ok(php.some(token => token.type === 'variable' && token.text === '$name'))
})

test('highlight ranges stay on one line', () => {
	const text = '<!--\nhi\n-->\n<p>Hi\nthere</p>'
	const ranges = codeHighlightRanges('html', text)
	assert.ok(ranges.length > 0)
	for (const range of ranges) {
		assert.equal(text.slice(range.from, range.to).includes('\n'), false, text.slice(range.from, range.to))
		assert.ok(range.to > range.from)
	}
	const php = '<?php\necho $name;'
	assert.equal(codeHighlightRanges('php', php).map(range => php.slice(range.from, range.to)).join(''), '<?phpecho$name')
})

test('a code row is not calculated and does not change a sum', () => {
	const sheet = resultOf('code("js", "const a = 1")\n10')
	assert.equal(sheet.rows[0].kind, 'code')
	assert.equal(sheet.rows[0].result, '')
	assert.equal(sheet.rows[0].error, undefined)
	assert.equal(sheet.totalText, resultOf('10').totalText)

	const sum = resultOf('10\ncode("php", "echo 1;")\n20\nsubtotal()')
	assert.equal(sum.rows[3].result, resultOf('10\n20\nsubtotal()').rows[2].result)

	const ruby = resultOf('code("ruby", "puts 1")')
	assert.equal(ruby.rows[0].kind, 'code')
	assert.equal(ruby.rows[0].error, undefined)
	assert.equal(ruby.rows[0].result, '')

	const plain = resultOf('code("plain", "x = 1")')
	assert.equal(plain.rows[0].kind, 'code')
	assert.equal(plain.rows[0].error, undefined)
	assert.equal(plain.rows[0].result, '')

	const broken = resultOf('code("unknown", "x")')
	assert.equal(broken.rows[0].kind, 'code')
	assert.equal(broken.rows[0].error, 'Der Code ist ungültig')
	assert.equal(broken.rows[0].result, '!')
})

test('fenced code blocks parse and transform into single code rows', () => {
	const sample = '```\ngit status\ngit add\ngit commit\n```'
	const parsed = parseFencedCodeBlock(sample)
	assert.deepEqual(parsed, {
		language: 'plain',
		text: 'git status\ngit add\ngit commit',
	})

	const bashSample = '```bash\ngit status\ngit add\n```'
	const parsedBash = parseFencedCodeBlock(bashSample)
	assert.deepEqual(parsedBash, {
		language: 'shell',
		text: 'git status\ngit add',
	})

	const gitSample = '```git\ngit checkout main\n```'
	assert.equal(codeLanguageFromQuery('git'), 'shell')
	assert.equal(codeLanguageFromQuery('terminal'), 'shell')
	assert.equal(codeLanguageFromQuery('cli'), 'shell')

	const transformed = transformFencedCodeBlocks('# Start\n```bash\ngit status\ngit add\n```\n10 + 20')
	assert.equal(transformed, `# Start\n${codeSource('shell', 'git status\ngit add')}\n10 + 20`)

	const emptyFence = '```js\n```'
	const parsedEmpty = parseFencedCodeBlock(emptyFence)
	assert.deepEqual(parsedEmpty, {
		language: 'js',
		text: '',
	})
})

