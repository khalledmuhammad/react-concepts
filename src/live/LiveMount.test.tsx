import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Activity, StrictMode } from 'react'
import { expect, test, vi } from 'vitest'
import { reconcile } from '../engine/vdom/reconcile'
import { node } from '../test/nodes'
import { LiveMount } from './LiveMount'
import { createVdomHarness } from './vdomHarness'

test('typed input text survives being hidden and shown', async () => {
  const harness = createVdomHarness()
  const tree = node('div', { id: 'root' }, [node('input', { id: 'in' })])
  harness.render(tree, reconcile(null, tree, 1).tree)

  const view = (mode: 'visible' | 'hidden') => (
    <StrictMode>
      <Activity mode={mode}>
        <LiveMount host={harness.host} error={null} onReset={() => {}} />
      </Activity>
    </StrictMode>
  )
  const { rerender } = render(view('visible'))
  await userEvent.type(screen.getByRole('textbox'), 'hello')

  rerender(view('hidden'))
  expect(document.body.contains(harness.host)).toBe(false)
  rerender(view('visible'))
  expect(screen.getByRole('textbox')).toHaveValue('hello')
})

test('shows an error with a Reset button that calls onReset', async () => {
  const onReset = vi.fn()
  render(
    <LiveMount host={document.createElement('div')} error={new Error('boom')} onReset={onReset} />,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('boom')
  await userEvent.click(screen.getByRole('button', { name: 'Reset live React' }))
  expect(onReset).toHaveBeenCalledOnce()
})
