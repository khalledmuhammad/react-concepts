import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { MODULES, type ModuleDef } from './registry'

const nav = () => screen.getByRole('navigation', { name: 'Modules' })
const heading = () => screen.getByRole('heading', { level: 1 })

beforeEach(() => {
  window.location.hash = ''
})

test('lists all 12 modules in four groups', () => {
  render(<App />)
  expect(within(nav()).getAllByRole('button')).toHaveLength(12)
  expect(within(nav()).getAllByRole('heading').map((h) => h.textContent)).toEqual([
    'Core',
    'Hooks & State',
    'Performance',
    'Advanced',
  ])
})

test('opens the Virtual DOM module by default', () => {
  render(<App />)
  expect(heading()).toHaveTextContent('JSX & Virtual DOM')
})

test('opens the module named in the hash', () => {
  window.location.hash = '#/re-renders'
  render(<App />)
  expect(heading()).toHaveTextContent('Re-renders & memo')
})

test.each(['#/nope', '#/fiber'])('falls back to Virtual DOM for %s', (hash) => {
  window.location.hash = hash
  render(<App />)
  expect(heading()).toHaveTextContent('JSX & Virtual DOM')
})

test('clicking a module opens it and updates the hash', async () => {
  render(<App />)
  await userEvent.click(within(nav()).getByRole('button', { name: /Re-renders & memo/ }))
  expect(heading()).toHaveTextContent('Re-renders & memo')
  expect(window.location.hash).toBe('#/re-renders')
})

test('locked modules are disabled and show their topic', () => {
  render(<App />)
  const locked = MODULES.filter((m) => !m.Component)
  expect(locked).toHaveLength(10)
  for (const m of locked) {
    const button = within(nav()).getByRole('button', { name: new RegExp(m.title) })
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent(m.topic)
  }
})

test('a module that throws leaves the sidebar usable', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const modules: ModuleDef[] = MODULES.map((m) =>
    m.id === 'virtual-dom'
      ? {
          ...m,
          Component: () => {
            throw new Error('boom')
          },
        }
      : m,
  )
  render(<App modules={modules} />)
  expect(screen.getByRole('alert')).toHaveTextContent('boom')
  await userEvent.click(within(nav()).getByRole('button', { name: /Re-renders & memo/ }))
  expect(heading()).toHaveTextContent('Re-renders & memo')
  quiet.mockRestore()
})
