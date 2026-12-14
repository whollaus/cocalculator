import { computed, provide, ref } from 'vue'

export const chartTooltipGuard = Symbol('chart-tooltip-guard')

// NcModal handles Escape at window capture before its child tooltip can dismiss it.
export function provideChartTooltipGuard() {
	const count = ref(0)
	provide(chartTooltipGuard, () => {
		count.value++
		return () => { count.value-- }
	})
	return computed(() => count.value > 0)
}
