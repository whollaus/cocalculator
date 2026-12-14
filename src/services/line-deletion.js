/** Remove a source row and its line break, leaving the editor's final input row. */
export function lineDeletionChange(doc, number, last = number) {
	if (!Number.isInteger(number) || number < 1 || !Number.isInteger(last) || last < number || last > doc.lines) return null
	const line = doc.line(number)
	// The final empty row is the editor's reusable input, not stored source.
	if (number === doc.lines && !line.length) return null
	if (last < doc.lines) return { from: line.from, to: doc.line(last + 1).from }
	if (number > 1) return { from: doc.line(number - 1).to, to: doc.line(last).to }
	return { from: line.from, to: doc.line(last).to }
}
