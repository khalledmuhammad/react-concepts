import { useReducedMotionConfig } from 'motion/react'
import { useMemo } from 'react'
import type { DomOp } from '../../engine/vdom/types'
import { LiveMount } from '../../live/LiveMount'
import { usePlayer } from '../../player/usePlayer'
import { useShortcuts } from '../../player/useShortcuts'
import { ComparisonTable, type ComparisonRow } from '../../ui/ComparisonTable'
import { Drawer } from '../../ui/Drawer'
import { ModuleLayout } from '../../ui/ModuleLayout'
import { Notes } from '../../ui/Notes'
import { generateVdomCode } from './codegen'
import { VDOM_NOTES } from './copy'
import { Playground } from './Playground'
import { useVdomLab } from './useVdomLab'
import { Visualizer } from './Visualizer'

export function VdomModule() {
  const lab = useVdomLab()
  const player = usePlayer(lab.run, { autoPlay: !useReducedMotionConfig() })
  useShortcuts(player)
  const code = useMemo(() => generateVdomCode(lab.draft), [lab.draft])

  return (
    <ModuleLayout
      title="JSX & Virtual DOM"
      intro="Change the tree and watch React decide what to keep, move and replace."
      player={player}
      playground={<Playground lab={lab} />}
      visualizer={<Visualizer step={player.step} />}
      live={
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <LiveMount host={lab.host} error={lab.error} onReset={lab.resetLive} />
          <ComparisonTable rows={compare(lab.run?.prediction ?? [], lab.observed)} />
        </div>
      }
      drawer={
        <Drawer
          code={code}
          activeAnchor={player.step?.codeAnchor}
          step={player.step}
          notes={<Notes notes={VDOM_NOTES} />}
        />
      }
    />
  )
}

function compare(predicted: DomOp[], observed: DomOp[]): ComparisonRow[] {
  return Array.from({ length: Math.max(predicted.length, observed.length) }, (_, i) => ({
    predicted: predicted[i] ? describe(predicted[i]) : null,
    observed: observed[i] ? describe(observed[i]) : null,
  }))
}

function describe(op: DomOp): string {
  switch (op.kind) {
    case 'insert':
    case 'move':
      return `${op.kind} ${op.fiber} in ${op.parent}${op.before ? ` before ${op.before}` : ' at the end'}`
    case 'remove':
      return `remove ${op.fiber} from ${op.parent}`
    default:
      return `${op.kind} of ${op.fiber} = ${JSON.stringify(op.value)}`
  }
}
