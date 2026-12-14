let dialogsPromise

function dialogs() {
	dialogsPromise ||= import('@nextcloud/dialogs')
	return dialogsPromise
}

function notify(method, message) {
	dialogs().then(module => module[method](message)).catch(() => {
		window.OC?.Notification?.showTemporary?.(message)
	})
}

export const showError = message => notify('showError', message)
export const showInfo = message => notify('showInfo', message)
export const showSuccess = message => notify('showSuccess', message)
