import type { DroppableContainer, KeyboardCoordinateGetter } from '@dnd-kit/core'
import { expect, test } from 'vitest'
import { droppableCoordinates, labCollision } from './dnd'

type Rect = { left: number; top: number; width: number; height: number }
const rect = (left: number, top: number, width = 100, height = 20) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
})

/** Builds droppables in document order, whatever order they are registered in. */
function setup(defs: { id: string; rect: Rect; disabled?: boolean }[]) {
  document.body.replaceChildren()
  const containers = defs.map(({ id, disabled = false }) => {
    const element = document.createElement('div')
    document.body.append(element)
    return { id, disabled, node: { current: element } } as unknown as DroppableContainer
  })
  const rects = new Map(defs.map((d) => [d.id, d.rect]))
  return { containers: containers.toReversed(), rects }
}

function press(code: string, over: string | null, s: ReturnType<typeof setup>) {
  const event = new KeyboardEvent('keydown', { code, cancelable: true })
  const result = droppableCoordinates(event, {
    active: 'x',
    currentCoordinates: { x: 0, y: 0 },
    context: {
      over: over ? { id: over } : null,
      droppableRects: s.rects,
      droppableContainers: { getEnabled: () => s.containers.filter((c) => !c.disabled) },
    },
  } as unknown as Parameters<KeyboardCoordinateGetter>[1])
  return { result, prevented: event.defaultPrevented }
}

const three = () =>
  setup([
    { id: 'a', rect: rect(0, 0) },
    { id: 'off', rect: rect(0, 50), disabled: true },
    { id: 'b', rect: rect(10, 100) },
    { id: 'c', rect: rect(20, 200) },
  ])

test('arrow keys move to the next or previous enabled droppable in document order', () => {
  const s = three()
  expect(press('ArrowDown', 'a', s)).toEqual({ result: { x: 10, y: 100 }, prevented: true })
  expect(press('ArrowRight', 'b', s).result).toEqual({ x: 20, y: 200 })
  expect(press('ArrowUp', 'c', s).result).toEqual({ x: 10, y: 100 })
  expect(press('ArrowLeft', 'b', s).result).toEqual({ x: 0, y: 0 })
})

test('arrow keys stop at the ends', () => {
  const s = three()
  expect(press('ArrowDown', 'c', s).result).toEqual({ x: 20, y: 200 })
  expect(press('ArrowUp', 'a', s).result).toEqual({ x: 0, y: 0 })
})

test('the first arrow press picks a droppable when none is active', () => {
  const s = three()
  expect(press('ArrowDown', null, s).result).toEqual({ x: 0, y: 0 })
  expect(press('ArrowUp', null, s).result).toEqual({ x: 20, y: 200 })
})

test('other keys are left alone', () => {
  expect(press('KeyA', 'a', three())).toEqual({ result: undefined, prevented: false })
})

function collide(s: ReturnType<typeof setup>, pointer: { x: number; y: number } | null, box: Rect) {
  return labCollision({
    active: { id: 'x' },
    collisionRect: box,
    droppableRects: s.rects,
    droppableContainers: s.containers.filter((c) => !c.disabled),
    pointerCoordinates: pointer,
  } as unknown as Parameters<typeof labCollision>[0]).map((c) => c.id)[0]
}

test('the pointer picks the nearest target within reach', () => {
  const s = three()
  expect(collide(s, { x: 50, y: 10 }, rect(0, 0))).toBe('a')
  expect(collide(s, { x: 50, y: 130 }, rect(0, 0))).toBe('b')
  expect(collide(s, { x: 50, y: 900 }, rect(0, 0))).toBeUndefined()
})

test('nested targets resolve to the smaller one', () => {
  const s = setup([
    { id: 'outer', rect: rect(0, 0, 400, 400) },
    { id: 'inner', rect: rect(50, 50, 100, 20) },
  ])
  expect(collide(s, { x: 60, y: 60 }, rect(0, 0))).toBe('inner')
})

test('a keyboard drag lands on the target it was moved to, whatever its size', () => {
  const s = three()
  expect(collide(s, null, rect(10, 100, 300, 200))).toBe('b')
})
