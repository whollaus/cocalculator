import { translate as t } from '@nextcloud/l10n'
import ShareVariantOutline from 'vue-material-design-icons/ShareVariantOutline.vue'
import ShieldLockOutline from 'vue-material-design-icons/ShieldLockOutline.vue'
import LockOutline from 'vue-material-design-icons/LockOutline.vue'

export const sheetStatuses = [
	{ id: 'shared', label: t('cocalculator', 'Shared'), icon: ShareVariantOutline },
	{ id: 'encrypted', label: t('cocalculator', 'Encrypted'), icon: ShieldLockOutline },
	{ id: 'locked', label: t('cocalculator', 'Locked'), icon: LockOutline },
]
