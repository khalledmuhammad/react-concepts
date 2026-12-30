# React Internals Lab: Step 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the app shell and two complete modules, Virtual DOM diffing and re-renders, each driven by a steppable model and checked against real React.

**Architecture:** One plain scenario object per module feeds three things: a pure TypeScript engine that returns a trace of full snapshots, a live React harness that reports what really happened, and a code generator. A generic step player plays any trace. The engines import nothing from React or the UI.

**Tech Stack:** Vite 8, React 19.3, TypeScript 7, Tailwind CSS 4, Motion 15 (Framer Motion's current package name), `@dnd-kit/core` 6, Lucide React, `prism-react-renderer`, Vitest 5, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-30-react-internals-lab-design.md`

## Global Constraints

- Installed Node is 22.18.0. Use `jsdom@^29.1.1`; jsdom 30 and later need Node 22.22.2.
- TypeScript `strict: true` set explicitly. The template's `erasableSyntaxOnly` rules out enums and parameter properties.
- Import motion from `motion/react`, never `framer-motion`. In Motion 15, layout and drag code loads on demand, so tests that depend on it call `await preloadFeatures()`.
- React Compiler stays off. Don't install `babel-plugin-react-compiler`.
- `src/engine/` imports nothing from React, the DOM or other `src/` folders.
- No backend, router, state library or persistence.
- Color meanings, always paired with an icon or label: green insert, amber update, violet move, red delete or re-render, gray reused or skipped, cyan context.
- Every drag action has a keyboard path. Reduced motion is respected: modules call `usePlayer` with `autoPlay: !useReducedMotion()`.
- Work on branch `step-1`. Git has no `user.name` yet: if it is still unset at the first commit, ask the user and don't invent one.

## Review Focus

1. Typing in the inspector, including spaces and arrow keys, must not drive the step player or render half-typed keys. (Tasks 2 and 8)
2. Text, keys and class names containing `<`, `{`, `"` or `\` must still generate valid JSX. (Task 6)
3. Dropping a node into its own descendant must be refused and must not lose the subtree. (Task 3)
4. Switching modules and back must keep text typed into live inputs. (Task 7)
5. Clicking triggers rapidly during playback must keep model and live render counts equal. (Task 11)

## File Map

| Path | Responsibility |
|---|---|
| `src/engine/trace.ts` | `Step`, `Trace` |
| `src/engine/vdom/{types,edits,reconcile}.ts` | Canvas types, validated edits, diffing model |
| `src/engine/rerender/{types,simulate}.ts` | Setup types, re-render model |
| `src/player/{usePlayer,useShortcuts}.ts`, `PlayerControls.tsx` | Playback |
| `src/live/vdomHarness.ts`, `rerenderHarness.tsx`, `LiveMount.tsx` | Real React runs |
| `src/modules/vdom/`, `src/modules/rerender/` | `use*Lab.ts` (state), `codegen.ts`, `copy.ts`, components |
| `src/ui/` | `ModuleLayout`, `Drawer`, `ComparisonTable`, `ErrorBoundary`, `dnd.ts`, `code.ts` |
| `src/app/` | `App`, `Sidebar`, `registry.ts`, `useHashModule.ts` |
| `src/test/random.ts` | Seeded generators for the parity tests |

Tests sit beside the file they test, as `*.test.ts(x)`.

---

### Task 1: Project scaffold and shell

**Files:** Create the Vite project files, `src/index.css`, `src/app/*`, `src/ui/ErrorBoundary.tsx`, `src/test/setup.ts`. Test: `src/app/App.test.tsx`

**Interfaces:**
- Produces:

```ts
type ModuleGroup = 'Core' | 'Hooks & State' | 'Performance' | 'Advanced'
interface ModuleDef {
  id: string; title: string; topic: string; group: ModuleGroup
  icon: LucideIcon; Component?: ComponentType   // no Component = locked
}
const MODULES: ModuleDef[]
function useHashModule(): [activeId: string, open: (id: string) => void]
```

- [ ] **Step 1: Scaffold.** Create branch `step-1`. Generate the `react-ts` template in the scratchpad directory (the project folder isn't empty, so the generator would prompt) and copy it in. Delete the demo component and assets. Install: `tailwindcss @tailwindcss/vite motion @dnd-kit/core lucide-react prism-react-renderer`, and for development `vitest jsdom@^29.1.1 @testing-library/react @testing-library/dom @testing-library/user-event @testing-library/jest-dom`.
- [ ] **Step 2: Configure.** Add `strict: true`, the `tailwindcss()` Vite plugin, and Vitest with `environment: 'jsdom'` and `setupFiles: ['src/test/setup.ts']`. Confirm the Vitest option names against the installed package's types, since its migration guide couldn't be read. Add scripts `test: vitest run` and `check: tsc -b && oxlint && vitest run`.
- [ ] **Step 3: Write failing tests** in `App.test.tsx`:
  - `lists all 12 modules in four groups`: 12 sidebar entries, 4 group headings.
  - `opens the Virtual DOM module by default` and `opens the module named in the hash` (`#/re-renders`).
  - `falls back to Virtual DOM for an unknown or locked hash`: `#/nope` and `#/fiber`.
  - `locked modules are disabled and show their topic`.
  - `a module that throws leaves the sidebar usable`.
- [ ] **Step 4: Run** `npx vitest run src/app`. Expected: FAIL, modules not found.
- [ ] **Step 5: Implement the shell.** Registry, in order:

| Group | id | Title |
|---|---|---|
| Core | `virtual-dom` | JSX & Virtual DOM |
| Core | `props-state` | Props & State |
| Core | `effects` | Lifecycle & useEffect |
| Hooks & State | `context` | Context & Prop Drilling |
| Hooks & State | `reducer` | useReducer |
| Hooks & State | `custom-hooks` | Custom Hooks |
| Performance | `re-renders` | Re-renders & memo |
| Performance | `suspense` | Code Splitting & Suspense |
| Advanced | `fiber` | Fiber & Reconciliation |
| Advanced | `concurrent` | Concurrent Rendering |
| Advanced | `portals-errors` | Portals & Error Boundaries |
| Advanced | `server-components` | Server vs. Client Components |

  Open modules each render inside `<Activity mode>` and an `ErrorBoundary`. Until Tasks 8 and 11, their `Component` renders only the title. Declare color tokens in `@theme`: `insert`, `update`, `move`, `remove`, `reuse`, `context`, plus surface colors. Below 1024px the sidebar is an overlay with a toggle button. Wrap the app in `<MotionConfig reducedMotion="user">`, after confirming that prop in the installed types.
- [ ] **Step 6: Run** `npm run check` and `npm run build`. Expected: both pass.
- [ ] **Step 7: Commit** `feat: scaffold app shell and module registry`

---

### Task 2: Trace contract and step player

**Files:** Create `src/engine/trace.ts`, `src/player/*`. Test: `src/player/player.test.tsx`

**Interfaces:**
- Produces: `Step<S>` and `Trace<S, P>` exactly as in spec 3.2, and:

```ts
interface Player<S> {
  index: number; step: Step<S> | null; count: number
  playing: boolean; speed: 0.5 | 1 | 2
  play(): void; pause(): void; next(): void; prev(): void
  seek(index: number): void; reset(): void; setSpeed(s: 0.5 | 1 | 2): void
}
function usePlayer<S>(trace: Trace<S, unknown> | null, opts: { autoPlay: boolean }): Player<S>
function useShortcuts(player: Player<unknown>): void
function PlayerControls(props: { player: Player<unknown> }): ReactNode
```

- [ ] **Step 1: Write failing tests** with fake timers and a 3-step trace:
  - `auto-plays one step every 900ms and stops on the last`; at 2× the interval is 450ms.
  - `next and prev clamp at the ends and pause playback`.
  - `play on the last step restarts from the first`.
  - `a new trace during playback starts at step 0 and plays`.
  - `autoPlay false opens paused on step 0`.
  - `Space, arrows, Home and End control playback`.
  - `shortcuts are ignored from input, textarea, select, button, slider and [data-draggable] targets`.
- [ ] **Step 2: Run** `npx vitest run src/player`. Expected: FAIL.
- [ ] **Step 3: Implement.** The timer lives in an effect, so hiding a module through `<Activity>` pauses it. Detect a new trace by object identity.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add trace contract and step player`

---

### Task 3: Canvas edits and nesting rules

**Files:** Create `src/engine/vdom/types.ts`, `src/engine/vdom/edits.ts`. Test: `src/engine/vdom/edits.test.ts`

**Interfaces:**
- Produces: `ElementType`, `CanvasNode` and `DomOp` exactly as in spec 5.1 and 5.5, and:

```ts
type Edit =
  | { kind: 'insert'; elementType: ElementType; parentId: string; index: number }
  | { kind: 'move'; id: string; parentId: string; index: number }  // index before removal
  | { kind: 'remove'; id: string }
  | { kind: 'set'; id: string; patch: Partial<Pick<CanvasNode, 'type' | 'key' | 'className' | 'text'>> }
type EditResult = { ok: true; root: CanvasNode } | { ok: false; reason: string }
function applyEdit(root: CanvasNode, edit: Edit, newId: string): EditResult
function validateTree(root: CanvasNode): string | null   // reason, or null when valid
const ALLOWED_CHILDREN: Record<ElementType, readonly ElementType[]>
```

| Parent | Allowed children |
|---|---|
| `div`, `section`, `li` | everything except `li` |
| `ul` | `li` |
| `p`, `h1` | `button`, `input` |
| `button`, `input` | none |

- [ ] **Step 1: Write failing tests.** For every refusal, also assert that the input tree is unchanged:
  - `inserts, moves, removes and patches without mutating the input`.
  - `moving forward within one parent accounts for the removed slot`: moving `a` to index 3 in `[a, b, c]` gives `[b, c, a]`.
  - `refuses a move into the node itself or its descendant`.
  - `refuses removing, moving or keying the root, and root types other than div and section`.
  - `refuses children under text, text over children, and text on input`.
  - `refuses each disallowed pair in ALLOWED_CHILDREN`, iterating the whole table.
  - `refuses a key a sibling already uses, naming the key`.
  - `treats an empty key as null`.
- [ ] **Step 2: Run** `npx vitest run src/engine/vdom/edits`. Expected: FAIL.
- [ ] **Step 3: Implement.** Apply the edit to a copy, then run `validateTree` on the result. Default text for new nodes: `h1` "Heading", `p` "Paragraph", `button` "Button", `li` "Item", otherwise empty.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add validated canvas edits`

---

### Task 4: Diffing engine

**Files:** Create `src/engine/vdom/reconcile.ts`; extend `types.ts`. Test: `src/engine/vdom/reconcile.test.ts`

**Interfaces:**
- Consumes: `CanvasNode`, `DomOp`, `Trace`.
- Produces:

```ts
interface FiberNode {
  fiber: string            // '#f3'; the container is '#root'
  nodeId: string; type: ElementType; key: string | null
  className: string; text: string; children: FiberNode[]
}
interface Decision { fiber: string; reused: boolean; flags: ('insert' | 'move' | 'update')[] }
interface VdomSnapshot {
  prev: FiberNode | null; next: CanvasNode; dom: FiberNode | null
  decisions: Record<string, Decision>      // by CanvasNode id
  deletions: string[]                      // fiber ids
  remaining: { key: string | number; fiber: string }[] | null
  lastPlacedIndex: number | null
  op: DomOp | null
}
interface Reconciled extends Trace<VdomSnapshot, DomOp[]> { tree: FiberNode; nextFiber: number }
function reconcile(prev: FiberNode | null, next: CanvasNode, nextFiber: number): Reconciled
```

- [ ] **Step 1: Write failing tests** asserting `prediction`, using small builders for `CanvasNode`:
  - `first mount is one insert into #root`.
  - `an identical tree predicts no operations`.
  - `className and text changes emit className, then text`.
  - `keyed [a,b,c,d] to [d,a,b,c] moves a, b and c`; `to [b,c,d,a] moves only a`.
  - `unkeyed prepend rewrites text and inserts the last row`.
  - `stable-key prepend is one insert before the first row`.
  - `same key with a different type removes, then inserts the subtree once`.
  - `an inserted sibling's "before" skips siblings that are also being placed`.
  - `a single unkeyed child reuses an unkeyed fiber found after a keyed one`: `[li key=a, li]` to `[li]` gives one remove of `a` and no insert.
  - `key "1" does not match index 1`.
  - `text to children clears text before the first insert`; `children to text removes them, then sets text`.
  - `snapshots`: `dom` is unchanged until the first commit step and equals `tree` on the last; `remaining` is set only in the map phase; `lastPlacedIndex` is set while placing.
- [ ] **Step 2: Run** `npx vitest run src/engine/vdom/reconcile`. Expected: FAIL.
- [ ] **Step 3: Implement the render phase.** Depth-first. For each reused parent, reconcile its children as follows; for a new parent, create all descendants with no flags:

```text
no new children   -> delete all old children
one new child     -> scan old children in order:
                       key differs           -> delete it, continue
                       key same, type same   -> reuse; delete all after it; done
                       key same, type differs-> delete it and all after it; create
                     a reused single child is never flagged as a move
two or more       -> spec 5.3 rules 1-5. Map keys are strings, map indexes are
                     numbers, and the two never match each other
```

- [ ] **Step 4: Implement the commit phase** in this order, one step per operation:

```text
commit(node):                          // node is a reused fiber
  for each deletion under node: remove
  for each child in order:
    commit(child) if reused
    if child is flagged insert or move:
      if node's text is being cleared and hasn't been yet: text ''
      place child before the next sibling not flagged insert/move, else null
    if child is reused: apply its own changes:
      if text becomes '' and is not cleared yet: text ''
      className if changed
      text if changed to a non-empty value
```

  This order is my reading of React's source, and Task 5 is the authority. If the parity test disagrees, change the engine and these unit tests, never the harness.
- [ ] **Step 5: Write step titles and details** for: trigger, reuse, create, key mismatch, map built, map hit or miss, deletion, move with its `lastPlacedIndex` comparison, each commit operation, and "nothing to commit". Set `codeAnchor` to the canvas node id.
- [ ] **Step 6: Run** again. Expected: PASS.
- [ ] **Step 7: Commit** `feat: model child reconciliation and commit order`

---

### Task 5: Live Virtual DOM harness and parity tests

**Files:** Create `src/live/vdomHarness.ts`, `src/test/random.ts`. Test: `src/live/vdomHarness.test.ts`, `src/live/vdomParity.test.ts`

**Interfaces:**
- Consumes: `reconcile`, `FiberNode`, `DomOp`, `validateTree`.
- Produces:

```ts
interface VdomHarness {
  host: HTMLElement
  render(next: CanvasNode, tree: FiberNode): DomOp[]   // observed, in order
  error(): Error | null
  reset(): void
}
function createVdomHarness(): VdomHarness
function createRng(seed: number): () => number
function randomTree(rng: () => number): CanvasNode
function mutateTree(rng: () => number, root: CanvasNode): CanvasNode
```

- [ ] **Step 1: Write failing harness tests:** `reports a move for a relocated node`, `collapses text mutations into one text op`, `keeps typed input text when its fiber is reused`, `reports #? for a DOM node the model does not know`, `contains a render error and recovers after reset`.
- [ ] **Step 2: Write the failing parity test:**

```ts
test.each(Array.from({ length: 500 }, (_, i) => i))('seed %i', (seed) => {
  const rng = createRng(seed)
  const harness = createVdomHarness()
  let next = randomTree(rng)
  let run = reconcile(null, next, 1)
  expect(harness.render(next, run.tree)).toEqual(run.prediction)
  for (let i = 0; i < 4; i++) {
    next = mutateTree(rng, next)
    run = reconcile(run.tree, next, run.nextFiber)
    expect(harness.render(next, run.tree)).toEqual(run.prediction)
  }
})
```

  Generators produce only trees that pass `validateTree`. They mix keyed and unkeyed siblings, draw keys from `a`–`e` and `0`–`3` so matches are common, and combine reorder, retag, retext, insert, remove and text-to-children changes.
- [ ] **Step 3: Run** `npx vitest run src/live`. Expected: FAIL.
- [ ] **Step 4: Implement the harness.** Own `createRoot`, no `StrictMode`. Render inside `flushSync`, then call `takeRecords()` on an unfiltered observer. Pass children as separate `createElement` arguments, so a single child takes React's single-child path. Always pass `className: node.className || undefined` first. After each commit, walk `tree` and the DOM together to link nodes to fibers in a `WeakMap`, then normalize the records as in spec 5.5.
- [ ] **Step 5: Run** again. Expected: PASS on all 500 seeds. For each failing seed, reduce it to a named unit test in Task 4's file and fix the engine.
- [ ] **Step 6: Commit** `feat: verify the diffing model against real React`

---

### Task 6: Virtual DOM presets and code generation

**Files:** Create `src/ui/code.ts`, `src/modules/vdom/presets.ts`, `src/modules/vdom/codegen.ts`. Test: `src/modules/vdom/presets.test.ts`, `src/modules/vdom/codegen.test.ts`

**Interfaces:**
- Produces:

```ts
interface CodeLine { text: string; anchor?: string }                       // src/ui/code.ts
interface VdomPreset { id: string; title: string; hint: string; start: CanvasNode; changed: CanvasNode }
const VDOM_PRESETS: VdomPreset[]
function generateVdomCode(root: CanvasNode): CodeLine[]
```

- [ ] **Step 1: Write failing preset tests** that reconcile `start` to `changed`. List rows are `li` holding a `p` name and an `input`; names are Ada, Grace and Alan, and Edsger is prepended. The two move presets use four rows with text only.

| Preset id | Expected operations |
|---|---|
| `prepend-none`, `prepend-index` | 3 `text`, then 1 `insert` |
| `prepend-stable` | 1 `insert` |
| `retag-parent` | 1 `remove`, 1 `insert` |
| `last-to-first` | 3 `move` |
| `first-to-last` | 1 `move` |

- [ ] **Step 2: Write failing codegen tests:** `nests and indents children`, `prints key and className only when set`, `anchors each element's opening line to its node id`, and `escapes special characters`: text and attributes containing `<`, `{`, `}`, `"` and `\` are printed as JavaScript string expressions such as `{"a < b"}`. Transpile the output with TypeScript and assert there are no syntax diagnostics. If TypeScript 7 no longer exposes a JavaScript API for this, use `transformWithOxc` from Vite.
- [ ] **Step 3: Run** `npx vitest run src/modules/vdom`. Expected: FAIL.
- [ ] **Step 4: Implement.** The output is a complete `export default function App()` component.
- [ ] **Step 5: Run** again. Expected: PASS.
- [ ] **Step 6: Commit** `feat: add diffing presets and code generation`

---

### Task 7: Shared module UI

**Files:** Create `src/ui/{ModuleLayout,Drawer,ComparisonTable}.tsx`, `src/ui/dnd.ts`, `src/live/LiveMount.tsx`. Test: `src/ui/ui.test.tsx`, `src/ui/dnd.test.ts`, `src/live/LiveMount.test.tsx`

**Interfaces:**
- Consumes: `CodeLine`, `Player`, `PlayerControls`.
- Produces:

```ts
function ModuleLayout(p: { title: string; intro: string; playground: ReactNode
  visualizer: ReactNode; live: ReactNode; drawer: ReactNode; player: Player<unknown> }): ReactNode
function Drawer(p: { code: CodeLine[]; activeAnchor?: string
  step: { title: string; detail: string } | null; notes: ReactNode }): ReactNode
function ComparisonTable(p: { rows: { predicted: string | null; observed: string | null }[] }): ReactNode
function LiveMount(p: { host: HTMLElement; error: Error | null; onReset(): void }): ReactNode
function useLabSensors(): SensorDescriptor<SensorOptions>[]
const droppableCoordinates: KeyboardCoordinateGetter
```

- [ ] **Step 1: Write failing tests:**
  - `Drawer switches tabs, collapses, and marks the active line` with `aria-current`.
  - `ComparisonTable shows Match when all rows agree, and Mismatch with both values otherwise`.
  - `LiveMount keeps typed input text while hidden and shown by Activity`.
  - `LiveMount shows an error with a Reset button that calls onReset`.
  - `droppableCoordinates moves to the next or previous enabled droppable in document order`.
- [ ] **Step 2: Run** `npx vitest run src/ui src/live/LiveMount`. Expected: FAIL.
- [ ] **Step 3: Implement.** `LiveMount` appends `host` in an effect and removes it in cleanup; it never unmounts the live root. Sensors are pointer (6px activation distance), touch and keyboard, with `droppableCoordinates` so arrow keys jump between drop targets. The live panel sits below the visualizer in the right column. Panels stack below 1024px.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add shared module layout, drawer and drag sensors`

---

### Task 8: Virtual DOM module

**Files:** Create `src/modules/vdom/{VdomModule,Playground,Inspector,Visualizer}.tsx`, `useVdomLab.ts`, `copy.ts`; modify `src/app/registry.ts`. Test: `src/modules/vdom/VdomModule.test.tsx`

**Interfaces:**
- Consumes: everything from Tasks 2 to 7.
- Produces:

```ts
interface VdomLab {
  draft: CanvasNode; pending: boolean; batch: boolean
  selectedId: string | null; refusal: { nodeId: string; reason: string } | null
  run: Reconciled | null; observed: DomOp[]; host: HTMLElement
  edit(e: Edit): void; render(): void; setBatch(on: boolean): void
  select(id: string | null): void; loadPreset(id: string): void; applyPreset(): void
}
function useVdomLab(): VdomLab
function resolveDrop(activeId: string, overId: string): Edit | null
```

  Drag ids are `palette:<type>` and `node:<id>`. Drop ids are `slot:<parentId>:<index>` and `trash`.

- [ ] **Step 1: Write failing tests:**
  - `resolveDrop maps palette, node and trash drops to edits`, and returns `null` for a palette item on trash.
  - `an edit renders immediately and predicted equals observed`.
  - `batch mode queues edits until Render`; turning it off renders queued edits.
  - `a refused edit shows its reason and leaves the canvas unchanged`; the next successful edit clears it.
  - `inspector edits apply on Enter or blur, not on each keystroke, and Escape reverts`.
  - `removing the selected node clears the selection`.
  - `loading a preset shows its start tree and enables Apply change`.
- [ ] **Step 2: Run** `npx vitest run src/modules/vdom`. Expected: FAIL.
- [ ] **Step 3: Implement `useVdomLab`.** One `useReducer` for state. Event handlers compute the edit, engine run and live run, then dispatch the results, so the reducer stays pure. Run the first render from a microtask queued in an effect, guarded to run once, because `flushSync` warns inside effects.
- [ ] **Step 4: Implement the components.** Drop slots sit between siblings and grow while dragging; refused slots turn red and show the reason. The visualizer shows the three trees with fiber ids, shared `layoutId` movement in the real DOM tree, the remaining-children map and `lastPlacedIndex`. Each preset has *Load* and *Apply change* buttons.
- [ ] **Step 5: Write `copy.ts`,** 150 to 250 words covering: elements versus fibers, why React compares with the previous tree rather than the DOM, the two heuristics (type and key), the `lastPlacedIndex` trade-off, and render versus commit.
- [ ] **Step 6: Run** `npm run check`. Expected: PASS.
- [ ] **Step 7: Drive the module in the browser:** drag from the palette, reorder, nest, trash, and run all six presets. Fix what's wrong before committing.
- [ ] **Step 8: Commit** `feat: add Virtual DOM diffing module`

---

### Task 9: Re-render engine

**Files:** Create `src/engine/rerender/types.ts`, `src/engine/rerender/simulate.ts`. Test: `src/engine/rerender/simulate.test.ts`

**Interfaces:**
- Produces:

```ts
type ComponentName = 'App' | 'Header' | 'Dashboard' | 'Chart' | 'List' | 'Row'
type InstanceId = Exclude<ComponentName, 'Row'> | 'Row1' | 'Row2' | 'Row3'
type StableSlot = 'filters' | 'options' | 'contextValue' | 'onSelect'
interface RerenderSetup { memo: ComponentName[]; consumers: ComponentName[]; stable: StableSlot[] }
type Trigger = { kind: 'state'; target: InstanceId } | { kind: 'theme' }
interface RenderState {
  refs: Record<StableSlot, number>          // shown as #a1, #b1, #c1, #f1 in slot order above
  theme: 'dark' | 'light'; counts: Record<InstanceId, number>
}
type Cause = 'own state' | 'context changed' | 'props changed' | 'parent rendered'
interface PropCheck { name: string; before: string; after: string; equal: boolean }
interface RerenderSnapshot {
  status: Record<InstanceId, 'idle' | 'rendered' | 'bailout' | 'skipped'>
  cause: Partial<Record<InstanceId, Cause>>
  props: PropCheck[]; current: InstanceId | null
  contextChanged: boolean; counts: Record<InstanceId, number>
}
interface Simulated extends Trace<RerenderSnapshot, InstanceId[]> { state: RenderState }
const INITIAL_STATE: RenderState
const TREE: Record<InstanceId, InstanceId[]>
function componentOf(id: InstanceId): ComponentName
function simulate(setup: RerenderSetup, state: RenderState, trigger: Trigger): Simulated
```

- [ ] **Step 1: Write failing tests** asserting `prediction`:

| Setup | Trigger | Renders |
|---|---|---|
| none | App state | all 8 |
| `memo` Header | App state | all except Header |
| `memo` Dashboard | App state | all 8, cause "props changed" on Dashboard |
| `memo` Dashboard; stable `filters`, `onSelect` | App state | App, Header |
| stable `filters`, `onSelect`; no `memo` | App state | all 8 |
| `memo` Chart | Dashboard state | Dashboard, Chart, List, Rows |
| `memo` Chart; stable `options` | Dashboard state | Dashboard, List, Rows |
| `memo` List | Dashboard state | Dashboard, Chart |
| `memo` List | List state | List, Rows |
| `memo` Row | List state | List |
| `memo` Dashboard; stable `filters`, `onSelect`; consumer Row | App state | App, Header, Rows |
| the same plus stable `contextValue` | App state | App, Header |
| the same plus stable `contextValue` | theme | App, Header, Rows |
| none | Row2 state | Row2 |

  Also: `Dashboard, Chart and List bail out or are skipped correctly when only Rows consume` (Dashboard and List `bailout`, Chart `skipped`), `unstable slots get a new reference only when their owner renders`, and `counts accumulate across runs`.
- [ ] **Step 2: Run** `npx vitest run src/engine/rerender`. Expected: FAIL.
- [ ] **Step 3: Implement** spec 6.3, walking `TREE` depth-first with one step per visited component. `cause` is the first that applies, in the order of the `Cause` type; "props changed" is used only for `memo` components.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `feat: model re-renders, memo and context propagation`

---

### Task 10: Live re-render harness and parity tests

**Files:** Create `src/live/rerenderHarness.tsx`; extend `src/test/random.ts`. Test: `src/live/rerenderParity.test.ts`

**Interfaces:**
- Consumes: `simulate`, `RerenderSetup`, `Trigger`, `InstanceId`, `INITIAL_STATE`.
- Produces:

```ts
interface RerenderHarness {
  host: HTMLElement
  configure(setup: RerenderSetup): void            // remounts, counts back to zero
  trigger(t: Trigger): InstanceId[]                // rendered instances, in order
  counts(): Record<InstanceId, number>
  error(): Error | null
}
function createRerenderHarness(): RerenderHarness
function randomSetup(rng: () => number): RerenderSetup
function randomTrigger(rng: () => number): Trigger
```

- [ ] **Step 1: Write the failing parity test.** For 500 seeds: configure a random setup, fire 6 random triggers, and after each one expect the observed instances to equal `prediction` and `counts()` to equal `state.counts`. Add `configure resets counts and mount renders are not counted`.
- [ ] **Step 2: Run** `npx vitest run src/live/rerender`. Expected: FAIL.
- [ ] **Step 3: Implement.** `configure` builds a fresh set of components from the setup, so hooks are never conditional within one mount. Each component records its instance id during render into a plain array outside React and exposes its state setter to the harness. Triggers run inside `flushSync`.
- [ ] **Step 4: Run** again. Expected: PASS on all 500 seeds. Fix disagreements in the engine, with a named unit test for each.
- [ ] **Step 5: Commit** `feat: verify the re-render model against real React`

---

### Task 11: Re-render module

**Files:** Create `src/modules/rerender/{RerenderModule,Playground,Visualizer}.tsx`, `useRerenderLab.ts`, `codegen.ts`, `copy.ts`; modify `src/app/registry.ts`. Test: `src/modules/rerender/codegen.test.ts`, `src/modules/rerender/RerenderModule.test.tsx`

**Interfaces:**
- Consumes: Tasks 2, 7, 9 and 10.
- Produces:

```ts
type Token = 'memo' | 'useMemo' | 'useCallback' | 'useContext'
type SetupResult = { ok: true; setup: RerenderSetup } | { ok: false; reason: string }
function applyToken(setup: RerenderSetup, token: Token, target: ComponentName | StableSlot): SetupResult
function removeToken(setup: RerenderSetup, token: Token, target: ComponentName | StableSlot): RerenderSetup
function generateRerenderCode(setup: RerenderSetup): CodeLine[]   // anchors are component names
```

- [ ] **Step 1: Write failing tests:**
  - `applyToken accepts exactly the targets in spec 6.2`, iterating every token and target pair. `App` gets its own reason for `memo` and for `useContext`; `useMemo` on `onSelect` suggests `useCallback`, and the reverse.
  - `applying the same token twice changes nothing`.
  - `generated code compiles and reflects each token`, using Task 6's syntax check.
  - `Trigger parent render shows 8 of 8 rendered`, and predicted equals observed.
  - `dropping a token resets all counts to zero`.
  - `ten rapid triggers during playback leave model and live counts equal`.
- [ ] **Step 2: Run** `npx vitest run src/modules/rerender`. Expected: FAIL.
- [ ] **Step 3: Implement,** using the same handler-then-dispatch pattern as `useVdomLab`. Draw the tree as positioned nodes with SVG connections; props appear as labeled chips on the connections and are the drop targets for `useMemo` and `useCallback`. Add the red flash, gray shield, dimming, cyan context pulse, props table, cause labels and "N of 8 rendered" counter. Applied tokens have a remove button and can be dragged off.
- [ ] **Step 4: Write `copy.ts`,** 150 to 250 words covering: why a parent render re-renders children by default, what `memo` compares, why it needs stable references, how context passes through it, bailout versus skipped, and how React Compiler changes the need for manual memoization.
- [ ] **Step 5: Run** `npm run check`. Expected: PASS.
- [ ] **Step 6: Drive the module in the browser:** apply and remove every token type and fire every trigger type.
- [ ] **Step 7: Commit** `feat: add re-render, memo and context module`

---

### Task 12: Full verification

**Files:** Create `README.md` (purpose, scripts, how to add a module). Fix whatever the checks find.

- [ ] **Step 1: Run** `npm run check` and `npm run build`. Expected: both pass.
- [ ] **Step 2: Check in the browser,** both modules: mouse drag, keyboard-only drag, player controls and shortcuts, refused drops, switching modules during playback, and typed input text surviving the switch.
- [ ] **Step 3: Check layouts** at 375, 768, 1024 and 1440px: no horizontal page scroll and no overlapping panels. Check reduced motion: traces open paused, with no movement or flashing.
- [ ] **Step 4: Check the console:** no errors or warnings except the expected React key warnings from the live panel.
- [ ] **Step 5: Compare against the spec** section by section and list anything missing.
- [ ] **Step 6: Commit** `docs: add README and finish Step 1`
