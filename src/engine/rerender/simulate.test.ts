import { describe, expect, test } from 'vitest'
import { INITIAL_STATE, simulate } from './simulate'
import { INSTANCES, type InstanceId, type RerenderSetup, type Trigger } from './types'

const setup = (s: Partial<RerenderSetup> = {}): RerenderSetup => ({
  memo: [],
  consumers: [],
  stable: [],
  ...s,
})
const on = (target: InstanceId): Trigger => ({ kind: 'state', target })
const theme: Trigger = { kind: 'theme' }

const ROWS: InstanceId[] = ['Row1', 'Row2', 'Row3']
const ALL = [...INSTANCES]
const shielded = setup({ memo: ['Dashboard'], stable: ['filters', 'onSelect'] })
const shieldedConsumer = { ...shielded, consumers: ['Row' as const] }
const stableContext = {
  ...shieldedConsumer,
  stable: ['filters', 'onSelect', 'contextValue'] as RerenderSetup['stable'],
}

const cases: [name: string, setup: RerenderSetup, trigger: Trigger, renders: InstanceId[]][] = [
  ['a parent render renders everything below it', setup(), on('App'), ALL],
  ['memo on Header blocks it', setup({ memo: ['Header'] }), on('App'), ALL.filter((c) => c !== 'Header')],
  ['memo on Dashboard fails with unstable props', setup({ memo: ['Dashboard'] }), on('App'), ALL],
  ['memo with stable props blocks the subtree', shielded, on('App'), ['App', 'Header']],
  ['stable props without memo save nothing', setup({ stable: ['filters', 'onSelect'] }), on('App'), ALL],
  [
    'memo on Chart fails while options is new',
    setup({ memo: ['Chart'] }),
    on('Dashboard'),
    ['Dashboard', 'Chart', 'List', ...ROWS],
  ],
  [
    'memo on Chart works once options is stable',
    setup({ memo: ['Chart'], stable: ['options'] }),
    on('Dashboard'),
    ['Dashboard', 'List', ...ROWS],
  ],
  [
    'memo on List works because its props are forwarded unchanged',
    setup({ memo: ['List'] }),
    on('Dashboard'),
    ['Dashboard', 'Chart'],
  ],
  ['own state goes through the shield', setup({ memo: ['List'] }), on('List'), ['List', ...ROWS]],
  ['memo on Row stops at the list', setup({ memo: ['Row'] }), on('List'), ['List']],
  ['an unstable context value reaches consumers', shieldedConsumer, on('App'), ['App', 'Header', ...ROWS]],
  ['a stable context value does not', stableContext, on('App'), ['App', 'Header']],
  ['a real context change reaches consumers', stableContext, theme, ['App', 'Header', ...ROWS]],
  ['one row renders alone', setup(), on('Row2'), ['Row2']],
]

test.each(cases)('%s', (_, s, trigger, renders) => {
  expect(simulate(s, INITIAL_STATE, trigger).prediction).toEqual(renders)
})

const last = (s: RerenderSetup, trigger: Trigger) =>
  simulate(s, INITIAL_STATE, trigger).steps.at(-1)!.snapshot

describe('causes', () => {
  test('a broken shield is blamed on its props', () => {
    const { cause } = last(setup({ memo: ['Dashboard'] }), on('App'))
    expect(cause).toMatchObject({
      App: 'own state',
      Header: 'parent rendered',
      Dashboard: 'props changed',
      List: 'parent rendered',
    })
  })

  test('context is named even through a shield', () => {
    expect(last(shieldedConsumer, on('App')).cause.Row1).toBe('context changed')
  })
})

test('React bails out through components on the way to a consumer, and through their siblings', () => {
  expect(last(shieldedConsumer, on('App')).status).toEqual({
    App: 'rendered',
    Header: 'rendered',
    Dashboard: 'bailout',
    Chart: 'bailout',
    List: 'bailout',
    Row1: 'rendered',
    Row2: 'rendered',
    Row3: 'rendered',
  })
})

test('React bails out down the path to a component whose state changed', () => {
  expect(last(setup(), on('Row2')).status).toEqual({
    App: 'bailout',
    Header: 'bailout',
    Dashboard: 'bailout',
    Chart: 'bailout',
    List: 'bailout',
    Row1: 'bailout',
    Row2: 'rendered',
    Row3: 'bailout',
  })
})

test('React never visits anything below a bailout with no pending work under it', () => {
  expect(last(shielded, on('App')).status).toMatchObject({
    Dashboard: 'bailout',
    Chart: 'skipped',
    List: 'skipped',
    Row1: 'skipped',
  })
})

test('unstable values get a new reference only when their owner renders', () => {
  const first = simulate(setup(), INITIAL_STATE, on('Dashboard')).state
  expect(first.refs).toEqual({ filters: 1, options: 2, contextValue: 1, onSelect: 1 })
  const second = simulate(setup({ stable: ['filters'] }), first, on('App')).state
  expect(second.refs).toEqual({ filters: 1, options: 3, contextValue: 2, onSelect: 2 })
})

test('a stable context value still changes with the theme', () => {
  const { state } = simulate(setup({ stable: ['contextValue'] }), INITIAL_STATE, theme)
  expect(state.refs.contextValue).toBe(2)
  expect(state.theme).toBe('light')
})

test('the props table shows each reference check', () => {
  const { steps } = simulate(setup({ memo: ['Dashboard'], stable: ['filters'] }), INITIAL_STATE, on('App'))
  const step = steps.find((s) => s.snapshot.current === 'Dashboard')!
  expect(step.snapshot.props).toEqual([
    { name: 'filters', before: '#a1', after: '#a1', equal: true },
    { name: 'onSelect', before: '#f1', after: '#f2', equal: false },
  ])
})

test('counts accumulate, and the input state is left alone', () => {
  const first = simulate(setup(), INITIAL_STATE, on('App')).state
  const second = simulate(setup(), first, on('Row1')).state
  expect(second.counts).toMatchObject({ App: 1, Row1: 2, Row2: 1 })
  expect(INITIAL_STATE.counts.App).toBe(0)
})

test('the last step names every DOM change, including the theme text', () => {
  const lastDetail = (s: RerenderSetup, trigger: Trigger) =>
    simulate(s, INITIAL_STATE, trigger).steps.at(-1)!.detail
  expect(lastDetail(setup({ consumers: ['Header'] }), theme)).toMatch(/counters and the theme/)
  expect(lastDetail(setup(), theme)).toMatch(/just the counters/)
  expect(lastDetail(setup({ consumers: ['Header'] }), on('App'))).toMatch(/just the counters/)
})
