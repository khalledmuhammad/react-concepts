import { motion, useReducedMotionConfig } from 'motion/react'
import {
  componentOf,
  INSTANCES,
  TREE,
  type InstanceId,
  type RerenderSetup,
  type RerenderSnapshot,
} from '../../engine/rerender/types'

interface Props {
  setup: RerenderSetup
  snapshot: RerenderSnapshot | null
  /** Identifies the step, so the flash replays for each new one. */
  stepKey: string
  renderedTotal: number | null
}

const WIDTH = 660
const HEIGHT = 330
const BOX = { w: 108, h: 52 }

/** Centers of the boxes. */
const AT: Record<InstanceId, { x: number; y: number }> = {
  App: { x: 230, y: 38 },
  Header: { x: 70, y: 122 },
  Dashboard: { x: 350, y: 122 },
  Chart: { x: 200, y: 206 },
  List: { x: 460, y: 206 },
  Row1: { x: 330, y: 290 },
  Row2: { x: 460, y: 290 },
  Row3: { x: 590, y: 290 },
}

const EDGES = INSTANCES.flatMap((from) => TREE[from].map((to) => [from, to] as const))

function curve(from: InstanceId, to: InstanceId) {
  const a = { x: AT[from].x, y: AT[from].y + BOX.h / 2 }
  const b = { x: AT[to].x, y: AT[to].y - BOX.h / 2 }
  const mid = (a.y + b.y) / 2
  return `M ${a.x} ${a.y} C ${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${b.y}`
}

/** Straight from the provider to the consumer's corner, past everything in between. */
function pulse(to: InstanceId) {
  const b = { x: AT[to].x + BOX.w / 2 - 14, y: AT[to].y - BOX.h / 2 }
  const start = { x: AT.App.x + BOX.w / 2, y: AT.App.y }
  return `M ${start.x} ${start.y} Q ${Math.max(b.x, start.x) + 40} ${start.y + 10}, ${b.x} ${b.y}`
}

