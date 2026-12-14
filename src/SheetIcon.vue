<script setup>
import { computed } from 'vue'
import FileOutline from 'vue-material-design-icons/FileOutline.vue'
import CalculatorVariantOutline from 'vue-material-design-icons/CalculatorVariantOutline.vue'
import CurrencyEur from 'vue-material-design-icons/CurrencyEur.vue'
import ChartLine from 'vue-material-design-icons/ChartLine.vue'
import BriefcaseOutline from 'vue-material-design-icons/BriefcaseOutline.vue'
import HomeOutline from 'vue-material-design-icons/HomeOutline.vue'
import CartOutline from 'vue-material-design-icons/CartOutline.vue'
import CarOutline from 'vue-material-design-icons/CarOutline.vue'
import Airplane from 'vue-material-design-icons/Airplane.vue'
import ClockOutline from 'vue-material-design-icons/ClockOutline.vue'
import FormatListChecks from 'vue-material-design-icons/FormatListChecks.vue'
import StarOutline from 'vue-material-design-icons/StarOutline.vue'
import CalendarMonthOutline from 'vue-material-design-icons/CalendarMonthOutline.vue'
import HeartOutline from 'vue-material-design-icons/HeartOutline.vue'
import SilverwareForkKnife from 'vue-material-design-icons/SilverwareForkKnife.vue'
import SchoolOutline from 'vue-material-design-icons/SchoolOutline.vue'
import GiftOutline from 'vue-material-design-icons/GiftOutline.vue'
import WrenchOutline from 'vue-material-design-icons/WrenchOutline.vue'
import { sheetIcon } from './services/sheet-icons.js'

const props = defineProps({ icon: { type: String, default: 'page' }, size: { type: Number, default: 20 } })
const components = { page: FileOutline, calculator: CalculatorVariantOutline, euro: CurrencyEur, chart: ChartLine, briefcase: BriefcaseOutline, home: HomeOutline, cart: CartOutline, car: CarOutline, travel: Airplane, clock: ClockOutline, list: FormatListChecks, star: StarOutline, calendar: CalendarMonthOutline, heart: HeartOutline, food: SilverwareForkKnife, school: SchoolOutline, gift: GiftOutline, wrench: WrenchOutline }
const component = computed(() => components[sheetIcon(props.icon)])
</script>

<template><component :is="component" :size="size" aria-hidden="true" /></template>
