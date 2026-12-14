import { translate as t } from '@nextcloud/l10n'
import { computed } from 'vue'
import { calculate } from '../engine.js'

// Each area tracks its own reactive inputs. A qualified name can change meaning
// when another area is renamed. Missing row IDs and automatic chart selections
// also need the whole sheet, including newly inserted sources.
export function useSheetCalculation(document, getContext) {
	const localAreas = computed(() => {
		const areas = document.value.containers
		return areas.map((area, index) => {
			const literalRows = {}
			const fallbackTitle = t('cocalculator', 'Area {area}', { area: index + 1 })
			return computed(() => {
				const context = getContext()
				let independent = true
				const options = { ...context, literalRows, includeAreaLabels: areas.length > 1,
					sheetTitle: index === 0 ? context.sheetTitle : area.title?.trim() || fallbackTitle,
					requireSheet: () => { independent = false },
				}
				try {
					const [result] = calculate([area], document.value.settings, options)
					return independent ? result : null
				} catch (error) {
					if (independent) throw error
					return null
				}
			})
		})
	})
	return computed(() => {
		const results = []
		for (const local of localAreas.value) {
			const area = local.value
			if (!area) return calculate(document.value.containers, document.value.settings, getContext())
			results.push(area)
		}
		return results
	})
}
