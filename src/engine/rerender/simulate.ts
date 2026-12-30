import type { Phase, Step, Trace } from '../trace'
import {
  componentOf,
  INSTANCES,
  TREE,
  type Cause,
  type InstanceId,
  type PropCheck,
  type RenderState,
  type RerenderSetup,
  type RerenderSnapshot,
  type StableSlot,
  type Trigger,
} from './types'

export interface Simulated extends Trace<RerenderSnapshot, InstanceId[]> {
  state: RenderState
}

const everyInstance = <T>(value: T) =>
  Object.fromEntries(INSTANCES.map((id) => [id, value])) as Record<InstanceId, T>

export const INITIAL_STATE: RenderState = {
  refs: { filters: 1, options: 1, contextValue: 1, onSelect: 1 },
  theme: 'dark',
  counts: everyInstance(0),
}

/** Which component creates each value while it renders. */
const CREATED_BY: Partial<Record<InstanceId, StableSlot[]>> = {
  App: ['filters', 'onSelect', 'contextValue'],
  Dashboard: ['options'],
}

const LETTER: Record<StableSlot, string> = {
  filters: 'a',
  options: 'b',
  contextValue: 'c',
  onSelect: 'f',
}

export const refName = (slot: StableSlot, count: number) => `#${LETTER[slot]}${count}`

/** Each prop is either a tracked reference or a fixed value. */
type PropSource = { name: string; slot: StableSlot } | { name: string; fixed: string }

export function propsOf(id: InstanceId): PropSource[] {
  switch (id) {
    case 'App':
      return []
    case 'Header':
      return [{ name: 'title', fixed: '"Overview"' }]
    case 'Dashboard':
      return [
        { name: 'filters', slot: 'filters' },
        { name: 'onSelect', slot: 'onSelect' },
      ]
    case 'Chart':
      return [{ name: 'options', slot: 'options' }]
    case 'List':
      return [
        { name: 'items', fixed: 'ITEMS' },
        { name: 'onSelect', slot: 'onSelect' },
      ]
    default:
      return [
        { name: 'id', fixed: id.slice(-1) },
        { name: 'onSelect', slot: 'onSelect' },
      ]
  }
}

