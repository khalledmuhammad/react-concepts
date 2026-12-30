import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import type { CodeLine } from './code'
import { ComparisonTable } from './ComparisonTable'
import { Drawer } from './Drawer'

const code: CodeLine[] = [
  { text: 'function App() {' },
  { text: '  return <p>hi</p>', anchor: 'p' },
  { text: '}' },
]
const step = { title: 'Reuse #f2', detail: 'Same key, same type.' }

test('Drawer marks the active line and switches tabs', async () => {
  render(<Drawer code={code} activeAnchor="p" step={step} notes={<p>Fibers persist.</p>} />)
  const current = document.querySelector('[aria-current="true"]')
  expect(current).toHaveTextContent('return <p>hi</p>')
  expect(screen.queryByText('Fibers persist.')).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('tab', { name: 'Under the Hood' }))
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Same key, same type.')
  expect(screen.getByText('Fibers persist.')).toBeInTheDocument()
  expect(document.querySelector('[aria-current="true"]')).toBeNull()
})

test('Drawer tabs work with the arrow keys', async () => {
  render(<Drawer code={code} step={step} notes={null} />)
  await userEvent.click(screen.getByRole('tab', { name: 'Code' }))
  await userEvent.keyboard('{ArrowRight}')
  const hood = screen.getByRole('tab', { name: 'Under the Hood' })
  expect(hood).toHaveFocus()
  expect(hood).toHaveAttribute('aria-selected', 'true')
})

test('Drawer collapses and expands', async () => {
  render(<Drawer code={code} step={step} notes={null} />)
  await userEvent.click(screen.getByRole('button', { name: 'Collapse drawer' }))
  expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Expand drawer' }))
  expect(screen.getByRole('tabpanel')).toBeInTheDocument()
})

test('choosing a tab expands a collapsed drawer', async () => {
  render(<Drawer code={code} step={step} notes={<p>Notes</p>} />)
  await userEvent.click(screen.getByRole('button', { name: 'Collapse drawer' }))
  await userEvent.click(screen.getByRole('tab', { name: 'Under the Hood' }))
  expect(screen.getByText('Notes')).toBeInTheDocument()
})

test('ComparisonTable reports a match when every row agrees', () => {
  render(
    <ComparisonTable
      rows={[
        { predicted: 'move #f2', observed: 'move #f2' },
        { predicted: 'text #f3', observed: 'text #f3' },
      ]}
    />,
  )
  expect(screen.getByRole('status')).toHaveTextContent(/^Match/)
})

test('ComparisonTable reports a mismatch with both values', () => {
  render(
    <ComparisonTable
      rows={[
        { predicted: 'move #f2', observed: 'insert #f9' },
        { predicted: 'text #f3', observed: null },
      ]}
    />,
  )
  expect(screen.getByRole('status')).toHaveTextContent(/^Mismatch/)
  const rows = screen.getAllByRole('row').slice(1)
  expect(within(rows[0]).getByText('move #f2')).toBeInTheDocument()
  expect(within(rows[0]).getByText('insert #f9')).toBeInTheDocument()
  expect(within(rows[1]).getByText('nothing')).toBeInTheDocument()
})

test('ComparisonTable treats two empty lists as a match', () => {
  render(<ComparisonTable rows={[]} />)
  expect(screen.getByRole('status')).toHaveTextContent(/^Match/)
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
})
