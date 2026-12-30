import { useEffect, useEffectEvent } from 'react'
import type { Player } from './usePlayer'

// dnd-kit uses Space and the arrow keys for keyboard dragging, and form controls
// need them too, so the player only listens when nothing interactive has focus.
const INTERACTIVE =
  'input, textarea, select, button, a, [contenteditable], [role="button"], [role="slider"], [role="tab"], [data-draggable]'

export function useShortcuts(player: Player<unknown>): void {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
    if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return

    const actions: Record<string, () => void> = {
      ' ': player.playing ? player.pause : player.play,
      ArrowRight: player.next,
      ArrowLeft: player.prev,
      Home: player.reset,
      End: () => player.seek(player.count - 1),
    }
    const action = actions[event.key]
    if (!action) return
    event.preventDefault()
    action()
  })

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
