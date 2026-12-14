import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { babelParse, parse as parseComponent } from 'vue/compiler-sfc'

const root = path.resolve(import.meta.dirname, '..')
const config = createRequire(import.meta.url)('../webpack.config.cjs')
const initial = new Set()
const deferred = new Set()

function visit(node, inspect) {
	if (!node || typeof node !== 'object') return
	inspect(node)
	for (const child of Object.values(node)) {
		if (Array.isArray(child)) child.forEach(item => visit(item, inspect))
		else if (child && typeof child === 'object') visit(child, inspect)
	}
}

// Follow the source imports of the actual webpack entry. Dialog markup,
// focus handling, geometry and save behavior are exercised by the NC35 suite.
function checkImports(file, visited) {
	if (visited.has(file) || !/\.(?:js|vue)$/.test(file)) return
	visited.add(file)
	let script = fs.readFileSync(file, 'utf8')
	if (file.endsWith('.vue')) {
		const { descriptor, errors } = parseComponent(script, { filename: file })
		assert.deepEqual(errors, [], file)
		script = [descriptor.script?.content, descriptor.scriptSetup?.content].filter(Boolean).join('\n')
	}
	const ast = babelParse(script, { sourceType: 'module', createImportExpressions: true })
	visit(ast.program, node => {
		if (node.type === 'ImportExpression') {
			if (node.source.type === 'StringLiteral') {
				const target = node.source.value
				deferred.add(target.startsWith('.') ? path.resolve(path.dirname(file), target) : target)
			}
			return
		}
		if (!['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) || !node.source) return
		const specifier = node.source.value
		assert.notEqual(specifier, '@nextcloud/vue', 'Import Nextcloud components individually: ' + file)
		if (visited === initial) {
			assert.ok(!['@codemirror/view', '@codemirror/commands'].includes(specifier),
				'Keep editor UI and history out of the initial sheet reader: ' + file)
		}
		if (specifier.startsWith('.')) checkImports(path.resolve(path.dirname(file), specifier), visited)
	})
}

assert.equal(config.output.publicPath, 'auto', 'Installations can use custom_apps and a URL prefix')
assert.equal(config.entry.files, path.join(root, 'src/files.js'))
checkImports(config.entry.main, initial)
const seen = new Set(initial)
for (const dependency of deferred) {
	if (path.isAbsolute(dependency)) checkImports(dependency, seen)
}
const heavyComponents = ['CalcEditor', 'SettingsPanel', 'TemplateManager', 'ChartDialog', 'HabitDialog', 'VariableInspectorDialog', 'SheetTagsDialog', 'SheetReminderDialog']
for (const name of heavyComponents) {
	const component = path.join(root, 'src', name + '.vue')
	assert.ok(!initial.has(component), name + ' must stay outside the initial editor entry')
	assert.ok(deferred.has(component), name + ' must have a lazy entry point')
}
assert.ok(deferred.has('@nextcloud/dialogs'), 'Toast library must load on demand')
for (const file of fs.readdirSync(path.join(root, 'src')).filter(name => name.endsWith('.vue'))) {
	const source = fs.readFileSync(path.join(root, 'src', file), 'utf8')
	const { descriptor, errors } = parseComponent(source, { filename: file })
	assert.deepEqual(errors, [], file)
	// Vue interpolation escapes worksheet values. A raw-HTML binding would
	// bypass that boundary even in a dialog loaded after startup.
	visit(descriptor.template?.ast, node => {
		if (node.type === 7) assert.notEqual(node.name, 'html', 'Unsafe HTML directive in ' + file)
	})
}
console.log('Frontend import and Vue rendering boundaries passed.')
