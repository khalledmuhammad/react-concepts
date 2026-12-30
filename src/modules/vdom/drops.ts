import type { Edit } from '../../engine/vdom/edits'
import type { ElementType } from '../../engine/vdom/types'

/*
 * Drag ids:  palette:<type>  node:<id>
 * Drop ids:  slot:<parentId>:<index>  into:<parentId> (as last child)  trash
 */
export function resolveDrop(activeId: string, overId: string): Edit | null {
  const [source, id] = split(activeId)

  if (overId === 'trash') return source === 'node' ? { kind: 'remove', id } : null

  const [zone, target] = split(overId)
  const cut = target.lastIndexOf(':')
  const parentId = zone === 'slot' ? target.slice(0, cut) : target
  const index = zone === 'slot' ? Number(target.slice(cut + 1)) : Infinity

  return source === 'node'
    ? { kind: 'move', id, parentId, index }
    : { kind: 'insert', elementType: id as ElementType, parentId, index }
}

function split(value: string): [prefix: string, rest: string] {
  const cut = value.indexOf(':')
  return [value.slice(0, cut), value.slice(cut + 1)]
}
