import Link from "next/link";
import { headers } from "next/headers";
import { CopyField } from "@/components/copy-field";
import { PageHeader } from "@/components/ui";
import { requireSchool } from "@/lib/auth";
import { calToken } from "@/lib/calendar-feed";
import { sectionLabel } from "@/lib/section-label";
import { manageableSections } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "Integrations" };

const SENSORS = [
  { name: "GymAware", note: "Linear position transducer (tether to the bar). Gold standard for accuracy." },
  { name: "Vitruve", note: "Linear encoder with a phone/tablet app." },
  { name: "Enode / Vmaxpro", note: "Small sensor that clips on the bar. Inexpensive per rack." },
  { name: "Perch", note: "Camera on the rack that tracks the bar with no clip-ons. Highest cost." },
  { name: "Metric VBT and other phone apps", note: "Phone camera apps. Cheapest way to start, less precise." },
];

const EXPORTS = [
  { kind: "results", title: "Test results", body: "Every tested max, jump and sprint, with PR flags." },
  { kind: "workout-logs", title: "Workout logs", body: "Sets, weights, reps and bar speeds athletes logged. Your classes." },
  { kind: "checkins", title: "Wellness check-ins", body: "Sleep, energy, soreness, stress and readiness. Your classes." },
  { kind: "attendance", title: "Attendance", body: "Present, tardy, absent and excused by day. Your classes." },
  { kind: "velocity", title: "Bar speed", body: "All VBT sets: imported, entered and logged." },
];

export default async function IntegrationsPage() {
  const { user, school } = await requireSchool();
  const sections = await manageableSections(user, school.id);
  const multi = new Set(sections.map((s) => s.teacherId)).size > 1;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "forge-214.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const base = `${proto}://${host}`;

  return (
    <>
      <PageHeader eyebrow={school.shortName} title="Integrations">
        Connect Forge 214 to bar-speed sensors, calendars and spreadsheets. Students only ever leave Forge 214 as first name and last initial.
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-display text-xl font-bold uppercase">Bar-speed sensors (VBT)</h2>
          <p className="mt-1 mb-3 text-sm text-ink/60">Export a CSV from the sensor&rsquo;s app after a session and import it. Speeds feed each athlete&rsquo;s load-velocity profile and estimated max.</p>
          <ul className="mb-4 divide-y divide-black/5 text-sm">
            {SENSORS.map((s) => (
              <li key={s.name} className="py-2">
                <span className="font-semibold">{s.name}</span>
                <span className="block text-ink/55">{s.note}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Link href="/app/velocity/import" className="btn-primary">Import a CSV</Link>
            <Link href="/app/velocity" className="btn-ghost">Bar speed dashboard</Link>
          </div>
          <p className="mt-3 text-xs text-ink/50">No sensor? Athletes can type the speed from any app into the Speed column of their workout log.</p>
        </section>

        <section className="card p-5">
          <h2 className="font-display text-xl font-bold uppercase">Class calendars</h2>
          <p className="mt-1 mb-3 text-sm text-ink/60">
            Subscribe in Google Calendar (Other calendars → From URL), Apple Calendar (File → New Calendar Subscription) or Outlook. Scheduled workouts show up and stay in sync. Share a class&rsquo;s link with its athletes or other coaches; it shows workouts only, no student data.
          </p>
          {sections.length === 0 ? (
            <p className="text-sm text-ink/55">Add a class under Classes first.</p>
          ) : (
            <div className="space-y-2.5">
              {sections.map((s) => (
                <div key={s.id}>
                  <div className="mb-1 text-xs font-semibold tracking-wide text-ink/55 uppercase">{sectionLabel(s, multi)}</div>
                  <CopyField value={`${base}/cal/${calToken(s.id)}.ics`} label={`Calendar link for ${sectionLabel(s, true)}`} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="font-display text-xl font-bold uppercase">Data exports</h2>
          <p className="mt-1 mb-3 text-sm text-ink/60">CSV files for Excel, Google Sheets or an athlete management system.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {EXPORTS.map((e) => (
              <a key={e.kind} href={`/app/export/${e.kind}`} className="rounded-xl border border-black/10 p-4 transition hover:border-accent hover:shadow-sm">
                <div className="font-semibold">{e.title}</div>
                <div className="mt-1 text-xs text-ink/55">{e.body}</div>
                <div className="mt-2 text-xs font-semibold text-accent">Download CSV ↓</div>
              </a>
            ))}
          </div>
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="font-display text-xl font-bold uppercase">Rosters</h2>
          <p className="mt-1 text-sm text-ink/60">
            Import a class roster from a CSV export of your gradebook under <Link href="/app/classes" className="font-semibold text-accent">Classes</Link>. Last names are cut to an initial during import and never stored.
          </p>
        </section>
      </div>
    </>
  );
}
