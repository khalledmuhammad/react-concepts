import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import type { Edit } from '../../engine/vdom/edits'
import { ELEMENT_TYPES, type CanvasNode, type ElementType } from '../../engine/vdom/types'

interface Props {
  node: CanvasNode
  isRoot: boolean
  /** Why the last edit to this node was refused. */
  refusal: string | null
  onEdit: (edit: Edit) => void
}

const FIELD =
  'w-full rounded-md border border-line bg-ink-deep/70 px-2 py-1.5 font-mono text-xs disabled:opacity-50'

export function Inspector({ node, isRoot, refusal, onEdit }: Props) {
  const set = (patch: Extract<Edit, { kind: 'set' }>['patch']) =>
    onEdit({ kind: 'set', id: node.id, patch })
  const types: readonly ElementType[] = isRoot ? ['div', 'section'] : ELEMENT_TYPES

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
      {/* The tree announces it. This copy is for when the tree is scrolled away. */}
      {refusal && (
        <p className="col-span-2 rounded-md bg-remove/15 px-2 py-1 text-xs text-remove">{refusal}</p>
      )}
      <label className="block text-xs text-muted">
        <span className="mb-1 block">Type</span>
        <select
          value={node.type}
          onChange={(e) => set({ type: e.target.value as ElementType })}
          className={FIELD}
        >
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <Field
        label="Key"
        value={node.key ?? ''}
        placeholder={isRoot ? 'not on the root' : 'none'}
        disabled={isRoot}
        onCommit={(key) => set({ key: key || null })}
      />
      <Field
        label="Text"
        value={node.text}
        placeholder={
          node.type === 'input'
            ? "inputs can't hold text"
            : node.children.length > 0
              ? 'has children instead'
              : 'none'
        }
        disabled={node.type === 'input' || node.children.length > 0}
        onCommit={(text) => set({ text })}
      />
      <Field
        label="className"
        value={node.className}
        placeholder="try card or highlight"
        onCommit={(className) => set({ className })}
      />
      {!isRoot && (
        <button
          type="button"
          onClick={() => onEdit({ kind: 'remove', id: node.id })}
          className="col-span-2 inline-flex items-center gap-1.5 justify-self-start rounded-md px-2 py-1 text-xs text-remove hover:bg-remove/10"
        >
          <Trash2 aria-hidden className="size-3.5" />
          Remove element
        </button>
      )}
    </div>
  )
}

interface FieldProps {
  label: string
  value: string
  placeholder: string
  disabled?: boolean
  onCommit: (value: string) => void
}

/**
 * Keeps typing to itself until Enter or blur, so half-typed keys never render.
 * While nothing is being typed it shows the real value, including after a refusal.
 */
function Field({ label, value, placeholder, disabled, onCommit }: FieldProps) {
  const [typed, setTyped] = useState<string | null>(null)
  const id = useId()

  const commit = () => {
    if (typed !== null && typed !== value) onCommit(typed)
    setTyped(null)
  }

  return (
    <div className="text-xs text-muted">
      <label htmlFor={id} className="mb-1 block">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={typed ?? value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') setTyped(null)
        }}
        className={FIELD}
      />
    </div>
  )
}
