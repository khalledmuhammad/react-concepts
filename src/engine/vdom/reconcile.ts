import type { Phase, Step, Trace } from '../trace'
import type { CanvasNode, Decision, DomOp, FiberNode, VdomSnapshot } from './types'

export interface Reconciled extends Trace<VdomSnapshot, DomOp[]> {
  tree: FiberNode
  nextFiber: number
}

export const CONTAINER = '#root'

/** A work-in-progress fiber plus what the render phase decided about it. */
interface Work {
  node: FiberNode
  old: FiberNode | null
  placed: 'insert' | 'move' | null
  deletions: FiberNode[]
  children: Work[]
}

/**
 * Models one React update: reconciles `next` against the previous fiber tree
 * (render phase), then applies the flagged changes to the DOM (commit phase).
 */
export function reconcile(
  prev: FiberNode | null,
  next: CanvasNode,
  nextFiber: number,
): Reconciled {
  const steps: Step<VdomSnapshot>[] = []
  const ops: DomOp[] = []
  const decisions: Record<string, Decision> = {}
  const deletions: string[] = []
  let dom = structuredClone(prev)
  let remaining: Map<string | number, FiberNode> | null = null
  let lastPlacedIndex: number | null = null

  function step(
    phase: Phase,
    title: string,
    detail: string,
    nodes: (CanvasNode | FiberNode)[],
    op: DomOp | null = null,
  ) {
    const ids = nodes.map((n) => ('id' in n ? n.id : n.fiber))
    // A committed fiber also points at its canvas node. A removed one no longer has one.
    const committed = op && op.kind !== 'remove' ? nodes.flatMap((n) => ('id' in n ? [] : n.nodeId)) : []
    const canvasId = nodes.find((n): n is CanvasNode => 'id' in n)?.id ?? committed[0]
    steps.push({
      id: `${steps.length}`,
      phase,
      title,
      detail,
      nodeIds: [...ids, ...committed],
      codeAnchor: canvasId,
      snapshot: {
        prev,
        next,
        dom: structuredClone(dom),
        decisions: structuredClone(decisions),
        deletions: [...deletions],
        remaining: remaining && [...remaining].map(([key, f]) => ({ key, fiber: f.fiber })),
        lastPlacedIndex,
        op,
      },
    })
  }

  // ── Render phase ──────────────────────────────────────────────────────────

  function create(element: CanvasNode, placed: Work['placed']): Work {
    const node = toFiber(element, `#f${nextFiber++}`)
    decisions[element.id] = { fiber: node.fiber, reused: false, flags: placed ? ['insert'] : [] }
    const children = element.children.map((child) => create(child, null))
    node.children = children.map((c) => c.node)
    return { node, old: null, placed, deletions: [], children }
  }

  function reuse(old: FiberNode, element: CanvasNode, moved: boolean): Work {
    const flags: Decision['flags'] = moved ? ['move'] : []
    if (changedProps(old, element).length > 0) flags.push('update')
    decisions[element.id] = { fiber: old.fiber, reused: true, flags }
    return {
      node: toFiber(element, old.fiber),
      old,
      placed: moved ? 'move' : null,
      deletions: [],
      children: [],
    }
  }

  function remove(parent: Work, old: FiberNode, why: string) {
    parent.deletions.push(old)
    deletions.push(old.fiber)
    step('render', `Flag ${old.fiber} for deletion`, why, [old])
  }

  function stepReuse(old: FiberNode, element: CanvasNode, extra = '') {
    const changed = changedProps(old, element)
    step(
      'render',
      `Reuse ${old.fiber} for ${tag(element)}`,
      `Same key, same type: React keeps the fiber, its state and its DOM node. ${
        changed.length > 0
          ? `Its ${changed.join(' and ')} changed, so it gets an update to commit.`
          : 'No DOM props changed.'
      }${extra}`,
      [element, old],
    )
  }

  function stepCreate(work: Work, element: CanvasNode, why: string) {
    const inside = countDescendants(element)
    step(
      'render',
      `Create ${work.node.fiber} for ${tag(element)}`,
      `${why}${
        inside > 0
          ? ` Its ${inside} ${inside === 1 ? 'descendant is' : 'descendants are'} created too, without flags of their own: only the top of a new subtree gets inserted.`
          : ''
      }`,
      [element],
    )
  }

  /** Decides every child of a reused fiber, then continues into the reused ones. */
  function reconcileChildren(parent: Work, element: CanvasNode) {
    const old = parent.old!.children
    if (element.children.length === 0) {
      for (const child of old) remove(parent, child, 'The new element has no children.')
    } else if (element.children.length === 1) {
      parent.children = [reconcileSingle(parent, old, element.children[0])]
    } else {
      parent.children = reconcileList(parent, old, element)
    }
    parent.node.children = parent.children.map((c) => c.node)
    parent.children.forEach((child, i) => {
      if (child.old) reconcileChildren(child, element.children[i])
    })
  }

  function reconcileSingle(parent: Work, old: FiberNode[], element: CanvasNode): Work {
    for (let i = 0; i < old.length; i++) {
      const candidate = old[i]
      if (candidate.key !== element.key) {
        remove(
          parent,
          candidate,
          `There is only one new child, with ${keyText(element.key)}. This one has ${keyText(candidate.key)}, so it can't be the match.`,
        )
        continue
      }
      if (candidate.type === element.type) {
        const work = reuse(candidate, element, false)
        stepReuse(candidate, element, ' A single child never needs a move.')
        for (const rest of old.slice(i + 1)) {
          remove(parent, rest, 'The only new child already found its match.')
        }
        return work
      }
      for (const rest of old.slice(i)) {
        remove(
          parent,
          rest,
          rest === candidate
            ? `The keys match, but ${candidate.type} became ${element.type}. A different type is never reused.`
            : 'The only possible match was rejected, so the rest go too.',
        )
      }
      break
    }
    const work = create(element, 'insert')
    stepCreate(work, element, 'No old child could be reused.')
    return work
  }

  function reconcileList(parent: Work, old: FiberNode[], list: CanvasNode): Work[] {
    const elements = list.children
    const result: Work[] = []
    let last = 0
    let i = 0
    lastPlacedIndex = 0

    /** Returns the placement for a reused fiber, updating lastPlacedIndex. */
    const place = (oldIndex: number) => {
      const before = last
      const moved = oldIndex < last
      if (!moved) last = oldIndex
      lastPlacedIndex = last
      return {
        moved,
        note: moved
          ? ` Its old index ${oldIndex} is below lastPlacedIndex ${before}, so it has to move.`
          : ` Its old index ${oldIndex} is not below lastPlacedIndex ${before}, so it stays put${
              last === before ? '.' : ` and lastPlacedIndex becomes ${last}.`
            }`,
      }
    }

    // Pass 1: walk both lists together while the keys line up.
    for (; i < elements.length && i < old.length; i++) {
      const element = elements[i]
      const candidate = old[i]
      if (candidate.key !== element.key) {
        step(
          'render',
          `Keys differ at index ${i}`,
          `The old child has ${keyText(candidate.key)}, the new one has ${keyText(element.key)}. React stops walking the two lists in parallel.`,
          [element, candidate],
        )
        break
      }
      if (candidate.type === element.type) {
        const { moved, note } = place(i)
        result.push(reuse(candidate, element, moved))
        stepReuse(candidate, element, note)
      } else {
        const work = create(element, 'insert')
        result.push(work)
        stepCreate(
          work,
          element,
          `The keys match, but ${candidate.type} became ${element.type}. A different type is never reused.`,
        )
        remove(parent, candidate, `${work.node.fiber} replaces it.`)
      }
    }

    if (i === elements.length) {
      for (const rest of old.slice(i)) remove(parent, rest, 'The new list has already ended.')
    } else if (i === old.length) {
      for (const element of elements.slice(i)) {
        const work = create(element, 'insert')
        result.push(work)
        stepCreate(work, element, 'The old list has already ended, so nothing is left to reuse.')
      }
    } else {
      // Pass 2: look the rest up by key, or by index when there is no key.
      const map = new Map<string | number, FiberNode>()
      old.forEach((f, index) => {
        if (index >= i) map.set(f.key ?? index, f)
      })
      remaining = map
      step(
        'render',
        'Put the remaining old children in a map',
        'Each is stored under its key, or under its index if it has none. React can now find matches in any order.',
        [list, ...old.slice(i)],
      )
      for (; i < elements.length; i++) {
        const element = elements[i]
        const lookup = element.key ?? i
        const found = map.get(lookup)
        const where = element.key === null ? `index ${i}` : `key "${element.key}"`
        if (found && found.type === element.type) {
          map.delete(lookup)
          const { moved, note } = place(old.indexOf(found))
          result.push(reuse(found, element, moved))
          stepReuse(found, element, note)
        } else {
          const work = create(element, 'insert')
          result.push(work)
          stepCreate(
            work,
            element,
            found
              ? `The map has ${found.fiber} under ${where}, but it is a ${found.type}. A different type is never reused.`
              : `The map has nothing under ${where}.`,
          )
        }
      }
      for (const rest of map.values()) {
        remove(parent, rest, 'It is still in the map, so no new child claimed it.')
      }
      remaining = null
    }

    lastPlacedIndex = null
    return result
  }

  // ── Commit phase ──────────────────────────────────────────────────────────

  function commitOp(op: DomOp, title: string, detail: string, nodes: (CanvasNode | FiberNode)[]) {
    ops.push(op)
    step('commit', title, detail, nodes, op)
  }

  /** Deletions, then children, then this node's own placement, then its own props. */
  function commitWork(work: Work, placeSelf: () => void) {
    const { node, old } = work
    const domNode = findFiber(dom, node.fiber)!
    let textCleared = false
    const clearText = () => {
      if (textCleared || !old?.text || node.text) return
      textCleared = true
      domNode.text = ''
      commitOp(
        { kind: 'text', fiber: node.fiber, value: '' },
        `Clear the text of ${node.fiber}`,
        'The element no longer renders text of its own.',
        [node],
      )
    }

    for (const gone of work.deletions) {
      domNode.children = domNode.children.filter((c) => c.fiber !== gone.fiber)
      commitOp(
        { kind: 'remove', fiber: gone.fiber, parent: node.fiber },
        `Remove ${gone.fiber}`,
        `React runs a parent's deletions before anything else. The whole ${gone.type} subtree leaves in one removeChild, and its state is lost.`,
        [gone],
      )
    }

    work.children.forEach((child, i) => {
      const place = () => placeChild(child, i)
      if (child.old) commitWork(child, place)
      else place()
    })

    placeSelf()
    clearText()
    if (old && old.className !== node.className) {
      domNode.className = node.className
      commitOp(
        { kind: 'className', fiber: node.fiber, value: node.className },
        `Update className on ${node.fiber}`,
        'The DOM node stays. Only the attribute that changed is written.',
        [node],
      )
    }
    if (old && node.text && old.text !== node.text) {
      domNode.text = node.text
      commitOp(
        { kind: 'text', fiber: node.fiber, value: node.text },
        `Update text on ${node.fiber}`,
        'The DOM node stays. Only its text is written.',
        [node],
      )
    }

    function placeChild(child: Work, i: number) {
      if (!child.placed) return
      clearText()
      const before = work.children.slice(i + 1).find((c) => !c.placed)?.node.fiber ?? null
      const existing = domNode.children.find((c) => c.fiber === child.node.fiber)
      const siblings = domNode.children.filter((c) => c !== existing)
      const at = before ? siblings.findIndex((c) => c.fiber === before) : siblings.length
      siblings.splice(at, 0, existing ?? structuredClone(child.node))
      domNode.children = siblings
      const target = before ? `insertBefore(${child.node.fiber}, ${before})` : 'appendChild'
      commitOp(
        { kind: child.placed, fiber: child.node.fiber, parent: node.fiber, before },
        `${child.placed === 'move' ? 'Move' : 'Insert'} ${child.node.fiber}`,
        `React calls ${target}. ${
          before
            ? `${before} is the next sibling that isn't being placed itself.`
            : 'No later sibling is staying in place, so it goes at the end.'
        }${child.placed === 'move' ? ' The DOM node and its state are kept.' : ''}`,
        [child.node],
      )
    }
  }

  // ── One update, start to finish ───────────────────────────────────────────

  step(
    'trigger',
    prev ? 'A new element tree arrives' : 'First render',
    prev
      ? 'Your component returned new elements. React compares them with the previous fiber tree, not with the DOM.'
      : 'There is no previous tree, so every fiber will be created.',
    [next],
  )

  let rootWork: Work
  if (prev && prev.type === next.type) {
    rootWork = reuse(prev, next, false)
    stepReuse(prev, next)
    reconcileChildren(rootWork, next)
  } else {
    if (prev) {
      deletions.push(prev.fiber)
      step(
        'render',
        `Flag ${prev.fiber} for deletion`,
        `The root element changed from ${prev.type} to ${next.type}, so nothing below it can be reused.`,
        [prev],
      )
    }
    rootWork = create(next, 'insert')
    stepCreate(rootWork, next, 'There is no old fiber of this type.')
  }

  if (rootWork.old) {
    commitWork(rootWork, () => {})
  } else {
    if (prev) {
      dom = null
      commitOp(
        { kind: 'remove', fiber: prev.fiber, parent: CONTAINER },
        `Remove ${prev.fiber}`,
        'The entire old tree leaves in one removeChild, and all of its state is lost.',
        [prev],
      )
    }
    dom = structuredClone(rootWork.node)
    commitOp(
      { kind: 'insert', fiber: rootWork.node.fiber, parent: CONTAINER, before: null },
      `Insert ${rootWork.node.fiber}`,
      'The new subtree was assembled off screen during render, so a single appendChild puts all of it on the page.',
      [rootWork.node],
    )
  }

  const tree = rootWork.node
  dom = structuredClone(tree)
  step(
    'commit',
    ops.length > 0 ? 'Commit finished' : 'Nothing to commit',
    ops.length > 0
      ? `${ops.length} DOM ${ops.length === 1 ? 'operation' : 'operations'} in total. The new fiber tree is now the current one, and the next update will be compared with it.`
      : 'React rendered and compared everything, and found no change to make. Rendering is not the same as touching the DOM.',
    [],
  )

  return { steps, prediction: ops, tree, nextFiber }
}

function toFiber(element: CanvasNode, fiber: string): FiberNode {
  const { id, type, key, className, text } = element
  return { fiber, nodeId: id, type, key, className, text, children: [] }
}

function changedProps(old: FiberNode, element: CanvasNode): string[] {
  const changed: string[] = []
  if (old.className !== element.className) changed.push('className')
  if (old.text !== element.text) changed.push('text')
  return changed
}

function findFiber(tree: FiberNode | null, fiber: string): FiberNode | null {
  if (!tree || tree.fiber === fiber) return tree
  for (const child of tree.children) {
    const found = findFiber(child, fiber)
    if (found) return found
  }
  return null
}

function countDescendants(element: CanvasNode): number {
  return element.children.reduce((sum, child) => sum + 1 + countDescendants(child), 0)
}

function tag({ type, key }: CanvasNode): string {
  return key === null ? `<${type}>` : `<${type} key="${key}">`
}

function keyText(key: string | null): string {
  return key === null ? 'no key' : `key "${key}"`
}
