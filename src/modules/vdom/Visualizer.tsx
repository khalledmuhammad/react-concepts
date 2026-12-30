import { ArrowUpDown, Check, Minus, Pencil, Plus, Sparkle, X, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { Step } from '../../engine/trace'
import type { CanvasNode, FiberNode, VdomSnapshot } from '../../engine/vdom/types'

type Tone = 'insert' | 'created' | 'update' | 'move' | 'remove' | 'reuse' | 'waiting'

const TONES: Record<Tone, { label: string; icon: LucideIcon; text: string; box: string }> = {
  insert: { label: 'Insert', icon: Plus, text: 'text-insert', box: 'border-insert/50 bg-insert/10' },
  // Created with its parent, which is inserted as one piece.
  created: { label: 'New', icon: Sparkle, text: 'text-insert', box: 'border-insert/25 bg-insert/5' },
  update: { label: 'Update', icon: Pencil, text: 'text-update', box: 'border-update/50 bg-update/10' },
  move: { label: 'Move', icon: ArrowUpDown, text: 'text-move', box: 'border-move/50 bg-move/10' },
  remove: { label: 'Delete', icon: X, text: 'text-remove', box: 'border-remove/50 bg-remove/10' },
  reuse: { label: 'Reused', icon: Check, text: 'text-reuse', box: 'border-line bg-glass' },
  waiting: { label: 'Not reached yet', icon: Minus, text: 'text-muted/60', box: 'border-line/60' },
}
const LEGEND: Tone[] = ['insert', 'created', 'update', 'move', 'remove', 'reuse']

interface Row {
  id: string
  depth: number
  type: string
  keyText: string | null
  fiber: string | null
  detail: string
  tones: Tone[]
}

export function Visualizer({ step }: { step: Step<VdomSnapshot> | null }) {
  const snapshot = step?.snapshot
  const active = new Set(step?.nodeIds)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium">Reconciliation</h2>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {LEGEND.map((tone) => {
            const { icon: Icon, label, text } = TONES[tone]
            return (
              <li key={tone} className={`flex items-center gap-1 ${text}`}>
                <Icon aria-hidden className="size-3" />
                {label}
              </li>
            )
          })}
        </ul>
      </div>

      <dl className="grid gap-x-4 gap-y-2 rounded-lg bg-glass px-3 py-2 text-xs sm:grid-cols-[auto_1fr]">
        <div>
          <dt className="text-muted">lastPlacedIndex</dt>
          <dd className="mt-1 font-mono">{snapshot?.lastPlacedIndex ?? 'not in use'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted">Remaining old children, by key or index</dt>
          <dd className="mt-1 flex min-h-6 flex-wrap items-center gap-1.5 font-mono">
            {snapshot?.remaining ? (
              <AnimatePresence initial={false} mode="popLayout">
                {snapshot.remaining.map(({ key, fiber }) => (
                  <motion.span
                    key={fiber}
                    layout
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="rounded border border-line bg-glass px-1.5 py-0.5"
                  >
                    <span className="text-update">{typeof key === 'string' ? `"${key}"` : key}</span>
                    {' → '}
                    {fiber}
                  </motion.span>
                ))}
                {snapshot.remaining.length === 0 && <span key="empty">all matched</span>}
              </AnimatePresence>
            ) : (
              'not in use'
            )}
          </dd>
        </div>
      </dl>

      <div className="grid gap-3 sm:grid-cols-3">
        <Tree
          title="Previous fibers"
          rows={snapshot?.prev ? previousRows(snapshot.prev, snapshot) : []}
          active={active}
          empty="No previous tree"
        />
        <Tree
          title="New elements"
          rows={snapshot ? nextRows(snapshot.next, snapshot) : []}
          active={active}
          empty="Nothing rendered yet"
        />
        <Tree
          title="Real DOM"
          rows={snapshot?.dom ? domRows(snapshot.dom, snapshot) : []}
          active={active}
          empty="Nothing on the page"
        />
      </div>
    </div>
  )
}

