import { translate as t } from '@nextcloud/l10n'
import { copyInlineNotes } from './inline-annotations.js'
import { copyTimers } from './timer-rows.js'
// Layout refers only to stable area IDs. The canonical container order remains
// independent of presentation, so aliases, variable scope and sums do not change.
const area = containerId => ({ type: 'area', containerId })
const split = (direction, first, second, weights = [1, 1]) => ({ type: 'split', direction, weights, children: [first, second] })
const copy = value => JSON.parse(JSON.stringify(value))
export const MAX_CONTAINERS = 16
const invalid = () => { throw new Error(t('cocalculator', 'Invalid sheet layout.')) }

export function validateLayout(layout, ids) {
	if (!layout || layout.type !== 'tree') invalid()
	const expected = new Set(ids), found = new Set()
	function visit(node, depth = 0) {
		if (!node || depth > MAX_CONTAINERS) invalid()
		if (node.type === 'area') {
			if (!expected.has(node.containerId) || found.has(node.containerId)) invalid()
			found.add(node.containerId)
		} else if (node.type === 'split') {
			if (!['row', 'column'].includes(node.direction) || !Array.isArray(node.children) || node.children.length < 2 || node.children.length > MAX_CONTAINERS
				|| !Array.isArray(node.weights) || node.weights.length !== node.children.length || !node.weights.every(weight => [1, 2, 3].includes(weight))) invalid()
			for (const child of node.children) visit(child, depth + 1)
		} else invalid()
	}
	visit(layout.root)
	if (found.size !== expected.size) invalid()
	return layout
}

export function presetLayout(ids, preset = 'grid') {
	if (!ids.length || ids.length > MAX_CONTAINERS || !['grid', 'row', 'column', 'tabs'].includes(preset)) invalid()
	const join = (nodes, direction) => nodes.length === 1 ? nodes[0] : { type: 'split', direction, weights: nodes.map(() => 1), children: nodes }
	// At most four areas: pair equally sized columns, then stack their rows.
	const nodes = ids.map(area)
	if (preset === 'tabs') {
		return { type: 'tree', mode: 'tabs', root: join(nodes, 'column') }
	}
	const root = preset === 'grid'
		? join(Array.from({ length: Math.ceil(nodes.length / 2) }, (_, i) => join(nodes.slice(i * 2, i * 2 + 2), 'row')), 'column')
		: join(nodes, preset)
	return { type: 'tree', root }
}

export function removeLayoutArea(layout, id) {
	function remove(node) {
		if (node.type === 'area') return node.containerId === id ? null : copy(node)
		const remaining = node.children.map((child, index) => ({ child: remove(child), weight: node.weights[index] })).filter(item => item.child)
		return remaining.length >= 2 ? { ...copy(node), children: remaining.map(item => item.child), weights: remaining.map(item => item.weight) } : remaining[0]?.child || null
	}
	const res = { type: 'tree', root: remove(layout.root) }
	if (layout.mode === 'tabs') res.mode = 'tabs'
	return res
}

export function appendLayoutArea(layout, oldIds, id) {
	if (layout.mode === 'tabs') return presetLayout([...oldIds, id], 'tabs')
	if (JSON.stringify(layout) === JSON.stringify(presetLayout(oldIds))) return presetLayout([...oldIds, id])
	return { type: 'tree', root: split('column', copy(layout.root), area(id)) }
}

export function placeLayoutArea(layout, ids, sourceId, targetId, position, size = 'equal') {
	validateLayout(layout, ids)
	if (sourceId === targetId || !ids.includes(sourceId) || !ids.includes(targetId)
		|| !['left', 'right', 'above', 'below'].includes(position) || !['equal', 'larger', 'smaller'].includes(size)) invalid()
	const detached = removeLayoutArea(layout, sourceId)
	const first = ['left', 'above'].includes(position)
	const sourceWeight = size === 'larger' ? 2 : 1, targetWeight = size === 'smaller' ? 2 : 1
	function insert(node) {
		if (node.type === 'area') return node.containerId === targetId
			? split(['left', 'right'].includes(position) ? 'row' : 'column', first ? area(sourceId) : node, first ? node : area(sourceId), first ? [sourceWeight, targetWeight] : [targetWeight, sourceWeight])
			: node
		return { ...node, children: node.children.map(insert) }
	}
	return validateLayout({ type: 'tree', root: insert(detached.root) }, ids)
}

