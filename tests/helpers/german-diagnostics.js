// These calculation fixtures assert the wording shown by a German Nextcloud account.
import { readFileSync } from 'node:fs'
import { register, setLanguage } from '@nextcloud/l10n'

setLanguage('de')
register('cocalculator', JSON.parse(readFileSync(new URL('../../l10n/de.json', import.meta.url))).translations)
