import { act, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { INITIAL_STATE } from '../../engine/rerender/simulate'
import { RerenderModule } from './RerenderModule'
import { useRerenderLab } from './useRerenderLab'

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