export function remapLayoutAreas(layout, ids) {
	function remap(node) {
		return node.type === 'area' ? area(ids.get(node.containerId) || node.containerId) : { ...copy(node), children: node.children.map(remap) }
	}
	const res = { type: 'tree', root: remap(layout.root) }
	if (layout.mode === 'tabs') res.mode = 'tabs'
	return res
}

export function layoutGrid(layout) {
	const rectangles = []
	const precise = number => Number(number.toFixed(12))
	function visit(node, x = 0, y = 0, right = 1, bottom = 1, xGap = 0, yGap = 0, rightGap = 0, bottomGap = 0) {
		if (node.type === 'area') { rectangles.push({ id: node.containerId, x, y, right, bottom, xGap, yGap, rightGap, bottomGap }); return }
		const total = node.weights.reduce((sum, weight) => sum + weight, 0)
		let preceding = 0
		for (let index = 0; index < node.children.length; index++) {
			const from = preceding / total, to = (preceding + node.weights[index]) / total
			const gaps = node.children.length - 1
			if (node.direction === 'row') {
				visit(node.children[index], precise(x + (right - x) * from), y, precise(x + (right - x) * to), bottom,
					precise(xGap + (rightGap - xGap - gaps) * from + index), yGap, precise(xGap + (rightGap - xGap - gaps) * to + index), bottomGap)
			} else {
				visit(node.children[index], x, precise(y + (bottom - y) * from), right, precise(y + (bottom - y) * to),
					xGap, precise(yGap + (bottomGap - yGap - gaps) * from + index), rightGap, precise(yGap + (bottomGap - yGap - gaps) * to + index))
			}
			preceding += node.weights[index]
		}
	}
	visit(layout.root)
	const xs = [...new Set(rectangles.flatMap(rect => [rect.x, rect.right]))].sort((a, b) => a - b)
	const ys = [...new Set(rectangles.flatMap(rect => [rect.y, rect.bottom]))].sort((a, b) => a - b)
	const tracks = bounds => bounds.slice(1).map((bound, i) => `minmax(0, ${precise(bound - bounds[i])}fr)`).join(' ')
	const res = {
		style: { gridTemplateColumns: tracks(xs), gridTemplateRows: tracks(ys) },
		columns: layout.columns ?? (xs.length - 1),
		// With a zero-gap grid, leaf margins implement each tree split's gap.
		// A global grid gap would distort widths whenever one group is subdivided
		// more often than its neighbor. Affine gap offsets preserve exact ratios.
		areas: rectangles.map(rect => ({ id: rect.id, widthFraction: precise(rect.right - rect.x), widthGap: precise(rect.rightGap - rect.xGap), style: {
			gridColumn: `${xs.indexOf(rect.x) + 1} / ${xs.indexOf(rect.right) + 1}`, gridRow: `${ys.indexOf(rect.y) + 1} / ${ys.indexOf(rect.bottom) + 1}`,
			marginInlineStart: `calc(${rect.xGap} * var(--cocalculator-layout-gap))`, marginInlineEnd: `calc(${-rect.rightGap} * var(--cocalculator-layout-gap))`,
			marginBlockStart: `calc(${rect.yGap} * var(--cocalculator-layout-gap))`, marginBlockEnd: `calc(${-rect.bottomGap} * var(--cocalculator-layout-gap))`,
		} })),
		sideBySide: rectangles.length === 2 && ys.length === 2,
	}
	if (layout.mode === 'tabs') res.mode = 'tabs'
	return res
}

