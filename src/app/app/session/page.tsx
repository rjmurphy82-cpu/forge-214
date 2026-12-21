import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { SessionRoster, type RosterRow } from "@/components/session-roster";
import { Empty, PageHeader } from "@/components/ui";
import { assertSectionManageable, requireSchool } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { sectionLabel } from "@/lib/section-label";
import { addDays, formatSets, isIsoDate, loadFor } from "@/lib/training";
import { manageableSections, sessionData } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "Class session" };

/** "3×135" when every set is the same, otherwise "115 / 135 / 155". */
function loadText(loads: (number | null)[]): string | null {
  const v = loads.filter((x): x is number => x !== null);
  if (!v.length) return null;
  return v.every((x) => x === v[0]) ? `${v.length}×${v[0]}` : v.join(" / ");
}

export default async function SessionPage({ searchParams }: { searchParams: Promise<{ section?: string; date?: string }> }) {
  const { user, school } = await requireSchool();
  const sp = await searchParams;
  const sections = await manageableSections(user, school.id);
  const today = todayISO();
  const date = isIsoDate(sp.date) ? sp.date : today;
  const section = sections.find((s) => String(s.id) === sp.section) ?? sections[0];
  if (!section) {
    return (
      <>
        <PageHeader eyebrow={school.shortName} title="Class session" />
        <Empty title="No classes yet">Add a class under Classes first.</Empty>
      </>
    );
  }
  await assertSectionManageable(section.id, user).catch(() => notFound());
  const multi = new Set(sections.map((s) => s.teacherId)).size > 1;
  const data = await sessionData(section.id, date);

  // One column per exercise that has % sets.
  const pctItems = data.workouts.flatMap((w) => w.items.filter((i) => i.exerciseId && i.sets.some((s) => s.pct !== null)));
  const totalSets = data.workouts.reduce((n, w) => n + w.items.reduce((k, i) => k + Math.max(1, i.sets.length), 0), 0);
  const rows: RosterRow[] = data.roster.map((a) => {
    const c = data.checkins.find((x) => x.athleteId === a.id);
    const att = data.attendance.find((x) => x.athleteId === a.id);
    return {
      id: a.id,
      name: a.display,
      readiness: c?.readiness ?? null,
      note: c?.note ?? "",
      loads: pctItems.map((i) => loadText(i.sets.map((s) => loadFor(data.maxes.get(`${a.id}:${i.exerciseId}`), s.pct)))),
      logged: data.loggedSets.get(a.id) ?? 0,
      status: att?.status ?? null,
    };
  });
  const checkedIn = rows.filter((r) => r.readiness !== null);
  const avg = checkedIn.length ? Math.round(checkedIn.reduce((n, r) => n + (r.readiness ?? 0), 0) / checkedIn.length) : null;
  const nav = (d: string) => `/app/session?section=${section.id}&date=${d}`;

  return (
    <>
      <PageHeader
        eyebrow={`${sectionLabel(section, multi)} · class session`}
        title={formatDate(date, { weekday: "long", month: "long", day: "numeric" })}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link href={nav(addDays(date, -1))} className="btn-ghost" aria-label="Previous day">←</Link>
            {date !== today && <Link href={nav(today)} className="btn-ghost">Today</Link>}
            <Link href={nav(addDays(date, 1))} className="btn-ghost" aria-label="Next day">→</Link>
            <Link href={`/app/calendar?section=${section.id}&month=${date.slice(0, 7)}`} className="btn-ghost">Calendar</Link>
            {data.workouts.length > 0 && <PrintButton />}
          </div>
        }
      >
        {sections.length > 1 && (
          <span className="flex flex-wrap gap-1.5 print:hidden">
            {sections.map((s) => (
              <Link
                key={s.id}
                href={`/app/session?section=${s.id}&date=${date}`}
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.id === section.id ? "bg-accent text-white" : "bg-black/5 hover:bg-black/10"}`}
              >
                {sectionLabel(s, multi)}
              </Link>
            ))}
          </span>
        )}
      </PageHeader>

      <div className="mb-6 grid gap-4 sm:grid-cols-3 print:hidden">
        <MiniStat label="Students" value={String(rows.length)} />
        <MiniStat label="Checked in" value={`${checkedIn.length}/${rows.length}`} hint={avg !== null ? `Average readiness ${avg}` : undefined} />
        <MiniStat label="Present" value={`${rows.filter((r) => r.status === "present" || r.status === "tardy").length}/${rows.length}`} />
      </div>

      {data.workouts.length === 0 ? (
        <div className="mb-6">
          <Empty title="No workout on this day">
            Open a workout and use <b>Put it on the calendar</b>, or <Link className="font-semibold text-accent" href="/app/workouts/new">build a new one</Link>. You can still take attendance below.
          </Empty>
        </div>
      ) : (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {data.workouts.map((w) => (
            <div key={w.assignmentId} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-2xl font-bold uppercase">{w.title}</h2>
                <Link href={`/app/workouts/${w.workoutId}`} className="text-xs font-semibold text-accent print:hidden">Edit</Link>
              </div>
              {w.notes && <p className="mt-1 text-sm text-ink/60">{w.notes}</p>}
              <ol className="mt-3 divide-y divide-black/5 text-sm">
                {w.items.map((i, n) => (
                  <li key={i.id} className="flex gap-3 py-2">
                    <span className="font-display font-bold text-ink/35">{n + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{i.name}</div>
                      {i.notes && <div className="text-xs text-ink/50">{i.notes}</div>}
                    </div>
                    <div className="text-right text-ink/70 tabular">
                      {i.sets.length ? formatSets(i.sets) : i.scheme || "—"}
                      {i.exerciseName && i.sets.some((s) => s.pct !== null) && <div className="text-[11px] text-ink/40">of {i.exerciseName} max</div>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty title="No students in this class">Add students under Classes.</Empty>
      ) : (
        <SessionRoster sectionId={section.id} date={date} columns={pctItems.map((i) => i.name)} rows={rows} totalSets={totalSets} />
      )}
    </>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="label mb-0.5">{label}</div>
      <div className="font-display text-3xl font-bold tabular">{value}</div>
      {hint && <div className="text-xs text-ink/50">{hint}</div>}
    </div>
  );
}
