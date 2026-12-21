"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveAttendance } from "@/app/training-actions";
import { ReadinessBadge } from "./readiness-badge";

type Status = "present" | "absent" | "tardy" | "excused";
export type RosterRow = {
  id: number;
  name: string;
  readiness: number | null;
  note: string;
  loads: (string | null)[];
  logged: number;
  status: Status | null;
};

const OPTS: { v: Status; label: string; cls: string }[] = [
  { v: "present", label: "P", cls: "bg-emerald-600 text-white" },
  { v: "tardy", label: "T", cls: "bg-amber-500 text-white" },
  { v: "absent", label: "A", cls: "bg-red-600 text-white" },
  { v: "excused", label: "E", cls: "bg-slate-500 text-white" },
];

export function SessionRoster({ sectionId, date, columns, rows, totalSets }: { sectionId: number; date: string; columns: string[]; rows: RosterRow[]; totalSets: number }) {
  const router = useRouter();
  const [status, setStatus] = useState<Record<number, Status | null>>(Object.fromEntries(rows.map((r) => [r.id, r.status])));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = rows.some((r) => status[r.id] !== r.status);

  function save(next = status) {
    setMsg(null);
    start(async () => {
      const entries = Object.entries(next)
        .filter(([, v]) => v)
        .map(([k, v]) => ({ athleteId: Number(k), status: v as Status }));
      const r = await saveAttendance(sectionId, date, entries);
      setMsg(r.error ?? r.ok ?? null);
      router.refresh();
    });
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/5 px-4 py-3 print:hidden">
        <h2 className="font-display text-xl font-bold uppercase">Roster</h2>
        <div className="flex flex-wrap items-center gap-2">
          {msg && <span className="text-sm text-emerald-700">{msg}</span>}
          <button
            type="button"
            className="btn-ghost py-1.5"
            onClick={() => {
              const next = Object.fromEntries(rows.map((r) => [r.id, status[r.id] ?? "present"])) as Record<number, Status>;
              setStatus(next);
              save(next);
            }}
            disabled={pending}
          >
            Mark rest present
          </button>
          <button type="button" className="btn-primary py-1.5" onClick={() => save()} disabled={pending || !dirty}>
            {pending ? "Saving…" : "Save attendance"}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-black/[0.02] text-left text-xs font-semibold tracking-wide text-ink/50 uppercase">
            <tr>
              <th className="px-4 py-2.5">Athlete</th>
              <th className="px-3 py-2.5">Attendance</th>
              <th className="px-3 py-2.5">Readiness</th>
              {columns.map((c) => (
                <th key={c} className="px-3 py-2.5 whitespace-nowrap">{c} (lb)</th>
              ))}
              {totalSets > 0 && <th className="px-3 py-2.5">Logged</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5">
            {rows.map((r) => (
              <tr key={r.id} className="align-middle">
                <td className="px-4 py-2 font-semibold whitespace-nowrap">{r.name}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${r.name}`}>
                    {OPTS.map((o) => {
                      const on = status[r.id] === o.v;
                      return (
                        <button
                          key={o.v}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          title={o.v[0].toUpperCase() + o.v.slice(1)}
                          onClick={() => setStatus((s) => ({ ...s, [r.id]: on ? null : o.v }))}
                          className={`h-7 w-7 rounded-md text-xs font-bold transition ${on ? o.cls : "bg-black/5 text-ink/45 hover:bg-black/10"}`}
                        >
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td className="px-3 py-2" title={r.note || undefined}>
                  <ReadinessBadge score={r.readiness} />
                  {r.note && <span className="ml-1 text-xs text-ink/40">💬</span>}
                </td>
                {r.loads.map((l, i) => (
                  <td key={i} className="px-3 py-2 font-semibold whitespace-nowrap tabular">
                    {l ?? <span className="font-normal text-ink/35">no max</span>}
                  </td>
                ))}
                {totalSets > 0 && (
                  <td className="px-3 py-2 text-xs whitespace-nowrap tabular">
                    {r.logged > 0 ? <span className="font-semibold text-emerald-700">{Math.min(r.logged, totalSets)}/{totalSets} sets</span> : <span className="text-ink/35">—</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
