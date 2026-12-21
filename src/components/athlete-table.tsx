"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export type AthleteRow = {
  id: number;
  display: string;
  gender: "M" | "F";
  grade: string;
  gradYear: number;
  sport: string;
  className: string;
  mine: boolean;
  bodyWeight: number | null;
  active: boolean;
  prs: number;
  lastTested: string | null;
};

export function AthleteTable({ rows, isCoach }: { rows: AthleteRow[]; isCoach: boolean }) {
  const [q, setQ] = useState("");
  const [gender, setGender] = useState("");
  const [grade, setGrade] = useState("");
  const [cls, setCls] = useState(isCoach && rows.some((r) => r.mine) ? "mine" : "");
  const [showInactive, setShowInactive] = useState(false);
  const classes = useMemo(() => [...new Set(rows.map((r) => r.className))].sort(), [rows]);
  const filtered = useMemo(() => {
    const t = q.toLowerCase();
    return rows.filter(
      (r) =>
        (showInactive || r.active) &&
        (!gender || r.gender === gender) &&
        (!grade || r.grade === grade) &&
        (!cls || (cls === "mine" ? r.mine : r.className === cls)) &&
        (!t || `${r.display} ${r.sport}`.toLowerCase().includes(t)),
    );
  }, [rows, q, gender, grade, cls, showInactive]);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-black/5 p-4">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or sport" className="input max-w-[200px]" />
        <select value={cls} onChange={(e) => setCls(e.target.value)} className="input w-auto">
          <option value="">All classes</option>
          {isCoach && <option value="mine">My classes</option>}
          {classes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={gender} onChange={(e) => setGender(e.target.value)} className="input w-auto">
          <option value="">Boys & girls</option>
          <option value="M">Boys</option>
          <option value="F">Girls</option>
        </select>
        <select value={grade} onChange={(e) => setGrade(e.target.value)} className="input w-auto">
          <option value="">All grades</option>
          {["Fr", "So", "Jr", "Sr"].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-ink/60">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Inactive
        </label>
        <div className="ml-auto text-sm text-ink/50">{filtered.length} students</div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-black/[0.02] text-left text-xs tracking-wide text-ink/50 uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Name</th>
              <th className="px-4 py-3 font-semibold">Grade</th>
              <th className="px-4 py-3 font-semibold">Class</th>
              <th className="px-4 py-3 font-semibold">Sport</th>
              <th className="px-4 py-3 text-right font-semibold">Weight</th>
              <th className="px-4 py-3 text-right font-semibold">PRs</th>
              <th className="px-4 py-3 text-right font-semibold">Last tested</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5">
            {filtered.map((r) => (
              <tr key={r.id} className={`hover:bg-accent/[0.04] ${r.active ? "" : "opacity-50"}`}>
                <td className="px-4 py-3">
                  <Link href={`/app/athletes/${r.id}`} className="font-semibold hover:text-accent">{r.display}</Link>
                  <span className="ml-2 text-xs text-ink/40">{r.gender === "M" ? "B" : "G"}</span>
                </td>
                <td className="px-4 py-3">{r.grade}</td>
                <td className="px-4 py-3 text-ink/70">{r.className}</td>
                <td className="px-4 py-3 text-ink/70">{r.sport}</td>
                <td className="px-4 py-3 text-right tabular">{r.bodyWeight ?? "—"}</td>
                <td className="px-4 py-3 text-right font-semibold text-accent tabular">{r.prs || ""}</td>
                <td className="px-4 py-3 text-right text-ink/60 tabular">{r.lastTested ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
