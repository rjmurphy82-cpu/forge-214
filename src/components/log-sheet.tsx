"use client";

import { useActionState, useMemo, useState } from "react";
import { logResults, type FormState } from "@/app/actions";
import { SubmitButton } from "./action-form";
import { formatValue, type Unit } from "@/lib/format";

type Ex = { id: number; name: string; unit: Unit; lowerIsBetter: boolean };
type Ath = { id: number; name: string; gender: "M" | "F"; grade: string; sport: string; bodyWeight: number | null; className: string; mine: boolean };

export function LogSheet({
  exercises,
  athletes,
  bests,
  today,
  focusAthlete,
}: {
  exercises: Ex[];
  athletes: Ath[];
  bests: Record<string, number>; // `${exerciseId}:${athleteId}` -> best
  today: string;
  focusAthlete?: number;
}) {
  const [values, setValues] = useState<Record<number, string>>({});
  const [state, action] = useActionState<FormState, FormData>(async (s, fd) => {
    const r = await logResults(s, fd);
    if (r?.ok) setValues({});
    return r;
  }, undefined);
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id ?? 0);
  const [gender, setGender] = useState("");
  const [grade, setGrade] = useState("");
  const [sport, setSport] = useState("");
  const [cls, setCls] = useState(athletes.some((a) => a.mine) ? "mine" : "");
  const classes = useMemo(() => [...new Set(athletes.map((a) => a.className))].sort(), [athletes]);
  const [q, setQ] = useState("");
  const ex = exercises.find((e) => e.id === exerciseId)!;
  const sports = useMemo(() => [...new Set(athletes.map((a) => a.sport).filter(Boolean))].sort(), [athletes]);
  const shown = athletes.filter(
    (a) =>
      (focusAthlete ? a.id === focusAthlete : true) &&
      (!gender || a.gender === gender) &&
      (!grade || a.grade === grade) &&
      (!sport || a.sport === sport) &&
      (!cls || (cls === "mine" ? a.mine : a.className === cls)) &&
      (!q || a.name.toLowerCase().includes(q.toLowerCase())),
  );
  const entered = Object.values(values).filter((v) => v.trim() !== "").length;

  return (
    <form action={action} className="space-y-4">
      <div className="card grid gap-4 p-5 md:grid-cols-[2fr_1fr]">
        <div>
          <label className="label">Lift / test</label>
          <select name="exerciseId" value={exerciseId} onChange={(e) => setExerciseId(Number(e.target.value))} className="input text-base font-semibold">
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.unit === "sec" ? "seconds" : e.unit === "in" ? "inches" : e.unit})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Test date</label>
          <input type="date" name="testedOn" defaultValue={today} className="input text-base" />
        </div>
      </div>

      {!focusAthlete && (
        <div className="flex flex-wrap gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find athlete" className="input max-w-[220px]" />
          <select value={cls} onChange={(e) => setCls(e.target.value)} className="input w-auto">
            <option value="">All classes</option>
            {athletes.some((a) => a.mine) && <option value="mine">My classes</option>}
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
          {sports.length > 0 && (
            <select value={sport} onChange={(e) => setSport(e.target.value)} className="input w-auto">
              <option value="">All sports</option>
              {sports.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-black/[0.02] text-left text-xs tracking-wide text-ink/50 uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Athlete</th>
              <th className="px-4 py-3 text-right font-semibold">Current PR</th>
              <th className="w-36 px-4 py-3 font-semibold">Result</th>
              <th className="w-28 px-4 py-3 font-semibold">Body wt</th>
              <th className="w-24 px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/5">
            {shown.map((a) => {
              const best = bests[`${exerciseId}:${a.id}`];
              const raw = values[a.id] ?? "";
              const v = Number(raw);
              const isPr = raw !== "" && v > 0 && best !== undefined && (ex.lowerIsBetter ? v < best : v > best);
              return (
                <tr key={a.id} className={isPr ? "bg-accent/[0.06]" : ""}>
                  <td className="px-4 py-2">
                    <div className="font-semibold">{a.name}</div>
                    <div className="text-xs text-ink/50">
                      {a.grade} · {a.className}
                      {a.sport ? ` · ${a.sport}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-right text-ink/60 tabular">{best !== undefined ? formatValue(best, ex.unit) : "—"}</td>
                  <td className="px-4 py-2">
                    <input
                      name={`value-${a.id}`}
                      inputMode="decimal"
                      value={raw}
                      onChange={(e) => setValues((s) => ({ ...s, [a.id]: e.target.value }))}
                      className="input py-2 text-base font-semibold tabular"
                      placeholder={ex.unit === "sec" ? "0.00" : ""}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <input name={`bw-${a.id}`} inputMode="decimal" defaultValue={a.bodyWeight ?? ""} className="input py-2 tabular" />
                  </td>
                  <td className="px-4 py-2">
                    {isPr && <span className="rounded-full bg-accent px-2.5 py-1 font-display text-xs font-bold tracking-wider text-white uppercase">New PR</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-6 text-center text-sm text-ink/50">No athletes match these filters.</p>}
      </div>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-4 rounded-2xl border border-black/10 bg-white/95 p-4 shadow-lg backdrop-blur">
        <SubmitButton className="btn-primary" pendingText="Saving…">Save {entered || ""} result{entered === 1 ? "" : "s"}</SubmitButton>
        <span className="text-sm text-ink/50">Blank rows are skipped. Body weight updates the athlete&rsquo;s profile.</span>
        {state?.error && <span className="text-sm font-medium text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-sm font-semibold text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
