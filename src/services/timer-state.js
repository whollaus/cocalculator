import { StateEffect, StateField } from '@codemirror/state'
import { invertedEffects } from '@codemirror/commands'
import { timersForIds } from './timer-rows.js'

export const restoreTimers = StateEffect.define()
export const changeTimer = StateEffect.define()

export function timerStateExtension(initialTimers, identities) {
	const field = StateField.define({
		create: state => timersForIds(initialTimers, state.field(identities), state.doc.toString().split('\n')),
		update: (timers, transaction) => {
			const ids = transaction.state.field(identities)
			const changes = transaction.effects.filter(effect => effect.is(changeTimer))
			const restored = transaction.effects.filter(effect => effect.is(restoreTimers)).at(-1)
			let next = restored ? restored.value : timers
			if (!changes.length && !restored && (!transaction.docChanged || !Object.keys(timers).length)) return timers
			for (const effect of changes) {
				const { id, position, state } = effect.value
				const target = id ?? ids[transaction.newDoc.lineAt(position).number - 1]
				if (!ids.includes(target)) continue
				next = { ...next }
				if (!state) delete next[target]
				else next[target] = { elapsedMs: state.elapsedMs, startedAt: state.startedAt ?? null }
			}
			return timersForIds(next, ids, transaction.newDoc.toString().split('\n'))
		},
	})
	return { field, extension: [field, invertedEffects.of(transaction => transaction.docChanged || transaction.effects.some(effect => effect.is(changeTimer) || effect.is(restoreTimers))
		? [restoreTimers.of(transaction.startState.field(field))] : [])] }
}
