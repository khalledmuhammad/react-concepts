import { useReducedMotionConfig } from 'motion/react'
import { useMemo } from 'react'
import { INSTANCES, type InstanceId } from '../../engine/rerender/types'
import { LiveMount } from '../../live/LiveMount'
import { usePlayer } from '../../player/usePlayer'
import { useShortcuts } from '../../player/useShortcuts'
import { ComparisonTable, type ComparisonRow } from '../../ui/ComparisonTable'
import { Drawer } from '../../ui/Drawer'
import { ModuleLayout } from '../../ui/ModuleLayout'
import { Notes } from '../../ui/Notes'
import { generateRerenderCode } from './codegen'
import { RERENDER_NOTES } from './copy'
import { Playground } from './Playground'
import { useRerenderLab } from './useRerenderLab'
import { Visualizer } from './Visualizer'

export function RerenderModule() {
  const lab = useRerenderLab()
  const player = usePlayer(lab.run, { autoPlay: !useReducedMotionConfig() })
  useShortcuts(player)
  const code = useMemo(() => generateRerenderCode(lab.setup), [lab.setup])
  const snapshot = player.step?.snapshot ?? null

  return (
    <ModuleLayout
      title="Re-renders & memo"
      intro="Trigger an update, then drag in tools until only the components that need it render."
      player={player}
      playground={<Playground lab={lab} snapshot={snapshot} />}
      visualizer={
        <Visualizer
          setup={lab.setup}
          snapshot={snapshot}
          stepKey={`${lab.state.counts.App}-${player.index}`}
          renderedTotal={lab.run?.prediction.length ?? null}
        />
      }
      live={
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <LiveMount host={lab.host} error={lab.error} onReset={lab.reset} />
          <ComparisonTable
            rows={INSTANCES.map((id) => ({
              predicted: describe(id, lab.run?.prediction ?? [], lab.state.counts),
              observed: describe(id, lab.observed, lab.liveCounts),
            }))}
          />
        </div>
      }
      drawer={
        <Drawer
          code={code}
          activeAnchor={player.step?.codeAnchor}
          step={player.step}
          notes={<Notes notes={RERENDER_NOTES} />}
        />
      }
    />
  )
}

const describe = (
  id: InstanceId,
  rendered: InstanceId[],
  counts: Record<InstanceId, number>,
): NonNullable<ComparisonRow['predicted']> =>
  `${id} ${rendered.includes(id) ? '+1' : '+0'} = ${counts[id]}`
