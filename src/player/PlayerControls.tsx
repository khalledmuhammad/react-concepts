import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, type LucideIcon } from 'lucide-react'
import type { Player, Speed } from './usePlayer'

const SPEEDS: Speed[] = [0.5, 1, 2]

export function PlayerControls({ player }: { player: Player<unknown> }) {
  const { index, count, playing, speed } = player
  const empty = count === 0

  return (
    <div role="group" aria-label="Step player" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center gap-0.5">
        <IconButton icon={SkipBack} label="First step" disabled={empty} onClick={player.reset} />
        <IconButton icon={ChevronLeft} label="Previous step" disabled={empty} onClick={player.prev} />
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          disabled={empty}
          onClick={playing ? player.pause : player.play}
          className="mx-0.5 rounded-full bg-fg p-2 text-ink transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </button>
        <IconButton icon={ChevronRight} label="Next step" disabled={empty} onClick={player.next} />
      </div>

      <input
        type="range"
        aria-label="Step"
        aria-valuetext={player.step ? `Step ${index + 1}: ${player.step.title}` : 'No steps'}
        min={0}
        max={Math.max(count - 1, 0)}
        value={index}
        disabled={empty}
        onChange={(e) => player.seek(Number(e.target.value))}
        className="h-1 min-w-24 flex-1 accent-accent"
      />

      <span className="font-mono text-xs tabular-nums text-muted">
        {empty ? '0 / 0' : `${index + 1} / ${count}`}
      </span>

      <div role="group" aria-label="Speed" className="flex rounded-md border border-line p-0.5">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={speed === s}
            onClick={() => player.setSpeed(s)}
            className={`rounded px-1.5 py-0.5 font-mono text-xs ${
              speed === s ? 'bg-glass-strong text-fg' : 'text-muted hover:text-fg'
            }`}
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  )
}

function IconButton(p: { icon: LucideIcon; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={p.label}
      disabled={p.disabled}
      onClick={p.onClick}
      className="rounded-md p-2 text-muted transition-colors hover:bg-glass hover:text-fg disabled:opacity-40"
    >
      <p.icon className="size-4" />
    </button>
  )
}
