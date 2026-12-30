import {
  createContext,
  memo,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  type ComponentType,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { INITIAL_STATE } from '../engine/rerender/simulate'
import type {
  ComponentName,
  InstanceId,
  RerenderSetup,
  StableSlot,
  Trigger,
} from '../engine/rerender/types'
import { Boundary } from './Boundary'

export interface RerenderHarness {
  host: HTMLElement
  /** Remounts the tree with this setup. Counts go back to zero. */
  configure(setup: RerenderSetup): void
  /** Causes one update and returns the instances that rendered, in order. */
  trigger(trigger: Trigger): InstanceId[]
  counts(): Record<InstanceId, number>
  error(): Error | null
}

/** Lives outside React, so recording a render never causes another one. */
interface Recorder {
  active: boolean
  log: InstanceId[]
  counts: Record<InstanceId, number>
  setters: Partial<Record<InstanceId | 'theme', () => void>>
}

export function createRerenderHarness(): RerenderHarness {
  const host = document.createElement('div')
  const root = createRoot(host, { onCaughtError: () => {} })
  let recorder = createRecorder()
  let caught: Error | null = null
  let version = 0

  return {
    host,
    configure(setup) {
      recorder = createRecorder()
      caught = null
      const App = buildTree(setup, recorder)
      flushSync(() =>
        root.render(
          <Boundary key={++version} onError={(e) => (caught = e)}>
            <App />
          </Boundary>,
        ),
      )
      recorder.active = true
    },
    trigger(trigger) {
      recorder.log = []
      const update = recorder.setters[trigger.kind === 'theme' ? 'theme' : trigger.target]
      flushSync(() => update?.())
      return recorder.log
    },
    counts: () => ({ ...recorder.counts }),
    error: () => caught,
  }
}

function createRecorder(): Recorder {
  return { active: false, log: [], counts: { ...INITIAL_STATE.counts }, setters: {} }
}

const ITEMS = [1, 2, 3]

/**
 * Builds a fresh set of components for one setup. Each optional hook is chosen
 * here, once, so no component ever calls hooks conditionally.
 */
function buildTree(setup: RerenderSetup, recorder: Recorder): ComponentType {
  const ThemeContext = createContext({ theme: 'dark' })
  const isStable = (slot: StableSlot) => setup.stable.includes(slot)
  const shield = <P extends object>(name: ComponentName, component: ComponentType<P>) =>
    setup.memo.includes(name) ? (memo(component) as unknown as ComponentType<P>) : component

  const useThemeIn = (name: ComponentName) => {
    // Fixed for the lifetime of this tree.
    // oxlint-disable-next-line react/rules-of-hooks
    return setup.consumers.includes(name) ? useContext(ThemeContext).theme : null
  }
  const useFilters = isStable('filters')
    ? () => useMemo(() => ({ status: 'open' }), [])
    : () => ({ status: 'open' })
  const useOptions = isStable('options')
    ? () => useMemo(() => ({ smooth: true }), [])
    : () => ({ smooth: true })
  const useOnSelect = isStable('onSelect')
    ? () => useCallback((_id: number) => {}, [])
    : () => (_id: number) => {}
  const useContextValue = isStable('contextValue')
    ? (theme: string) => useMemo(() => ({ theme }), [theme])
    : (theme: string) => ({ theme })

  /** Records this render and gives the component its own piece of state. */
  function useRecordedState(id: InstanceId) {
    const [, update] = useReducer((n: number) => n + 1, 0)
    recorder.setters[id] = update
    if (recorder.active) {
      recorder.log.push(id)
      recorder.counts[id]++
    }
  }

  function Box(p: { id: InstanceId; theme: string | null; children?: ReactNode }) {
    return (
      <div data-instance={p.id} className="rerender-box">
        <p>
          <span>{p.id}</span>
          {p.theme && <em>{p.theme}</em>}
          <b>{recorder.counts[p.id]}</b>
        </p>
        {p.children && <div>{p.children}</div>}
      </div>
    )
  }

  type Select = (id: number) => void

  const Row = shield('Row', function Row({ id }: { id: number; onSelect: Select }) {
    const instance = `Row${id}` as InstanceId
    useRecordedState(instance)
    return <Box id={instance} theme={useThemeIn('Row')} />
  })

  const List = shield('List', function List(p: { items: number[]; onSelect: Select }) {
    useRecordedState('List')
    return (
      <Box id="List" theme={useThemeIn('List')}>
        {p.items.map((id) => (
          <Row key={id} id={id} onSelect={p.onSelect} />
        ))}
      </Box>
    )
  })

  const Chart = shield<{ options: object }>('Chart', function Chart() {
    useRecordedState('Chart')
    return <Box id="Chart" theme={useThemeIn('Chart')} />
  })

  const Dashboard = shield(
    'Dashboard',
    function Dashboard(p: { filters: object; onSelect: Select }) {
      useRecordedState('Dashboard')
      const options = useOptions()
      return (
        <Box id="Dashboard" theme={useThemeIn('Dashboard')}>
          <Chart options={options} />
          <List items={ITEMS} onSelect={p.onSelect} />
        </Box>
      )
    },
  )

  const Header = shield<{ title: string }>('Header', function Header() {
    useRecordedState('Header')
    return <Box id="Header" theme={useThemeIn('Header')} />
  })

  return function App() {
    useRecordedState('App')
    const [theme, toggle] = useReducer((t: string) => (t === 'dark' ? 'light' : 'dark'), 'dark')
    recorder.setters.theme = toggle
    const filters = useFilters()
    const onSelect = useOnSelect()
    return (
      <ThemeContext value={useContextValue(theme)}>
        <Box id="App" theme={null}>
          <Header title="Overview" />
          <Dashboard filters={filters} onSelect={onSelect} />
        </Box>
      </ThemeContext>
    )
  }
}
