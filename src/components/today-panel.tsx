import Link from "next/link";
import { ReadinessBadge } from "@/components/readiness-badge";
import type { StaffUser } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { sectionLabel } from "@/lib/section-label";
import { assignmentsBetween, manageableSections, readinessToday } from "@/lib/training-queries";

/** Dashboard strip: today's class sessions and anyone with low readiness. */
export async function TodayPanel({ user, schoolId }: { user: StaffUser; schoolId: number }) {
  const sections = await manageableSections(user, schoolId);
  if (!sections.length) return null;
  const today = todayISO();
  const multi = new Set(sections.map((s) => s.teacherId)).size > 1;
  const [todays, ready] = await Promise.all([assignmentsBetween(sections.map((s) => s.id), today, today), readinessToday(sections.map((s) => s.id), today)]);
  const low = ready.filter((r) => r.readiness < 45).slice(0, 6);
  const bySection = sections.filter((s) => todays.some((t) => t.sectionId === s.id));
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section className="card p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold uppercase">Today&rsquo;s classes</h2>
          <Link href="/app/calendar" className="text-sm font-semibold text-accent">Calendar →</Link>
        </div>
        {bySection.length === 0 ? (
          <p className="text-sm text-ink/50">
            Nothing scheduled today. <Link href="/app/workouts" className="font-semibold text-accent">Schedule a workout</Link>
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {bySection.map((s) => (
              <li key={s.id}>
                <Link href={`/app/session?section=${s.id}&date=${today}`} className="block rounded-xl border border-black/5 p-3 transition hover:border-accent hover:bg-accent/5">
                  <div className="text-xs font-semibold tracking-wide text-ink/50 uppercase">{sectionLabel(s, multi)}</div>
                  <div className="font-display text-lg font-bold uppercase">{todays.filter((t) => t.sectionId === s.id).map((t) => t.title).join(" + ")}</div>
                  <div className="text-xs text-ink/50">{ready.filter((r) => r.sectionId === s.id).length} checked in</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card p-6">
        <h2 className="mb-1 font-display text-2xl font-bold uppercase">Low readiness today</h2>
        <p className="mb-3 text-xs text-ink/50">From students&rsquo; daily check-ins. Worth a quick conversation before heavy sets.</p>
        {low.length === 0 ? (
          <p className="text-sm text-ink/50">{ready.length ? "Everyone who checked in looks ready." : "No check-ins yet today."}</p>
        ) : (
          <ul className="space-y-2">
            {low.map((r) => (
              <li key={r.athleteId} className="flex items-center justify-between gap-3">
                <Link href={`/app/athletes/${r.athleteId}`} className="font-medium hover:text-accent">
                  {r.display}
                  {r.note && <span className="block text-xs font-normal text-ink/50">&ldquo;{r.note}&rdquo;</span>}
                </Link>
                <ReadinessBadge score={r.readiness} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
