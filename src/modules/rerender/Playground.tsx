import {
  DndContext,
  MeasuringStrategy,
  useDraggable,
  useDroppable,
  type Announcements,
} from '@dnd-kit/core'
import { Palette, RefreshCw, RotateCcw, Shield, X, Zap } from 'lucide-react'
import { useState } from 'react'
import {
  componentOf,
  TREE,
  type InstanceId,
  type RerenderSnapshot,
  type StableSlot,
} from '../../engine/rerender/types'
import { labCollision, useLabSensors } from '../../ui/dnd'
import { DragChip } from '../../ui/DragChip'
import { planDrop, TOKENS, VALUE_LABEL, type Target, type Token } from './tokens'
import type { RerenderLab } from './useRerenderLab'

interface Drag {
  activeId: string
  overId: string | null
}

const TOKEN_HINT: Record<Token, string> = {
  memo: 'onto a component',
  useMemo: 'onto an object',
  useCallback: 'onto a function',
  useContext: 'onto a component',
}

/** The values each component creates while it renders. */
const CREATES: Partial<Record<InstanceId, StableSlot[]>> = {
  App: ['filters', 'onSelect', 'contextValue'],
  Dashboard: ['options'],
}

const RECEIVES: Partial<Record<InstanceId, string>> = {
  Header: 'title',
  Dashboard: 'filters, onSelect',
  Chart: 'options',
  List: 'items, onSelect',
  Row1: 'id, onSelect',
  Row2: 'id, onSelect',
  Row3: 'id, onSelect',
}

interface Props {
  lab: RerenderLab
  snapshot: RerenderSnapshot | null
}

export function Playground({ lab, snapshot }: Props) {
  const sensors = useLabSensors()
  const [drag, setDrag] = useState<Drag | null>(null)
  const plan = drag?.overId ? planDrop(lab.setup, drag.activeId, drag.overId) : null
  const problem = plan && !plan.ok ? plan.reason : null

  const tokenOf = (activeId: string) => activeId.split(':')[1]
  const placeOf = (overId: string) => {
    if (overId === 'shelf') return 'the shelf, which removes it'
    const [kind, id] = overId.split(':')
    return kind === 'component' ? id : VALUE_LABEL[id as StableSlot]
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${tokenOf(String(active.id))}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${tokenOf(String(active.id))} is over ${placeOf(String(over.id))}.`
        : 'Not over a target.',
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${tokenOf(String(active.id))} on ${placeOf(String(over.id))}.`
        : `Dropped ${tokenOf(String(active.id))} outside every target.`,
    onDragCancel: () => 'Drag cancelled.',
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={labCollision}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ announcements }}
      onDragStart={({ active }) => setDrag({ activeId: String(active.id), overId: null })}
      onDragOver={({ active, over }) =>
        setDrag({ activeId: String(active.id), overId: over ? String(over.id) : null })
      }
      onDragEnd={({ active, over }) => {
        setDrag(null)
        lab.drop(String(active.id), over ? String(over.id) : null)
      }}
      onDragCancel={() => setDrag(null)}
    >
      <div className="flex flex-col gap-4">
        <section aria-labelledby="rerender-triggers">
          <h2 id="rerender-triggers" className="mb-2 text-sm font-medium">
            Triggers
          </h2>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => lab.trigger({ kind: 'state', target: 'App' })}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-ink hover:opacity-90"
            >
              <Zap aria-hidden className="size-3.5" />
              Trigger parent render
            </button>
            <button
              type="button"
              onClick={() => lab.trigger({ kind: 'theme' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-context/50 bg-context/10 px-2.5 py-1.5 text-xs text-context hover:bg-context/20"
            >
              <Palette aria-hidden className="size-3.5" />
              Change context value
            </button>
            <button
              type="button"
              onClick={lab.reset}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-glass hover:text-fg"
            >
              <RotateCcw aria-hidden className="size-3.5" />
              Reset counts
            </button>
          </div>
        </section>

        <Shelf removing={drag?.activeId.startsWith('applied:') ?? false} />

        <section aria-labelledby="rerender-tree">
          <h2 id="rerender-tree" className="mb-2 text-sm font-medium">
            Component tree
          </h2>
          <ComponentCard
            id="App"
            lab={lab}
            snapshot={snapshot}
            overId={drag?.overId ?? null}
            problem={problem}
          />
        </section>
      </div>
      <DragChip label={drag && tokenOf(drag.activeId)} problem={problem} />
    </DndContext>
  )
}

/** Where tokens come from, and where applied ones go back to. */
function Shelf({ removing }: { removing: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'shelf', disabled: !removing })
  return (
    <section
      ref={setNodeRef}
      aria-labelledby="rerender-tokens"
      className={`@container rounded-lg ${
        removing ? `outline-1 outline-offset-4 outline-dashed ${isOver ? 'outline-remove' : 'outline-line'}` : ''
      }`}
    >
      <h2 id="rerender-tokens" className="mb-2 text-sm font-medium">
        Tools
        <span className="ml-2 text-xs font-normal text-muted">
          {removing ? 'drop here to remove' : 'drag onto the tree below'}
        </span>
      </h2>
      <div className="grid grid-cols-2 gap-1.5 @md:grid-cols-4">
        {TOKENS.map((token) => (
          <ShelfToken key={token} token={token} />
        ))}
      </div>
    </section>
  )
}

function ShelfToken({ token }: { token: Token }) {
  const { setNodeRef, listeners, attributes } = useDraggable({ id: `token:${token}` })
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      data-draggable
      aria-label={`${token}, drag ${TOKEN_HINT[token]}`}
      className="cursor-grab touch-manipulation rounded-md border border-line bg-glass px-2 py-1.5 text-left transition-colors hover:bg-glass-strong"
    >
      <span className={`block font-mono text-xs ${tokenColor(token)}`}>{token}</span>
      <span className="block text-[0.6875rem] text-muted">{TOKEN_HINT[token]}</span>
    </button>
  )
}