/** Models one update: which components render, which bail out, and why. */
export function simulate(setup: RerenderSetup, state: RenderState, trigger: Trigger): Simulated {
  const steps: Step<RerenderSnapshot>[] = []
  const rendered: InstanceId[] = []
  const refs = { ...state.refs }
  const counts = { ...state.counts }
  const status: RerenderSnapshot['status'] = everyInstance('idle')
  const cause: RerenderSnapshot['cause'] = {}
  const origin = trigger.kind === 'theme' ? 'App' : trigger.target
  const theme = trigger.kind === 'theme' ? (state.theme === 'dark' ? 'light' : 'dark') : state.theme
  let contextChanged = false

  function step(
    phase: Phase,
    title: string,
    detail: string,
    current: InstanceId | null,
    props: PropCheck[] = [],
  ) {
    steps.push({
      id: `${steps.length}`,
      phase,
      title,
      detail,
      nodeIds: current ? [current] : [],
      codeAnchor: current ? componentOf(current) : undefined,
      snapshot: {
        status: { ...status },
        cause: { ...cause },
        props,
        current,
        contextChanged,
        counts: { ...counts },
      },
    })
  }

  const consumes = (id: InstanceId) => setup.consumers.includes(componentOf(id))
  const hasOwnWork = (id: InstanceId) => id === origin || (contextChanged && consumes(id))
  const hasWorkBelow = (id: InstanceId): boolean =>
    TREE[id].some((child) => hasOwnWork(child) || hasWorkBelow(child))

  const checkProps = (id: InstanceId): PropCheck[] =>
    propsOf(id).map((prop) => {
      const [before, after] =
        'slot' in prop
          ? [refName(prop.slot, state.refs[prop.slot]), refName(prop.slot, refs[prop.slot])]
          : [prop.fixed, prop.fixed]
      return { name: prop.name, before, after, equal: before === after }
    })

  /** Creates this render's values. Returns the ones that got a new reference. */
  function createValues(id: InstanceId): StableSlot[] {
    const renewed = (CREATED_BY[id] ?? []).filter(
      (slot) =>
        !setup.stable.includes(slot) || (slot === 'contextValue' && trigger.kind === 'theme'),
    )
    for (const slot of renewed) refs[slot]++
    if (renewed.includes('contextValue')) contextChanged = true
    return renewed
  }

  function visit(id: InstanceId, parentRendered: boolean) {
    const name = componentOf(id)
    const memo = setup.memo.includes(name)
    const props = parentRendered ? checkProps(id) : []
    const broken = props.filter((p) => !p.equal)
    const why: Cause | null =
      id === origin
        ? 'own state'
        : contextChanged && consumes(id)
          ? 'context changed'
          : parentRendered && !memo
            ? 'parent rendered'
            : broken.length > 0
              ? 'props changed'
              : null

    if (why === null) {
      status[id] = 'bailout'
      const below = hasWorkBelow(id)
      if (!below) skipBelow(id)
      step('render', `${id} bails out`, explainBailout(id, parentRendered, below), id, props)
      if (below) for (const child of TREE[id]) visit(child, false)
      return
    }

    status[id] = 'rendered'
    cause[id] = why
    counts[id]++
    rendered.push(id)
    const renewed = createValues(id)
    step(
      'render',
      `${id} renders: ${why}`,
      explainRender(id, why, memo, broken) + explainValues(renewed, refs),
      id,
      props,
    )
    for (const child of TREE[id]) visit(child, true)
  }

  function skipBelow(id: InstanceId) {
    for (const child of TREE[id]) {
      status[child] = 'skipped'
      skipBelow(child)
    }
  }

  step(
    'trigger',
    trigger.kind === 'theme' ? 'The theme in App changes' : `State changes in ${origin}`,
    `React marks ${origin} as having work to do${
      origin === 'App' ? '' : ' and flags its ancestors, so it can find the way down from the root'
    }.`,
    origin,
  )
  visit('App', false)
  step(
    'commit',
    `${rendered.length} of ${INSTANCES.length} rendered`,
    `These components ran their function again. The DOM changes only where their output differs, which here is ${
      trigger.kind === 'theme' && setup.consumers.length > 0
        ? 'the counters and the theme in every component that reads it'
        : 'just the counters'
    }.`,
    null,
  )

  return { steps, prediction: rendered, state: { refs, theme, counts } }
}

function explainRender(id: InstanceId, why: Cause, memo: boolean, broken: PropCheck[]): string {
  switch (why) {
    case 'own state':
      return memo
        ? 'Its own state changed. memo only compares props, so the shield has no say in this.'
        : 'Its own state changed, so its function runs again.'
    case 'context changed':
      return memo
        ? 'It reads ThemeContext, and the value is a new reference. Context goes straight past memo.'
        : 'It reads ThemeContext, and the value is a new reference.'
    case 'props changed': {
      const names = broken.map((p) => p.name).join(' and ')
      return `memo compared the props with Object.is, and ${names} ${
        broken.length === 1 ? 'is a new reference' : 'are new references'
      }. One difference is enough to break the shield.`
    }
    case 'parent rendered':
      return id.startsWith('Row')
        ? 'List rendered and created new elements for its rows. Without memo, React renders them without comparing any props.'
        : 'Its parent rendered and created a new element for it. Without memo, React renders it without comparing any props.'
  }
}

function explainValues(renewed: StableSlot[], refs: Record<StableSlot, number>): string {
  if (renewed.length === 0) return ''
  const list = renewed.map((slot) => `${slot === 'contextValue' ? 'the context value' : slot} ${refName(slot, refs[slot])}`)
  return ` This render creates ${new Intl.ListFormat('en').format(list)}.`
}

function explainBailout(id: InstanceId, parentRendered: boolean, below: boolean): string {
  const reason = parentRendered
    ? 'memo compared every prop with Object.is and found no difference, so its function does not run.'
    : 'Its parent did not render, so its props are the same object as before, and it has no work of its own.'
  if (TREE[id].length === 0) return reason
  return `${reason} ${
    below
      ? 'Something further down does have work, so React keeps going.'
      : 'Nothing below it has work either, so React skips the whole subtree.'
  }`
}
