import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { reconcile } from '../engine/vdom/reconcile'
import { createRng, mutateTree, randomTree } from '../test/random'
import { createVdomHarness } from './vdomHarness'

// Random trees leave keys out on purpose, and React warns about that.
beforeAll(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterAll(() => {
  vi.restoreAllMocks()
})

const seeds = Array.from({ length: 500 }, (_, i) => i)
const kinds = new Set<string>()

test.each(seeds)('the model predicts what React does: seed %i', (seed) => {
  const rng = createRng(seed)
  const harness = createVdomHarness()
  let next = randomTree(rng)
  let run = reconcile(null, next, 1)
  expect(harness.render(next, run.tree)).toEqual(run.prediction)
  for (let i = 0; i < 4; i++) {
    next = mutateTree(rng, next)
    run = reconcile(run.tree, next, run.nextFiber)
    expect(harness.render(next, run.tree)).toEqual(run.prediction)
    for (const op of run.prediction) kinds.add(op.kind)
  }
  expect(harness.error()).toBeNull()
})

test('the random updates exercised every kind of operation', () => {
  expect([...kinds].sort()).toEqual(['className', 'insert', 'move', 'remove', 'text'])
})
