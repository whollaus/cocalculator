const modes = ['auto', 'light', 'dark']
const themeClasses = modes.map(mode => `cocalculator-theme-${mode}`)

export function applyTheme(mode) {
	const normalized = modes.includes(mode) ? mode : 'auto'
	for (const target of [document.documentElement, document.body]) {
		target.classList.remove(...themeClasses)
		target.classList.add(`cocalculator-theme-${normalized}`)
	}
}

export function applyHeaderVisibility({ showNextcloudHeaderDesktop = true, showNextcloudHeaderMobile = false }) {
	document.documentElement.classList.toggle('cocalculator-nextcloud-header-desktop-hidden', !showNextcloudHeaderDesktop)
	document.documentElement.classList.toggle('cocalculator-nextcloud-header-mobile-hidden', !showNextcloudHeaderMobile)
}
