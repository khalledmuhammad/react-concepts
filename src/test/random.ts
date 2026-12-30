import {
  COMPONENTS,
  INSTANCES,
  STABLE_SLOTS,
  type RerenderSetup,
  type Trigger,
} from '../engine/rerender/types'
import { ALLOWED_CHILDREN, validateTree } from '../engine/vdom/edits'
import type { CanvasNode, ElementType } from '../engine/vdom/types'
import { node } from './nodes'

export type Rng = () => number

/** mulberry32: small, fast and repeatable. */
export function createRng(seed: number): Rng {
  let a = seed + 0x6d2b79f5
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]
const chance = (rng: Rng, p: number) => rng() < p

// A small pool, so consecutive trees often share keys. Digits can be confused with indexes.
const KEYS = ['a', 'b', 'c', 'd', 'e', '0', '1', '2', '3']
const WORDS = ['one', 'two', 'three']
const CLASSES = ['', '', 'hot', 'cold']

function randomNode(rng: Rng, type: ElementType, depth: number): CanvasNode {
  const allowed = ALLOWED_CHILDREN[type]
  const className = pick(rng, CLASSES)
  if (type === 'input') return node(type, { className })
  if (allowed.length === 0 || depth <= 0 || chance(rng, 0.35)) {
    return node(type, { className, text: chance(rng, 0.8) ? pick(rng, WORDS) : '' })
  }
  return node(type, { className }, randomChildren(rng, type, depth))
}

function randomChildren(rng: Rng, type: ElementType, depth: number): CanvasNode[] {
  const count = Math.floor(rng() * 6)
  const children = Array.from({ length: count }, () =>
    randomNode(rng, pick(rng, ALLOWED_CHILDREN[type]), depth - 1),
  )
  return assignKeys(rng, children)
}

function assignKeys(rng: Rng, children: CanvasNode[]): CanvasNode[] {
  const keyedShare = pick(rng, [0, 0.5, 1])
  const pool = [...KEYS]
  return children.map((child) => {
    if (!chance(rng, keyedShare)) return { ...child, key: null }
    const [key] = pool.splice(Math.floor(rng() * pool.length), 1)
    return { ...child, key }
  })
}

export function randomTree(rng: Rng): CanvasNode {
  const type = pick(rng, ['div', 'section'] as const)
  return node(type, { className: pick(rng, CLASSES) }, randomChildren(rng, type, 3))
}

function shuffle<T>(rng: Rng, items: T[]): T[] {
  const rest = [...items]
  const out: T[] = []
  while (rest.length) out.push(...rest.splice(Math.floor(rng() * rest.length), 1))
  return out
}

/** Changes some nodes and leaves others alone, always returning a valid tree. */
export function mutateTree(rng: Rng, root: CanvasNode): CanvasNode {
  const next = mutate(rng, root, null)
  const problem = validateTree(next)
  if (problem) throw new Error(`generator produced an invalid tree: ${problem}`)
  return next
}

function mutate(rng: Rng, old: CanvasNode, parent: ElementType | null): CanvasNode {
  const next: CanvasNode = { ...old, children: [...old.children] }
  if (chance(rng, 0.25)) next.className = pick(rng, CLASSES)
  if (next.text && chance(rng, 0.3)) next.text = pick(rng, WORDS)

  if (chance(rng, 0.1)) {
    const types = parent ? ALLOWED_CHILDREN[parent] : (['div', 'section'] as const)
    const type = pick(rng, types)
    const fits =
      next.children.every((c) => ALLOWED_CHILDREN[type].includes(c.type)) &&
      !(type === 'input' && next.text)
    if (fits) next.type = type
  }

  const allowed = ALLOWED_CHILDREN[next.type]
  if (allowed.length > 0 && chance(rng, 0.12)) {
    // Swap between text and children, in either direction.
    if (next.children.length > 0) {
      next.children = []
      next.text = pick(rng, WORDS)
    } else {
      next.text = ''
      next.children = randomChildren(rng, next.type, 1)
    }
    return next
  }

  if (next.children.length > 0) {
    if (chance(rng, 0.35)) next.children = shuffle(rng, next.children)
    if (chance(rng, 0.3)) next.children.splice(Math.floor(rng() * next.children.length), 1)
    if (chance(rng, 0.35)) {
      const used = new Set(next.children.map((c) => c.key))
      const free = KEYS.filter((k) => !used.has(k))
      const added = randomNode(rng, pick(rng, allowed), 1)
      added.key = chance(rng, 0.5) ? pick(rng, free) : null
      next.children.splice(Math.floor(rng() * (next.children.length + 1)), 0, added)
    }
    if (chance(rng, 0.1)) next.children = assignKeys(rng, next.children)
  }
  next.children = next.children.map((c) => mutate(rng, c, next.type))
  return next
}


const subset = <T>(rng: Rng, items: readonly T[], p: number) => items.filter(() => chance(rng, p))
const SHIELDABLE = COMPONENTS.filter((c) => c !== 'App')

export function randomSetup(rng: Rng): RerenderSetup {
  return {
    memo: subset(rng, SHIELDABLE, 0.5),
    consumers: subset(rng, SHIELDABLE, 0.3),
    stable: subset(rng, STABLE_SLOTS, 0.5),
  }
}

export function randomTrigger(rng: Rng): Trigger {
  return chance(rng, 0.2) ? { kind: 'theme' } : { kind: 'state', target: pick(rng, INSTANCES) }
}
