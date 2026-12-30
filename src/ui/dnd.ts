import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core'

/** How far from a target, in pixels, a pointer drop still counts. */
const REACH = 40

const DIRECTION: Record<string, 1 | -1> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
}

/** Arrow keys jump from one drop target to the next, in document order. */
export const droppableCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  const direction = DIRECTION[event.code]
  if (!direction) return undefined
  event.preventDefault()

  const targets = context.droppableContainers
    .getEnabled()
    .filter((c) => c.node.current && context.droppableRects.has(c.id))
    .sort((a, b) =>
      a.node.current!.compareDocumentPosition(b.node.current!) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1,
    )
  if (targets.length === 0) return undefined

  const current = targets.findIndex((c) => c.id === context.over?.id)
  const start = direction === 1 ? 0 : targets.length - 1
  const index =
    current === -1 ? start : Math.min(Math.max(current + direction, 0), targets.length - 1)
  const rect = context.droppableRects.get(targets[index].id)!
  return { x: rect.left, y: rect.top }
}

/**
 * Pointer drags pick the nearest target within reach, preferring smaller ones.
 * Keyboard drags have no pointer, so they match the corner they were moved to.
 */
export const labCollision: CollisionDetection = ({
  collisionRect,
  droppableContainers,
  droppableRects,
  pointerCoordinates: pointer,
}) => {
  const found = droppableContainers.flatMap((container) => {
    const rect = droppableRects.get(container.id)
    if (!rect) return []
    const distance = pointer
      ? Math.hypot(
          Math.max(rect.left - pointer.x, 0, pointer.x - rect.right),
          Math.max(rect.top - pointer.y, 0, pointer.y - rect.bottom),
        )
      : Math.hypot(rect.left - collisionRect.left, rect.top - collisionRect.top)
    if (pointer && distance > REACH) return []
    return [{ container, distance, area: rect.width * rect.height }]
  })
  return found
    .sort((a, b) => a.distance - b.distance || a.area - b.area)
    .map(({ container, distance }) => ({
      id: container.id,
      data: { droppableContainer: container, value: distance },
    }))
}

export function useLabSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short hold separates dragging from scrolling.
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: droppableCoordinates,
      // Enter stays free to select or add, so only Space picks an item up.
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  )
}
