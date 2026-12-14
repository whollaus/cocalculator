import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'

// Height-affecting widgets and multiline replacements stay in the editor's
// StateField. Inline ranges only need to exist for lines drawn by CodeMirror.
export function viewportDecorations(buildLine, isAtomic, reuseLine) {
	return ViewPlugin.fromClass(class {
		constructor(view) {
			this.cache = new Map()
			this.build(view, false)
		}
		update(update) {
			if (!update.viewportChanged && !update.selectionSet && !update.transactions.length) return
			const invalidated = update.docChanged || update.transactions.some(t => t.effects.length)
			this.build(update.view, invalidated)
		}
		build(view, invalidated) {
			const { state } = view
			const next = new Map()
			const ranges = []
			// An empty document still draws line 1, but has no text span in visibleRanges.
			const visible = state.doc.length ? view.visibleRanges : [{ from: 0, to: 0 }]
			for (const { from, to } of visible) {
				const last = state.doc.lineAt(to).number
				for (let n = state.doc.lineAt(from).number; n <= last; n++) {
					if (next.has(n)) continue
					const line = state.doc.line(n)
					const selected = state.selection.ranges.some(r => r.from <= line.to && r.to >= line.from)
					let entry = this.cache.get(n)
					// Widget ranges store absolute positions. Even on the same row
					// number, an insertion earlier in the document can move them.
					const valid = entry && !selected && !entry.selected && (entry.from === line.from || !entry.ranges.length)
						&& (!invalidated || reuseLine(this.previousState, state, n - 1, line.text))
					if (!valid) entry = { from: line.from, selected, ranges: buildLine(state, n - 1) }
					next.set(n, entry)
					ranges.push(...entry.ranges)
				}
			}
			this.cache = next
			this.previousState = state
			this.decorations = Decoration.set(ranges.filter(r => !r.value.spec.outer), true)
			this.outer = Decoration.set(ranges.filter(r => r.value.spec.outer), true)
			this.atomic = Decoration.set(ranges.filter(r => isAtomic(r.value)), true)
		}
	}, {
		decorations: instance => instance.decorations,
		provide: plugin => [
			EditorView.outerDecorations.of(view => view.plugin(plugin)?.outer || Decoration.none),
			EditorView.atomicRanges.of(view => view.plugin(plugin)?.atomic || Decoration.none),
		],
	})
}
