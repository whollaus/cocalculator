import { translate as t } from '@nextcloud/l10n'
import { calculate, expressionVariableReferences, reservedVariableName } from '../engine.js'
import { snapshotDocument, validateDocument, serializeDocument } from '../document.js'
import { binding, definitionsByArea, rewriteWidgetVariables, variableEditAreas } from './variable-bindings.js'
import { mapInlineEdits } from './inline-annotations.js'

const calculationKinds = new Set(['definition', 'calculation', 'subtotal', 'total', 'tag-summary', 'bar'])
const valueIdentity = row => row.value ? JSON.stringify([row.value.n.toString(), row.value.unit, row.value.percent, row.value.kind, row.value.text, row.value.seconds?.toString()]) : null
const location = (area, row, count) => count > 1
	? t('cocalculator', 'Row {line} ({alias})', { line: row.index + 1, alias: area.alias }, { escape: false })
	: t('cocalculator', 'Row {line}', { line: row.index + 1 })

// A broken expression has no AST. Refuse a potentially affected rename instead
// of silently leaving its callers behind. Strings, fields and function names
// cannot be variable uses, even in unfinished expressions.
function mayUseDefinition(expression, alias, targetAlias, name) {
	if (/^(?:balken|bar)\s*\(/iu.test(expression)) {
		for (const match of expression.matchAll(/\{([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?)\}/gu)) if (match[1] === `${targetAlias}.${name}` || alias === targetAlias && match[1] === name) return true
	}
	const tokens = /"(?:\\.|[^"\\])*"?|[@?]\{[^}]*\}?|[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?/gu
	for (const match of expression.matchAll(tokens)) {
		const token = match[0]
		if (/^["@?]/.test(token) || /^\s*\(/.test(expression.slice(match.index + token.length))) continue
		if (token === `${targetAlias}.${name}` || alias === targetAlias && token === name) return true
	}
	return false
}

/** Rename one stable definition and its actual AST-bound callers atomically. */
export function planVariableRename(document, { containerId, lineId, name }, context = {}) {
	const candidate = snapshotDocument(document)
	const now = context.now || new Date()
	const before = variableEditAreas(calculate(candidate.containers, candidate.settings, { now, currencyRates: candidate.currencyRates }))
	const area = before.find(item => item.id === containerId)
	const target = area?.rows.find(row => row.id === lineId && row.name)
	if (!target) throw new Error(t('cocalculator', 'This variable no longer exists.'))
	const nextName = String(name ?? '').trim()
	if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(nextName)) throw new Error(t('cocalculator', 'Start with a letter or _. Digits are allowed after the first character. Spaces are not allowed.'))
	if (nextName === target.name) throw new Error(t('cocalculator', 'Enter a new name.'))
	if (area.rows.filter(row => row.name === target.name).length !== 1) throw new Error(t('cocalculator', '“{name}” is defined more than once. Resolve the name conflict first.', { name: target.name }, { escape: false }))
	if (area.rows.some(row => row.name === nextName || row.inputs?.some(field => field.title.trim().toLowerCase() === nextName.toLowerCase()))) throw new Error(t('cocalculator', '“{name}” is already used in this area.', { name: nextName }, { escape: false }))
	if (reservedVariableName(nextName)) throw new Error(t('cocalculator', '“{name}” is used by a function or unit. Choose a different name.', { name: nextName }, { escape: false }))
	const definitions = definitionsByArea(before)
	const edits = new Map([[lineId, [{ from: target.nameFrom, to: target.nameFrom + target.name.length, insert: nextName }]]])
	const signatures = new Map()
	let referenceCount = 0
	for (const scope of before) for (const row of scope.rows) {
		if ((!calculationKinds.has(row.kind) && !row.listValue) || !row.expression) continue
		let references
		try { references = expressionVariableReferences(row.expression, candidate.settings) } catch {
			if (mayUseDefinition(row.expression, scope.alias, area.alias, target.name) || mayUseDefinition(row.expression, scope.alias, area.alias, nextName)) throw new Error(t('cocalculator', '{row} contains an incomplete calculation. Complete it before renaming the variable.', { row: location(scope, row, before.length) }, { escape: false }))
			continue
		}
		signatures.set(row.id, references.map(reference => binding(definitions, scope.alias, reference.name)?.id || `unbound:${reference.name}`))
		for (const reference of references) {
			if (binding(definitions, scope.alias, reference.name)?.id !== lineId) continue
			const insert = reference.name.includes('.') ? `${area.alias}.${nextName}` : nextName
			const changes = edits.get(row.id) || []
			changes.push({ from: row.expressionFrom + reference.from, to: row.expressionFrom + reference.to, insert })
			edits.set(row.id, changes)
			referenceCount++
		}
	}
	const changedAreas = []
	for (const container of candidate.containers) {
		let changed = false
		container.text = container.text.split('\n').map((source, index) => {
			const id = container.lineIds[index], changes = edits.get(id)
			if (!changes) {
				const next = rewriteWidgetVariables(source, id, edits)
				if (next !== source) changed = true
				return next
			}
			changed = true
			if (container.inlineNotes?.[id]) container.inlineNotes[id] = mapInlineEdits(container.inlineNotes[id], source, changes)
			for (const edit of [...changes].sort((a, b) => b.from - a.from)) source = source.slice(0, edit.from) + edit.insert + source.slice(edit.to)
			return source
		}).join('\n')
		if (changed) changedAreas.push(container.id)
	}
	validateDocument(candidate)
	serializeDocument(candidate)
	const after = variableEditAreas(calculate(candidate.containers, candidate.settings, { now, currencyRates: candidate.currencyRates }))
	const nextDefinitions = definitionsByArea(after)
	for (let index = 0; index < before.length; index++) {
		for (const [position, row] of before[index].rows.entries()) {
			const next = after[index].rows[position]
			const where = location(before[index], row, before.length)
			if (row.kind !== next.kind || Boolean(row.error) !== Boolean(next.error) || valueIdentity(row) !== valueIdentity(next)) throw new Error(t('cocalculator', 'This name would change {row}. Choose a different name.', { row: where }, { escape: false }))
			if (!signatures.has(row.id)) continue
			let nextSignature
			try { nextSignature = expressionVariableReferences(next.expression, candidate.settings).map(reference => binding(nextDefinitions, after[index].alias, reference.name)?.id || `unbound:${reference.name}`) } catch { throw new Error(t('cocalculator', 'This name would change {row}. Choose a different name.', { row: where }, { escape: false })) }
			if (JSON.stringify(signatures.get(row.id)) !== JSON.stringify(nextSignature)) throw new Error(t('cocalculator', 'This name would change another reference in {row}. Choose a different name.', { row: where }, { escape: false }))
		}
	}
	return { containers: candidate.containers, fromName: target.name, name: nextName, referenceCount, changedAreas, lineId, containerId }
}
