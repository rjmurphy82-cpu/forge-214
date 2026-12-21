"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FLOOR, solve, timeline, type Pt, type Skeleton } from "@/lib/figure";
import type { Technique } from "@/lib/technique";

const W = 320;
const H = 300;

function Scene({ t }: { t: Technique }) {
  return (
    <g>
      <line x1={8} x2={W - 8} y1={FLOOR} y2={FLOOR} stroke="currentColor" strokeOpacity={0.25} strokeWidth={2} strokeLinecap="round" />
      {t.scene === "bench" && (
        <g fill="currentColor" fillOpacity={0.18}>
          <rect x={70} y={205} width={150} height={9} rx={4} />
          <rect x={86} y={214} width={7} height={66} rx={2} />
          <rect x={196} y={214} width={7} height={66} rx={2} />
        </g>
      )}
      {t.scene === "pullbar" && t.sceneAt && (
        <g>
          <line x1={20} x2={W - 20} y1={t.sceneAt[1]} y2={t.sceneAt[1]} stroke="currentColor" strokeOpacity={0.15} strokeWidth={3} />
          <circle cx={t.sceneAt[0]} cy={t.sceneAt[1]} r={5} fill="var(--accent)" />
        </g>
      )}
      {t.scene === "line" && t.sceneAt && (
        <line x1={t.sceneAt[0]} x2={t.sceneAt[0]} y1={FLOOR - 1} y2={FLOOR + 10} stroke="var(--accent)" strokeWidth={4} strokeLinecap="round" />
      )}
      {t.midfoot && (
        <line x1={t.midfoot} x2={t.midfoot} y1={30} y2={FLOOR} stroke="currentColor" strokeOpacity={0.18} strokeWidth={1.5} strokeDasharray="4 6" />
      )}
    </g>
  );
}

/** Round so server and browser render identical numbers (avoids hydration mismatches). */
const q = (n: number) => Math.round(n * 10) / 10;

function Bone({ a, b, w = 9, o = 1 }: { a: Pt; b: Pt; w?: number; o?: number }) {
  return <line x1={q(a[0])} y1={q(a[1])} x2={q(b[0])} y2={q(b[1])} stroke="currentColor" strokeOpacity={o} strokeWidth={w} strokeLinecap="round" />;
}

function Leg({ l, o }: { l: Skeleton["leg"]; o: number }) {
  return (
    <g>
      <Bone a={l.c} b={l.b} w={11} o={o} />
      <Bone a={l.b} b={l.a} w={9} o={o} />
      <Bone a={l.heel} b={l.toe} w={7} o={o} />
    </g>
  );
}

function Arm({ l, o }: { l: Skeleton["arm"]; o: number }) {
  return (
    <g>
      <Bone a={l.a} b={l.b} w={8} o={o} />
      <Bone a={l.b} b={l.c} w={7} o={o} />
    </g>
  );
}

/** One frame of the figure. Pure: used by the animation and by static thumbnails. */
export function FigureArt({ t, s, trail, opacity = 1 }: { t: Technique; s: Skeleton; trail?: string; opacity?: number }) {
  const far = 0.32;
  return (
    <g>
      <Scene t={t} />
      {trail && <path d={trail} fill="none" stroke="var(--accent)" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />}
      <g opacity={opacity}>
        <Leg l={s.leg2} o={far} />
        <Arm l={s.arm2} o={far} />
        <Leg l={s.leg} o={1} />
        <Bone a={s.hip} b={s.shoulder} w={14} />
        <circle cx={q(s.head[0])} cy={q(s.head[1])} r={11} fill="currentColor" />
        {s.bar && t.bar === "trap" && <Bone a={s.arm.c} b={s.bar} w={4} o={0.6} />}
        {s.bar && t.bar !== "none" && (
          <g>
            <circle cx={q(s.bar[0])} cy={q(s.bar[1])} r={25} fill="var(--accent)" fillOpacity={0.22} stroke="var(--accent)" strokeWidth={4} />
            <circle cx={q(s.bar[0])} cy={q(s.bar[1])} r={4} fill="var(--accent)" />
          </g>
        )}
        <Arm l={s.arm} o={1} />
      </g>
    </g>
  );
}

