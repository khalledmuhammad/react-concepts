import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  useDraggable,
  useDroppable,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { Play, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ALLOWED_CHILDREN, applyEdit, findNode } from '../../engine/vdom/edits'
import { ELEMENT_TYPES, type CanvasNode, type ElementType } from '../../engine/vdom/types'
import { labCollision, useLabSensors } from '../../ui/dnd'
import { resolveDrop } from './drops'
import { Inspector } from './Inspector'
import { VDOM_PRESETS } from './presets'
import type { VdomLab } from './useVdomLab'

interface Drag {
  activeId: string
  overId: string | null
}

export function Playground({ lab }: { lab: VdomLab }) {
  const sensors = useLabSensors()
  const [drag, setDrag] = useState<Drag | null>(null)

  const planned = drag?.overId ? resolveDrop(drag.activeId, drag.overId) : null
  const preview = planned ? applyEdit(lab.draft, planned, 'preview') : null
  const problem = preview && !preview.ok ? preview.reason : null

  const labelOf = (activeId: string) => {
    const [kind, id] = activeId.split(':')
    return kind === 'palette' ? id : (findNode(lab.draft, id)?.type ?? 'element')
  }
  const placeOf = (overId: string) => {
    if (overId === 'trash') return 'the trash'
    const [zone, parentId, index] = overId.split(':')
    const parent = findNode(lab.draft, parentId)?.type ?? 'element'
    return zone === 'into' ? `the end of ${parent}` : `position ${Number(index) + 1} in ${parent}`
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${labelOf(String(active.id))}.`,
    onDragOver: ({ active, over }) =>
      over ? `${labelOf(String(active.id))} is over ${placeOf(String(over.id))}.` : 'Not over a target.',
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${labelOf(String(active.id))} on ${placeOf(String(over.id))}.`
        : 'Dropped outside the canvas. Nothing changed.',
    onDragCancel: () => 'Drag cancelled.',
  }

  const onDragStart = ({ active }: DragStartEvent) =>
    setDrag({ activeId: String(active.id), overId: null })
  const onDragOver = ({ active, over }: DragOverEvent) =>
    setDrag({ activeId: String(active.id), overId: over ? String(over.id) : null })
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDrag(null)
    const edit = over && resolveDrop(String(active.id), String(over.id))
    if (edit) lab.edit(edit)
  }

  const selected = lab.selectedId ? findNode(lab.draft, lab.selectedId) : null
  const preset = VDOM_PRESETS.find((p) => p.id === lab.presetId)

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={labCollision}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ announcements }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDrag(null)}
    >
      <div className="flex flex-col gap-4">
        <section aria-labelledby="vdom-presets">
          <h2 id="vdom-presets" className="mb-2 text-sm font-medium">
            Experiments
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {VDOM_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === lab.presetId}
                onClick={() => lab.loadPreset(p.id)}
                className={`rounded-md border px-2 py-1 text-xs transition-colors ${
                  p.id === lab.presetId
                    ? 'border-accent/50 bg-accent/15'
                    : 'border-line bg-glass text-muted hover:text-fg'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
          {preset && (
            <div className="mt-2.5 flex items-start gap-3">
              <p className="flex-1 text-xs leading-relaxed text-muted">{preset.hint}</p>
              <button
                type="button"
                disabled={!lab.canApplyPreset}
                onClick={lab.applyPreset}
                className="shrink-0 rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-ink transition-opacity hover:opacity-90 disabled:opacity-35"
              >
                Apply change
              </button>
            </div>
          )}
        </section>

        <section aria-labelledby="vdom-elements">
          <h2 id="vdom-elements" className="mb-2 text-sm font-medium">
            Elements
            <span className="ml-2 text-xs font-normal text-muted">drag onto the tree, or click to add</span>
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {ELEMENT_TYPES.map((type) => (
              <PaletteItem
                key={type}
                type={type}
                onAdd={() =>
                  lab.edit({
                    kind: 'insert',
                    elementType: type,
                    parentId: lab.selectedId ?? lab.draft.id,
                    index: Infinity,
                  })
                }
              />
            ))}
            <Trash active={drag?.activeId.startsWith('node:') ?? false} />
          </div>
        </section>

        <section aria-labelledby="vdom-canvas">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 id="vdom-canvas" className="text-sm font-medium">
              What your component returns
            </h2>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={lab.batch}
                  onChange={(e) => lab.setBatch(e.target.checked)}
                  className="accent-accent"
                />
                Batch edits
              </label>
              {lab.batch && (
                <button
                  type="button"
                  disabled={!lab.pending}
                  onClick={lab.render}
                  className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-1 text-xs font-medium text-ink disabled:opacity-35"
                >
                  <Play aria-hidden className="size-3" />
                  Render
                </button>
              )}
            </div>
          </div>
          <div role="group" aria-label="Canvas">
            <NodeCard
              node={lab.draft}
              isRoot
              lab={lab}
              overId={drag?.overId ?? null}
              problem={problem}
              draggingId={drag?.activeId.startsWith('node:') ? drag.activeId.slice(5) : null}
            />
          </div>
        </section>

        <section aria-labelledby="vdom-inspector">
          <h2 id="vdom-inspector" className="mb-2 text-sm font-medium">
            {selected ? (
              <>
                Selected <code className="font-mono text-accent">{`<${selected.type}>`}</code>
              </>
            ) : (
              'Selected element'
            )}
          </h2>
          {selected ? (
            <Inspector
              key={selected.id}
              node={selected}
              isRoot={selected.id === lab.draft.id}
              onEdit={lab.edit}
            />
          ) : (
            <p className="text-xs text-muted">
              Select an element in the tree to change its type, key, text or className.
            </p>
          )}
        </section>
      </div>

      {/* The panels' backdrop filter would offset a fixed element inside them. */}
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {drag && (
            <div className="w-max max-w-64 cursor-grabbing">
              <span className="rounded-md border border-accent/60 bg-ink px-2 py-1 font-mono text-xs shadow-lg shadow-black/50">
                {`<${labelOf(drag.activeId)}>`}
              </span>
              {problem && (
                <p className="mt-2 rounded-md bg-remove px-2 py-1 text-xs font-medium text-ink">
                  {problem}
                </p>
              )}
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  )
}

function PaletteItem({ type, onAdd }: { type: ElementType; onAdd: () => void }) {
  const { setNodeRef, listeners, attributes } = useDraggable({ id: `palette:${type}` })
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      data-draggable
      aria-label={`Add ${type}`}
      onClick={onAdd}
      className="cursor-grab touch-manipulation rounded-md border border-line bg-glass px-1.5 py-1 font-mono text-xs text-context transition-colors hover:bg-glass-strong"
    >
      {`<${type}>`}
    </button>
  )
}

function Trash({ active }: { active: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'trash', disabled: !active })
  return (
    <div
      ref={setNodeRef}
      className={`ml-auto flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs transition-colors ${
        isOver
          ? 'border-remove bg-remove/20 text-remove'
          : active
            ? 'border-remove/60 text-remove'
            : 'border-line text-muted/70'
      }`}
    >
      <Trash2 aria-hidden className="size-3.5" />
      Trash
    </div>
  )
}

interface NodeCardProps {
  node: CanvasNode
  isRoot?: boolean
  lab: VdomLab
  overId: string | null
  /** Why the current drop would be refused. */
  problem: string | null
  draggingId: string | null
}

function NodeCard({ node, isRoot = false, ...shared }: NodeCardProps) {
  const { lab, overId, problem, draggingId } = shared
  const drag = useDraggable({ id: `node:${node.id}`, disabled: isRoot })
  const into = useDroppable({ id: `into:${node.id}` })
  const selected = lab.selectedId === node.id
  const over = overId === `into:${node.id}`
  const refusal = lab.refusal?.nodeId === node.id ? lab.refusal.reason : null
  const canHold = ALLOWED_CHILDREN[node.type].length > 0 && !node.text

  const setRefs = (el: HTMLElement | null) => {
    drag.setNodeRef(el)
    into.setNodeRef(el)
  }

  const label = [
    node.type,
    node.key !== null && `key ${node.key}`,
    node.className && `class ${node.className}`,
    node.text && `text ${node.text}`,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={draggingId === node.id ? 'opacity-40' : ''}>
      <button
        ref={setRefs}
        type="button"
        {...(isRoot ? {} : { ...drag.attributes, ...drag.listeners, 'data-draggable': true })}
        aria-label={label}
        aria-pressed={selected}
        onClick={() => lab.select(selected ? null : node.id)}
        className={`flex w-full min-w-0 items-center gap-2 rounded-md border px-2 py-1 text-left font-mono text-xs transition-colors ${
          isRoot ? '' : 'cursor-grab touch-manipulation'
        } ${
          over
            ? problem
              ? 'border-remove bg-remove/15'
              : 'border-insert bg-insert/15'
            : selected
              ? 'border-accent bg-accent/15'
              : 'border-line bg-glass hover:bg-glass-strong'
        }`}
      >
        <span className="text-context">{`<${node.type}>`}</span>
        {node.key !== null && <span className="text-update">key={node.key}</span>}
        {node.className && <span className="text-insert">.{node.className}</span>}
        {node.text && <span className="truncate text-muted">{node.text}</span>}
      </button>
      {refusal && (
        <p role="alert" className="mt-1 rounded-md bg-remove/15 px-2 py-1 text-xs text-remove">
          {refusal}
        </p>
      )}
      {canHold && (
        <div className="ml-3 border-l border-line pl-3">
          {node.children.length === 0 ? (
            <Slot id={`slot:${node.id}:0`} overId={overId} problem={problem} empty />
          ) : (
            <>
              {node.children.map((child, i) => (
                <div key={child.id}>
                  <Slot id={`slot:${node.id}:${i}`} overId={overId} problem={problem} />
                  <NodeCard node={child} {...shared} />
                </div>
              ))}
              <Slot
                id={`slot:${node.id}:${node.children.length}`}
                overId={overId}
                problem={problem}
              />
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Keeps the same height while dragging, so targets don't shift under the pointer. */
function Slot(p: { id: string; overId: string | null; problem: string | null; empty?: boolean }) {
  const { setNodeRef } = useDroppable({ id: p.id })
  const over = p.overId === p.id
  return (
    <div ref={setNodeRef} className={`flex items-center ${p.empty ? 'h-6' : 'h-2'}`}>
      {over ? (
        <span className={`h-1 w-full rounded-full ${p.problem ? 'bg-remove' : 'bg-insert'}`} />
      ) : (
        p.empty && <span className="text-xs text-muted/60">empty</span>
      )}
    </div>
  )
}
