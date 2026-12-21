import { formatDate, formatValue, gradeFor, gradeLabel, type Unit } from "@/lib/format";
import type { BoardRow } from "@/lib/queries";

export function LeaderboardTable({ rows, unit, showBw = true, compact = false }: { rows: BoardRow[]; unit: Unit; showBw?: boolean; compact?: boolean }) {
  const py = compact ? "py-2" : "py-3";
  return (
    <table className="w-full text-sm">
      <tbody className="divide-y divide-black/5">
        {rows.map((r, i) => (
          <tr key={r.resultId} className={i === 0 ? "bg-accent/[0.06]" : ""}>
            <td className={`w-10 pl-4 ${py} font-display text-lg font-bold ${i === 0 ? "text-accent" : "text-ink/30"}`}>{i + 1}</td>
            <td className={`${py} pr-2`}>
              <div className="font-semibold">
                {r.display}
              </div>
              {!compact && (
                <div className="text-xs text-ink/50">
                  Class of {r.gradYear} · {formatDate(r.testedOn)} · {gradeLabel(gradeFor(r.gradYear, new Date(r.testedOn)))} at the time
                </div>
              )}
            </td>
            {showBw && <td className={`${py} pr-2 text-right text-xs text-ink/50 tabular`}>{r.bodyWeight ? `${r.bodyWeight} bw` : ""}</td>}
            <td className={`${py} pr-4 text-right font-display text-xl font-bold tabular`}>{formatValue(r.value, unit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