export function LiftThumb({ t, className = "" }: { t: Technique; className?: string }) {
  const f = t.frames.find((x) => x.phase === 1) ?? t.frames[0];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`${t.name} figure`}>
      <FigureArt t={t} s={solve(f.pose)} />
    </svg>
  );
}

/** Looping animation with phase-synced coaching points, play/pause and slow motion. */
export function LiftPlayer({ t, dark = false }: { t: Technique; dark?: boolean }) {
  const tl = useMemo(() => timeline(t.frames), [t]);
  const trail = useMemo(() => {
    if (!t.trail) return undefined;
    const pts: string[] = [];
    for (let ms = 0; ms < tl.total; ms += 25) {
      const r = tl.at(ms);
      if (r.opacity < 1) continue;
      const b = solve(r.pose).bar;
      if (b) pts.push(`${b[0].toFixed(1)},${b[1].toFixed(1)}`);
    }
    return pts.length ? `M${pts.join("L")}` : undefined;
  }, [t, tl]);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const clock = useRef({ last: 0, t: 0 });

  useEffect(() => {
    if (!playing) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    clock.current.last = performance.now();
    const step = (ts: number) => {
      const c = clock.current;
      c.t += (ts - c.last) * speed * (reduce ? 0.5 : 1);
      c.last = ts;
      setNow(c.t);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const r = tl.at(now);
  const s = solve(r.pose);
  const jump = (phase: number) => {
    let acc = 0;
    for (const f of t.frames) {
      if (f.phase === phase) {
        clock.current.t = acc + f.move;
        setNow(clock.current.t);
        setPlaying(false);
        return;
      }
      acc += f.move + (f.hold ?? 0);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className={`relative overflow-hidden rounded-2xl ${dark ? "forge-surface text-white" : "border border-black/5 bg-white text-ink"}`}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${t.name} demonstration`}>
          <FigureArt t={t} s={s} trail={trail} opacity={r.opacity} />
        </svg>
        <div className="absolute top-3 left-3 rounded-full bg-accent px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase">
          {r.phase >= 0 ? t.phases[r.phase]?.name : "Reset"}
        </div>
        <div className="flex items-center gap-2 border-t border-current/10 px-3 py-2 text-sm">
          <button type="button" onClick={() => setPlaying((p) => !p)} className="rounded-lg px-3 py-1.5 font-semibold hover:bg-current/10">
            {playing ? "Pause" : "Play"}
          </button>
          {[0.5, 1].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setSpeed(v);
                setPlaying(true);
              }}
              className={`rounded-lg px-3 py-1.5 font-semibold ${speed === v && playing ? "bg-current/10" : "opacity-60 hover:opacity-100"}`}
            >
              {v === 1 ? "Normal" : "Slow"}
            </button>
          ))}
          <span className="ml-auto hidden text-xs opacity-50 sm:inline">Tap a step to freeze it</span>
        </div>
      </div>

      <div className="space-y-3">
        {t.phases.map((p, i) => {
          const on = r.phase === i;
          return (
            <button
              key={p.name}
              type="button"
              onClick={() => jump(i)}
              className={`block w-full rounded-2xl border p-4 text-left transition ${
                on ? "border-accent bg-accent/8 shadow-sm" : "border-black/5 bg-white hover:border-black/15"
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold ${on ? "bg-accent text-white" : "bg-black/5 text-ink/60"}`}>{i + 1}</span>
                <span className="font-display text-xl font-bold uppercase">{p.name}</span>
              </div>
              <ul className="mt-2 space-y-1.5 pl-10 text-sm text-ink/80">
                {p.points.map((pt) => (
                  <li key={pt} className="relative before:absolute before:top-[0.55em] before:-left-3.5 before:h-1.5 before:w-1.5 before:rounded-full before:bg-accent">
                    {pt}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Bare looping figure (no controls) for hero art. Holds still when reduced motion is on. */
export function LiftLoop({ t, className = "" }: { t: Technique; className?: string }) {
  const tl = useMemo(() => timeline(t.frames), [t]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const step = (ts: number) => {
      setNow(ts - start);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);
  const r = tl.at(now);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`${t.name} animation`}>
      <FigureArt t={t} s={solve(r.pose)} opacity={r.opacity} />
    </svg>
  );
}
