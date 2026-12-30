# React Internals Lab: Step 1 design

**Date:** 2026-12-30
**Status:** Awaiting review
**Scope:** Application shell, Virtual DOM diffing module, re-render module

## 1. Purpose

A single-page app for learning how React works internally by manipulating it directly. It is for one experienced developer's own use, so it favors depth and React's real vocabulary (fibers, flags, lanes, bailouts, render and commit phases) over onboarding.

**Step 1 succeeds when:**

- Both modules work fully by mouse and by keyboard, with no placeholder content.
- Every animation comes from a model of React's algorithm, not from a scripted sequence.
- The same scenario runs in real React beside the model, and the two results are compared on screen.
- Automated tests confirm that the model and real React agree across randomized scenarios.

The other ten modules are separate sub-projects. Each batch gets its own design and starts only after confirmation.

## 2. Stack

| Concern | Choice |
|---|---|
| Build | Vite, strict TypeScript |
| UI | React 19 (19.2 or later, for `<Activity>`), Tailwind CSS 4, Lucide React |
| Motion | Framer Motion, installed under its current package name, `motion` |
| Drag and drop | `@dnd-kit/core`, for keyboard and touch support and nested drop targets |
| Code highlighting | `prism-react-renderer` |
| Tests | Vitest, Testing Library, jsdom |

Frontend only: no backend, accounts, router or state library. React Compiler stays off, because automatic memoization would invalidate the re-render module.

Several of these packages have newer major versions than common documentation covers. Check each package's current docs before using its API.

## 3. Architecture

Each module has one **scenario**: a plain, serializable object describing what the user built. Everything else is derived from it.

```text
scenario ─┬─> engine ────> trace of steps ──> visualizer + step player
          ├─> live React ─> observed result ─> compared with the prediction
          └─> code generator ─> code drawer
```

### 3.1 Folders

| Path | Responsibility | May depend on |
|---|---|---|
| `src/engine/` | Pure models: `vdom/` and `rerender/` | Nothing |
| `src/player/` | Plays any trace; knows nothing about modules | `engine` types |
| `src/live/` | Runs scenarios in real React and records results | `engine` types |
| `src/modules/<name>/` | Playground, visualizer, code generator, explanations, reducer | All of the above, `ui` |
| `src/ui/` | Shared panels, buttons, badges, color tokens | Nothing |
| `src/app/` | Shell, sidebar, module registry | `modules`, `ui` |

### 3.2 Trace contract

An engine function takes a scenario, plus the previous state where relevant, and returns a trace:

```ts
interface Step<Snapshot> {
  id: string
  phase: 'trigger' | 'render' | 'commit'
  title: string            // "Same key and type: reuse fiber"
  detail: string           // Why React made this decision
  nodeIds: string[]        // Nodes to highlight
  codeAnchor?: string      // Line to highlight in the code drawer
  snapshot: Snapshot       // Complete visual state after this step
}

interface Trace<Snapshot, Prediction> {
  steps: Step<Snapshot>[]
  prediction: Prediction   // What real React should be observed doing
}
```

Every step holds a complete snapshot. Moving backward shows an earlier snapshot, so nothing needs undo logic.

### 3.3 State

- Each module uses one `useReducer` for its scenario.
- The URL hash holds the active module. An unknown or locked hash falls back to the Virtual DOM module.
- Unlocked modules stay mounted inside `<Activity>`, so switching away keeps their state. Hiding a module pauses its playback.
- Nothing is saved across page reloads.

### 3.4 Live React isolation

- Live scenarios render in their own `createRoot`, outside the app's tree and without `StrictMode`, so app renders and double renders never affect the results.
- Each module owns one detached host element. An effect attaches it on show and detaches it on hide; hiding does not unmount the live root. Text typed into live inputs therefore survives switching modules.
- Updates are flushed synchronously from event handlers, so results can be read immediately afterwards.

## 4. Shell

- **Sidebar:** all 12 modules in four groups. Virtual DOM diffing and re-renders are open. The others are locked: they show a title, a one-line topic and a lock icon, and can't be opened.
- **Panels:** playground in the center, visualizer on the right, and a collapsible drawer along the bottom with *Code* and *Under the Hood* tabs.
- **Small screens:** below 1024px the panels stack and the sidebar becomes a toggleable overlay.
- **Look:** dark glass panels.
- **Colors:** one meaning each, always paired with an icon or label: green for insert, amber for update, violet for move, red for delete or re-render, gray for reused or skipped, cyan for context.

