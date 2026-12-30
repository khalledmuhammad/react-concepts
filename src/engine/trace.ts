export type Phase = 'trigger' | 'render' | 'commit'

export interface Step<Snapshot> {
  id: string
  phase: Phase
  title: string
  /** Why React made this decision. */
  detail: string
  /** Nodes to highlight. */
  nodeIds: string[]
  /** Line to highlight in the code drawer. */
  codeAnchor?: string
  /** Complete visual state after this step, so rewinding needs no undo logic. */
  snapshot: Snapshot
}

export interface Trace<Snapshot, Prediction> {
  steps: Step<Snapshot>[]
  /** What real React should be observed doing. */
  prediction: Prediction
}
