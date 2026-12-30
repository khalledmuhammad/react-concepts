import type { CanvasNode, ElementType } from '../engine/vdom/types'

type Extra = Partial<Pick<CanvasNode, 'id' | 'key' | 'className' | 'text'>>

let counter = 0

/** Builds a canvas node. The id defaults to the key, then to a fresh number. */
export function node(
  type: ElementType,
  extra: Extra = {},
  children: CanvasNode[] = [],
): CanvasNode {
  return {
    id: extra.id ?? extra.key ?? `n${++counter}`,
    type,
    key: extra.key ?? null,
    className: extra.className ?? '',
    text: extra.text ?? '',
    children,
  }
}
