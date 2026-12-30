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

export interface FiberNode {
  /** Shown as '#f3'. The container is '#root'. */
  fiber: string
  /** The canvas node this fiber last rendered. */
  nodeId: string
  type: ElementType
  key: string | null
  className: string
  text: string
  children: FiberNode[]
}

export interface Decision {
  fiber: string
  reused: boolean
  flags: ('insert' | 'move' | 'update')[]
}

export interface VdomSnapshot {
  prev: FiberNode | null
  next: CanvasNode
  dom: FiberNode | null
  /** By CanvasNode id. Absent until React has reached that element. */
  decisions: Record<string, Decision>
  /** Fibers flagged for deletion. */
  deletions: string[]
  /** Old children still unmatched, during the map phase only. */
  remaining: { key: string | number; fiber: string }[] | null
  /** While a list's children are being placed. */
  lastPlacedIndex: number | null
  op: DomOp | null
}
