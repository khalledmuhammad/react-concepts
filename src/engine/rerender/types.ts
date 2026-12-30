export const COMPONENTS = ['App', 'Header', 'Dashboard', 'Chart', 'List', 'Row'] as const
export type ComponentName = (typeof COMPONENTS)[number]

/** In the order React visits them. */
export const INSTANCES = [
  'App',
  'Header',
  'Dashboard',
  'Chart',
  'List',
  'Row1',
  'Row2',
  'Row3',
] as const
export type InstanceId = (typeof INSTANCES)[number]

export const TREE: Record<InstanceId, InstanceId[]> = {
  App: ['Header', 'Dashboard'],
  Header: [],
  Dashboard: ['Chart', 'List'],
  Chart: [],
  List: ['Row1', 'Row2', 'Row3'],
  Row1: [],
  Row2: [],
  Row3: [],
}

/** Values created during a render that a hook can keep stable. */
export const STABLE_SLOTS = ['filters', 'options', 'contextValue', 'onSelect'] as const
export type StableSlot = (typeof STABLE_SLOTS)[number]

export interface RerenderSetup {
  memo: ComponentName[]
  consumers: ComponentName[]
  stable: StableSlot[]
}

export type Trigger = { kind: 'state'; target: InstanceId } | { kind: 'theme' }

export interface RenderState {
  /** How many times each value was recreated. Shown as '#a1', '#a2' and so on. */
  refs: Record<StableSlot, number>
  theme: 'dark' | 'light'
  counts: Record<InstanceId, number>
}

export type Cause = 'own state' | 'context changed' | 'props changed' | 'parent rendered'

export interface PropCheck {
  name: string
  before: string
  after: string
  equal: boolean
}

export interface RerenderSnapshot {
  /** 'idle' means React hasn't got there yet. */
  status: Record<InstanceId, 'idle' | 'rendered' | 'bailout' | 'skipped'>
  cause: Partial<Record<InstanceId, Cause>>
  /** The current component's props. Empty when its parent didn't render. */
  props: PropCheck[]
  current: InstanceId | null
  contextChanged: boolean
  counts: Record<InstanceId, number>
}

export function componentOf(id: InstanceId): ComponentName {
  return id.startsWith('Row') ? 'Row' : (id as ComponentName)
}
