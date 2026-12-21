import { eq, and, sql } from "drizzle-orm";
import { clearDemoData, loadDemoData, updateDisplay, updateSchool } from "@/app/actions";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { ColorField } from "@/components/color-field";
import { PageHeader } from "@/components/ui";
import { db, schema } from "@/db";
import { requireSchool } from "@/lib/auth";
import { listExercises } from "@/lib/queries";

export const instant = false;
export const metadata = { title: "Settings" };

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="card grid gap-6 p-6 lg:grid-cols-[260px_1fr]">
      <div>
        <h2 className="font-display text-xl font-bold uppercase">{title}</h2>
        {desc && <p className="mt-1 text-sm text-ink/60">{desc}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

export default async function SettingsPage() {
  const { school } = await requireSchool();
  const [exercises, demo] = await Promise.all([
    listExercises(),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(schema.athletes)
      .where(and(eq(schema.athletes.schoolId, school.id), eq(schema.athletes.isDemo, true))),
  ]);
  const dc = school.displayConfig ?? {};
  const selected = new Set(dc.exerciseIds ?? []);

  return (
    <>
      <PageHeader eyebrow={school.name} title="Settings" />
      <div className="space-y-6">
        <Section title="TV display" desc="What the fitness center screens rotate through. Open the display link on each TV's browser and press F11 for full screen.">
          <div className="mb-5 rounded-xl bg-black/[0.03] p-4 text-sm">
            <div className="label">Display link</div>
            <code className="font-semibold break-all">/s/{school.slug}/display</code>
            <div className="mt-2 text-xs text-ink/60">
              Options: add <code>?only=records</code>, <code>?only=recent</code>, or <code>?only=totals</code> to pin one screen, or <code>?interval=20</code> to change timing on one TV.
            </div>
          </div>
          <ActionForm action={updateDisplay}>
            <div>
              <div className="label">Lifts on the boards</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {exercises.map((e) => (
                  <label key={e.id} className="flex items-center gap-2 rounded-lg border border-black/10 px-3 py-2 text-sm">
                    <input type="checkbox" name="exerciseIds" value={e.id} defaultChecked={selected.has(e.id)} /> {e.name}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Seconds per screen</label>
                <input name="intervalSeconds" type="number" min={5} max={120} defaultValue={dc.intervalSeconds ?? 15} className="input" />
              </div>
              <div>
                <label className="label">&ldquo;Recent PRs&rdquo; window (days)</label>
                <input name="recentDays" type="number" min={1} max={90} defaultValue={dc.recentDays ?? 14} className="input" />
              </div>
            </div>
            <div>
              <label className="label">Ticker message (optional)</label>
              <input name="message" maxLength={140} defaultValue={dc.message ?? ""} placeholder="Max testing week: Dec 15–19. Squat & bench Tuesday." className="input" />
            </div>
            <div className="flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" name="showRecords" defaultChecked={dc.showRecords ?? true} /> School records screen</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="showRecent" defaultChecked={dc.showRecent ?? true} /> Recent PRs screen</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="showTotals" defaultChecked={dc.showTotals ?? true} /> Power total screen</label>
            </div>
            <SubmitButton>Save display settings</SubmitButton>
          </ActionForm>
        </Section>

        <Section title="School branding" desc="Colors and logo used across the app and on the TV display.">
          <ActionForm action={updateSchool}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label">School name</label><input name="name" defaultValue={school.name} className="input" /></div>
              <div><label className="label">Short name</label><input name="shortName" defaultValue={school.shortName} className="input" /></div>
              <div><label className="label">Mascot</label><input name="mascot" defaultValue={school.mascot} className="input" /></div>
              <div><label className="label">City</label><input name="city" defaultValue={school.city} className="input" /></div>
              <ColorField name="primaryColor" label="Primary color" value={school.primaryColor} />
              <ColorField name="accentColor" label="Accent color" value={school.accentColor} />
              <div className="sm:col-span-2">
                <label className="label">Logo image (https:// link or /logos/… path; transparent PNG works best)</label>
                <input name="logoUrl" defaultValue={school.logoUrl ?? ""} placeholder="https://…" className="input" />
              </div>
            </div>
            <SubmitButton>Save branding</SubmitButton>
          </ActionForm>
        </Section>

        <Section title="Sample data" desc="Made-up athletes and results for trying things out. Removing them leaves your real data alone.">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-ink/70">{demo[0].c} sample students loaded{demo[0].c > 0 ? " (class “Sample Coach”, every sample student’s password is sample)" : ""}.</span>
            {demo[0].c > 0 ? (
              <form action={clearDemoData}>
                <ConfirmButton message="Remove all sample athletes and their results?">Remove sample data</ConfirmButton>
              </form>
            ) : (
              <form action={loadDemoData}>
                <SubmitButton className="btn-ghost" pendingText="Loading…">Load sample data</SubmitButton>
              </form>
            )}
          </div>
        </Section>

      </div>
    </>
  );
}
