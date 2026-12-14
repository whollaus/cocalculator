import { DOCUMENT_FORMAT, DOCUMENT_VERSION, ENGINE_VERSION, serializeDocument } from '../document.js'
import { calculate } from '../engine.js'

const rowFields = ['lineNotes', 'inlineNotes', 'lineColors', 'tableColors', 'tableBorders', 'tableWidths', 'timers', 'collapsedSections']
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const omit = (object, keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))
function choose(base, local, remote) {
	if (equal(local, remote) || equal(remote, base)) return local
	if (equal(local, base)) return remote
	throw new Error('overlapping edits')
}
function mergeFields(base, local, remote) {
	return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])]
		.map(key => [key, choose(base[key], local[key], remote[key])]).filter(([, value]) => value !== undefined))
}

// Resolve membership before order. If both sides inserted rows, the combined
// neighboring-row constraints must determine a unique sequence.
function mergeOrder(base, local, remote, members) {
	const orders = [base, local, remote].map(ids => ids.filter(id => members.has(id)))
	const [original, left, right] = orders
	if (equal(left, right) || equal(original, right)) return left
	if (equal(original, left)) return right
	const next = new Map([...members].map(id => [id, new Set()]))
	const parents = new Map([...members].map(id => [id, 0]))
	for (const ids of [left, right]) {
		for (let i = 1; i < ids.length; i++) {
			const edges = next.get(ids[i - 1])
			if (!edges.has(ids[i])) {
				edges.add(ids[i])
				parents.set(ids[i], parents.get(ids[i]) + 1)
			}
		}
	}
	const ready = [...members].filter(id => !parents.get(id))
	const result = []
	while (ready.length === 1) {
		const id = ready.pop()
		result.push(id)
		for (const child of next.get(id)) {
			parents.set(child, parents.get(child) - 1)
			if (!parents.get(child)) ready.push(child)
		}
	}
	if (result.length !== members.size) throw new Error('ambiguous order')
	return result
}

function mergeById(base, local, remote, combine) {
	const items = [base, local, remote].map(list => new Map(list.map(item => [item.id, item])))
	const survivors = new Map()
	for (const id of new Set(items.flatMap(map => [...map.keys()]))) {
		const [b, l, r] = items.map(map => map.get(id))
		const value = combine && b && l && r ? combine(b, l, r) : choose(b, l, r)
		if (value) survivors.set(id, value)
	}
	return mergeOrder(...items.map(map => [...map.keys()]), new Set(survivors.keys())).map(id => survivors.get(id))
}

function rows(area) {
	const lines = area.text.split('\n')
	return area.lineIds.map((id, i) => ({
		id, text: lines[i],
		...Object.fromEntries(rowFields.filter(field => Object.hasOwn(area[field] || {}, id)).map(field => [field, area[field][id]])),
	}))
}
function mergeArea(...areas) {
	const result = mergeFields(...areas.map(area => omit(area, ['text', 'lineIds', ...rowFields])))
	const merged = mergeById(...areas.map(rows))
	result.text = merged.map(row => row.text).join('\n')
	result.lineIds = merged.map(row => row.id)
	for (const field of rowFields) {
		result[field] = Object.fromEntries(merged.filter(row => Object.hasOwn(row, field)).map(row => [row.id, row[field]]))
	}
	return result
}

function issues(doc, now) {
	const entries = new Set()
	for (const area of calculate(doc.containers, doc.settings, { now, currencyRates: doc.currencyRates, chartColors: doc.chartColors, sheetTitle: doc.title })) {
		for (const row of area.rows) {
			if (row.error) entries.add(JSON.stringify([row.id, row.error]))
			row.table?.cells?.forEach((cell, index) => {
				if (cell.error) entries.add(JSON.stringify([row.id, index, cell.error]))
			})
		}
	}
	return entries
}

export function mergeSheetRevisions(base, local, remote) {
	try {
		const documents = [base, local, remote]
		if (!documents.every(doc => doc && doc.format === DOCUMENT_FORMAT && doc.version === DOCUMENT_VERSION && doc.engineVersion === ENGINE_VERSION && doc.id === base.id)) {
			return { merged: false, reason: 'incompatible documents' }
		}
		const merged = mergeFields(...documents.map(doc => omit(doc, ['updatedAt', 'containers'])))
		merged.updatedAt = [local.updatedAt, remote.updatedAt].sort().at(-1)
		merged.containers = mergeById(...documents.map(doc => doc.containers), mergeArea)
		// Clone before schema validation, which normalizes older metadata in place.
		const document = JSON.parse(serializeDocument(JSON.parse(JSON.stringify(merged))))
		const now = new Date()
		const existing = new Set([...issues(local, now), ...issues(remote, now)])
		for (const issue of issues(document, now)) {
			if (!existing.has(issue)) return { merged: false, reason: 'new calculation error' }
		}
		return { merged: true, document }
	} catch (error) {
		return { merged: false, reason: error.message }
	}
}
