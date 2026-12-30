import { useCallback, useEffect, useState } from 'react'
import type { ModuleDef } from './registry'

/** The hash names the active module. Unknown and locked ids fall back to the first open one. */
export function useHashModule(modules: ModuleDef[]): [activeId: string, open: (id: string) => void] {
  const [hash, setHash] = useState(() => window.location.hash)

  useEffect(() => {
    const sync = () => setHash(window.location.hash)
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const open = useCallback((id: string) => {
    window.location.hash = `/${id}`
    setHash(`#/${id}`)
  }, [])

  const available = modules.filter((m) => m.Component)
  const active = available.find((m) => `#/${m.id}` === hash) ?? available[0]
  return [active.id, open]
}
