"use client";

import { useState } from "react";
import { ZONES } from "@/lib/vbt";

type Pt = { date: string; load: number; v: number; source: string };

/**
 * Load-velocity chart: each set as a dot, the athlete's fitted line, the lift's 1RM speed (MVT) as a
 * dashed reference, and the estimated max where the line crosses it. Speed zones sit faintly behind.
 */
export function LvChart({
  points,
  line,
  mvt,
  e1rm,
  testedMax,
}: {
  points: Pt[];
  line: { slope: number; intercept: number } | null;
  mvt: number | null;
  e1rm: number | null;
  testedMax: number | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 320;
  const m = { l: 48, r: 92, t: 14, b: 40 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const loads = points.map((p) => p.load).concat(e1rm ? [e1rm] : [], testedMax ? [testedMax] : []);
  const xMax = niceCeil(Math.max(100, ...loads) * 1.08, 50);
  const xMin = Math.max(0, Math.floor((Math.min(...points.map((p) => p.load), xMax) * 0.8) / 50) * 50);
  const vMax = Math.max(1.4, ...points.map((p) => p.v)) * 1.05;
  const vMin = 0;
  const x = (l: number) => m.l + ((l - xMin) / (xMax - xMin)) * iw;
  const y = (v: number) => m.t + (1 - (v - vMin) / (vMax - vMin)) * ih;
  const xTicks = ticks(xMin, xMax, 5);
  const yTicks = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].filter((t) => t <= vMax);
  const h = hover !== null ? points[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Load-velocity chart">
        {/* Zones */}
        {ZONES.map((z) => {
          const top = Math.min(z.max, vMax);
          if (z.min >= vMax) return null;
          return (
            <g key={z.key}>
              <rect x={m.l} y={y(top)} width={iw} height={y(z.min) - y(top)} fill={z.color} opacity={0.06} />
              <text x={W - m.r + 8} y={(y(top) + y(z.min)) / 2 + 4} className="fill-ink/45 text-[11px]">
                {z.short}
              </text>
            </g>
          );
        })}
        {/* Grid + axes */}
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-black/8" />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="fill-ink/50 text-[11px] tabular-nums">
              {t.toFixed(2)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - m.b + 18} textAnchor="middle" className="fill-ink/50 text-[11px] tabular-nums">
            {t}
          </text>
        ))}
        <text x={m.l + iw / 2} y={H - 4} textAnchor="middle" className="fill-ink/50 text-[11px]">
          Weight on the bar (lb)
        </text>
        <text x={12} y={m.t + ih / 2} textAnchor="middle" transform={`rotate(-90 12 ${m.t + ih / 2})`} className="fill-ink/50 text-[11px]">
          Mean bar speed (m/s)
        </text>
        {/* MVT */}
        {mvt !== null && (
          <g>
            <line x1={m.l} x2={W - m.r} y1={y(mvt)} y2={y(mvt)} stroke="var(--ink)" strokeDasharray="4 4" strokeWidth={1.25} opacity={0.6} />
            <text x={m.l + 6} y={y(mvt) - 6} className="fill-ink/60 text-[11px]">
              1-rep-max speed ({mvt} m/s)
            </text>
          </g>
        )}
        {/* Tested max */}
        {testedMax && (
          <g>
            <line x1={x(testedMax)} x2={x(testedMax)} y1={m.t} y2={m.t + ih} stroke="var(--ink)" strokeWidth={1} opacity={0.35} />
            <text x={x(testedMax) - 4} y={m.t + 12} textAnchor="end" className="fill-ink/55 text-[11px]">
              Tested max {testedMax}
            </text>
          </g>
        )}
        {/* Fitted line */}
        {line && (
          <line
            x1={x(xMin)}
            y1={y(clampV(line.intercept + line.slope * xMin, vMax))}
            x2={x(lineEnd(line, xMax, vMin))}
            y2={y(clampV(line.intercept + line.slope * lineEnd(line, xMax, vMin), vMax))}
            stroke="var(--accent)"
            strokeWidth={2}
            strokeLinecap="round"
          />
        )}
        {/* Points */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(p.load)} cy={y(p.v)} r={hover === i ? 6 : 4.5} fill="var(--accent)" fillOpacity={0.75} stroke="#fff" strokeWidth={2} />
            <circle cx={x(p.load)} cy={y(p.v)} r={12} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
          </g>
        ))}
        {/* Estimated max */}
        {e1rm && mvt !== null && (
          <g>
            <circle cx={x(e1rm)} cy={y(mvt)} r={6} fill="#fff" stroke="var(--accent)" strokeWidth={2.5} />
            <text x={x(e1rm)} y={y(mvt) + 20} textAnchor="middle" className="fill-ink text-[12px] font-semibold">
              Est. max {e1rm}
            </text>
          </g>
        )}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg"
          style={{ left: `${(x(h.load) / W) * 100}%`, top: `${(y(h.v) / H) * 100 - 3}%` }}
        >
          <div className="font-semibold">
            {h.load} lb · {h.v.toFixed(2)} m/s
          </div>
          <div className="text-white/70">
            {h.date} · {h.source}
          </div>
        </div>
      )}
    </div>
  );
}

function clampV(v: number, max: number) {
  return Math.max(0, Math.min(max, v));
}
function lineEnd(line: { slope: number; intercept: number }, xMax: number, vMin: number) {
  if (line.slope >= 0) return xMax;
  const atZero = (vMin - line.intercept) / line.slope;
  return Math.min(xMax, atZero);
}
function niceCeil(n: number, step: number) {
  return Math.ceil(n / step) * step;
}
function ticks(min: number, max: number, n: number) {
  const raw = (max - min) / n;
  const step = [10, 20, 25, 50, 100, 200].find((s) => s >= raw) ?? 250;
  const out: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max; t += step) out.push(t);
  return out;
}
