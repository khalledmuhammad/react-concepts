import { DragOverlay } from '@dnd-kit/core'
import { createPortal } from 'react-dom'

/** The label that follows the pointer, with the reason when a drop would be refused. */
export function DragChip({ label, problem }: { label: string | null; problem: string | null }) {
  // The panels' backdrop filter would offset a fixed element inside them.
  return createPortal(
    <DragOverlay dropAnimation={null}>
      {label !== null && (
        <div className="w-max max-w-64 cursor-grabbing">
          <span className="rounded-md border border-accent/60 bg-ink px-2 py-1 font-mono text-xs shadow-lg shadow-black/50">
            {label}
          </span>
          {problem && (
            <p className="mt-2 rounded-md bg-remove px-2 py-1 text-xs font-medium text-ink">
              {problem}
            </p>
          )}
        </div>
      )}
    </DragOverlay>,
    document.body,
  )
}
