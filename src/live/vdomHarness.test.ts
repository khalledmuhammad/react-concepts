import { expect, test } from 'vitest'
import { reconcile } from '../engine/vdom/reconcile'
import type { CanvasNode, FiberNode } from '../engine/vdom/types'
import { node } from '../test/nodes'
import { createVdomHarness } from './vdomHarness'

function start(first: CanvasNode) {
  const harness = createVdomHarness()
  let run = reconcile(null, first, 1)
  harness.render(first, run.tree)
  return {
    harness,
    update(next: CanvasNode) {
      run = reconcile(run.tree, next, run.nextFiber)
      return harness.render(next, run.tree)
    },
  }
}

const list = (...keys: string[]) =>
  node(
    'ul',
    { id: 'list' },
    keys.map((k) => node('li', { key: k }, [node('input', { id: `in-${k}` })])),
  )
const root = (...children: CanvasNode[]) => node('div', { id: 'root' }, children)

test('reports a move for a relocated node', () => {
  const { update } = start(root(list('a', 'b')))
  expect(update(root(list('b', 'a'))).map((op) => op.kind)).toEqual(['move'])
})

test('collapses text mutations into one text op', () => {
  const p = (text: string) => root(node('p', { id: 'p', text }))
  const { update } = start(p('one'))
  expect(update(p('two'))).toEqual([{ kind: 'text', fiber: '#f2', value: 'two' }])
  expect(update(p(''))).toEqual([{ kind: 'text', fiber: '#f2', value: '' }])
  expect(update(p('three'))).toEqual([{ kind: 'text', fiber: '#f2', value: 'three' }])
})

test('keeps typed input text when its fiber is reused', () => {
  const { harness, update } = start(root(list('a', 'b')))
  harness.host.querySelectorAll('input')[0].value = 'typed in a'
  update(root(list('z', 'b', 'a')))
  expect([...harness.host.querySelectorAll('input')].map((i) => i.value)).toEqual([
    '',
    '',
    'typed in a',
  ])
})

test('reports #? for a DOM node the model does not know', () => {
  const harness = createVdomHarness()
  const next = root(node('p', { id: 'p', text: 'hi' }))
  const wrong: FiberNode = { ...reconcile(null, root(), 1).tree }
  harness.render(root(), wrong)
  expect(harness.render(next, wrong)).toEqual([
    { kind: 'insert', fiber: '#?', parent: '#f1', before: null },
  ])
})

test('contains a render error and recovers after reset', () => {
  const { harness } = start(root())
  const broken = root(node('script' as never, { id: 'x' }))
  broken.children[0].type = 'not a tag' as never
  const run = reconcile(null, broken, 1)
  expect(() => harness.render(broken, run.tree)).not.toThrow()
  // jsdom's DOMException is not an instance of this realm's Error.
  expect(harness.error()?.message).toMatch(/not a tag/)

  harness.reset()
  expect(harness.error()).toBeNull()
  const next = root(node('p', { text: 'fine' }))
  expect(harness.render(next, reconcile(null, next, 1).tree)).toHaveLength(1)
  expect(harness.host).toHaveTextContent('fine')
})

test('an element without a key stays unkeyed in React', () => {
  const p = (key: string | null, id: string) => node('p', { key, id, text: id })
  const { update } = start(root(p('a', 'a'), p(null, 'plain')))
  // The unkeyed p moves from index 1 to 0, so React can't match it and creates a new one.
  expect(update(root(p(null, 'plain'), p('a', 'a'))).map((op) => op.kind)).toEqual([
    'remove',
    'insert',
  ])
})
