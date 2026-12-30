# React Internals Lab

A single-page app for learning how React works by changing things and watching what it does. A model of React's algorithm drives each animation, and real React runs the same scenario beside it. If the two ever disagree, the page says so.

Two modules are open:

- **JSX & Virtual DOM:** build an element tree and step through how React matches it with the previous one.
- **Re-renders & memo:** trigger updates, then add `memo`, `useMemo`, `useCallback` and `useContext` to control what renders.

The other ten are listed in the sidebar but locked.

## Run it

```powershell
npm install
npm run dev
```

| Command | Does |
|---|---|
| `npm run dev` | Starts the app at http://localhost:5173 |
| `npm run check` | Type-checks, lints and runs all tests |
| `npm run build` | Builds to `dist/` |

If Windows has animation effects turned off, the app opens paused and without movement. The **Animations** switch at the bottom of the sidebar overrides that until you reload.

## Controls

- Drag with the mouse, or focus an item and press `Space`, move with the arrow keys, and press `Space` again to drop. `Escape` cancels.
- Playback: `Space` plays or pauses, `←` and `→` step, `Home` and `End` jump. These work when no button or field has focus.

## How it fits together

```text
scenario ─┬─> src/engine   pure model of React ──> steps ──> visualizer and player
          ├─> src/live     real React ──────────> what happened, compared with the model
          └─> codegen      the code shown in the drawer
```

`src/engine` imports nothing from React or the DOM. The tests in `src/live` run 500 random scenarios per module through both the model and React, and each failure names its seed.

## Add a module

1. Model it in `src/engine/<name>/` as a function that returns a `Trace` (see `src/engine/trace.ts`).
2. Run the same scenario in real React in `src/live/`, and test that the two agree.
3. Build the UI in `src/modules/<name>/` with `ModuleLayout`, `usePlayer` and `Drawer`.
4. Set `Component` on its entry in `src/app/registry.ts`. That unlocks it.

React Compiler must stay off. It memoizes automatically, which would hide what the re-render module shows.
