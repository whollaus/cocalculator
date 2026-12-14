import test from 'node:test'
import assert from 'node:assert/strict'
import { pickFolder } from '../src/services/folder-picker.js'

function fakeDoc({ preExistingMasks = 0 } = {}) {
	const listeners = new Map()
	const children = []
	const makeNode = ({ id = '', classList = [], query = () => null, closest = () => null, disabled = false, onClick = null } = {}) => {
		const classSet = new Set(classList)
		const node = {
			id,
			className: '',
			disabled,
			removed: false,
			classList: { contains: name => classSet.has(name) },
			contains: target => target === node || node._contains?.(target) || false,
			querySelector: query,
			closest,
			click: () => onClick?.(),
			remove: () => { node.removed = true },
			dispatchEvent: event => node._onDispatch?.(event),
		}
		return node
	}
	const oldMasks = Array.from({ length: preExistingMasks }, () => makeNode({ classList: ['modal-mask'] }))
	return {
		oldMasks,
		children,
		listeners,
		makeNode,
		createElement() { return makeNode() },
		body: {
			appendChild(node) { children.push(node) },
		},
		addEventListener(type, fn) { listeners.set(type, fn) },
		removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type) },
		querySelectorAll(selector) {
			if (selector !== '.modal-mask') return []
			return [...oldMasks, ...(this.dynamicMasks || [])]
		},
	}
}

test('pickFolder mounts an isolated container via setContainer/build and cleans up on resolve or error', async () => {
	const doc = fakeDoc()
	let configuredContainer = null
	let built = false
	const builder = {
		setContainer(selector) { configuredContainer = selector; return builder },
		build() {
			built = true
			return { pick: async () => '/Finanzen' }
		},
	}
	const chosen = await pickFolder(builder, doc)
	assert.equal(chosen, '/Finanzen')
	assert.equal(built, true)
	assert.equal(doc.children.length, 1)
	assert.equal(configuredContainer, `#${doc.children[0].id}`)
	assert.equal(doc.children[0].className, 'cocalculator-folder-picker')
	assert.equal(doc.children[0].removed, true)
	assert.equal(doc.listeners.size, 0)

	const failingDoc = fakeDoc()
	await assert.rejects(
		pickFolder({
			setContainer() { return this },
			build() { return { pick: async () => { throw new Error('Backend failed') } } },
		}, failingDoc),
		/Backend failed/,
	)
	assert.equal(failingDoc.children[0].removed, true)
	assert.equal(failingDoc.listeners.size, 0)
})

test('pickFolder dismisses on outside clicks while ignoring clicks inside modal, popovers, and pre-existing modals', async () => {
	const doc = fakeDoc({ preExistingMasks: 1 })
	let closeClicks = 0
	let rejectPicker
	const closeButton = doc.makeNode({ onClick: () => { closeClicks++; rejectPicker(Object.assign(new Error('closed'), { name: 'FilePickerClosed' })) } })
	const insideContainer = doc.makeNode({ closest: () => null })
	insideContainer._contains = target => target === insideButton
	const insideButton = doc.makeNode()
	const popoverButton = doc.makeNode({ closest: sel => sel.includes('.popover') ? doc.makeNode() : null })
	const newMask = doc.makeNode({
		classList: ['modal-mask'],
		query: sel => sel === '.modal-container' ? insideContainer
			: sel === '.file-picker' ? doc.makeNode()
				: sel === '.modal-container__close' ? closeButton
					: null,
	})

	const pending = pickFolder({
		pick: () => new Promise((_, reject) => {
			rejectPicker = reject
			doc.dynamicMasks = [newMask]
		}),
	}, doc)
	const pointerdown = doc.listeners.get('pointerdown')

	pointerdown({ button: 2, target: newMask })
	pointerdown({ button: 0, target: insideButton })
	pointerdown({ button: 0, target: doc.oldMasks[0] })
	pointerdown({ button: 0, target: popoverButton })
	assert.equal(closeClicks, 0)

	pointerdown({ button: 0, target: newMask })
	assert.equal(closeClicks, 1)
	await assert.rejects(pending, { name: 'FilePickerClosed' })
	assert.equal(doc.listeners.size, 0)
})

test('pickFolder falls back to Escape dispatch when no close button exists', async () => {
	const doc = fakeDoc()
	let dispatched = null
	let rejectPicker
	const newMask = doc.makeNode({
		classList: ['modal-mask', 'file-picker'],
		query: () => null,
	})
	newMask._onDispatch = event => {
		dispatched = event
		rejectPicker(Object.assign(new Error('esc'), { name: 'FilePickerClosed' }))
	}

	const pending = pickFolder({
		pick: () => new Promise((_, reject) => {
			rejectPicker = reject
			doc.dynamicMasks = [newMask]
		}),
	}, doc)
	doc.listeners.get('pointerdown')({ button: 0, target: newMask })
	await assert.rejects(pending, { name: 'FilePickerClosed' })
	assert.equal(dispatched?.key, 'Escape')
})
