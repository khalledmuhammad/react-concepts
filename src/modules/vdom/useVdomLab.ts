import { useEffect, useReducer, useRef, useState } from 'react'
import { applyEdit, findNode, type Edit } from '../../engine/vdom/edits'
import { reconcile, type Reconciled } from '../../engine/vdom/reconcile'
import type { CanvasNode, DomOp } from '../../engine/vdom/types'
import { createVdomHarness } from '../../live/vdomHarness'
import { VDOM_PRESETS } from './presets'

interface Refusal {
  nodeId: string
  reason: string
}

interface State {
  draft: CanvasNode
  /** The tree React last rendered. Differs from the draft while edits are queued. */
  rendered: CanvasNode | null
  batch: boolean
  selectedId: string | null
  refusal: Refusal | null
  run: Reconciled | null
  observed: DomOp[]
  error: Error | null
  presetId: string | null
  /** Whether the preset's change is still waiting to be applied. */
  presetReady: boolean
}

export interface VdomLab extends State {
  pending: boolean
  canApplyPreset: boolean
  host: HTMLElement
  edit(edit: Edit): void
  render(): void
  setBatch(on: boolean): void
  select(id: string | null): void
  loadPreset(id: string): void
  applyPreset(): void
  resetLive(): void
}

const FIRST = VDOM_PRESETS[0]

const INITIAL: State = {
  draft: FIRST.start,
  rendered: null,
  batch: false,
  selectedId: null,
  refusal: null,
  run: null,
  observed: [],
  error: null,
  presetId: FIRST.id,
  presetReady: true,
}

let nodeCount = 0

/** Merges a patch, dropping the selection if its node is gone. */
function reducer(state: State, patch: Partial<State>): State {
  const next = { ...state, ...patch }
  if (next.selectedId && !findNode(next.draft, next.selectedId)) next.selectedId = null
  return next
}

export function useVdomLab(): VdomLab {
  const [state, patch] = useReducer(reducer, INITIAL)
  const [harness] = useState(createVdomHarness)
  const started = useRef(false)

  // The engine and live React both run here, in event handlers. The reducer only
  // stores their results, so it stays pure.
  function run(draft: CanvasNode, previous: Reconciled | null): Partial<State> {
    const next = reconcile(previous?.tree ?? null, draft, previous?.nextFiber ?? 1)
    const observed = harness.render(draft, next.tree)
    return { draft, rendered: draft, run: next, observed, error: harness.error() }
  }

  function remount(draft: CanvasNode): Partial<State> {
    harness.reset()
    return run(draft, null)
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    // flushSync isn't allowed inside an effect, so the first render waits a tick.
    queueMicrotask(() => patch(run(INITIAL.draft, null)))
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs once, with the initial state
  }, [])

  const preset = VDOM_PRESETS.find((p) => p.id === state.presetId)

  return {
    ...state,
    pending: state.rendered !== null && state.draft !== state.rendered,
    canApplyPreset: preset !== undefined && state.presetReady,
    host: harness.host,

    edit(edit) {
      const newId = `n${++nodeCount}`
      const result = applyEdit(state.draft, edit, newId)
      if (!result.ok) {
        const nodeId = 'parentId' in edit ? edit.parentId : edit.id
        patch({ refusal: { nodeId, reason: result.reason } })
        return
      }
      patch({
        ...(state.batch ? { draft: result.root } : run(result.root, state.run)),
        refusal: null,
        presetReady: false,
      })
    },

    render() {
      patch(run(state.draft, state.run))
    },

    setBatch(batch) {
      const flush = !batch && state.draft !== state.rendered
      patch({ batch, ...(flush && run(state.draft, state.run)) })
    },

    select(selectedId) {
      // Clicking away from a field commits it first. If that edit was refused,
      // the reason has to outlive this click.
      patch({ selectedId })
    },

    loadPreset(id) {
      const next = VDOM_PRESETS.find((p) => p.id === id)
      if (!next) return
      patch({
        ...remount(next.start),
        presetId: id,
        presetReady: true,
        selectedId: null,
        refusal: null,
      })
    },

    applyPreset() {
      if (!preset || !state.presetReady) return
      patch({ ...run(preset.changed, state.run), presetReady: false, refusal: null })
    },

    resetLive() {
      patch(remount(state.draft))
    },
  }
}
