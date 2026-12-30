import {
  Braces,
  Cog,
  Gauge,
  GitCompare,
  Layers,
  Package,
  Puzzle,
  Server,
  Share2,
  ShieldAlert,
  Timer,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { RerenderModule } from '../modules/rerender/RerenderModule'
import { VdomModule } from '../modules/vdom/VdomModule'

export type ModuleGroup = 'Core' | 'Hooks & State' | 'Performance' | 'Advanced'

export interface ModuleDef {
  id: string
  title: string
  topic: string
  group: ModuleGroup
  icon: LucideIcon
  /** A module without a component is locked. */
  Component?: ComponentType
}

export const GROUPS: ModuleGroup[] = ['Core', 'Hooks & State', 'Performance', 'Advanced']

export const MODULES: ModuleDef[] = [
  {
    id: 'virtual-dom',
    title: 'JSX & Virtual DOM',
    topic: 'Reconciliation, keys and commits',
    group: 'Core',
    icon: GitCompare,
    Component: VdomModule,
  },
  {
    id: 'props-state',
    title: 'Props & State',
    topic: 'One-way data flow and state updates',
    group: 'Core',
    icon: Braces,
  },
  {
    id: 'effects',
    title: 'Lifecycle & useEffect',
    topic: 'Mount, update and cleanup timing',
    group: 'Core',
    icon: Timer,
  },
  {
    id: 'context',
    title: 'Context & Prop Drilling',
    topic: 'Passing data past the middle layers',
    group: 'Hooks & State',
    icon: Share2,
  },
  {
    id: 'reducer',
    title: 'useReducer',
    topic: 'Actions and state transitions',
    group: 'Hooks & State',
    icon: Cog,
  },
  {
    id: 'custom-hooks',
    title: 'Custom Hooks',
    topic: 'Sharing stateful logic',
    group: 'Hooks & State',
    icon: Puzzle,
  },
  {
    id: 're-renders',
    title: 'Re-renders & memo',
    topic: 'Bailouts, references and context',
    group: 'Performance',
    icon: Zap,
    Component: RerenderModule,
  },
  {
    id: 'suspense',
    title: 'Code Splitting & Suspense',
    topic: 'Lazy bundles and fallbacks',
    group: 'Performance',
    icon: Package,
  },
  {
    id: 'fiber',
    title: 'Fiber & Reconciliation',
    topic: 'Pausing and prioritizing work',
    group: 'Advanced',
    icon: Layers,
  },
  {
    id: 'concurrent',
    title: 'Concurrent Rendering',
    topic: 'Transitions and deferred values',
    group: 'Advanced',
    icon: Gauge,
  },
  {
    id: 'portals-errors',
    title: 'Portals & Error Boundaries',
    topic: 'Escaping the tree and containing crashes',
    group: 'Advanced',
    icon: ShieldAlert,
  },
  {
    id: 'server-components',
    title: 'Server vs. Client Components',
    topic: 'Bundle size and hydration boundaries',
    group: 'Advanced',
    icon: Server,
  },
]
