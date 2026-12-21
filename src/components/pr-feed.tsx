import Link from "next/link";
import { formatDate, formatDelta, formatValue, gradeFor, gradeLabel } from "@/lib/format";
import type { RecentPr } from "@/lib/queries";

export function PrFeed({ prs, linkAthletes = true }: { prs: RecentPr[]; linkAthletes?: boolean }) {
  return (
    <ul className="divide-y divide-black/5">
      {prs.map((p) => {
        const name = `${p.display}`;
        return (
          <li key={p.resultId} className="flex items-center gap-4 py-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/12 font-display text-sm font-bold text-accent">PR</div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">
                {linkAthletes ? (
                  <Link href={`/app/athletes/${p.athleteId}`} className="hover:text-accent">
                    {name}
                  </Link>
                ) : (
                  name
                )}
                <span className="ml-2 text-xs font-normal text-ink/50">{gradeLabel(gradeFor(p.gradYear))}</span>
              </div>
              <div className="text-sm text-ink/60">
                {p.exerciseName} · {formatDate(p.testedOn, { month: "short", day: "numeric" })}
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-bold tabular">{formatValue(p.value, p.unit)}</div>
              <div className="text-xs font-semibold text-emerald-700 tabular">{formatDelta(p.value - p.previousBest, p.unit)}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
