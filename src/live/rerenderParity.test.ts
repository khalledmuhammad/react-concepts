import { expect, test } from 'vitest'
import { INITIAL_STATE, simulate } from '../engine/rerender/simulate'
import type { InstanceId } from '../engine/rerender/types'
import { createRng, randomSetup, randomTrigger } from '../test/random'
import { createRerenderHarness } from './rerenderHarness'

const seeds = Array.from({ length: 500 }, (_, i) => i)
const sizes = new Set<number>()

test.each(seeds)('the model predicts which components React renders: seed %i', (seed) => {
  const rng = createRng(seed)
  const setup = randomSetup(rng)
  const harness = createRerenderHarness()
  harness.configure(setup)
  let state = INITIAL_STATE
  for (let i = 0; i < 6; i++) {
    const trigger = randomTrigger(rng)
    const run = simulate(setup, state, trigger)
    state = run.state
    const label = JSON.stringify({ setup, trigger })
    expect(harness.trigger(trigger), label).toEqual(run.prediction)
    expect(harness.counts(), label).toEqual(state.counts)
    sizes.add(run.prediction.length)
  }
  expect(harness.error()).toBeNull()
})

test('the random runs covered small and full updates', () => {
  expect(sizes.has(1)).toBe(true)
  expect(sizes.has(8)).toBe(true)
  expect(sizes.size).toBeGreaterThan(5)
})

test('configure resets counts, and mount renders are not counted', () => {
  const harness = createRerenderHarness()
  const plain = { memo: [], consumers: [], stable: [] }
  const zero = Object.fromEntries(
    Object.keys(INITIAL_STATE.counts).map((id) => [id, 0]),
  ) as Record<InstanceId, number>
  harness.configure(plain)
  expect(harness.counts()).toEqual(zero)
  harness.trigger({ kind: 'state', target: 'App' })
  expect(harness.counts().Row3).toBe(1)
  harness.configure({ ...plain, memo: ['Row'] })
  expect(harness.counts()).toEqual(zero)
})

test('the live tree shows each count', () => {
  const harness = createRerenderHarness()
  harness.configure({ memo: [], consumers: ['Header'], stable: [] })
  harness.trigger({ kind: 'theme' })
  expect(harness.host).toHaveTextContent('Header')
  expect(harness.host).toHaveTextContent('light')
  expect(harness.host.querySelector('[data-instance="Row2"]')).toHaveTextContent('1')
})