### 4.1 Step player

- Controls: play or pause, step back, step forward, scrub, speed (0.5×, 1×, 2×) and reset to the first step.
- Shortcuts: `Space` plays or pauses, `←` and `→` step, `Home` and `End` jump. They are ignored while focus is in a text field or on a button, slider or draggable item, because dnd-kit uses `Space` and arrow keys for keyboard dragging.
- A new trace starts playing automatically. If a change arrives during playback, the current trace jumps to its end first.
- The current step highlights its nodes, code line and explanation together.
- With reduced motion enabled, nodes change state without movement or flashing, and traces open paused on the first step.

## 5. Module: Virtual DOM diffing

### 5.1 Scenario

```ts
type ElementType =
  | 'div' | 'section' | 'h1' | 'p' | 'ul' | 'li' | 'button' | 'input'

interface CanvasNode {
  id: string               // UI identity only; never passed to React
  type: ElementType
  key: string | null
  className: string
  text: string             // Empty when the node has children
  children: CanvasNode[]
}
```

The canvas has a fixed root element. It can change type between `div` and `section` but can't be moved or removed.

### 5.2 Playground

- Drag elements from the palette onto the canvas, nest and reorder them, or drop them on a trash target. Every action also has a keyboard path.
- Selecting a node opens an inspector for its type, text, `className` and `key`.
- Each edit renders immediately. With *Batch edits* on, edits queue until **Render** is pressed.
- Refused, with a short reason:
  - children inside `input`, or text on it
  - children in a node that has text, and text on a node that has children
  - anything except `li` directly inside `ul`, and `li` anywhere else
  - block elements inside `p`, `h1` or `button`, and interactive elements inside `button`
  - a key already used by a sibling, because React doesn't guarantee the result

### 5.3 Engine rules

When a parent has exactly one new child, React takes a separate path: it scans the old children for the first with the same key, deletes those before it, and reuses it if the type also matches. Otherwise it deletes that child and everything after it, and creates a new one. A reused single child is never a move.

With two or more new children, the model follows React's list reconciliation:

1. Walk the old and new children in parallel while their keys match. The same key and type reuses the fiber; the same key with a different type creates a new fiber and deletes the old one.
2. Stop the walk at the first key mismatch.
3. If the new list is finished, delete the remaining old children. If the old list is finished, create the remaining new ones.
4. Otherwise put the remaining old children in a map by key, or by index when there is no key. Match the remaining new children against it, then delete whatever is left.
5. While placing children, track `lastPlacedIndex`. A reused fiber whose old index is lower is flagged as a move.
6. Reused fibers whose `className` or text changed are flagged as updates.
7. Commit works through each parent: deletions first, then its children's work, then the node's own placement and updates. A new subtree is inserted with a single operation at its top. When a node changes from text to children, its text is cleared before the first child is inserted.

Not modeled: fragments, portals, components, refs, `null` children and mixed text and element children.

### 5.4 Visualizer

- Three trees side by side: previous elements, next elements and real DOM. The real DOM tree changes only during commit steps.
- Fibers have visible identities such as `#f3`, so reuse and remounting are easy to tell apart.
- During the map phase, the remaining-children map is shown. During placement, the current `lastPlacedIndex` is shown.

### 5.5 Live React and comparison

The scenario renders through `createElement`. A `MutationObserver` records what changed, and the records are normalized into an ordered list:

```ts
type DomOp =
  | { kind: 'insert' | 'move'; fiber: string; parent: string; before: string | null }
  | { kind: 'remove'; fiber: string; parent: string }
  | { kind: 'className' | 'text'; fiber: string; value: string }
```

- A removal immediately followed by adding the same DOM node is one `move`.
- All mutations that only affect text count as `text`.
- DOM nodes are linked to fiber identities by walking the live and modeled trees together after each commit. No marker attributes are added to the DOM.

The predicted and observed lists appear side by side with a match or mismatch badge. Live inputs are uncontrolled, so typed text shows which DOM node was kept.

### 5.6 Preset experiments

| Preset | Demonstrates |
|---|---|
| Prepend to a list, with no keys, index keys or stable keys | Typed text ends up in the wrong row unless keys are stable |
| Change a parent from `div` to `section` | A type change remounts the whole subtree |
| Move last to first, then first to last | `lastPlacedIndex` makes the first case cost more DOM moves |

