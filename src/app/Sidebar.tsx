import { Lock } from 'lucide-react'
import { GROUPS, type ModuleDef } from './registry'

interface Props {
  modules: ModuleDef[]
  activeId: string
  onOpen: (id: string) => void
}

export function Sidebar({ modules, activeId, onOpen }: Props) {
  return (
    <nav aria-label="Modules" className="flex flex-col gap-5 px-3 pb-6">
      {GROUPS.map((group) => (
        <section key={group}>
          <h2 className="px-2 pb-1.5 text-xs font-medium text-muted">{group}</h2>
          <ul className="flex flex-col gap-0.5">
            {modules
              .filter((m) => m.group === group)
              .map((m) => {
                const active = m.id === activeId
                const locked = !m.Component
                const Icon = locked ? Lock : m.icon
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      disabled={locked}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onOpen(m.id)}
                      className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${
                        active ? 'bg-glass-strong' : locked ? '' : 'hover:bg-glass'
                      }`}
                    >
                      <Icon
                        aria-hidden
                        className={`mt-0.5 size-4 shrink-0 ${active ? 'text-accent' : 'text-muted'}`}
                      />
                      <span className="min-w-0">
                        <span className={`block text-sm ${locked ? 'text-muted' : 'text-fg'}`}>
                          {m.title}
                        </span>
                        <span className="block text-xs text-muted">{m.topic}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
          </ul>
        </section>
      ))}
    </nav>
  )
}
