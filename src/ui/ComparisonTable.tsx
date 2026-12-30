import { CircleCheck, TriangleAlert } from 'lucide-react'

export interface ComparisonRow {
  predicted: string | null
  observed: string | null
}

/** Sets the model's prediction beside what real React did. A mismatch is never hidden. */
export function ComparisonTable({ rows }: { rows: ComparisonRow[] }) {
  const wrong = rows.filter((r) => r.predicted !== r.observed).length
  const Icon = wrong === 0 ? CircleCheck : TriangleAlert

  return (
    <div>
      <p
        role="status"
        className={`flex items-center gap-1.5 text-sm ${wrong === 0 ? 'text-insert' : 'text-remove'}`}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        {wrong > 0
          ? `Mismatch: the model and React disagree in ${wrong} of ${rows.length}`
          : rows.length === 0
            ? 'Match: no DOM changes predicted, none observed'
            : 'Match: React did what the model predicted'}
      </p>

      {rows.length > 0 && (
        <table className="mt-2 w-full table-fixed text-left font-mono text-xs">
          <thead className="font-sans text-muted">
            <tr>
              <th className="pb-1 pr-3 font-medium">Model predicted</th>
              <th className="pb-1 font-medium">React did</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                className={`border-t border-line align-top ${
                  row.predicted === row.observed ? '' : 'text-remove'
                }`}
              >
                <td className="break-words py-1 pr-3">{row.predicted ?? <Nothing />}</td>
                <td className="break-words py-1">{row.observed ?? <Nothing />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

const Nothing = () => <span className="italic">nothing</span>
