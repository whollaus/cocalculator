// Sort the displayed rows only; source selection and chart order stay unchanged.
export function sortChartSources(sources, column, direction, locale = 'de-AT') {
	if (!column) return sources
	const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
	const title = (a, b) => collator.compare(a.title ?? a.label, b.title ?? b.label)
	return [...sources].sort((a, b) => {
		let comparison
		if (column === 'value') {
			const available = source => !source.error && source.value?.n?.isFinite()
			const aValid = available(a), bValid = available(b)
			// Missing/error values always follow numeric values, in either direction.
			if (Boolean(aValid) !== Boolean(bValid)) return aValid ? -1 : 1
			comparison = aValid ? a.value.n.comparedTo(b.value.n) : 0
		} else if (column === 'column') {
			const aColumn = a.type === 'table' ? a.column : null, bColumn = b.type === 'table' ? b.column : null
			if (Boolean(aColumn) !== Boolean(bColumn)) return aColumn ? -1 : 1
			comparison = (aColumn || 0) - (bColumn || 0)
		} else if (column === 'line') comparison = a.lineNumber - b.lineNumber
		else comparison = column === 'type' ? collator.compare(a.typeLabel, b.typeLabel) : title(a, b)
		return comparison * direction || title(a, b)
	})
}
