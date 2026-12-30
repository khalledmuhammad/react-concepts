import { act, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { INITIAL_STATE, simulate } from '../../engine/rerender/simulate'
import type { InstanceId, RerenderSetup, Trigger } from '../../engine/rerender/types'
import { RerenderModule } from './RerenderModule'
import { EMPTY_SETUP } from './tokens'
import { useRerenderLab } from './useRerenderLab'
import { Visualizer } from './Visualizer'

async function startLab() {
  const hook = renderHook(() => useRerenderLab())
  await act(async () => {})
  return hook.result
}

test('dropping a token rebuilds the tree and resets all counts', async () => {
  const lab = await startLab()
  act(() => lab.current.trigger({ kind: 'state', target: 'App' }))
  expect(lab.current.state.counts.Row1).toBe(1)

  act(() => lab.current.drop('token:memo', 'component:Header'))
  expect(lab.current.setup.memo).toEqual(['Header'])
  expect(lab.current.state).toEqual(INITIAL_STATE)
  expect(lab.current.liveCounts).toEqual(INITIAL_STATE.counts)
  expect(lab.current.run).toBeNull()
})

test('a refused drop explains itself and changes nothing', async () => {
  const lab = await startLab()
  act(() => lab.current.trigger({ kind: 'state', target: 'App' }))
  const { setup, state } = lab.current
  act(() => lab.current.drop('token:memo', 'component:App'))
  expect(lab.current.refusal).toMatchObject({ target: 'component:App' })
  expect(lab.current.setup).toBe(setup)
  expect(lab.current.state).toBe(state)

  act(() => lab.current.trigger({ kind: 'theme' }))
  expect(lab.current.refusal).toBeNull()
})

test('dropping nowhere keeps the counts', async () => {
  const lab = await startLab()
  act(() => lab.current.trigger({ kind: 'state', target: 'App' }))
  act(() => lab.current.drop('token:memo', null))
  expect(lab.current.state.counts.App).toBe(1)
})

test('ten rapid triggers leave model and live counts equal', async () => {
  const lab = await startLab()
  for (let i = 0; i < 10; i++) {
    act(() => lab.current.trigger({ kind: 'state', target: i % 2 ? 'App' : 'List' }))
  }
  expect(lab.current.state.counts).toMatchObject({ App: 5, List: 10 })
  expect(lab.current.liveCounts).toEqual(lab.current.state.counts)
})

async function openModule() {
  render(<RerenderModule />)
  await within(screen.getByRole('region', { name: 'Live React' })).findByText('Dashboard')
}
const visualizer = () => screen.getByRole('region', { name: 'Execution visualizer' })
const live = () => screen.getByRole('region', { name: 'Live React' })

test('Trigger parent render shows 8 of 8 rendered, and React agrees', async () => {
  await openModule()
  await userEvent.click(screen.getByRole('button', { name: 'Trigger parent render' }))
  expect(within(visualizer()).getByText('8 of 8 rendered')).toBeInTheDocument()
  expect(within(live()).getByRole('status')).toHaveTextContent(/^Match/)
})

test('each component can update its own state', async () => {
  await openModule()
  await userEvent.click(screen.getByRole('button', { name: 'Update state in Row2' }))
  expect(within(visualizer()).getByText('1 of 8 rendered')).toBeInTheDocument()
})

test('rapid clicks during playback stay in step with React', async () => {
  await openModule()
  const button = screen.getByRole('button', { name: 'Trigger parent render' })
  for (let i = 0; i < 6; i++) await userEvent.click(button)
  expect(within(live()).getByRole('status')).toHaveTextContent(/^Match/)
  expect(live().querySelector('[data-instance="Row3"]')).toHaveTextContent('6')
})

// ── What the visualizer claims ──────────────────────────────────────────────

const shielded = { memo: ['Header' as const], consumers: [], stable: [] }
const stepAt = (setup: RerenderSetup, trigger: Trigger, id: InstanceId) =>
  simulate(setup, INITIAL_STATE, trigger).steps.find((s) => s.snapshot.current === id && s.phase === 'render')!
const show = (setup: RerenderSetup, trigger: Trigger, id: InstanceId) =>
  render(
    <Visualizer
      setup={setup}
      snapshot={stepAt(setup, trigger, id).snapshot}
      stepKey="0"
      renderedTotal={1}
    />,
  )

test('without memo, the props table says React compared nothing', () => {
  show(EMPTY_SETUP, { kind: 'state', target: 'App' }, 'Dashboard')
  const table = screen.getByRole('table')
  expect(table).toHaveAccessibleName(/did not compare/)
  expect(table).not.toHaveTextContent(/Object\.is|different/)
  expect(table).toHaveTextContent('#a1 → #a2')
})

test('with memo, the props table shows the comparison', () => {
  show(shielded, { kind: 'state', target: 'App' }, 'Header')
  expect(screen.getByRole('table')).toHaveAccessibleName(/Object\.is/)
  expect(screen.getByRole('table')).toHaveTextContent('same')
})

test('memo gets credit only for a render it stopped', () => {
  const { unmount } = show(shielded, { kind: 'state', target: 'App' }, 'Header')
  expect(screen.getByText('stopped by memo')).toBeInTheDocument()
  unmount()
  show(shielded, { kind: 'state', target: 'Row2' }, 'Row2')
  expect(screen.queryByText('stopped by memo')).not.toBeInTheDocument()
})