const tokenColor = (token: Token) =>
  token === 'useContext' ? 'text-context' : token === 'memo' ? 'text-fg' : 'text-accent'

interface CardProps extends Props {
  id: InstanceId
  overId: string | null
  problem: string | null
}

const STATUS_STYLE: Record<RerenderSnapshot['status'][InstanceId], string> = {
  idle: 'border-line',
  rendered: 'border-remove/70 bg-remove/10',
  bailout: 'border-reuse/60',
  skipped: 'border-line/50',
}

function ComponentCard({ id, ...shared }: CardProps) {
  const { lab, snapshot, overId, problem } = shared
  const dropId = `component:${id}`
  const { setNodeRef } = useDroppable({ id: dropId })
  const name = componentOf(id)
  const status = snapshot?.status[id] ?? 'idle'
  const over = overId === dropId
  const refusal = lab.refusal?.target === dropId ? lab.refusal.reason : null
  const children = TREE[id]
  const creates = CREATES[id] ?? []

  return (
    <div
      className={`rounded-lg border p-2 transition-colors ${STATUS_STYLE[status]} ${
        snapshot?.current === id ? 'ring-2 ring-accent' : ''
      }`}
    >
      <div
        ref={setNodeRef}
        className={`flex flex-wrap items-center gap-1.5 rounded-md px-1 py-0.5 ${
          over ? (problem ? 'bg-remove/25' : 'bg-insert/20') : ''
        }`}
      >
        <span className="font-mono text-xs font-medium">{id}</span>
        {lab.setup.memo.includes(name) && <Applied token="memo" target={name} at={id} lab={lab} />}
        {lab.setup.consumers.includes(name) && (
          <Applied token="useContext" target={name} at={id} lab={lab} />
        )}
        {RECEIVES[id] && !id.startsWith('Row') && (
          <span className="min-w-0 truncate text-[0.6875rem] text-muted">props: {RECEIVES[id]}</span>
        )}
        <button
          type="button"
          aria-label={`Update state in ${id}`}
          title={`Update state in ${id}`}
          onClick={() => lab.trigger({ kind: 'state', target: id })}
          className="ml-auto rounded p-1 text-muted hover:bg-glass-strong hover:text-fg"
        >
          <RefreshCw aria-hidden className="size-3.5" />
        </button>
      </div>
      {refusal && <Refusal>{refusal}</Refusal>}

      {creates.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1">
          <span className="text-[0.6875rem] text-muted">creates</span>
          {creates.map((slot) => (
            <ValueChip key={slot} slot={slot} lab={lab} overId={overId} problem={problem} />
          ))}
        </div>
      )}
      {creates.some((slot) => lab.refusal?.target === `value:${slot}`) && (
        <Refusal>{lab.refusal!.reason}</Refusal>
      )}

      {children.length > 0 && (
        <div className={`mt-2 gap-2 ${id === 'List' ? 'grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]' : 'flex flex-col'}`}>
          {children.map((child) => (
            <ComponentCard key={child} id={child} {...shared} />
          ))}
        </div>
      )}
    </div>
  )
}

function ValueChip(p: {
  slot: StableSlot
  lab: RerenderLab
  overId: string | null
  problem: string | null
}) {
  const dropId = `value:${p.slot}`
  const { setNodeRef } = useDroppable({ id: dropId })
  const stable = p.lab.setup.stable.includes(p.slot)
  const over = p.overId === dropId
  return (
    <span
      ref={setNodeRef}
      className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[0.6875rem] ${
        over
          ? p.problem
            ? 'border-remove bg-remove/20'
            : 'border-insert bg-insert/20'
          : stable
            ? 'border-accent/50 bg-accent/10'
            : 'border-dashed border-muted/50'
      }`}
    >
      {VALUE_LABEL[p.slot]} {p.slot === 'onSelect' ? 'ƒ' : '{…}'}
      {stable && (
        <Applied
          token={p.slot === 'onSelect' ? 'useCallback' : 'useMemo'}
          target={p.slot}
          at={p.slot}
          lab={p.lab}
        />
      )}
    </span>
  )
}

/** A token in use. Drag it elsewhere, drag it off, or press its remove button. */
function Applied(p: { token: Token; target: Target; at: string; lab: RerenderLab }) {
  // Each row shows the same token, so the id also says where it is. planDrop ignores that part.
  const { setNodeRef, listeners, attributes } = useDraggable({
    id: `applied:${p.token}:${p.target}:${p.at}`,
  })
  return (
    <span
      className={`inline-flex items-center rounded border border-current/40 font-mono text-[0.6875rem] ${tokenColor(p.token)}`}
    >
      <button
        ref={setNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        data-draggable
        aria-label={`${p.token} on ${p.at}, drag to move or remove`}
        className="inline-flex cursor-grab touch-manipulation items-center gap-1 py-0.5 pl-1"
      >
        {p.token === 'memo' && <Shield aria-hidden className="size-3" />}
        {p.token}
      </button>
      <button
        type="button"
        aria-label={`Remove ${p.token} from ${p.at}`}
        onClick={() => p.lab.remove(p.token, p.target)}
        className="p-1 hover:text-remove"
      >
        <X aria-hidden className="size-3" />
      </button>
    </span>
  )
}

function Refusal({ children }: { children: string }) {
  return (
    <p role="alert" className="mt-1 rounded-md bg-remove/15 px-2 py-1 text-xs text-remove">
      {children}
    </p>
  )
}
