// One observer for the navigation list. Native links remain keyboard accessible
// while their offscreen action popovers are unmounted.
const listeners = new Map()
let observer
export function observeNavigationEntry(element, notify) {
	if (typeof IntersectionObserver !== 'function') {
		notify(true)
		return () => {}
	}
	observer ??= new IntersectionObserver(entries => {
		for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting)
	}, { rootMargin: '96px' })
	listeners.set(element, notify)
	observer.observe(element)
	return () => {
		listeners.delete(element)
		observer.unobserve(element)
		if (!listeners.size) { observer.disconnect(); observer = null }
	}
}
