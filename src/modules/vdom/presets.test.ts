import { expect, test } from 'vitest'
import { validateTree } from '../../engine/vdom/edits'
import { reconcile } from '../../engine/vdom/reconcile'
import { VDOM_PRESETS } from './presets'

const expected: Record<string, string[]> = {
  'prepend-none': ['text', 'text', 'text', 'insert'],
  'prepend-index': ['text', 'text', 'text', 'insert'],
  'prepend-stable': ['insert'],
  'retag-parent': ['remove', 'insert'],
  'last-to-first': ['move', 'move', 'move'],
  'first-to-last': ['move'],
}

test('there is one preset per expectation', () => {
  expect(VDOM_PRESETS.map((p) => p.id)).toEqual(Object.keys(expected))
})

test.each(VDOM_PRESETS)('$id costs what its lesson says', (preset) => {
  expect(validateTree(preset.start)).toBeNull()
  expect(validateTree(preset.changed)).toBeNull()
  const mounted = reconcile(null, preset.start, 1)
  const { prediction } = reconcile(mounted.tree, preset.changed, mounted.nextFiber)
  expect(prediction.map((op) => op.kind)).toEqual(expected[preset.id])
})
