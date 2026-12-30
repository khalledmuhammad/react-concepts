import { ChevronDown, ChevronUp } from 'lucide-react'
import { Highlight, themes } from 'prism-react-renderer'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { CodeLine } from './code'

const TABS = ['Code', 'Under the Hood'] as const
type Tab = (typeof TABS)[number]

interface Props {
  code: CodeLine[]
  activeAnchor?: string
  step: { title: string; detail: string } | null
  notes: ReactNode
}

export function Drawer({ code, activeAnchor, step, notes }: Props) {
  const [tab, setTab] = useState<Tab>('Code')
  const [open, setOpen] = useState(true)
  const id = useId()
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const choose = (next: Tab) => {
    setTab(next)
    setOpen(true)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    // With two tabs, either direction means the other one.
    const next = (TABS.indexOf(tab) + 1) % TABS.length
    choose(TABS[next])
    tabs.current[next]?.focus()
  }

  return (
    <section aria-label="Code and explanation" className="glass flex min-h-0 min-w-0 flex-col rounded-xl">
      <div className="flex items-center justify-between px-2 py-1.5">
        <div role="tablist" aria-label="Drawer" className="flex gap-1" onKeyDown={onKeyDown}>
          {TABS.map((name, i) => (
            <button
              key={name}
              ref={(el) => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              aria-selected={tab === name}
              aria-controls={open ? `${id}-panel` : undefined}
              tabIndex={tab === name ? 0 : -1}
              onClick={() => choose(name)}
              className={`rounded-md px-2.5 py-1 text-sm ${
                tab === name ? 'bg-glass-strong text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={open ? 'Collapse drawer' : 'Expand drawer'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="rounded-md p-1.5 text-muted hover:bg-glass hover:text-fg"
        >
          {open ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
        </button>
      </div>

      {open && (
        <div
          role="tabpanel"
          id={`${id}-panel`}
          aria-labelledby={`${id}-tab-${TABS.indexOf(tab)}`}
          tabIndex={0}
          className="h-56 border-t border-line"
        >
          {tab === 'Code' ? (
            <Code lines={code} activeAnchor={activeAnchor} />
          ) : (
            <div className="thin-scroll h-full overflow-y-auto px-4 py-3">
              <div className="max-w-[70ch] space-y-3 text-sm leading-relaxed text-muted">
                {step && (
                  <p>
                    <strong className="block font-medium text-fg">{step.title}</strong>
                    {step.detail}
                  </p>
                )}
                {notes}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function Code({ lines, activeAnchor }: { lines: CodeLine[]; activeAnchor?: string }) {
  const scroller = useRef<HTMLPreElement>(null)
  const active = useRef<HTMLDivElement>(null)

  // Scrolls only the drawer. scrollIntoView would also scroll the page on small screens.
  useEffect(() => {
    const box = scroller.current
    const line = active.current
    if (!box || !line) return
    const top = line.offsetTop - box.offsetTop
    if (top < box.scrollTop || top + line.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2
    }
  }, [activeAnchor, lines])

  return (
    <Highlight code={lines.map((l) => l.text).join('\n')} language="tsx" theme={themes.nightOwl}>
      {({ tokens, getTokenProps }) => (
        <pre
          ref={scroller}
          className="thin-scroll h-full overflow-auto py-3 font-mono text-[0.8125rem] leading-6"
        >
          {tokens.map((line, i) => {
            const anchor = lines[i]?.anchor
            const isActive = anchor !== undefined && anchor === activeAnchor
            return (
              <div
                key={i}
                ref={isActive ? active : undefined}
                aria-current={isActive || undefined}
                className={`w-max min-w-full px-4 transition-colors ${isActive ? 'bg-accent/15' : ''}`}
              >
                <span aria-hidden className="mr-4 inline-block w-6 select-none text-right text-muted/60">
                  {i + 1}
                </span>
                {line.map((token, t) => (
                  <span key={t} {...getTokenProps({ token })} />
                ))}
              </div>
            )
          })}
        </pre>
      )}
    </Highlight>
  )
}
