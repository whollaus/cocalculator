export const MOBILE_SHEET_BREAKPOINT = 768

export function keyboardReducesViewport(window) {
	const viewport = window.visualViewport
	return Boolean(viewport && viewport.scale === 1 && viewport.offsetTop + viewport.height < window.innerHeight - 1)
}

export function visibleViewport(window) {
	const viewport = window.visualViewport
	return {
		width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight,
		left: viewport?.offsetLeft || 0, top: viewport?.offsetTop || 0, layoutHeight: window.innerHeight,
	}
}

export function isMobileMenuViewport(window) {
	if (!window) return false
	const width = window.visualViewport?.width ?? window.innerWidth
	return typeof width === 'number' && width > 0 && width <= MOBILE_SHEET_BREAKPOINT
}

export function shouldAvoidMobileAutoFocus(window) {
	if (!window) return false
	return Boolean(isMobileMenuViewport(window) || window.matchMedia?.('(pointer: coarse)')?.matches)
}

/** Cover the active visible viewport (above any mobile keyboard) as a full-screen sheet. */
export function mobileSheetPlacement(viewport) {
	const left = Math.max(0, Math.round(viewport.left || 0))
	const top = Math.max(0, Math.round(viewport.top || 0))
	const width = Math.max(0, Math.round(viewport.width || 0))
	const height = Math.max(0, Math.round(viewport.height || 0))
	return { left, top, width, height, maxHeight: height }
}

/** Place a scrollable command menu beside its anchor without leaving the viewport. */
export function menuPlacement(anchor, viewport, preferredWidth = 320, gap = 6) {
	const margin = 8
	const width = Math.min(preferredWidth, Math.max(0, viewport.width - 2 * margin))
	const offsetX = viewport.left || 0, offsetY = viewport.top || 0
	const left = offsetX + Math.max(margin, Math.min(anchor.left - offsetX, viewport.width - width - margin))
	const belowTop = Math.max(margin, Math.min(anchor.bottom - offsetY + gap, viewport.height - margin))
	const aboveBottom = Math.max(margin, Math.min(viewport.height - (anchor.top - offsetY) + gap, viewport.height - margin))
	const roomBelow = Math.max(0, viewport.height - belowTop - margin)
	const roomAbove = Math.max(0, viewport.height - aboveBottom - margin)
	const preferredHeight = Math.min(600, viewport.height * 0.65)
	const below = roomBelow >= preferredHeight || roomBelow >= roomAbove
	return {
		left, width,
		...(below ? { top: belowTop + offsetY } : { bottom: aboveBottom + (viewport.layoutHeight ?? viewport.height) - viewport.height - offsetY }),
		maxHeight: Math.min(preferredHeight, below ? roomBelow : roomAbove),
	}
}

export function menuPlacementStyle(position) {
	return Object.fromEntries(['left', 'width', 'top', 'bottom', 'height', 'maxHeight']
		.map(key => [key, position[key] === undefined ? undefined : `${position[key]}px`]))
}
