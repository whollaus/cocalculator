import { h, Teleport } from 'vue'

export const MobileSheetPortal = (props, { slots }) => [
	slots.trigger?.(),
	props.shown ? h(Teleport, { to: 'body' }, slots.default?.()) : null,
]
MobileSheetPortal.props = ['shown']
MobileSheetPortal.inheritAttrs = false
