"use client";

import { useActionState, useEffect, useRef } from "react";
import { postAnnouncement, type ActionResult } from "@/app/training-actions";

export function AnnounceForm({ targets }: { targets: { value: string; label: string }[] }) {
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(postAnnouncement, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="a-target">Send to</label>
        <select id="a-target" name="target" className="input">
          {targets.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="a-body">Message</label>
        <textarea id="a-body" name="body" rows={4} maxLength={1000} className="input" placeholder="Max testing for squat and bench next Tuesday. Bring a water bottle!" required />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Posting…" : "Post"}</button>
        {state?.error && <span className="text-sm text-red-700">{state.error}</span>}
        {state?.ok && <span className="text-sm text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