export function fluidLayout(layout, collapsedIds) {
	if (!layout || layout.type !== 'tree' || !layout.root || !collapsedIds) return layout
	if (layout.mode === 'tabs') return { ...layout }
	const ids = collapsedIds instanceof Set ? collapsedIds : new Set(Array.isArray(collapsedIds) ? collapsedIds : [])
	if (ids.size === 0) return layout

	const isThreeAreaGrid = (
		layout.root?.type === 'split' &&
		layout.root.direction === 'column' &&
		layout.root.children?.length === 2 &&
		layout.root.children[0]?.type === 'split' &&
		layout.root.children[0].direction === 'row' &&
		layout.root.children[0].children?.length === 2 &&
		layout.root.children[0].children[0]?.type === 'area' &&
		layout.root.children[0].children[1]?.type === 'area' &&
		layout.root.children[1]?.type === 'area'
	)

	if (isThreeAreaGrid) {
		const id1 = layout.root.children[0].children[0].containerId
		const id2 = layout.root.children[0].children[1].containerId
		const id3 = layout.root.children[1].containerId

		const c1 = ids.has(id1)
		const c2 = ids.has(id2)
		const c3 = ids.has(id3)

		if (c1 && !c2 && !c3) {
			// Area 1 collapsed: Area 2 and Area 3 are side-by-side in row 2 below Area 1
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						area(id1),
						{
							type: 'split',
							direction: 'row',
							weights: [1, 1],
							children: [area(id2), area(id3)],
						},
					],
				},
				columns: 2,
			}
		}

		if (!c1 && c2 && !c3) {
			// Area 2 collapsed: Area 1 and Area 3 are side-by-side in row 1, Area 2 is collapsed below in row 2
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						{
							type: 'split',
							direction: 'row',
							weights: [1, 1],
							children: [area(id1), area(id3)],
						},
						area(id2),
					],
				},
				columns: 2,
			}
		}

		if (!c1 && !c2 && c3) {
			// Area 3 collapsed: Area 1 and Area 2 are side-by-side in row 1, Area 3 is collapsed in row 2
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						{
							type: 'split',
							direction: 'row',
							weights: [1, 1],
							children: [area(id1), area(id2)],
						},
						area(id3),
					],
				},
				columns: 2,
			}
		}

		if ((c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0) >= 2) {
			// When 2 or more areas are collapsed in 3-area grid:
			// Stack areas in a clean 3-row column (row 1: id1, row 2: id2, row 3: id3).
			// The expanded area(s) will expand to fill the full remaining viewport height.
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1, 1],
					children: [area(id1), area(id2), area(id3)],
				},
				columns: 2,
			}
		}
	}

	const isThreeAreaGridInverted = (
		layout.root?.type === 'split' &&
		layout.root.direction === 'column' &&
		layout.root.children?.length === 2 &&
		layout.root.children[0]?.type === 'area' &&
		layout.root.children[1]?.type === 'split' &&
		layout.root.children[1].direction === 'row' &&
		layout.root.children[1].children?.length === 2 &&
		layout.root.children[1].children[0]?.type === 'area' &&
		layout.root.children[1].children[1]?.type === 'area'
	)

	if (isThreeAreaGridInverted) {
		const id3 = layout.root.children[0].containerId
		const id1 = layout.root.children[1].children[0].containerId
		const id2 = layout.root.children[1].children[1].containerId

		const c1 = ids.has(id1)
		const c2 = ids.has(id2)
		const c3 = ids.has(id3)

		if (c1 && !c2 && !c3) {
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						{
							type: 'split',
							direction: 'row',
							weights: [1, 1],
							children: [area(id3), area(id2)],
						},
						area(id1),
					],
				},
				columns: 2,
			}
		}

		if (!c1 && c2 && !c3) {
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						{
							type: 'split',
							direction: 'row',
							weights: [1, 1],
							children: [area(id3), area(id1)],
						},
						area(id2),
					],
				},
				columns: 2,
			}
		}

		if (!c1 && !c2 && c3) {
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1],
					children: [
						area(id3),
						{
							type: 'split',
							direction: 'row',
							weights: [1, 1],
							children: [area(id1), area(id2)],
						},
					],
				},
				columns: 2,
			}
		}

		if ((c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0) >= 2) {
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1, 1],
					children: [area(id3), area(id1), area(id2)],
				},
				columns: 2,
			}
		}
	}

	const isFourAreaGrid = (
		layout.root?.type === 'split' &&
		layout.root.direction === 'column' &&
		layout.root.children?.length === 2 &&
		layout.root.children[0]?.type === 'split' &&
		layout.root.children[0].direction === 'row' &&
		layout.root.children[0].children?.length === 2 &&
		layout.root.children[0].children[0]?.type === 'area' &&
		layout.root.children[0].children[1]?.type === 'area' &&
		layout.root.children[1]?.type === 'split' &&
		layout.root.children[1].direction === 'row' &&
		layout.root.children[1].children?.length === 2 &&
		layout.root.children[1].children[0]?.type === 'area' &&
		layout.root.children[1].children[1]?.type === 'area'
	)

	if (isFourAreaGrid) {
		const id1 = layout.root.children[0].children[0].containerId
		const id2 = layout.root.children[0].children[1].containerId
		const id3 = layout.root.children[1].children[0].containerId
		const id4 = layout.root.children[1].children[1].containerId

		const c1 = ids.has(id1)
		const c2 = ids.has(id2)
		const c3 = ids.has(id3)
		const c4 = ids.has(id4)
		const collapsedCount = (c1 ? 1 : 0) + (c2 ? 1 : 0) + (c3 ? 1 : 0) + (c4 ? 1 : 0)

		if (collapsedCount >= 3) {
			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1, 1, 1],
					children: [area(id1), area(id2), area(id3), area(id4)],
				},
				columns: 2,
			}
		}

		if (collapsedCount === 2) {
			const open = [id1, id2, id3, id4].filter(id => !ids.has(id))
			const openRow = {
				type: 'split',
				direction: 'row',
				weights: [1, 1],
				children: [area(open[0]), area(open[1])],
			}

			let children
			if (c1 && c2) {
				children = [area(id1), area(id2), openRow]
			} else if (c3 && c4) {
				children = [openRow, area(id3), area(id4)]
			} else if (c1 && c4) {
				children = [area(id1), openRow, area(id4)]
			} else if (c1 && c3) {
				children = [area(id1), openRow, area(id3)]
			} else if (c2 && c4) {
				children = [openRow, area(id2), area(id4)]
			} else { // c2 and c3
				children = [openRow, area(id2), area(id3)]
			}

			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: children.map(() => 1),
					children,
				},
				columns: 2,
			}
		}

		if (collapsedCount === 1) {
			let children
			if (c1) {
				children = [
					area(id1),
					area(id2),
					{
						type: 'split',
						direction: 'row',
						weights: [1, 1],
						children: [area(id3), area(id4)],
					},
				]
			} else if (c2) {
				children = [
					area(id1),
					area(id2),
					{
						type: 'split',
						direction: 'row',
						weights: [1, 1],
						children: [area(id3), area(id4)],
					},
				]
			} else if (c3) {
				children = [
					{
						type: 'split',
						direction: 'row',
						weights: [1, 1],
						children: [area(id1), area(id2)],
					},
					area(id3),
					area(id4),
				]
			} else {
				children = [
					{
						type: 'split',
						direction: 'row',
						weights: [1, 1],
						children: [area(id1), area(id2)],
					},
					area(id3),
					area(id4),
				]
			}

			return {
				type: 'tree',
				root: {
					type: 'split',
					direction: 'column',
					weights: [1, 1, 1],
					children,
				},
				columns: 2,
			}
		}
	}

	const collectAreaIds = node => {
		if (node.type === 'area') return [node.containerId]
		if (node.type === 'split') return node.children.flatMap(collectAreaIds)
		return []
	}
	const isNodeCollapsed = node => {
		const areaIds = collectAreaIds(node)
		return areaIds.length > 0 && areaIds.every(id => ids.has(id))
	}
	const flattenColumn = items => items.flatMap(item => item.type === 'split' && item.direction === 'column' ? item.children : [item])

	function transform(node) {
		if (node.type === 'area') return node
		if (node.type === 'split') {
			const children = node.children.map(transform)
			if (node.direction === 'column') {
				return { ...node, children }
			}
			if (node.direction === 'row') {
				if (children.every(isNodeCollapsed)) {
					const flat = flattenColumn(children)
					return { type: 'split', direction: 'column', weights: flat.map(() => 1), children: flat }
				}
				if (children.every(c => !isNodeCollapsed(c))) {
					return { ...node, children }
				}
				const firstExpandedIndex = children.findIndex(c => !isNodeCollapsed(c))
				const before = [], expanded = [], after = []
				for (let i = 0; i < children.length; i++) {
					const child = children[i], weight = node.weights[i] ?? 1
					if (isNodeCollapsed(child)) {
						if (i < firstExpandedIndex) before.push({ child, weight })
						else after.push({ child, weight })
					} else {
						expanded.push({ child, weight })
					}
				}
				const expandedNode = expanded.length === 1
					? expanded[0].child
					: { type: 'split', direction: 'row', weights: expanded.map(e => e.weight), children: expanded.map(e => e.child) }
				const stack = flattenColumn([...before.map(b => b.child), expandedNode, ...after.map(a => a.child)])
				if (stack.length === 1) return stack[0]
				return { type: 'split', direction: 'column', weights: stack.map(() => 1), children: stack }
			}
		}
		return node
	}

	const base = layoutGrid(layout)
	return {
		type: 'tree',
		root: transform(layout.root),
		columns: base.columns,
	}
}

