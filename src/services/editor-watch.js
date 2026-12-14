import { nextTick, watch } from 'vue'

// Vue widgets render synchronously inside CodeMirror's update. That render can
// flush Vue watchers; dispatching back into CodeMirror then is reentrant. Wait
// until the call stack/flush ends and coalesce to the latest props, not a snapshot.
export function watchEditorProps(source, callback, isAlive) {
	let queued = false, active = true
	const stop = watch(source, () => {
		if (queued) return
		queued = true
		void nextTick(() => {
			queued = false
			if (active && isAlive()) callback()
		})
	})
	return () => { active = false; stop() }
}
