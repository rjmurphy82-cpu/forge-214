import { readinessBand } from "@/lib/training";

export function ReadinessBadge({ score, showLabel = true }: { score: number | null | undefined; showLabel?: boolean }) {
  if (score === null || score === undefined) return <span className="text-xs text-ink/35">No check-in</span>;
  const b = readinessBand(score);
  const cls =
    b.tone === "good" ? "bg-emerald-100 text-emerald-800" : b.tone === "ok" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular ${cls}`} title={`Readiness ${score}/100`}>
      {score}
      {showLabel && <span className="font-medium opacity-80">{b.label}</span>}
    </span>
  );
}
