import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { preloadFeatures } from 'motion/react'
import { useVdomLab } from './useVdomLab'
import { resolveDrop } from './drops'
import { VdomModule } from './VdomModule'

beforeEach(async () => {
  await preloadFeatures()
  // The first preset leaves keys out on purpose, and live React warns about it.
  vi.spyOn(console, 'error').mockImplementation((message: unknown) => {
    if (!String(message).includes('unique "key" prop')) throw new Error(String(message))
  })
})

async function startLab() {
  const hook = renderHook(() => useVdomLab())
  await act(async () => {})
  return hook.result
}

const text = (id: string, value: string) => ({ kind: 'set', id, patch: { text: value } }) as const

test('resolveDrop maps palette, node and trash drops to edits', () => {
  expect(resolveDrop('palette:li', 'slot:list:2')).toEqual({
    kind: 'insert',
    elementType: 'li',
    parentId: 'list',
    index: 2,
  })
  expect(resolveDrop('node:n1', 'slot:list:0')).toEqual({
    kind: 'move',
    id: 'n1',
    parentId: 'list',
    index: 0,
  })
  expect(resolveDrop('node:n1', 'into:list')).toEqual({
    kind: 'move',
    id: 'n1',
    parentId: 'list',
    index: Infinity,
  })
  expect(resolveDrop('node:n1', 'trash')).toEqual({ kind: 'remove', id: 'n1' })
  expect(resolveDrop('palette:p', 'trash')).toBeNull()
})

test('starts with the first preset rendered, and the model agrees with React', async () => {
  const lab = await startLab()
  expect(lab.current.run?.prediction).toHaveLength(1)
  expect(lab.current.observed).toEqual(lab.current.run?.prediction)
  expect(lab.current.host).toHaveTextContent('Ada')
})

test('an edit renders immediately and predicted equals observed', async () => {
  const lab = await startLab()
  act(() => lab.current.edit(text('name-Ada', 'Augusta')))
  expect(lab.current.run?.prediction.map((op) => op.kind)).toEqual(['text'])
  expect(lab.current.observed).toEqual(lab.current.run?.prediction)
  expect(lab.current.host).toHaveTextContent('Augusta')
  expect(lab.current.pending).toBe(false)
})

test('batch mode queues edits until Render', async () => {
  const lab = await startLab()
  act(() => lab.current.setBatch(true))
  act(() => lab.current.edit(text('name-Ada', 'Augusta')))
  act(() => lab.current.edit(text('name-Alan', 'Turing')))
  expect(lab.current.pending).toBe(true)
  expect(lab.current.host).not.toHaveTextContent('Augusta')

  act(() => lab.current.render())
  expect(lab.current.pending).toBe(false)
  expect(lab.current.run?.prediction).toHaveLength(2)
  expect(lab.current.observed).toEqual(lab.current.run?.prediction)
})

test('turning batch mode off renders queued edits', async () => {
  const lab = await startLab()
  act(() => lab.current.setBatch(true))
  act(() => lab.current.edit(text('name-Ada', 'Augusta')))
  act(() => lab.current.setBatch(false))
  expect(lab.current.pending).toBe(false)
  expect(lab.current.host).toHaveTextContent('Augusta')
})

test('a refused edit shows its reason and leaves the canvas unchanged', async () => {
  const lab = await startLab()
  const before = lab.current.draft
  const run = lab.current.run
  act(() => lab.current.edit({ kind: 'insert', elementType: 'p', parentId: 'input-Ada', index: 0 }))
  expect(lab.current.refusal).toMatchObject({ nodeId: 'input-Ada' })
  expect(lab.current.refusal?.reason).toMatch(/input/)
  expect(lab.current.draft).toBe(before)
  expect(lab.current.run).toBe(run)

  act(() => lab.current.edit(text('name-Ada', 'Augusta')))
  expect(lab.current.refusal).toBeNull()
})

test('removing the selected node, or its parent, clears the selection', async () => {
  const lab = await startLab()
  act(() => lab.current.select('name-Ada'))
  act(() => lab.current.edit({ kind: 'remove', id: 'row-Ada' }))
  expect(lab.current.selectedId).toBeNull()
})

test('presets load their start tree, then apply their change', async () => {
  const lab = await startLab()
  act(() => lab.current.loadPreset('last-to-first'))
  expect(lab.current.host).toHaveTextContent('Row ARow BRow CRow D')
  act(() => lab.current.applyPreset())
  expect(lab.current.run?.prediction.map((op) => op.kind)).toEqual(['move', 'move', 'move'])
  expect(lab.current.observed).toEqual(lab.current.run?.prediction)
  expect(lab.current.canApplyPreset).toBe(false)
})

test('editing by hand ends the preset, so its change cannot overwrite the edit', async () => {
  const lab = await startLab()
  expect(lab.current.canApplyPreset).toBe(true)
  act(() => lab.current.edit(text('name-Ada', 'Augusta')))
  expect(lab.current.canApplyPreset).toBe(false)
})

test('resetting live React remounts the current canvas', async () => {
  const lab = await startLab()
  act(() => lab.current.edit(text('name-Ada', 'Augusta')))
  act(() => lab.current.resetLive())
  expect(lab.current.run?.prediction.map((op) => op.kind)).toEqual(['insert'])
  expect(lab.current.observed).toEqual(lab.current.run?.prediction)
})

