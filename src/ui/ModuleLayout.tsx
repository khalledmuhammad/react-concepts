import type { ReactNode } from 'react'
import { PlayerControls } from '../player/PlayerControls'
import type { Player } from '../player/usePlayer'

interface Props {
  title: string
  intro: string
  playground: ReactNode
  visualizer: ReactNode
  live: ReactNode
  drawer: ReactNode
  player: Player<unknown>
}

const PHASE = {
  trigger: { label: 'Trigger', style: 'bg-accent/15 text-accent' },
  render: { label: 'Render phase', style: 'bg-update/15 text-update' },
  commit: { label: 'Commit phase', style: 'bg-insert/15 text-insert' },
}

/** Playground beside visualizer, then the player, then the drawer beside live React. */
export function ModuleLayout(p: Props) {
  const { step } = p.player
  return (
    <div className="flex flex-col gap-3 p-3 lg:h-full lg:p-4">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-1">
        <h1 className="text-lg font-semibold tracking-tight">{p.title}</h1>
        <p className="text-sm text-muted">{p.intro}</p>
      </header>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section
          aria-label="Playground"
          className="glass thin-scroll min-h-0 min-w-0 rounded-xl p-4 lg:overflow-y-auto"
        >
          {p.playground}
        </section>
        <section
          aria-label="Execution visualizer"
          className="glass thin-scroll min-h-0 min-w-0 rounded-xl p-4 lg:overflow-y-auto"
        >
          {p.visualizer}
        </section>
      </div>

      <section
        aria-label="Playback"
        className="glass grid gap-x-6 gap-y-2 rounded-xl bg-ink/90 px-4 py-2.5 max-lg:sticky max-lg:bottom-3 max-lg:z-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center"
      >
        <PlayerControls player={p.player} />
        {step && (
          <div className="min-w-0 lg:h-[4.25rem] lg:overflow-y-auto thin-scroll">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              <span className={`rounded px-1.5 py-0.5 text-xs ${PHASE[step.phase].style}`}>
                {PHASE[step.phase].label}
              </span>
              {step.title}
            </p>
            <p className="mt-1 text-sm leading-snug text-muted">{step.detail}</p>
          </div>
        )}
      </section>

      <div className="grid shrink-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
        {p.drawer}
        <section
          aria-label="Live React"
          className="glass thin-scroll min-w-0 rounded-xl p-4 lg:h-[16.75rem] lg:overflow-y-auto"
        >
          <h2 className="mb-3 text-sm font-medium">Live React</h2>
          {p.live}
        </section>
      </div>
    </div>
  )
}
