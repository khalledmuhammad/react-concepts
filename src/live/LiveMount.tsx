import { RotateCcw } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'

interface Props {
  host: HTMLElement
  error: Error | null
  onReset: () => void
}

/**
 * Shows a live root's host element. Hiding only detaches the element: the root
 * stays mounted, so its state and any typed text survive.
 */
export function LiveMount({ host, error, onReset }: Props) {
  const slot = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    slot.current!.append(host)
    return () => host.remove()
  }, [host])

  return (
    <>
      {error && (
        <div role="alert" className="mb-3 rounded-lg border border-remove/40 bg-remove/10 p-3 text-sm">
          <p className="font-medium text-remove">The live tree threw an error</p>
          <p className="mt-1 font-mono text-xs text-muted">{error.message}</p>
          <button
            type="button"
            onClick={onReset}
            className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-glass-strong px-2 py-1 text-xs"
          >
            <RotateCcw aria-hidden className="size-3.5" />
            Reset live React
          </button>
        </div>
      )}
      <div ref={slot} className="live-host" />
    </>
  )
}
