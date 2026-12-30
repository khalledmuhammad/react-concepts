import type { CanvasNode, ElementType } from './types'

export type Edit =
  | { kind: 'insert'; elementType: ElementType; parentId: string; index: number }
  /** `index` counts the parent's children before the node is removed from its old place. */
  | { kind: 'move'; id: string; parentId: string; index: number }
  | { kind: 'remove'; id: string }
  | {
      kind: 'set'
      id: string
      patch: Partial<Pick<CanvasNode, 'type' | 'key' | 'className' | 'text'>>
    }

export type EditResult = { ok: true; root: CanvasNode } | { ok: false; reason: string }

const FLOW: readonly ElementType[] = ['div', 'section', 'h1', 'p', 'ul', 'button', 'input']
const PHRASING: readonly ElementType[] = ['button', 'input']

export const ALLOWED_CHILDREN: Record<ElementType, readonly ElementType[]> = {
  div: FLOW,
  section: FLOW,
  li: FLOW,
  ul: ['li'],
  p: PHRASING,
  h1: PHRASING,
  button: [],
  input: [],
}

const DEFAULT_TEXT: Partial<Record<ElementType, string>> = {
  h1: 'Heading',
  p: 'Paragraph',
  button: 'Button',
  li: 'Item',
}

const GONE = 'That element is no longer on the canvas.'

export function findNode(root: CanvasNode, id: string): CanvasNode | null {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findNode(child, id)
    if (found) return found
  }
  return null
}

function findParent(root: CanvasNode, id: string): CanvasNode | null {
  for (const child of root.children) {
    if (child.id === id) return root
    const found = findParent(child, id)
    if (found) return found
  }
  return null
}

export function applyEdit(root: CanvasNode, edit: Edit, newId: string): EditResult {
  const next = structuredClone(root)
  const reason = change(next, edit, newId) ?? validateTree(next)
  return reason === null ? { ok: true, root: next } : { ok: false, reason }
}

/** Applies the edit to a private copy. Returns a reason when it can't. */
function change(root: CanvasNode, edit: Edit, newId: string): string | null {
  if (edit.kind === 'insert') {
    const parent = findNode(root, edit.parentId)
    if (!parent) return GONE
    parent.children.splice(edit.index, 0, {
      id: newId,
      type: edit.elementType,
      key: null,
      className: '',
      text: DEFAULT_TEXT[edit.elementType] ?? '',
      children: [],
    })
    return null
  }

  const node = findNode(root, edit.id)
  if (!node) return GONE

  if (edit.kind === 'set') {
    if (node === root && edit.patch.key) return "The root element can't have a key."
    Object.assign(node, edit.patch)
    node.key ||= null
    return null
  }

  const from = findParent(root, edit.id)
  if (!from) return `The root element can't be ${edit.kind === 'move' ? 'moved' : 'removed'}.`
  const oldIndex = from.children.indexOf(node)

  if (edit.kind === 'remove') {
    from.children.splice(oldIndex, 1)
    return null
  }

  if (findNode(node, edit.parentId)) return "An element can't go inside itself."
  const to = findNode(root, edit.parentId)
  if (!to) return GONE
  from.children.splice(oldIndex, 1)
  const shift = from === to && oldIndex < edit.index ? 1 : 0
  to.children.splice(edit.index - shift, 0, node)
  return null
}

/** Returns why the tree is not allowed, or null when it is valid. */
export function validateTree(root: CanvasNode): string | null {
  if (root.type !== 'div' && root.type !== 'section') {
    return 'The root element must be a div or a section.'
  }
  return validateNode(root)
}

function validateNode(node: CanvasNode): string | null {
  if (node.type === 'input' && node.text) return "An input can't contain text."

  const keys = new Set<string>()
  for (const child of node.children) {
    if (!ALLOWED_CHILDREN[node.type].includes(child.type)) return nestingReason(node.type, child.type)
    if (child.key !== null) {
      if (keys.has(child.key)) {
        return `A sibling already uses the key "${child.key}". React doesn't guarantee what happens with duplicates.`
      }
      keys.add(child.key)
    }
  }
  if (node.text && node.children.length > 0) {
    return `This ${node.type} has text. Here an element holds text or children, not both.`
  }

  for (const child of node.children) {
    const reason = validateNode(child)
    if (reason) return reason
  }
  return null
}

function nestingReason(parent: ElementType, child: ElementType): string {
  if (parent === 'input') return "An input can't have children."
  if (parent === 'ul') return 'Only li can go directly inside ul.'
  if (child === 'li') return 'An li can only go inside a ul.'
  return `HTML doesn't allow ${child} inside ${parent}.`
}
