"use client";

import { useActionState } from "react";
import { addVbtSet, type VbtResult } from "@/app/vbt-actions";

export function VbtEntryForm({
  athletes,
  lifts,
  liftId,
  today,
}: {
  athletes: { id: number; name: string }[];
  lifts: { id: number; name: string }[];
  liftId: number;
  today: string;
}) {
  const [state, action, pending] = useActionState<VbtResult | undefined, FormData>(addVbtSet, undefined);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="v-athlete">Student</label>
        <select id="v-athlete" name="athleteId" className="input" required defaultValue="">
          <option value="" disabled>Pick a student</option>
          {athletes.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="v-lift">Lift</label>
          <select id="v-lift" name="exerciseId" className="input" defaultValue={liftId} key={liftId}>
            {lifts.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="v-date">Day</label>
          <input id="v-date" name="date" type="date" className="input" defaultValue={today} required />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] gap-3">
        <div>
          <label className="label" htmlFor="v-load">Weight</label>
          <input id="v-load" name="load" inputMode="decimal" className="input" placeholder="185" required />
        </div>
        <div>
          <label className="label" htmlFor="v-unit">Unit</label>
          <select id="v-unit" name="unit" className="input">
            <option value="lb">lb</option>
            <option value="kg">kg</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="v-reps">Reps</label>
          <input id="v-reps" name="reps" inputMode="numeric" className="input" placeholder="3" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="v-speed">Mean bar speed (m/s)</label>
        <input id="v-speed" name="meanVelocity" inputMode="decimal" className="input" placeholder="0.72" required />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Add set"}</button>
        {state?.error && <span className="text-sm text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
