import test from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, reactive } from 'vue'
import { watchEditorProps } from '../src/services/editor-watch.js'

test('a widget flush cannot synchronously dispatch into its updating editor; the latest props win', async () => {
 const props = reactive({ text: 'before', rows: [] }), seen = []
 let updating = true
 const stop = watchEditorProps([() => props.text, () => props.rows], () => {
  assert.equal(updating, false, 'No nested editor transaction')
  seen.push({ text: props.text, rows: props.rows })
 }, () => true)
 props.text = 'intermediate'; props.rows = [1]
 // Vue's normal watcher flush happens now, but the editor callback must wait.
 await nextTick()
 assert.equal(seen.length, 0)
 props.text = 'latest'; updating = false
 await nextTick(); await nextTick()
 assert.ok(seen.length >= 1)
 assert.ok(seen.every(value => value.text === 'latest'))
 assert.deepEqual(seen.at(-1).rows, [1]); stop()
})

test('stopped or destroyed editors never receive a queued props dispatch', async () => {
 for (const dispose of ['stop', 'destroy']) {
  const props = reactive({ text: 'before' }); let alive = true
  const stop = watchEditorProps(() => props.text, () => assert.fail('disposed view updated'), () => alive)
  props.text = 'after'; await nextTick()
  if (dispose === 'stop') stop(); else alive = false
  await nextTick(); await nextTick(); stop()
 }
})
