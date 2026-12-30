import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useReducedMotionConfig } from 'motion/react'
import { expect, test, vi } from 'vitest'
import { App } from './App'
import { MODULES } from './registry'

// Kept in its own file: motion reads the system setting once per page load.
test('the animation switch follows the system setting and can override it', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('reduce'),
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  )
  const Probe = () => <h1>{useReducedMotionConfig() ? 'still' : 'moving'}</h1>
  render(
    <App modules={MODULES.map((m) => (m.id === 'virtual-dom' ? { ...m, Component: Probe } : m))} />,
  )
  const toggle = screen.getByRole('switch', { name: 'Animations' })
  expect(toggle).not.toBeChecked()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('still')

  await userEvent.click(toggle)
  expect(toggle).toBeChecked()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('moving')
})
