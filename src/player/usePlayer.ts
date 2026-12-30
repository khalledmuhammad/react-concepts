import { useEffect, useState } from 'react'
import type { Step, Trace } from '../engine/trace'

export type Speed = 0.5 | 1 | 2
export const STEP_MS = 900

export interface Player<S> {
  index: number
  step: Step<S> | null
  count: number
  playing: boolean
  speed: Speed
  play(): void
  pause(): void
  next(): void
  prev(): void
  seek(index: number): void
  reset(): void
  setSpeed(speed: Speed): void
}

export function usePlayer<S>(
  trace: Trace<S, unknown> | null,
  { autoPlay }: { autoPlay: boolean },
): Player<S> {
  const count = trace?.steps.length ?? 0
  const last = Math.max(count - 1, 0)
  const start = { trace, index: 0, playing: autoPlay && count > 1 }

  const [position, setPosition] = useState(start)
  const [speed, setSpeed] = useState<Speed>(1)

  // A new trace replaces the position during render, so no frame shows the new
  // trace at the old index.
  let current = position
  if (position.trace !== trace) {
    current = start
    setPosition(start)
  }
  const { index, playing } = current

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      setPosition((p) => {
        if (p.trace !== trace) return p
        const next = Math.min(p.index + 1, last)
        return { trace, index: next, playing: next < last }
      })
    }, STEP_MS / speed)
    return () => clearTimeout(timer)
  }, [trace, index, playing, speed, last])

  const seek = (to: number) =>
    setPosition({ trace, index: Math.min(Math.max(to, 0), last), playing: false })

  // Relative moves read the latest position, so rapid presses never get lost.
  const move = (by: number) =>
    setPosition((p) => ({
      trace,
      index: Math.min(Math.max(p.index + by, 0), last),
      playing: false,
    }))

  return {
    index,
    step: trace?.steps[index] ?? null,
    count,
    playing,
    speed,
    play: () =>
      setPosition((p) => ({
        trace,
        index: p.index >= last ? 0 : p.index,
        playing: count > 1,
      })),
    pause: () => setPosition((p) => ({ ...p, playing: false })),
    next: () => move(1),
    prev: () => move(-1),
    seek,
    reset: () => seek(0),
    setSpeed,
  }
}
