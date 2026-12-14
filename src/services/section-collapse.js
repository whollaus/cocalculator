import { collapsedSectionsForIds } from './row-metadata.js'
import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'

export { collapsedSectionsForIds, validateCollapsedSections } from './row-metadata.js'

const HEADING_PATTERN = /^(\s*)(#{1,3})(?:[ \t]+|$)/

export function headingLevel(text) {
	if (typeof text !== 'string') return null
	const match = HEADING_PATTERN.exec(text)
	return match ? match[2].length : null
}

export function isHeadingLine(text) {
	return headingLevel(text) !== null
}

export function sectionRange(lineTexts, lineIndex) {
	if (!Array.isArray(lineTexts) || lineIndex < 0 || lineIndex >= lineTexts.length) return null
	const level = headingLevel(lineTexts[lineIndex])
	if (!level) return null
	let end = lineIndex
	for (let j = lineIndex + 1; j < lineTexts.length; j++) {
		const nextLevel = headingLevel(lineTexts[j])
		if (nextLevel !== null && nextLevel <= level) break
		end = j
	}
	if (end === lineIndex) return null
	return { startIndex: lineIndex + 1, endIndex: end, count: end - lineIndex }
}

export const restoreCollapsedSections = StateEffect.define()
export const changeCollapsedSection = StateEffect.define()

export function collapsedSectionsExtension(initialSections, identities) {
	const field = StateField.define({
		create: state => collapsedSectionsForIds(initialSections, state.field(identities)),
		update: (sections, transaction) => {
			const ids = transaction.state.field(identities)
			const restored = transaction.effects.filter(effect => effect.is(restoreCollapsedSections)).at(-1)
			let next = restored ? restored.value : sections
			if (transaction.docChanged || restored) next = collapsedSectionsForIds(next, ids)
			for (const effect of transaction.effects.filter(effect => effect.is(changeCollapsedSection))) {
				const { id, position, collapsed } = effect.value
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (!ids.includes(target)) continue
				next = { ...next }
				if (!collapsed) delete next[target]
				else next[target] = true
			}
			return next
		},
	})
	return {
		field,
		extension: [
			field,
			invertedEffects.of(transaction =>
				transaction.docChanged || transaction.effects.some(effect => effect.is(changeCollapsedSection) || effect.is(restoreCollapsedSections))
					? [restoreCollapsedSections.of(transaction.startState.field(field))]
					: []
			),
		],
	}
}