function Tree(p: { title: string; rows: Row[]; active: Set<string>; empty: string }) {
  return (
    <section aria-label={p.title} className="min-w-0">
      <h3 className="mb-1.5 text-xs text-muted">{p.title}</h3>
      {p.rows.length === 0 && <p className="text-xs text-muted/60">{p.empty}</p>}
      <ul className="flex flex-col gap-1">
        <AnimatePresence initial={false} mode="popLayout">
          {p.rows.map((row) => {
            const isActive = p.active.has(row.id) || (row.fiber !== null && p.active.has(row.fiber))
            const main = TONES[row.tones[0]]
            return (
              <motion.li
                key={row.id}
                layout
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                style={{ marginLeft: `${row.depth * 0.625}rem` }}
                className={`flex min-w-0 items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[0.6875rem] leading-5 ${main.box} ${
                  isActive ? 'ring-2 ring-accent' : ''
                }`}
              >
                <span className="flex shrink-0">
                  {row.tones.map((tone) => {
                    const { icon: Icon, label, text } = TONES[tone]
                    return <Icon key={tone} aria-label={label} className={`size-3 ${text}`} />
                  })}
                </span>
                <span className="shrink-0">{row.type}</span>
                {row.keyText !== null && <span className="shrink-0 text-update">{row.keyText}</span>}
                <span className="min-w-0 flex-1 truncate text-muted">{row.detail}</span>
                {row.fiber && <span className="shrink-0 text-muted">{row.fiber}</span>}
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
    </section>
  )
}

const detailOf = (n: { className: string; text: string }) =>
  [n.className && `.${n.className}`, n.text].filter(Boolean).join(' ')

function flatten<T extends { children: T[] }>(root: T): { node: T; depth: number }[] {
  const out: { node: T; depth: number }[] = []
  const walk = (node: T, depth: number) => {
    out.push({ node, depth })
    node.children.forEach((child) => walk(child, depth + 1))
  }
  walk(root, 0)
  return out
}

function previousRows(prev: FiberNode, snapshot: VdomSnapshot): Row[] {
  const reused = new Set(
    Object.values(snapshot.decisions)
      .filter((d) => d.reused)
      .map((d) => d.fiber),
  )
  const deleted = new Set(snapshot.deletions)
  // Deleting a fiber takes its whole subtree along.
  for (const { node } of flatten(prev)) {
    if (deleted.has(node.fiber)) node.children.forEach((c) => deleted.add(c.fiber))
  }
  return flatten(prev).map(({ node, depth }) => ({
    id: node.fiber,
    depth,
    type: node.type,
    keyText: node.key,
    fiber: node.fiber,
    detail: detailOf(node),
    tones: [deleted.has(node.fiber) ? 'remove' : reused.has(node.fiber) ? 'reuse' : 'waiting'],
  }))
}

function nextRows(next: CanvasNode, snapshot: VdomSnapshot): Row[] {
  return flatten(next).map(({ node, depth }) => {
    const decision = snapshot.decisions[node.id]
    const tones: Tone[] = !decision
      ? ['waiting']
      : decision.reused
        ? decision.flags.length > 0
          ? decision.flags
          : ['reuse']
        : [decision.flags.includes('insert') ? 'insert' : 'created']
    return {
      id: node.id,
      depth,
      type: node.type,
      keyText: node.key,
      fiber: decision?.fiber ?? null,
      detail: detailOf(node),
      tones,
    }
  })
}

function domRows(dom: FiberNode, snapshot: VdomSnapshot): Row[] {
  const { op } = snapshot
  const survivors = new Set(snapshot.prev ? flatten(snapshot.prev).map((r) => r.node.fiber) : [])
  const tone: Tone | null =
    op === null ? null : op.kind === 'className' || op.kind === 'text' ? 'update' : op.kind
  return flatten(dom).map(({ node, depth }) => ({
    id: node.fiber,
    depth,
    type: node.type,
    // Keys never reach the DOM.
    keyText: null,
    fiber: node.fiber,
    detail: detailOf(node),
    tones: [
      tone && op?.fiber === node.fiber ? tone : survivors.has(node.fiber) ? 'reuse' : 'created',
    ],
  }))
}
