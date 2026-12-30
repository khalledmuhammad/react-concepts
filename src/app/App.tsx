import { Atom, Menu, X } from 'lucide-react'
import { MotionConfig, useReducedMotion } from 'motion/react'
import { Activity, useState } from 'react'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { MODULES, type ModuleDef } from './registry'
import { Sidebar } from './Sidebar'
import { useHashModule } from './useHashModule'

export function App({ modules = MODULES }: { modules?: ModuleDef[] }) {
  const [activeId, open] = useHashModule(modules)
  const [menuOpen, setMenuOpen] = useState(false)
  // Follows the system setting until the switch is used.
  const systemReduced = useReducedMotion() ?? false
  const [choice, setChoice] = useState<boolean | null>(null)
  const animate = choice ?? !systemReduced

  return (
    <MotionConfig reducedMotion={animate ? 'never' : 'always'}>
      <div className="flex min-h-dvh flex-col bg-[radial-gradient(60rem_40rem_at_85%_-10%,rgb(130_170_255/0.13),transparent),radial-gradient(50rem_40rem_at_10%_110%,rgb(183_155_255/0.10),transparent)] lg:h-dvh lg:flex-row">
        <header className="flex items-center justify-between border-b border-line px-4 py-3 lg:hidden">
          <Brand />
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="sidebar"
            aria-label={menuOpen ? 'Close module list' : 'Open module list'}
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded-md p-2 hover:bg-glass"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </header>

        <aside
          id="sidebar"
          className={`flex w-full shrink-0 flex-col border-line max-lg:fixed max-lg:inset-x-0 max-lg:top-[3.75rem] max-lg:bottom-0 max-lg:z-40 max-lg:bg-ink max-lg:pt-4 lg:w-72 lg:border-r ${
            menuOpen ? '' : 'max-lg:hidden'
          }`}
        >
          <div className="hidden px-5 py-5 lg:block">
            <Brand />
          </div>
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
            <Sidebar
              modules={modules}
              activeId={activeId}
              onOpen={(id) => {
                open(id)
                setMenuOpen(false)
              }}
            />
          </div>
          <AnimationSwitch on={animate} systemReduced={systemReduced} onChange={setChoice} />
        </aside>

        <main className="min-h-0 min-w-0 flex-1">
          {modules.map(
            ({ id, title, Component }) =>
              Component && (
                <Activity key={id} mode={id === activeId ? 'visible' : 'hidden'}>
                  <ErrorBoundary title={`${title} stopped working`}>
                    <Component />
                  </ErrorBoundary>
                </Activity>
              ),
          )}
        </main>
      </div>
    </MotionConfig>
  )
}

function AnimationSwitch(p: {
  on: boolean
  systemReduced: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <div className="border-t border-line px-5 py-3.5">
      <button
        type="button"
        role="switch"
        aria-checked={p.on}
        aria-labelledby="animations-label"
        onClick={() => p.onChange(!p.on)}
        className="flex w-full items-center justify-between text-sm"
      >
        <span id="animations-label">Animations</span>
        <span
          aria-hidden
          className={`flex h-5 w-9 items-center rounded-full p-0.5 ${p.on ? 'justify-end bg-accent' : 'bg-glass-strong'}`}
        >
          <span className="size-4 rounded-full bg-fg" />
        </span>
      </button>
      {p.systemReduced && !p.on && (
        <p className="mt-1.5 text-xs text-muted">
          Off because your system asks for reduced motion.
        </p>
      )}
    </div>
  )
}

function Brand() {
  return (
    <p className="flex items-center gap-2 text-sm font-semibold">
      <Atom aria-hidden className="size-5 text-accent" />
      React Internals Lab
    </p>
  )
}