export function layoutFitsWidth(grid, width, gap = 32, minimumAreaWidth = 280) {
	if (!width || grid.areas.length === 1) return true
	return grid.areas.every(area => area.widthFraction * width + area.widthGap * gap >= minimumAreaWidth - 0.001)
}

export function collapsedGridRows(grid, collapsedIds) {
	if (!grid || !grid.style || !grid.style.gridTemplateRows || !collapsedIds) {
		return grid?.style || {}
	}
	const isCollapsed = id => collapsedIds instanceof Set ? collapsedIds.has(id) : Array.isArray(collapsedIds) ? collapsedIds.includes(id) : false
	const tracks = grid.style.gridTemplateRows.match(/minmax\([^)]+\)|[^\s]+/g) || []
	const areasByRow = tracks.map((_, index) => {
		const rowNum = index + 1
		return grid.areas.filter(area => {
			const [start, end] = area.style.gridRow.split(' / ').map(Number)
			return rowNum >= start && rowNum < end
		})
	})
	const isRowCollapsed = areasByRow.map(areasInRow => (
		areasInRow.length > 0 && areasInRow.every(area => isCollapsed(area.id))
	))
	for (let index = 0; index < tracks.length; index++) {
		if (isRowCollapsed[index]) continue
		const areasInRow = areasByRow[index]
		if (!areasInRow.length || !areasInRow.some(area => isCollapsed(area.id))) continue
		const openAreas = areasInRow.filter(area => !isCollapsed(area.id))
		const canCollapse = openAreas.every(openArea => (
			tracks.some((_, otherIndex) => (
				otherIndex !== index
				&& !isRowCollapsed[otherIndex]
				&& areasByRow[otherIndex].some(candidate => candidate.id === openArea.id)
			))
		))
		if (canCollapse) {
			isRowCollapsed[index] = true
		}
	}
	const updated = tracks.map((track, index) => (isRowCollapsed[index] ? 'auto' : track))

	const frPattern = /minmax\(\s*0\s*,\s*([\d.]+)fr\s*\)/
	let frSum = 0
	for (const t of updated) {
		const m = t.match(frPattern)
		if (m) frSum += parseFloat(m[1])
	}
	let normalized = updated
	if (frSum > 0 && frSum < 1) {
		const scale = 1 / frSum
		normalized = updated.map(t => {
			const m = t.match(frPattern)
			if (m) {
				const val = Number((parseFloat(m[1]) * scale).toFixed(12))
				return `minmax(0, ${val}fr)`
			}
			return t
		})
	}

	return {
		gridTemplateColumns: grid.style.gridTemplateColumns,
		gridTemplateRows: normalized.join(' '),
	}
}

export const captureStructure = document => ({ containers: document.containers.map(({ id, alias, text, lineIds, lineNotes, inlineNotes, lineColors, tableColors, tableBorders, tableWidths, timers, collapsedSections }) => ({ id, alias, text, lineIds: [...lineIds], lineNotes: { ...lineNotes }, inlineNotes: copyInlineNotes(inlineNotes), lineColors: { ...lineColors }, tableColors: { ...(tableColors || {}) }, tableBorders: { ...(tableBorders || {}) }, tableWidths: { ...(tableWidths || {}) }, timers: copyTimers(timers), collapsedSections: { ...(collapsedSections || {}) } })), layout: copy(document.layout), currencyRates: copy(document.currencyRates || {}) })
export const structureFingerprint = document => JSON.stringify(captureStructure(document))
