import {
  COMPONENTS,
  componentOf,
  type ComponentName,
  type InstanceId,
  type RerenderSetup,
  type StableSlot,
} from '../../engine/rerender/types'

export const TOKENS = ['memo', 'useMemo', 'useCallback', 'useContext'] as const
export type Token = (typeof TOKENS)[number]
export type Target = ComponentName | StableSlot
export type SetupResult = { ok: true; setup: RerenderSetup } | { ok: false; reason: string }

export const EMPTY_SETUP: RerenderSetup = { memo: [], consumers: [], stable: [] }

export const VALUE_LABEL: Record<StableSlot, string> = {
  filters: 'filters',
  options: 'options',
  onSelect: 'onSelect',
  contextValue: 'context value',
}

const FIELD = {
  memo: 'memo',
  useContext: 'consumers',
  useMemo: 'stable',
  useCallback: 'stable',
} as const satisfies Record<Token, keyof RerenderSetup>

const isComponent = (target: Target): target is ComponentName =>
  (COMPONENTS as readonly string[]).includes(target)

/** Returns why the token can't go there, or null when it can. */
function refuse(token: Token, target: Target): string | null {
  if (token === 'memo' || token === 'useContext') {
    if (!isComponent(target)) {
      return token === 'memo'
        ? 'memo wraps a component. To keep a value stable, use useMemo or useCallback.'
        : 'useContext is called inside a component, so drop it on one.'
    }
    if (target !== 'App') return null
    return token === 'memo'
      ? 'App has no parent passing it props, so memo would have nothing to compare.'
      : 'App renders the provider, so it sits above the context and would only read the default value.'
  }
  if (isComponent(target)) {
    return `${token} keeps a value stable. Drop it on one of the values a component creates.`
  }
  if (token === 'useMemo' && target === 'onSelect') {
    return 'onSelect is a function. useCallback is the hook made for that.'
  }
  if (token === 'useCallback' && target !== 'onSelect') {
    return 'This value is an object, not a function. Use useMemo.'
  }
  return null
}

export function applyToken(setup: RerenderSetup, token: Token, target: Target): SetupResult {
  const reason = refuse(token, target)
  if (reason) return { ok: false, reason }
  const field = FIELD[token]
  const current = setup[field] as Target[]
  if (current.includes(target)) return { ok: true, setup }
  return { ok: true, setup: { ...setup, [field]: [...current, target] } }
}

export function removeToken(setup: RerenderSetup, token: Token, target: Target): RerenderSetup {
  const field = FIELD[token]
  return { ...setup, [field]: (setup[field] as Target[]).filter((t) => t !== target) }
}

/*
 * Drag ids:  token:<token>  applied:<token>:<target>
 * Drop ids:  component:<instance>  value:<slot>  shelf
 *
 * Returns null when the drop changes nothing.
 */
export function planDrop(
  setup: RerenderSetup,
  activeId: string,
  overId: string | null,
): SetupResult | null {
  const [source, token, from] = activeId.split(':') as [string, Token, Target | undefined]
  const target = overId && overId !== 'shelf' ? targetOf(overId) : null

  if (source === 'token') return target ? applyToken(setup, token, target) : null
  if (!from || target === from) return null
  const without = removeToken(setup, token, from)
  return target ? applyToken(without, token, target) : { ok: true, setup: without }
}

export function targetOf(overId: string): Target {
  const [kind, id] = overId.split(':')
  return kind === 'component' ? componentOf(id as InstanceId) : (id as StableSlot)
}
