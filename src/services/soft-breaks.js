export function getSublinesForLine(text) {
	if (!text.includes('\u2028')) {
		return [{ index: 0, start: 0, end: text.length, text }]
	}
	const parts = text.split('\u2028')
	const sublines = []
	let offset = 0
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i]
		sublines.push({
			index: i,
			start: offset,
			end: offset + part.length,
			text: part,
		})
		offset += part.length + 1
	}
	return sublines
}

export function getSublineAtOffset(sublines, offsetInLine) {
	for (let i = 0; i < sublines.length; i++) {
		if (offsetInLine >= sublines[i].start && offsetInLine <= sublines[i].end) {
			return i
		}
	}
	return sublines.length - 1
}

export function computeSublineMove({ dir, curIdx, curSublines, destSublines, goalCol }) {
	if (dir > 0) {
		if (curIdx < curSublines.length - 1) {
			const nextSubline = curSublines[curIdx + 1]
			const targetCol = Math.min(goalCol, nextSubline.text.length)
			return {
				isCrossLine: false,
				subline: nextSubline,
				targetCol,
				offsetInLine: nextSubline.start + targetCol,
				assoc: targetCol > 0 ? -1 : 1,
			}
		}
		if (destSublines && destSublines.length > 0) {
			const targetSubline = destSublines[0]
			const targetCol = Math.min(goalCol, targetSubline.text.length)
			return {
				isCrossLine: true,
				subline: targetSubline,
				targetCol,
				offsetInLine: targetSubline.start + targetCol,
				assoc: targetCol > 0 ? -1 : 1,
			}
		}
	} else if (dir < 0) {
		if (curIdx > 0) {
			const prevSubline = curSublines[curIdx - 1]
			const targetCol = Math.min(goalCol, prevSubline.text.length)
			return {
				isCrossLine: false,
				subline: prevSubline,
				targetCol,
				offsetInLine: prevSubline.start + targetCol,
				assoc: targetCol > 0 ? -1 : 1,
			}
		}
		if (destSublines && destSublines.length > 0) {
			const targetSubline = destSublines[destSublines.length - 1]
			const targetCol = Math.min(goalCol, targetSubline.text.length)
			return {
				isCrossLine: true,
				subline: targetSubline,
				targetCol,
				offsetInLine: targetSubline.start + targetCol,
				assoc: targetCol > 0 ? -1 : 1,
			}
		}
	}
	return null
}
