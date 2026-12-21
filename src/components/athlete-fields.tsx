import type { Athlete } from "@/db/schema";

export type SectionOption = { id: number; label: string };

export function AthleteFields({ a, gradYears, sections, defaultSection }: { a?: Athlete; gradYears: number[]; sections: SectionOption[]; defaultSection?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className="label">First name</label>
        <input name="first" required defaultValue={a?.first} className="input" />
      </div>
      {a ? (
        <div>
          <label className="label">Last name letters shown</label>
          <input name="lastPart" required defaultValue={a.lastPart} maxLength={12} className="input" />
        </div>
      ) : (
        <div>
          <label className="label">Last name</label>
          <input name="last" required className="input" />
          <p className="mt-1 text-[11px] text-ink/50">Only the first letter is saved (more if two names would match).</p>
        </div>
      )}
      <div className="sm:col-span-2">
        <label className="label">Class</label>
        <select name="sectionId" required defaultValue={a?.sectionId ?? defaultSection ?? ""} className="input">
          <option value="" disabled>Select…</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Gender</label>
        <select name="gender" required defaultValue={a?.gender ?? ""} className="input">
          <option value="" disabled>Select…</option>
          <option value="M">Boys</option>
          <option value="F">Girls</option>
        </select>
      </div>
      <div>
        <label className="label">Class of</label>
        <select name="gradYear" required defaultValue={a?.gradYear ?? ""} className="input">
          <option value="" disabled>Select…</option>
          {gradYears.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Body weight (lb)</label>
        <input name="bodyWeight" type="number" step="0.1" defaultValue={a?.bodyWeight ?? ""} className="input" />
      </div>
      <div>
        <label className="label">Sport / group</label>
        <input name="sport" defaultValue={a?.sport} placeholder="Football, Volleyball…" className="input" />
      </div>
    </div>
  );
}

export function gradYearOptions(extra?: number) {
  const now = new Date();
  const spring = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const years = [spring, spring + 1, spring + 2, spring + 3, spring + 4];
  if (extra && !years.includes(extra)) years.unshift(extra);
  return years;
}
