import { Component, createElement, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { CONTAINER } from '../engine/vdom/reconcile'
import type { CanvasNode, DomOp, FiberNode } from '../engine/vdom/types'

export interface VdomHarness {
  /** Where the live tree renders. Attach it anywhere; the root outlives the mount point. */
  host: HTMLElement
  /** Renders in real React and returns the DOM changes it made, in order. */
  render(next: CanvasNode, tree: FiberNode): DomOp[]
  error(): Error | null
  reset(): void
}

const UNKNOWN = '#?'

export function createVdomHarness(): VdomHarness {
  const host = document.createElement('div')
  const observer = new MutationObserver(() => {})
  observer.observe(host, {
    childList: true,
    attributes: true,
    attributeOldValue: true,
    characterData: true,
    subtree: true,
  })
  const fibers = new WeakMap<Node, string>([[host, CONTAINER]])
  let caught: Error | null = null
  let root = createLiveRoot()

  function createLiveRoot(): Root {
    // The panel shows caught errors, so React doesn't need to log them as well.
    return createRoot(host, { onCaughtError: () => {} })
  }

  const nameOf = (n: Node | null) => (n ? (fibers.get(n) ?? UNKNOWN) : null)

  /** Walks the model and the DOM together, so each DOM node gets its fiber's name. */
  function link(fiber: FiberNode, element: Element | undefined) {
    if (!element || element.localName !== fiber.type) return
    fibers.set(element, fiber.fiber)
    fiber.children.forEach((child, i) => link(child, element.children[i]))
  }

  function normalize(allRecords: MutationRecord[]): DomOp[] {
    const ops: DomOp[] = []
    const records = dropRestoredAttributes(allRecords)
    for (let i = 0; i < records.length; i++) {
      const record = records[i]
      const target = record.target
      if (record.type === 'attributes') {
        const value = (target as Element).getAttribute(record.attributeName!) ?? ''
        // The model only knows className. Any other attribute shows up as a mismatch.
        const label = record.attributeName === 'class' ? value : `[${record.attributeName}] ${value}`
        ops.push({ kind: 'className', fiber: nameOf(target)!, value: label })
        continue
      }
      if (record.type === 'characterData') {
        ops.push({ kind: 'text', fiber: nameOf(target.parentNode)!, value: (target as Text).data })
        continue
      }
      const added = [...record.addedNodes]
      const removed = [...record.removedNodes]
      if ([...added, ...removed].every((n) => n instanceof Text)) {
        ops.push({
          kind: 'text',
          fiber: nameOf(target)!,
          value: added.map((n) => n.textContent).join(''),
        })
        continue
      }
      for (const element of removed) {
        const following = records[i + 1]
        if (following?.type === 'childList' && [...following.addedNodes].includes(element as ChildNode)) {
          ops.push({
            kind: 'move',
            fiber: nameOf(element)!,
            parent: nameOf(following.target)!,
            before: nameOf(following.nextSibling),
          })
          i++
        } else {
          ops.push({ kind: 'remove', fiber: nameOf(element)!, parent: nameOf(target)! })
        }
      }
      for (const element of added) {
        ops.push({
          kind: 'insert',
          fiber: nameOf(element)!,
          parent: nameOf(target)!,
          before: nameOf(record.nextSibling),
        })
      }
    }
    return ops
  }

  return {
    host,
    render(next, tree) {
      observer.takeRecords()
      flushSync(() => {
        root.render(createElement(Boundary, { onError: (e) => (caught = e) }, toElement(next)))
      })
      const records = observer.takeRecords()
      link(tree, host.firstElementChild ?? undefined)
      return normalize(records)
    },
    error: () => caught,
    reset() {
      flushSync(() => root.unmount())
      caught = null
      root = createLiveRoot()
    },
  }
}

/**
 * Children go in as separate arguments, as JSX does it. A single child then takes
 * React's single-child path rather than the list path.
 */
function toElement(node: CanvasNode): ReactNode {
  return createElement(
    node.type,
    // createElement would turn `key: null` into the string "null".
    { className: node.className || undefined, ...(node.key !== null && { key: node.key }) },
    ...(node.text ? [node.text] : node.children.map(toElement)),
  )
}

class Boundary extends Component<
  { onError: (error: Error) => void; children?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    this.props.onError(error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * React writes and removes `name` on every input it updates, to keep radio groups
 * in sync. Attributes that end up where they started are not changes.
 */
function dropRestoredAttributes(records: MutationRecord[]): MutationRecord[] {
  const original = new Map<Node, Map<string, string | null>>()
  for (const { type, target, attributeName, oldValue } of records) {
    if (type !== 'attributes') continue
    const seen = original.get(target) ?? new Map<string, string | null>()
    if (!seen.has(attributeName!)) seen.set(attributeName!, oldValue)
    original.set(target, seen)
  }
  return records.filter(
    ({ type, target, attributeName }) =>
      type !== 'attributes' ||
      original.get(target)!.get(attributeName!) !==
        (target as Element).getAttribute(attributeName!),
  )
}