A preset loads its starting tree. A second button applies its change, leaving time to type into the live inputs first.

## 6. Module: re-renders, `memo` and context

### 6.1 Component tree

```text
App  (provides ThemeContext)
├─ Header      title: string
└─ Dashboard   filters: object, onSelect: function
   ├─ Chart    options: object
   └─ List     items: module constant, onSelect: forwarded
      └─ Row ×3   id: number, onSelect: forwarded
```

`App` creates `filters`, `onSelect` and the context value `{ theme }`. `Dashboard` creates `options`. `App` holds the `theme` state. Every component also has its own counter state, which is not passed down.

### 6.2 Playground

| Drag | Onto | Effect |
|---|---|---|
| `memo` | Any component except `App` | Wraps it in `React.memo` |
| `useMemo` | `filters`, `options` or the context value | Keeps its reference stable |
| `useCallback` | `onSelect` | Keeps its reference stable |
| `useContext` | Any component except `App` | Makes it a `ThemeContext` consumer |

- Stabilized values use empty dependency arrays, except the context value, which depends on `theme`.
- `App` is refused as a `memo` target because it receives no props from a parent, and as a consumer because it renders the provider.
- `Row` is one component with three instances, so `memo` or `useContext` dropped on any row applies to all three. State updates still target a single row.
- Applied tokens can be removed by dragging them off or with a remove button.
- **Triggers:** *Trigger parent render* updates `App`'s counter. Each component has a button that updates its own state. *Change context value* toggles `theme`.
- Changing the setup remounts the live tree and resets all render counts to zero. Mount renders aren't counted.

### 6.3 Engine rules

For each component, in tree order:

1. It renders if its own state changed.
2. It renders if it consumes a context whose value changed by `Object.is`.
3. If its parent rendered, it renders, unless it is wrapped in `memo` and every prop passes `Object.is`.
4. Otherwise it bails out. React continues into its subtree only if a descendant has pending work, including context consumers.
5. If there is no such work, the whole subtree is skipped and never visited.

A value created during render gets a new reference each time its owner renders, unless it is stabilized. When `App` renders with an unstabilized context value, every consumer renders.

### 6.4 Visualizer

- Components flash red when they render. Bailed-out components show a gray shield, and skipped subtrees dim.
- Each rendered component states its cause: own state, context changed, parent rendered, or props changed.
- A props table for the current component lists each prop's old and new reference, such as `#a1 → #a2`, and its `Object.is` result.
- Context updates appear as cyan pulses from the provider to each consumer.
- A counter shows the last run's total, such as "5 of 8 rendered".

### 6.5 Live React and comparison

Real components built from the same setup record each of their renders in an external recorder, which never triggers a render itself. For each trigger, the predicted and observed sets of rendered components are compared, along with the running count for each component.

## 7. Code and explanation drawer

- **Code:** complete, readable source generated from the scenario. It updates with every change. Each generated line can carry an anchor, which steps use for highlighting.
- **Under the Hood:** the current step's explanation, followed by a short written explanation for the module. The re-render module's text also covers how React Compiler changes the need for manual memoization.

## 8. Error handling

| Case | Behavior |
|---|---|
| Invalid drop or edit | Refused, with the scenario unchanged and a short reason beside the target |
| Live scenario throws | An error boundary in the live root shows the error and a reset button; the rest of the module keeps working |
| Model and React disagree | A visible mismatch badge with both results; never hidden |
| Module UI throws | An error boundary around the module keeps the shell usable |

## 9. Testing

- **Engine:** unit tests for every rule in 5.3 and 6.3, written before the code.
- **Model against React:** seeded random tree pairs and random `memo`, `useMemo`, `useCallback` and `useContext` setups run through the engine and real React. Results must match exactly, including DOM operation order. A failure prints its seed.
- **Reducers and code generators:** unit tests, including every refused case.
- **Player:** component tests for controls, shortcuts and interruption by a new trace.
- **Browser check:** both modules exercised by hand in a real browser, covering mouse and keyboard dragging, all presets, narrow layout, reduced motion and a clean console.

React's missing-key and similar warnings from the live panel are expected and don't count as console errors.

## 10. Out of scope for Step 1

Saved progress, quizzes, resizable panels, a light theme, sharing and deployment. The remaining ten modules are listed in the sidebar only.
