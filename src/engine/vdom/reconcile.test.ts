import { expect, test } from 'vitest'
import { node } from '../../test/nodes'
import { reconcile } from './reconcile'
import type { CanvasNode, FiberNode } from './types'

/** Mounts `before`, then reconciles to `after`. `f(id)` is the fiber that held a canvas node. */
function update(before: CanvasNode, after: CanvasNode) {
  const mounted = reconcile(null, before, 1)
  const result = reconcile(mounted.tree, after, mounted.nextFiber)
  return { ...result, mounted, f: lookup(mounted.tree), g: lookup(result.tree) }
}

function lookup(tree: FiberNode) {
  const map = new Map<string, string>()
  const walk = (n: FiberNode) => {
    map.set(n.nodeId, n.fiber)
    n.children.forEach(walk)
  }
  walk(tree)
  return (id: string) => {
    const fiber = map.get(id)
    if (!fiber) throw new Error(`no fiber for ${id}`)
    return fiber
  }
}

const root = (...children: CanvasNode[]) => node('div', { id: 'root' }, children)
const li = (key: string | null, text: string, id?: string) =>
  node('li', { key, text, id: id ?? key ?? `li-${text}` })
const ul = (...items: CanvasNode[]) => root(node('ul', { id: 'list' }, items))
const keyed = (...keys: string[]) => ul(...keys.map((k) => li(k, k)))

test('first mount is one insert into #root', () => {
  const { prediction, tree } = reconcile(null, keyed('a', 'b'), 1)
  expect(prediction).toEqual([{ kind: 'insert', fiber: tree.fiber, parent: '#root', before: null }])
})

test('an identical tree predicts no operations and keeps every fiber', () => {
  const { prediction, tree, mounted } = update(keyed('a', 'b'), keyed('a', 'b'))
  expect(prediction).toEqual([])
  expect(tree).toEqual(mounted.tree)
})

test('className and text changes emit className, then text', () => {
  const { prediction, f } = update(
    root(node('p', { id: 'p', text: 'one' })),
    root(node('p', { id: 'p', text: 'two', className: 'hot' })),
  )
  expect(prediction).toEqual([
    { kind: 'className', fiber: f('p'), value: 'hot' },
    { kind: 'text', fiber: f('p'), value: 'two' },
  ])
})

test('last to first moves every other row', () => {
  const { prediction, f } = update(keyed('a', 'b', 'c', 'd'), keyed('d', 'a', 'b', 'c'))
  const parent = f('list')
  expect(prediction).toEqual([
    { kind: 'move', fiber: f('a'), parent, before: null },
    { kind: 'move', fiber: f('b'), parent, before: null },
    { kind: 'move', fiber: f('c'), parent, before: null },
  ])
})

test('first to last moves only one row', () => {
  const { prediction, f } = update(keyed('a', 'b', 'c', 'd'), keyed('b', 'c', 'd', 'a'))
  expect(prediction).toEqual([{ kind: 'move', fiber: f('a'), parent: f('list'), before: null }])
})

test('unkeyed prepend rewrites text and inserts the last row', () => {
  const { prediction, f, tree } = update(
    ul(li(null, 'A'), li(null, 'B')),
    ul(li(null, 'Z'), li(null, 'A'), li(null, 'B')),
  )
  const added = tree.children[0].children[2].fiber
  expect(prediction).toEqual([
    { kind: 'text', fiber: f('li-A'), value: 'Z' },
    { kind: 'text', fiber: f('li-B'), value: 'A' },
    { kind: 'insert', fiber: added, parent: f('list'), before: null },
  ])
})

test('stable-key prepend is one insert before the first row', () => {
  const { prediction, f, g } = update(keyed('a', 'b'), keyed('z', 'a', 'b'))
  expect(prediction).toEqual([
    { kind: 'insert', fiber: g('z'), parent: f('list'), before: f('a') },
  ])
})

test('same key with a different type removes, then inserts the subtree once', () => {
  const inner = () => node('p', { id: 'p', text: 'kept?' })
  const { prediction, f, g } = update(
    root(node('div', { id: 'box' }, [inner()])),
    root(node('section', { id: 'box' }, [inner()])),
  )
  expect(prediction).toEqual([
    { kind: 'remove', fiber: f('box'), parent: f('root') },
    { kind: 'insert', fiber: g('box'), parent: f('root'), before: null },
  ])
  expect(g('p')).not.toBe(f('p'))
})

test('changing the root type remounts everything', () => {
  const { prediction, f, g } = update(keyed('a'), { ...keyed('a'), type: 'section' })
  expect(prediction).toEqual([
    { kind: 'remove', fiber: f('root'), parent: '#root' },
    { kind: 'insert', fiber: g('root'), parent: '#root', before: null },
  ])
})

test("an inserted sibling's before skips siblings that are also being placed", () => {
  const { prediction, f, g } = update(keyed('a', 'b'), keyed('y', 'z', 'a', 'b'))
  expect(prediction).toEqual([
    { kind: 'insert', fiber: g('y'), parent: f('list'), before: f('a') },
    { kind: 'insert', fiber: g('z'), parent: f('list'), before: f('a') },
  ])
})