export function Visualizer({ setup, snapshot, stepKey, renderedTotal }: Props) {
  const still = useReducedMotionConfig() ?? false
  const consumers = INSTANCES.filter((id) => setup.consumers.includes(componentOf(id)))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-sm font-medium">Render pass</h2>
        <p className="font-mono text-xs">
          {renderedTotal === null ? (
            <span className="text-muted">Trigger an update to start</span>
          ) : (
            <span className={renderedTotal > 0 ? 'text-remove' : ''}>
              {`${renderedTotal} of ${INSTANCES.length} rendered`}
            </span>
          )}
        </p>
      </div>

      <div className="thin-scroll overflow-x-auto">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="mx-auto block w-full min-w-[32rem] max-w-[46rem]"
          role="img"
          aria-label={describe(snapshot)}
        >
          {EDGES.map(([from, to]) => (
            <path
              key={to}
              d={curve(from, to)}
              fill="none"
              strokeWidth={1.5}
              className={
                snapshot?.status[from] === 'rendered' && snapshot.status[to] === 'rendered'
                  ? 'stroke-remove/70'
                  : 'stroke-white/20'
              }
            />
          ))}
          {snapshot?.contextChanged &&
            consumers.map((id) => (
              <motion.path
                key={id}
                d={pulse(id)}
                fill="none"
                strokeWidth={2}
                strokeLinecap="round"
                className="stroke-context"
                initial={still ? false : { pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            ))}
          {INSTANCES.map((id) => (
            <Node
              key={id}
              id={id}
              setup={setup}
              snapshot={snapshot}
              flashKey={snapshot?.current === id ? stepKey : 'rest'}
              still={still}
            />
          ))}
        </svg>
      </div>

      <PropsTable
        snapshot={snapshot}
        memo={!!snapshot?.current && setup.memo.includes(componentOf(snapshot.current))}
      />
    </div>
  )
}

function Node(p: {
  id: InstanceId
  setup: RerenderSetup
  snapshot: RerenderSnapshot | null
  flashKey: string
  still: boolean
}) {
  const { id, snapshot } = p
  const status = snapshot?.status[id] ?? 'idle'
  const name = componentOf(id)
  const x = AT[id].x - BOX.w / 2
  const y = AT[id].y - BOX.h / 2
  const rendered = status === 'rendered'
  const flashing = rendered && snapshot?.current === id && !p.still
  // A bailout under a parent that rendered means memo found equal props.
  const parent = INSTANCES.find((other) => TREE[other].includes(id))
  const stoppedByMemo = status === 'bailout' && !!parent && snapshot?.status[parent] === 'rendered'
  const caption =
    status === 'rendered'
      ? snapshot!.cause[id]!
      : status === 'bailout'
        ? stoppedByMemo
          ? 'stopped by memo'
          : 'bailed out'
        : status === 'skipped'
          ? 'not visited'
          : ''

  return (
    <g
      className="transition-opacity duration-300"
      opacity={status === 'skipped' ? 0.35 : 1}
      transform={`translate(${x} ${y})`}
    >
      <rect width={BOX.w} height={BOX.h} rx={9} className="fill-ink" />
      <motion.rect
        key={p.flashKey}
        width={BOX.w}
        height={BOX.h}
        rx={9}
        strokeWidth={snapshot?.current === id ? 2.5 : 1.25}
        className={
          rendered
            ? 'fill-remove stroke-remove'
            : status === 'bailout'
              ? 'fill-white stroke-reuse'
              : 'fill-white stroke-white/25'
        }
        initial={flashing ? { fillOpacity: 0.6 } : false}
        animate={{ fillOpacity: rendered ? 0.2 : 0.04 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
      />
      <text x={10} y={21} className="fill-fg font-mono text-[13px] font-medium">
        {id}
      </text>
      <text x={BOX.w - 9} y={21} textAnchor="end" className="fill-muted font-mono text-[12px]">
        {snapshot?.counts[id] ?? 0}
      </text>
      <text
        x={10}
        y={40}
        className={`text-[11px] ${rendered ? 'fill-remove' : 'fill-muted'}`}
      >
        {caption}
      </text>
      {p.setup.memo.includes(name) && <Shield active={stoppedByMemo} />}
      {p.setup.consumers.includes(name) && (
        <circle cx={BOX.w - 14} cy={0} r={5} className="fill-context stroke-ink" strokeWidth={2} />
      )}
    </g>
  )
}

/** Sits on the box's left edge. It fills in when it blocked the render. */
function Shield({ active }: { active: boolean }) {
  return (
    <g transform="translate(-9 -9)">
      <path
        d="M9 0 L18 3 V9 C18 14 14 18 9 20 C4 18 0 14 0 9 V3 Z"
        strokeWidth={1.5}
        className={active ? 'fill-reuse stroke-fg' : 'fill-ink stroke-reuse'}
      />
    </g>
  )
}

function PropsTable({ snapshot, memo }: { snapshot: RerenderSnapshot | null; memo: boolean }) {
  const current = snapshot?.current
  const props = snapshot?.props ?? []
  return (
    <div className="min-h-[6.5rem] rounded-lg bg-glass px-3 py-2 text-xs">
      {current && props.length > 0 ? (
        <table className="w-full table-fixed text-left">
          <caption className="pb-1 text-left text-muted">
            Props of <span className="font-mono text-fg">{current}</span>
            {memo ? ', compared with Object.is' : '. React did not compare these: no memo'}
          </caption>
          <thead className="sr-only">
            <tr>
              <th>Prop</th>
              <th>Old and new value</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {props.map((prop) => (
              <tr key={prop.name} className="border-t border-line">
                <td className="py-1">{prop.name}</td>
                <td className="py-1">{`${prop.before} → ${prop.after}`}</td>
                <td
                  className={`py-1 text-right ${prop.equal || !memo ? 'text-reuse' : 'text-remove'}`}
                >
                  {memo ? (prop.equal ? 'same' : 'different') : prop.equal ? 'unchanged' : 'new value'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-muted">
          {current
            ? `${current} received no new props in this pass.`
            : 'Step through a render to see how each prop compares.'}
        </p>
      )}
    </div>
  )
}

function describe(snapshot: RerenderSnapshot | null): string {
  if (!snapshot) return 'Component tree. Nothing has updated yet.'
  const groups = (['rendered', 'bailout', 'skipped'] as const).map((status) => {
    const ids = INSTANCES.filter((id) => snapshot.status[id] === status)
    const label = { rendered: 'Rendered', bailout: 'Bailed out', skipped: 'Not visited' }[status]
    return ids.length > 0 ? `${label}: ${ids.join(', ')}.` : ''
  })
  return `Component tree. ${groups.filter(Boolean).join(' ')}`
}
