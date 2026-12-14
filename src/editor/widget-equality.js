// The calculator publishes new row results for every recalculation. Once a
// widget receives a result, CodeMirror can compare it repeatedly across views.
const snapshots = new WeakMap()

function serialized(snapshot) {
	let value = snapshots.get(snapshot)
	if (!value) {
		value = { json: JSON.stringify(snapshot) }
		snapshots.set(snapshot, value)
	}
	return value
}

export function sameWidgetSnapshot(left, right) {
	if (left === right) return true
	if (!left || !right) return false
	const a = serialized(left)
	const b = serialized(right)
	if (a === b) return true
	if (a.json !== b.json) return false
	snapshots.set(right, a)
	return true
}

export function sameTablePresentation(a, b) {
	return a === b || (a.id === b.id && a.role === b.role && a.kind === b.kind
		&& a.columns === b.columns && a.readonly === b.readonly && a.color === b.color
		&& a.border === b.border && a.width === b.width && a.hasCol0Calc === b.hasCol0Calc
		&& a.hint === b.hint && a.warning === b.warning && a.error === b.error
		&& a.activeFooters.length === b.activeFooters.length
		&& a.activeFooters.every((kind, index) => kind === b.activeFooters[index])
		&& sameWidgetSnapshot(a.cells, b.cells))
}