test('a single unkeyed child reuses an unkeyed fiber found after a keyed one', () => {
  const { prediction, f, g } = update(ul(li('a', 'A'), li(null, 'B')), ul(li(null, 'B', 'only')))
  expect(prediction).toEqual([{ kind: 'remove', fiber: f('a'), parent: f('list') }])
  expect(g('only')).toBe(f('li-B'))
})

test('a single child whose key matches a different type replaces everything from there', () => {
  const { prediction, f, g } = update(
    root(node('p', { key: 'a' }), node('p', { key: 'b' }), node('p', { key: 'c' })),
    root(node('h1', { key: 'b', id: 'b2' })),
  )
  expect(prediction).toEqual([
    { kind: 'remove', fiber: f('a'), parent: f('root') },
    { kind: 'remove', fiber: f('b'), parent: f('root') },
    { kind: 'remove', fiber: f('c'), parent: f('root') },
    { kind: 'insert', fiber: g('b2'), parent: f('root'), before: null },
  ])
})

test('key "1" does not match index 1', () => {
  // The first row's key mismatch forces the map phase, where unkeyed rows are stored by index.
  const { prediction } = update(
    ul(li('x', 'X'), li(null, 'one'), li('y', 'Y')),
    ul(li('y', 'Y'), li('1', 'one', 'k1')),
  )
  expect(prediction.map((op) => op.kind)).toEqual(['remove', 'remove', 'insert'])
})

test('text to children clears text before the first insert', () => {
  const { prediction, f, g } = update(
    root(node('p', { id: 'p', text: 'hi' })),
    root(node('p', { id: 'p' }, [node('button', { id: 'b1' }), node('button', { id: 'b2' })])),
  )
  expect(prediction).toEqual([
    { kind: 'text', fiber: f('p'), value: '' },
    { kind: 'insert', fiber: g('b1'), parent: f('p'), before: null },
    { kind: 'insert', fiber: g('b2'), parent: f('p'), before: null },
  ])
})

test('children to text removes them, then sets text', () => {
  const { prediction, f } = update(
    root(node('p', { id: 'p' }, [node('button', { id: 'b1' })])),
    root(node('p', { id: 'p', text: 'hi' })),
  )
  expect(prediction).toEqual([
    { kind: 'remove', fiber: f('b1'), parent: f('p') },
    { kind: 'text', fiber: f('p'), value: 'hi' },
  ])
})

test('snapshots keep the DOM still during render and match the tree at the end', () => {
  const { steps, tree, mounted } = update(keyed('a', 'b', 'c'), keyed('c', 'a', 'd'))
  const render = steps.filter((s) => s.phase !== 'commit')
  expect(render.length).toBeGreaterThan(3)
  for (const step of render) expect(step.snapshot.dom).toEqual(mounted.tree)
  expect(steps.at(-1)!.snapshot.dom).toEqual(tree)
  expect(steps.at(-1)!.phase).toBe('commit')
})

test('snapshots expose the map and lastPlacedIndex only while placing children', () => {
  const { steps } = update(keyed('a', 'b', 'c'), keyed('c', 'a', 'b'))
  const mapSteps = steps.filter((s) => s.snapshot.remaining !== null)
  expect(mapSteps[0].snapshot.remaining).toHaveLength(3)
  expect(mapSteps.every((s) => s.phase === 'render')).toBe(true)
  expect(mapSteps.map((s) => s.snapshot.lastPlacedIndex)).toEqual([0, 2, 2, 2])
  for (const s of steps.filter((s) => s.phase !== 'render')) {
    expect(s.snapshot).toMatchObject({ remaining: null, lastPlacedIndex: null })
  }
})

test('each commit step carries its operation, and step ids are unique', () => {
  const { steps, prediction } = update(keyed('a', 'b', 'c'), keyed('c', 'a', 'd'))
  expect(steps.flatMap((s) => s.snapshot.op ?? [])).toEqual(prediction)
  expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length)
})

test('decisions flag inserts, moves and updates by canvas node', () => {
  const { steps } = update(
    ul(li('a', 'A'), li('b', 'B')),
    ul(li('b', 'B'), li('a', 'changed'), li('c', 'C')),
  )
  const { decisions } = steps.at(-1)!.snapshot
  expect(decisions.b).toMatchObject({ reused: true, flags: [] })
  expect(decisions.a).toMatchObject({ reused: true, flags: ['move', 'update'] })
  expect(decisions.c).toMatchObject({ reused: false, flags: ['insert'] })
})

test('steps point at the code line of their canvas node, except for removed ones', () => {
  const { steps } = update(keyed('a', 'b'), keyed('b', 'c'))
  const anchorOf = (title: RegExp) => steps.find((s) => title.test(s.title))?.codeAnchor
  expect(anchorOf(/^Reuse .* key="b"/)).toBe('b')
  expect(anchorOf(/^Insert/)).toBe('c')
  expect(anchorOf(/^Remove/)).toBeUndefined()
})

test('a moved node runs its children, then its move, then its own updates', () => {
  const { prediction } = update(
    root(
      node('p', { key: 'a', className: 'old' }, [node('button', { id: 'btn', text: 'x' })]),
      node('p', { key: 'b' }),
    ),
    root(
      node('p', { key: 'b' }),
      node('p', { key: 'a', className: 'new' }, [node('button', { id: 'btn', text: 'y' })]),
    ),
  )
  expect(prediction.map((op) => op.kind)).toEqual(['text', 'move', 'className'])
})
