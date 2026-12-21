"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveWorkout, scheduleWorkout } from "@/app/training-actions";
import { formatSets, loadFor, parseScheme } from "@/lib/training";

type Ex = { id: number; name: string };
type Row = { key: number; name: string; exerciseId: number | null; scheme: string; notes: string };

const SAMPLE_MAX = 200;
let nextKey = 1;

export function WorkoutEditor({
  lifts,
  initial,
}: {
  lifts: Ex[];
  initial?: { id: number; title: string; notes: string; items: { name: string; exerciseId: number | null; scheme: string; notes: string }[] };
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [rows, setRows] = useState<Row[]>(
    initial?.items.length ? initial.items.map((i) => ({ ...i, key: nextKey++ })) : [{ key: nextKey++, name: "", exerciseId: null, scheme: "", notes: "" }],
  );
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, d: number) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const copy = rs.slice();
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  function save() {
    setMsg(null);
    start(async () => {
      const r = await saveWorkout({
        id: initial?.id ?? null,
        title,
        notes,
        items: rows.map(({ name, exerciseId, scheme, notes }) => ({ name, exerciseId, scheme, notes })),
      });
      setMsg(r);
      if (r.id && !initial?.id) router.push(`/app/workouts/${r.id}`);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="card grid gap-4 p-5 md:grid-cols-[1fr_1.4fr]">
        <div>
          <label className="label" htmlFor="w-title">Workout name</label>
          <input id="w-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Lower body A" maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="w-notes">Notes for athletes</label>
          <input id="w-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Warm up: 5 min bike, hip openers" maxLength={1000} />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[2rem_1.3fr_1fr_1.6fr_1.2fr_5.5rem] gap-3 border-b border-black/5 bg-black/[0.02] px-4 py-2.5 text-xs font-semibold tracking-wide text-ink/50 uppercase md:grid">
          <span>#</span>
          <span>Exercise</span>
          <span>% of max</span>
          <span>Sets × reps @ %</span>
          <span>Coaching note</span>
          <span />
        </div>
        <ul className="divide-y divide-black/5">
          {rows.map((r, i) => {
            const parsed = parseScheme(r.scheme);
            const err = "error" in parsed ? parsed.error : null;
            const sets = "sets" in parsed ? parsed.sets : [];
            const hasPct = sets.some((s) => s.pct !== null);
            return (
              <li key={r.key} className="grid gap-3 px-4 py-3 md:grid-cols-[2rem_1.3fr_1fr_1.6fr_1.2fr_5.5rem] md:items-start">
                <span className="pt-2.5 font-display text-lg font-bold text-ink/40">{i + 1}</span>
                <input
                  className="input"
                  aria-label={`Exercise ${i + 1}`}
                  value={r.name}
                  onChange={(e) => update(r.key, { name: e.target.value })}
                  placeholder="Back Squat"
                  maxLength={80}
                  list="forge-lifts"
                />
                <select
                  className="input"
                  aria-label={`Max for exercise ${i + 1}`}
                  value={r.exerciseId ?? ""}
                  onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : null;
                    const lift = lifts.find((l) => l.id === id);
                    update(r.key, { exerciseId: id, name: r.name || lift?.name || "" });
                  }}
                >
                  <option value="">No % (bodyweight / RPE)</option>
                  {lifts.map((l) => (
                    <option key={l.id} value={l.id}>
                      % of {l.name} max
                    </option>
                  ))}
                </select>
                <div>
                  <input
                    className={`input ${err || (hasPct && !r.exerciseId) ? "border-red-300" : ""}`}
                    aria-label={`Sets for exercise ${i + 1}`}
                    value={r.scheme}
                    onChange={(e) => update(r.key, { scheme: e.target.value })}
                    placeholder="3x5 @ 75%"
                    maxLength={200}
                  />
                  <p className={`mt-1 text-xs ${err ? "text-red-700" : "text-ink/50"}`}>
                    {err
                      ? err
                      : sets.length === 0
                        ? "e.g. 3x5 @ 75%  or  5@65, 5@75, 5+@85"
                        : hasPct && !r.exerciseId
                          ? "Pick which max the % comes from."
                          : `${sets.length} set${sets.length === 1 ? "" : "s"}: ${formatSets(sets)}${
                              hasPct ? ` · e.g. ${SAMPLE_MAX} lb max → ${[...new Set(sets.map((s) => loadFor(SAMPLE_MAX, s.pct)).filter(Boolean))].join(" / ")} lb` : ""
                            }`}
                  </p>
                </div>
                <input className="input" aria-label={`Note for exercise ${i + 1}`} value={r.notes} onChange={(e) => update(r.key, { notes: e.target.value })} placeholder="Pause 1 sec at the bottom" maxLength={300} />
                <div className="flex gap-1 pt-1">
                  <IconBtn label="Move up" onClick={() => move(i, -1)} d="M12 19V5M5 12l7-7 7 7" />
                  <IconBtn label="Move down" onClick={() => move(i, 1)} d="M12 5v14M5 12l7 7 7-7" />
                  <IconBtn label="Remove" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))} d="M6 6l12 12M18 6 6 18" />
                </div>
              </li>
            );
          })}
        </ul>
        <datalist id="forge-lifts">
          {lifts.map((l) => (
            <option key={l.id} value={l.name} />
          ))}
          {["RDL", "Walking Lunge", "Split Squat", "Incline DB Press", "Pull-Ups", "DB Row", "Box Jump", "Plank", "Med Ball Slam", "Hip Thrust"].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="border-t border-black/5 p-3">
          <button type="button" className="btn-ghost" onClick={() => setRows((rs) => [...rs, { key: nextKey++, name: "", exerciseId: null, scheme: "", notes: "" }])}>
            + Add exercise
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={save} disabled={pending}>
          {pending ? "Saving…" : initial?.id ? "Save changes" : "Create workout"}
        </button>
        {msg?.error && <span className="text-sm text-red-700">{msg.error}</span>}
        {msg?.ok && <span className="text-sm text-emerald-700">{msg.ok}</span>}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, d }: { label: string; onClick: () => void; d: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-lg text-ink/50 hover:bg-black/5 hover:text-ink">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </button>
  );
}

