import { formatDate, formatValue, type Unit } from "@/lib/format";

type Point = { value: number; testedOn: string; isPr: boolean };

/** Single-series progress line for one lift. Points carry native hover titles. */
export function ProgressChart({ points, unit, lowerIsBetter }: { points: Point[]; unit: Unit; lowerIsBetter: boolean }) {
  const W = 320;
  const H = 120;
  const pad = { l: 8, r: 8, t: 14, b: 18 };
  const sorted = [...points].sort((a, b) => a.testedOn.localeCompare(b.testedOn));
  if (sorted.length < 2) {
    return <div className="flex h-[120px] items-center justify-center text-xs text-ink/40">Two or more tests draw a trend line</div>;
  }
  const vals = sorted.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (sorted.length - 1);
  // Up always means "better", so times are drawn inverted.
  const y = (v: number) => {
    const f = (v - min) / span;
    return pad.t + (lowerIsBetter ? f : 1 - f) * (H - pad.t - pad.b);
  };
  const d = sorted.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = sorted[sorted.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[120px] w-full overflow-visible" role="img" aria-label="Progress over time">
      {[0, 0.5, 1].map((f) => (
        <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} stroke="currentColor" strokeOpacity="0.08" />
      ))}
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {sorted.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.value)} r={p.isPr ? 4.5 : 3.5} fill={p.isPr ? "var(--accent)" : "white"} stroke="var(--accent)" strokeWidth="2" />
          <circle cx={x(i)} cy={y(p.value)} r="12" fill="transparent">
            <title>{`${formatDate(p.testedOn)}: ${formatValue(p.value, unit)}${p.isPr ? " (PR)" : ""}`}</title>
          </circle>
        </g>
      ))}
      <text x={pad.l} y={H - 2} fontSize="10" fill="currentColor" fillOpacity="0.45">
        {formatDate(sorted[0].testedOn, { month: "short", year: "2-digit" })}
      </text>
      <text x={W - pad.r} y={H - 2} fontSize="10" fill="currentColor" fillOpacity="0.45" textAnchor="end">
        {formatDate(last.testedOn, { month: "short", year: "2-digit" })}
      </text>
    </svg>
  );
}
