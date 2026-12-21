"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveSetLogs } from "@/app/training-actions";

export type LoggerSet = { reps: string; pct: number | null; mps?: number | null; target: number | null };
export type LoggerItem = {
  id: number;
  name: string;
  notes: string;
  maxName: string | null;
  max: number | null;
  technique: string | null;
  /** Show a bar-speed column (lifts a sensor can track, or sets with a speed target). */
  speed: boolean;
  sets: LoggerSet[];
};
export type LoggerWorkout = { assignmentId: number; title: string; notes: string; items: LoggerItem[] };
type Entry = { weight: string; reps: string; velocity: string };

export function WorkoutLogger({ w, logged }: { w: LoggerWorkout; logged: Record<string, { weight: number | null; reps: number | null; velocity: number | null }> }) {
  const router = useRouter();
  const key = (itemId: number, i: number) => `${itemId}:${i}`;
  const [vals, setVals] = useState<Record<string, Entry>>(() => {
    const o: Record<string, Entry> = {};
    for (const [k, v] of Object.entries(logged)) o[k] = { weight: v.weight?.toString() ?? "", reps: v.reps?.toString() ?? "", velocity: v.velocity?.toString() ?? "" };
    return o;
  });
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: string, patch: Partial<Entry>) => setVals((v) => ({ ...v, [k]: { ...(v[k] ?? { weight: "", reps: "", velocity: "" }), ...patch } }));

  function save() {
    setMsg(null);
    const sets = w.items.flatMap((it) =>
      (it.sets.length ? it.sets : [{ reps: "", pct: null, target: null }]).map((_, i) => {
        const v = vals[key(it.id, i)];
        const weight = v?.weight.trim() ? Number(v.weight) : null;
        const reps = v?.reps.trim() ? Math.round(Number(v.reps)) : null;
        const velocity = v?.velocity?.trim() ? Number(v.velocity) : null;
        return {
          itemId: it.id,
          setIndex: i,
          weight: Number.isFinite(weight) ? weight : null,
          reps: Number.isFinite(reps) ? reps : null,
          velocity: velocity !== null && Number.isFinite(velocity) ? velocity : null,
        };
      }),
    );
    start(async () => {
      const r = await saveSetLogs({ assignmentId: w.assignmentId, sets });
      setMsg(r);
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-black/5 p-5">
        <h2 className="font-display text-3xl font-bold uppercase">{w.title}</h2>
        {w.notes && <p className="mt-1 text-sm text-ink/60">{w.notes}</p>}
      </div>
      <ol className="divide-y divide-black/5">
        {w.items.map((it, n) => {
          const sets = it.sets.length ? it.sets : [{ reps: "", pct: null, target: null }];
          return (
            <li key={it.id} className="p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-lg font-bold text-ink/35">{n + 1}</span>
                  <span className="font-display text-xl font-bold uppercase">{it.name}</span>
                  {it.technique && (
                    <Link href={`/technique/${it.technique}`} className="text-xs font-semibold text-accent">How to ↗</Link>
                  )}
                </div>
                {it.maxName && (
                  <span className="text-xs text-ink/50">{it.max ? `Your ${it.maxName} max: ${it.max} lb` : `No ${it.maxName} max on file yet`}</span>
                )}
              </div>
              {it.notes && <p className="mt-1 text-sm text-ink/60">{it.notes}</p>}
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[360px] text-sm">
                  <thead className="text-left text-[11px] font-semibold tracking-wide text-ink/45 uppercase">
                    <tr>
                      <th className="py-1 pr-2">Set</th>
                      <th className="py-1 pr-2">Target</th>
                      <th className="py-1 pr-2">Weight (lb)</th>
                      <th className="py-1 pr-2">Reps done</th>
                      {it.speed && <th className="py-1" title="Mean bar speed from a sensor or app, in meters per second">Speed (m/s)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sets.map((s, i) => {
                      const k = key(it.id, i);
                      const v = vals[k];
                      return (
                        <tr key={i}>
                          <td className="py-1 pr-2 font-semibold text-ink/50">{i + 1}</td>
                          <td className="py-1 pr-2 whitespace-nowrap">
                            <span className="font-semibold">{s.reps ? (/^[\d+\-–]+$/.test(s.reps) ? `${s.reps} reps` : s.reps) : "—"}</span>
                            {s.pct !== null && (
                              <span className="text-ink/60"> @ {s.target ? <b className="text-ink">{s.target} lb</b> : `${s.pct}%`}{s.target ? ` (${s.pct}%)` : ""}</span>
                            )}
                            {s.pct === null && s.mps && s.target && (
                              <span className="text-ink/60"> @ <b className="text-ink">~{s.target} lb</b></span>
                            )}
                            {s.mps && <span className="ml-1 rounded bg-accent/10 px-1.5 py-0.5 text-[11px] font-semibold text-accent">{s.mps} m/s</span>}
                          </td>
                          <td className="py-1 pr-2">
                            <input
                              inputMode="decimal"
                              className="input w-24 py-1.5"
                              aria-label={`${it.name} set ${i + 1} weight`}
                              placeholder={s.target ? String(s.target) : ""}
                              value={v?.weight ?? ""}
                              onChange={(e) => set(k, { weight: e.target.value.replace(/[^\d.]/g, "") })}
                            />
                          </td>
                          <td className="py-1 pr-2">
                            <input
                              inputMode="numeric"
                              className="input w-20 py-1.5"
                              aria-label={`${it.name} set ${i + 1} reps`}
                              placeholder={/^\d+$/.test(s.reps) ? s.reps : ""}
                              value={v?.reps ?? ""}
                              onChange={(e) => set(k, { reps: e.target.value.replace(/\D/g, "") })}
                            />
                          </td>
                          {it.speed && (
                            <td className="py-1">
                              <input
                                inputMode="decimal"
                                className="input w-20 py-1.5"
                                aria-label={`${it.name} set ${i + 1} bar speed`}
                                placeholder={s.mps ? String(s.mps) : "0.00"}
                                value={v?.velocity ?? ""}
                                onChange={(e) => set(k, { velocity: e.target.value.replace(/[^\d.]/g, "") })}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="mt-2 text-xs font-semibold text-accent"
                onClick={() =>
                  sets.forEach((s, i) => {
                    const k = key(it.id, i);
                    if (!vals[k]?.weight && !vals[k]?.reps) set(k, { weight: s.target ? String(s.target) : "", reps: /^\d+$/.test(s.reps) ? s.reps : "" });
                  })
                }
              >
                Fill in as prescribed
              </button>
            </li>
          );
        })}
      </ol>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-black/5 bg-white/95 p-4 backdrop-blur">
        <button type="button" className="btn-primary" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save workout"}
        </button>
        {msg?.error && <span className="text-sm text-red-700">{msg.error}</span>}
        {msg?.ok && <span className="text-sm text-emerald-700">{msg.ok}</span>}
      </div>
    </div>
  );
}