export function ScheduleForm({ workoutId, sections, today }: { workoutId: number; sections: { id: number; label: string }[]; today: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>(sections.length === 1 ? [sections[0].id] : []);
  const [date, setDate] = useState(today);
  const [weeks, setWeeks] = useState(1);
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();
  if (!sections.length) return <p className="text-sm text-ink/60">You don&rsquo;t have any classes yet. Add one under Classes.</p>;
  return (
    <div className="space-y-4">
      <div>
        <span className="label">Classes</span>
        <div className="flex flex-wrap gap-2">
          {sections.map((s) => {
            const on = picked.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== s.id) : [...p, s.id]))}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${on ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-black/25"}`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="s-date">Day</label>
          <input id="s-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="s-weeks">Repeat</label>
          <select id="s-weeks" className="input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            <option value={1}>Just this day</option>
            {[2, 3, 4, 6, 8, 10, 12].map((n) => (
              <option key={n} value={n}>
                Same weekday for {n} weeks
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-dark"
          disabled={pending}
          onClick={() => {
            setMsg(null);
            start(async () => {
              const r = await scheduleWorkout({ workoutId, sectionIds: picked, date, weeks });
              setMsg(r);
              if (r.ok) router.refresh();
            });
          }}
        >
          {pending ? "Scheduling…" : "Add to calendar"}
        </button>
        {msg?.error && <span className="text-sm text-red-700">{msg.error}</span>}
        {msg?.ok && <span className="text-sm text-emerald-700">{msg.ok}</span>}
      </div>
    </div>
  );
}
