import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { requireSchool } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { sectionLabel } from "@/lib/section-label";
import { addDays, weekdayOf } from "@/lib/training";
import { assignmentsBetween, manageableSections } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "Calendar" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ section?: string; month?: string }> }) {
  const { user, school } = await requireSchool();
  const sp = await searchParams;
  const sections = await manageableSections(user, school.id);
  const multi = new Set(sections.map((s) => s.teacherId)).size > 1;
  const sel = sections.find((s) => String(s.id) === sp.section) ?? null;
  const shown = sel ? [sel] : sections;
  const today = todayISO();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const prevMonth = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const gridStart = addDays(first, -weekdayOf(first));
  const lastDay = addDays(`${nextMonth}-01`, -1);
  const gridEnd = addDays(lastDay, 6 - weekdayOf(lastDay));
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  const entries = await assignmentsBetween(shown.map((s) => s.id), gridStart, gridEnd);
  const q = (o: { section?: string | null; month?: string }) => {
    const p = new URLSearchParams();
    const s = o.section === undefined ? (sel ? String(sel.id) : null) : o.section;
    if (s) p.set("section", s);
    p.set("month", o.month ?? month);
    return `/app/calendar?${p}`;
  };

  return (
    <>
      <PageHeader
        eyebrow={school.shortName}
        title="Calendar"
        actions={
          <>
            <Link href="/app/workouts" className="btn-ghost">Workouts</Link>
            <Link href="/app/workouts/new" className="btn-primary">New workout</Link>
          </>
        }
      >
        Tap a workout to open that class&rsquo;s session: each athlete&rsquo;s weights, readiness, attendance and logs.
      </PageHeader>

      {sections.length === 0 ? (
        <Empty title="No classes yet">Add a class under Classes, then schedule workouts for it.</Empty>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Link href={q({ section: null })} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${!sel ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-black/25"}`}>
              All my classes
            </Link>
            {sections.map((s) => (
              <Link
                key={s.id}
                href={q({ section: String(s.id) })}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${sel?.id === s.id ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-black/25"}`}
              >
                {sectionLabel(s, multi)}
              </Link>
            ))}
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-black/5 px-4 py-3">
              <Link href={q({ month: prevMonth })} className="btn-ghost py-1.5" aria-label="Previous month">←</Link>
              <div className="flex items-center gap-3">
                <h2 className="font-display text-2xl font-bold uppercase">{MONTHS[m - 1]} {y}</h2>
                {month !== today.slice(0, 7) && <Link href={q({ month: today.slice(0, 7) })} className="text-xs font-semibold text-accent">Today</Link>}
              </div>
              <Link href={q({ month: nextMonth })} className="btn-ghost py-1.5" aria-label="Next month">→</Link>
            </div>
            <div className="grid grid-cols-7 border-b border-black/5 bg-black/[0.02] text-center text-xs font-semibold tracking-wide text-ink/50 uppercase">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-2">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const list = entries.filter((e) => e.date === d);
                const inMonth = d.startsWith(month);
                return (
                  <div key={d} className={`min-h-[104px] border-r border-b border-black/5 p-1.5 [&:nth-child(7n)]:border-r-0 ${inMonth ? "" : "bg-black/[0.02]"}`}>
                    <div className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${d === today ? "bg-accent text-white" : inMonth ? "text-ink/70" : "text-ink/30"}`}>
                      {Number(d.slice(8))}
                    </div>
                    <div className="space-y-1">
                      {list.map((e) => {
                        const s = sections.find((x) => x.id === e.sectionId)!;
                        return (
                          <Link
                            key={e.id}
                            href={`/app/session?section=${e.sectionId}&date=${e.date}`}
                            className="block truncate rounded-md bg-accent/10 px-1.5 py-1 text-[11px] leading-tight font-semibold text-[color-mix(in_oklab,var(--accent)_70%,black)] hover:bg-accent hover:text-white"
                            title={`${sectionLabel(s, multi)} · ${e.title}`}
                          >
                            {!sel && <span className="opacity-70">{sectionLabel(s, multi)} · </span>}
                            {e.title}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
