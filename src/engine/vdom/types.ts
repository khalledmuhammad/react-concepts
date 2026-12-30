export const ELEMENT_TYPES = ['div', 'section', 'h1', 'p', 'ul', 'li', 'button', 'input'] as const
export type ElementType = (typeof ELEMENT_TYPES)[number]

export interface CanvasNode {
  /** UI identity only; never passed to React. */
  id: string
  type: ElementType
  key: string | null
  className: string
  /** Empty when the node has children. */
  text: string
  children: CanvasNode[]
}

export type DomOp =
  | { kind: 'insert' | 'move'; fiber: string; parent: string; before: string | null }
  | { kind: 'remove'; fiber: string; parent: string }
  | { kind: 'className' | 'text'; fiber: string; value: string }