// ── Through the interface ───────────────────────────────────────────────────

async function openModule() {
  render(<VdomModule />)
  const canvas = await screen.findByRole('group', { name: 'Canvas' })
  await within(screen.getByRole('region', { name: 'Live React' })).findByText('Ada')
  return canvas
}
const live = () => screen.getByRole('region', { name: 'Live React' })

test('inspector edits apply on Enter or blur, not on each keystroke', async () => {
  const canvas = await openModule()
  await userEvent.click(within(canvas).getByRole('button', { name: /^p .*Ada/ }))
  const field = screen.getByRole('textbox', { name: 'Text' })
  await userEvent.clear(field)
  await userEvent.type(field, 'Augusta Ada')
  expect(live()).not.toHaveTextContent('Augusta')
  await userEvent.keyboard('{Enter}')
  expect(live()).toHaveTextContent('Augusta Ada')

  await userEvent.type(field, '!')
  await userEvent.tab()
  expect(live()).toHaveTextContent('Augusta Ada!')
})

test('Escape in the inspector reverts the field', async () => {
  const canvas = await openModule()
  await userEvent.click(within(canvas).getByRole('button', { name: /^p .*Ada/ }))
  const field = screen.getByRole('textbox', { name: 'Text' })
  await userEvent.type(field, ' nope{Escape}')
  expect(field).toHaveValue('Ada')
  await userEvent.tab()
  expect(live()).not.toHaveTextContent('nope')
})

test('a refused inspector edit shows the reason and restores the field', async () => {
  const canvas = await openModule()
  await userEvent.click(screen.getByRole('button', { name: /Prepend, stable keys/ }))
  await userEvent.click(within(canvas).getByRole('button', { name: /^li key ada/ }))
  const field = screen.getByRole('textbox', { name: 'Key' })
  await userEvent.clear(field)
  await userEvent.type(field, 'grace{Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent('"grace"')
  expect(field).toHaveValue('ada')
})

test('clicking a palette item adds it to the selected element', async () => {
  const canvas = await openModule()
  await userEvent.click(within(canvas).getByRole('button', { name: /^ul/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Add li' }))
  expect(live()).toHaveTextContent('Item')
})

test('the module reports a match with real React', async () => {
  await openModule()
  expect(within(live()).getByRole('status')).toHaveTextContent(/^Match/)
})

// ── Labels in the visualizer ────────────────────────────────────────────────

const labelsIn = (tree: string) =>
  within(screen.getByRole('region', { name: tree }))
    .getAllByRole('listitem')
    .map((row) => [row.textContent!.match(/^[a-z]+\d?/)![0], row.querySelector('svg')!.getAttribute('aria-label')])

test('nodes in a remounted subtree are never labeled Reused', async () => {
  await openModule()
  await userEvent.click(screen.getByRole('button', { name: 'Change parent type' }))
  await userEvent.click(screen.getByRole('button', { name: 'Apply change' }))
  const player = screen.getByRole('slider', { name: 'Step' }) as HTMLInputElement
  const last = Number(player.max)
  for (let i = 0; i < last - 1; i++) {
    await userEvent.click(screen.getByRole('button', { name: 'Next step' }))
  }
  // Removed rows animate out first.
  await waitFor(() => expect(labelsIn('Real DOM')).toHaveLength(5))
  const [root, top, ...inside] = labelsIn('Real DOM')
  expect(root[1]).toBe('Reused')
  expect(top[1]).toBe('Insert')
  expect(inside).toHaveLength(3)
  expect(inside.every(([, label]) => label === 'New')).toBe(true)

  // Only the top of the subtree gets an insert flag.
  expect(labelsIn('New elements').slice(1).map(([, label]) => label)).toEqual([
    'Insert',
    'New',
    'New',
    'New',
  ])

  await userEvent.click(screen.getByRole('button', { name: 'Next step' }))
  expect(labelsIn('Real DOM').slice(1).every(([, label]) => label === 'New')).toBe(true)
})

test('a refusal is also shown in the inspector, where the edit was made', async () => {
  const canvas = await openModule()
  await userEvent.click(screen.getByRole('button', { name: /Prepend, stable keys/ }))
  await userEvent.click(within(canvas).getByRole('button', { name: /^li key ada/ }))
  const field = screen.getByRole('textbox', { name: 'Key' })
  await userEvent.clear(field)
  await userEvent.type(field, 'grace{Enter}')
  expect(screen.getByRole('region', { name: /^Selected/ })).toHaveTextContent('"grace"')
})

test('leaving a refused field by clicking another element keeps the reason on screen', async () => {
  const canvas = await openModule()
  await userEvent.click(screen.getByRole('button', { name: /Prepend, stable keys/ }))
  await userEvent.click(within(canvas).getByRole('button', { name: /^li key ada/ }))
  const field = screen.getByRole('textbox', { name: 'Key' })
  await userEvent.clear(field)
  await userEvent.type(field, 'grace')
  await userEvent.click(within(canvas).getByRole('button', { name: /^li key alan/ }))
  expect(screen.getByRole('alert')).toHaveTextContent('"grace"')
})
