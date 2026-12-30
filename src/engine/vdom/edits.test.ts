import { expect, test } from 'vitest'
import { node } from '../../test/nodes'
import { ALLOWED_CHILDREN, applyEdit, validateTree, type Edit } from './edits'
import { ELEMENT_TYPES, type CanvasNode } from './types'

const apply = (root: CanvasNode, edit: Edit) => applyEdit(root, edit, 'new')

/** Applies an edit that must be refused, and checks that nothing changed. */
function refused(root: CanvasNode, edit: Edit): string {
  const before = structuredClone(root)
  const result = apply(root, edit)
  expect(root).toEqual(before)
  if (result.ok) throw new Error('expected a refusal')
  return result.reason
}

function accepted(root: CanvasNode, edit: Edit): CanvasNode {
  const before = structuredClone(root)
  const result = apply(root, edit)
  expect(root).toEqual(before)
  if (!result.ok) throw new Error(result.reason)
  return result.root
}

const ids = (n: CanvasNode) => n.children.map((c) => c.id)
const list = () =>
  node('div', { id: 'root' }, [
    node('p', { id: 'a', text: 'A' }),
    node('p', { id: 'b', text: 'B' }),
    node('p', { id: 'c', text: 'C' }),
  ])

test('inserts with default text', () => {
  const root = accepted(list(), { kind: 'insert', elementType: 'h1', parentId: 'root', index: 1 })
  expect(ids(root)).toEqual(['a', 'new', 'b', 'c'])
  expect(root.children[1]).toEqual({
    id: 'new',
    type: 'h1',
    key: null,
    className: '',
    text: 'Heading',
    children: [],
  })
})

test('removes and patches', () => {
  expect(ids(accepted(list(), { kind: 'remove', id: 'b' }))).toEqual(['a', 'c'])
  const root = accepted(list(), { kind: 'set', id: 'b', patch: { className: 'hot', text: 'Z' } })
  expect(root.children[1]).toMatchObject({ className: 'hot', text: 'Z' })
})

test('moving forward within one parent accounts for the removed slot', () => {
  const to = (id: string, index: number) =>
    ids(accepted(list(), { kind: 'move', id, parentId: 'root', index }))
  expect(to('a', 3)).toEqual(['b', 'c', 'a'])
  expect(to('a', 2)).toEqual(['b', 'a', 'c'])
  expect(to('a', 1)).toEqual(['a', 'b', 'c'])
  expect(to('c', 0)).toEqual(['c', 'a', 'b'])
})

test('moves between parents', () => {
  const root = node('div', { id: 'root' }, [
    node('section', { id: 's' }),
    node('p', { id: 'a', text: 'A' }),
  ])
  const moved = accepted(root, { kind: 'move', id: 'a', parentId: 's', index: 0 })
  expect(ids(moved)).toEqual(['s'])
  expect(ids(moved.children[0])).toEqual(['a'])
})

test('refuses a move into the node itself or its descendant', () => {
  const root = node('div', { id: 'root' }, [
    node('section', { id: 'outer' }, [node('section', { id: 'inner' })]),
  ])
  for (const parentId of ['outer', 'inner']) {
    expect(refused(root, { kind: 'move', id: 'outer', parentId, index: 0 })).toMatch(/inside itself/)
  }
})

test('refuses removing, moving or keying the root, and unsupported root types', () => {
  expect(refused(list(), { kind: 'remove', id: 'root' })).toMatch(/root/i)
  expect(refused(list(), { kind: 'move', id: 'root', parentId: 'root', index: 0 })).toMatch(/root/i)
  expect(refused(list(), { kind: 'set', id: 'root', patch: { key: 'k' } })).toMatch(/root/i)
  expect(refused(list(), { kind: 'set', id: 'root', patch: { type: 'p' } })).toMatch(/root/i)
  expect(accepted(list(), { kind: 'set', id: 'root', patch: { type: 'section' } }).type).toBe('section')
})

test('refuses mixing text and children', () => {
  expect(refused(list(), { kind: 'insert', elementType: 'button', parentId: 'a', index: 0 })).toMatch(
    /text/,
  )
  expect(refused(list(), { kind: 'set', id: 'root', patch: { text: 'hi' } })).toMatch(/children/)
})

test('refuses text on an input', () => {
  const root = node('div', { id: 'root' }, [node('input', { id: 'i' })])
  expect(refused(root, { kind: 'set', id: 'i', patch: { text: 'hi' } })).toMatch(/input/)
})

test('changing a node with text to an input drops nothing silently', () => {
  expect(refused(list(), { kind: 'set', id: 'a', patch: { type: 'input' } })).toMatch(/input/)
})

test('enforces every pair in ALLOWED_CHILDREN', () => {
  for (const parent of ELEMENT_TYPES) {
    for (const child of ELEMENT_TYPES) {
      const problem = validateTree(
        node('div', { id: 'root' }, [
          // li is only legal in ul, so give an li parent a ul of its own.
          parent === 'li'
            ? node('ul', {}, [node('li', {}, [node(child)])])
            : node(parent, {}, [node(child)]),
        ]),
      )
      const allowed = ALLOWED_CHILDREN[parent].includes(child)
      expect(problem === null, `${parent} > ${child}: ${problem}`).toBe(allowed)
    }
  }
})

test('the nesting table matches the spec', () => {
  const all = ELEMENT_TYPES.filter((t) => t !== 'li')
  expect(ALLOWED_CHILDREN).toEqual({
    div: all,
    section: all,
    li: all,
    ul: ['li'],
    p: ['button', 'input'],
    h1: ['button', 'input'],
    button: [],
    input: [],
  })
})

test('refuses a key a sibling already uses, naming the key', () => {
  const root = accepted(list(), { kind: 'set', id: 'a', patch: { key: 'k1' } })
  expect(refused(root, { kind: 'set', id: 'b', patch: { key: 'k1' } })).toContain('"k1"')
})

test('treats an empty key as null', () => {
  const root = accepted(list(), { kind: 'set', id: 'a', patch: { key: '' } })
  expect(root.children[0].key).toBeNull()
})

test('refuses edits to nodes that no longer exist', () => {
  expect(refused(list(), { kind: 'remove', id: 'ghost' })).toMatch(/no longer/)
  expect(
    refused(list(), { kind: 'insert', elementType: 'p', parentId: 'ghost', index: 0 }),
  ).toMatch(/no longer/)
})
