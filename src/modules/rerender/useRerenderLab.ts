import { useEffect, useReducer, useRef, useState } from 'react'
import { INITIAL_STATE, simulate, type Simulated } from '../../engine/rerender/simulate'
import type {
  InstanceId,
  RenderState,
  RerenderSetup,
  Trigger,
} from '../../engine/rerender/types'
import { createRerenderHarness } from '../../live/rerenderHarness'
import { EMPTY_SETUP, planDrop, removeToken, type Target, type Token } from './tokens'

interface State {
  setup: RerenderSetup
  /** The model's state after the last update. */
  state: RenderState
  run: Simulated | null
  observed: InstanceId[]
  liveCounts: Record<InstanceId, number>
  error: Error | null
  refusal: { target: string; reason: string } | null
}

export interface RerenderLab extends State {
  host: HTMLElement
  trigger(trigger: Trigger): void
  drop(activeId: string, overId: string | null): void
  remove(token: Token, target: Target): void
  /** Remounts live React with the same setup and clears all counts. */
  reset(): void
}

const INITIAL: State = {
  setup: EMPTY_SETUP,
  state: INITIAL_STATE,
  run: null,
  observed: [],
  liveCounts: INITIAL_STATE.counts,
  error: null,
  refusal: null,
}

const reducer = (state: State, patch: Partial<State>): State => ({ ...state, ...patch })

export function useRerenderLab(): RerenderLab {
  const [lab, patch] = useReducer(reducer, INITIAL)
  const [harness] = useState(createRerenderHarness)
  const started = useRef(false)

  // As in the Virtual DOM lab, model and live React run in event handlers.
  function configure(setup: RerenderSetup) {
    harness.configure(setup)
    patch({
      ...INITIAL,
      setup,
      liveCounts: harness.counts(),
      error: harness.error(),
    })
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    // flushSync isn't allowed inside an effect, so the first render waits a tick.
    queueMicrotask(() => configure(EMPTY_SETUP))
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs once
  }, [])

  return {
    ...lab,
    host: harness.host,

    trigger(trigger) {
      const run = simulate(lab.setup, lab.state, trigger)
      const observed = harness.trigger(trigger)
      patch({
        run,
        state: run.state,
        observed,
        liveCounts: harness.counts(),
        error: harness.error(),
        refusal: null,
      })
    },

    drop(activeId, overId) {
      const plan = planDrop(lab.setup, activeId, overId)
      if (!plan) return
      if (!plan.ok) patch({ refusal: { target: overId!, reason: plan.reason } })
      else if (plan.setup === lab.setup) patch({ refusal: null })
      else configure(plan.setup)
    },

    remove(token, target) {
      configure(removeToken(lab.setup, token, target))
    },

    reset() {
      configure(lab.setup)
    },
  }
}
