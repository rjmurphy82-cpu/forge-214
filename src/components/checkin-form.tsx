"use client";

import { useActionState, useState } from "react";
import { submitCheckin, type ActionResult } from "@/app/training-actions";
import { CHECKIN_FIELDS } from "@/lib/training";

export function CheckinForm({ initial }: { initial?: { sleep: number; energy: number; soreness: number; stress: number; note?: string } }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(submitCheckin, undefined);
  const [vals, setVals] = useState<Record<string, number>>(
    initial ? { sleep: initial.sleep, energy: initial.energy, soreness: initial.soreness, stress: initial.stress } : {},
  );
  return (
    <form action={action} className="space-y-3">
      {CHECKIN_FIELDS.map((f) => (
        <fieldset key={f.key}>
          <legend className="mb-1 flex w-full justify-between text-xs font-semibold tracking-wide text-ink/60 uppercase">
            <span>{f.label}</span>
          </legend>
          <input type="hidden" name={f.key} value={vals[f.key] ?? ""} />
          <div className="flex items-center gap-1.5">
            <span className="w-20 text-right text-[11px] leading-tight text-ink/45">{f.low}</span>
            {[1, 2, 3, 4, 5].map((n) => {
              const on = vals[f.key] === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${f.label} ${n} of 5`}
                  onClick={() => setVals((v) => ({ ...v, [f.key]: n }))}
                  className={`h-9 flex-1 rounded-lg text-sm font-bold transition ${on ? "bg-accent text-white" : "bg-black/5 text-ink/60 hover:bg-black/10"}`}
                >
                  {n}
                </button>
              );
            })}
            <span className="w-20 text-[11px] leading-tight text-ink/45">{f.high}</span>
          </div>
        </fieldset>
      ))}
      <input name="note" maxLength={280} defaultValue={initial?.note ?? ""} className="input" placeholder="Anything your coach should know? (optional)" />
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending || CHECKIN_FIELDS.some((f) => !vals[f.key])}>
          {pending ? "Saving…" : initial ? "Update check-in" : "Check in"}
        </button>
        {state?.error && <span className="text-sm text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
