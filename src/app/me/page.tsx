import Link from "next/link";
import { eq } from "drizzle-orm";
import { logout } from "@/app/actions";
import { ForgeMark, SchoolCrest, Wordmark, brandStyle } from "@/components/brand";
import { ProgressChart } from "@/components/progress-chart";
import { Badge } from "@/components/ui";
import { db, schema } from "@/db";
import { requireStudent } from "@/lib/auth";
import { formatDate, formatDelta, formatValue, gradeFor, gradeLabel } from "@/lib/format";
import { athleteHistory, athletePrs, athleteRanks } from "@/lib/queries";
import { CheckinForm } from "@/components/checkin-form";
import { ReadinessBadge } from "@/components/readiness-badge";
import { todayISO } from "@/lib/format";
import { addDays } from "@/lib/training";
import { announcementsFor, attendanceSummary, checkinFor, studentSchedule } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "My PRs" };

export default async function MePage() {
  const me = await requireStudent();
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, me.id));
  const [school] = await db.select().from(schema.schools).where(eq(schema.schools.id, a.schoolId));
  const today = todayISO();
  const [prs, history, ranks, news, checkin, schedule, att] = await Promise.all([
    athletePrs(a.id),
    athleteHistory(a.id),
    athleteRanks(a.id),
    announcementsFor(a.schoolId, a.sectionId, 3),
    checkinFor(a.id, today),
    studentSchedule(a.sectionId, today, addDays(today, 6)),
    attendanceSummary(a.id),
  ]);
  const todays = schedule.filter((x) => x.date === today);
  const upcoming = schedule.filter((x) => x.date > today);
  const recentPrs = history.filter((h) => h.isPr).slice(0, 5);
  const totalPrs = history.filter((h) => h.isPr).length;

  return (
    <div style={brandStyle(school)} className="min-h-dvh">
      <header className="forge-surface text-white">
        <div className="mx-auto max-w-5xl px-5 pt-5 pb-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ForgeMark className="h-8 w-8" />
              <Wordmark light className="text-xl" />
            </div>
            <form action={logout}>
              <button className="btn border border-white/20 py-1.5 text-white hover:bg-white/10">Sign out</button>
            </form>
          </div>
          <div className="mt-10 flex items-center gap-5">
            <SchoolCrest school={school} className="h-20 w-20" />
            <div>
              <div className="eyebrow text-accent">{school.name}</div>
              <h1 className="font-display text-5xl font-bold uppercase">{a.display}</h1>
              <div className="mt-1 text-white/60">
                {gradeLabel(gradeFor(a.gradYear))} · Class of {a.gradYear}
                {a.sport ? ` · ${a.sport}` : ""}
              </div>
            </div>
          </div>
          <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            <HeaderStat label="Lifts tested" value={prs.length} />
            <HeaderStat label="Total PRs" value={totalPrs} />
            <HeaderStat label="Tests logged" value={history.length} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-5 py-8">
        {news.length > 0 && (
          <section className="space-y-2" aria-label="Announcements">
            {news.map((n) => (
              <div key={n.id} className="card border-l-4 border-l-accent p-4">
                <div className="text-xs font-semibold tracking-wide text-ink/50 uppercase">
                  {n.author} · {n.createdAt.toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}
                </div>
                <p className="mt-1 text-sm whitespace-pre-wrap">{n.body}</p>
              </div>
            ))}
          </section>
        )}

        <section className="grid gap-4 md:grid-cols-2">
          <div className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold uppercase">Today&rsquo;s workout</h2>
              <span className="text-xs text-ink/50">{formatDate(today, { weekday: "long", month: "short", day: "numeric" })}</span>
            </div>
            {todays.length === 0 ? (
              <p className="mt-3 text-sm text-ink/60">No workout on the calendar for your class today.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {todays.map((t) => (
                  <li key={t.id}>
                    <Link href={`/me/workout?date=${today}`} className="flex items-center justify-between rounded-xl bg-accent px-4 py-3 font-semibold text-white hover:brightness-110">
                      <span className="font-display text-xl uppercase">{t.title}</span>
                      <span className="text-sm">See my weights & log →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {upcoming.length > 0 && (
              <div className="mt-4">
                <div className="label">Coming up</div>
                <ul className="divide-y divide-black/5 text-sm">
                  {upcoming.map((u) => (
                    <li key={u.id}>
                      <Link href={`/me/workout?date=${u.date}`} className="flex justify-between py-1.5 hover:text-accent">
                        <span>{u.title}</span>
                        <span className="text-ink/50">{formatDate(u.date, { weekday: "short", month: "short", day: "numeric" })}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(att.present || att.tardy || att.absent) && (
              <p className="mt-4 text-xs text-ink/50">
                Attendance: {att.present ?? 0} present · {att.tardy ?? 0} tardy · {att.absent ?? 0} absent{att.excused ? ` · ${att.excused} excused` : ""}
              </p>
            )}
          </div>
          <div className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold uppercase">Daily check-in</h2>
              {checkin && <ReadinessBadge score={checkin.readiness} />}
            </div>
            <p className="mb-3 text-sm text-ink/60">{checkin ? "You checked in today. You can update it if anything changed." : "How are you feeling? Takes 10 seconds and helps your coach plan."}</p>
            <CheckinForm
              initial={checkin ? { sleep: checkin.sleep, energy: checkin.energy, soreness: checkin.soreness, stress: checkin.stress, note: checkin.note } : undefined}
            />
          </div>
        </section>

        {recentPrs.length > 0 && (
          <section className="card p-5">
            <h2 className="mb-3 font-display text-2xl font-bold uppercase">Latest PRs</h2>
            <ul className="divide-y divide-black/5">
              {recentPrs.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-semibold">{p.exerciseName}</div>
                    <div className="text-xs text-ink/50">{formatDate(p.testedOn)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-bold tabular">{formatValue(p.value, p.unit)}</div>
                    {p.previousBest !== null && <div className="text-xs font-semibold text-emerald-700">{formatDelta(p.value - p.previousBest, p.unit)}</div>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="mb-4 font-display text-2xl font-bold uppercase">My PRs</h2>
          {prs.length === 0 ? (
            <div className="card p-8 text-center text-ink/60">
              No results yet. Your PRs show up here after your coach logs your first test.
              <div className="mt-4">
                <Link href="/technique" className="btn-primary">Learn the lifts</Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {prs.map((p) => {
                const r = ranks.find((x) => x.exerciseId === p.exerciseId);
                return (
                  <div key={p.exerciseId} className="card p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="label mb-0">{p.name}</div>
                        <div className="font-display text-4xl font-bold tabular">{formatValue(p.value, p.unit)}</div>
                        <div className="text-xs text-ink/50">{formatDate(p.testedOn)}</div>
                      </div>
                      {r && r.rank <= 10 && r.of > 1 && <Badge tone="brand">Top 10</Badge>}
                    </div>
                    {r && r.of > 1 && (
                      <div className="mt-2 text-xs font-semibold text-accent">
                        #{r.rank} of {r.of} at {school.shortName}
                        {r.classOf > 1 ? ` · #${r.classRank} in the class of ${a.gradYear}` : ""}
                      </div>
                    )}
                    <div className="mt-3">
                      <ProgressChart points={history.filter((h) => h.exerciseId === p.exerciseId)} unit={p.unit} lowerIsBetter={p.lowerIsBetter} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <h2 className="border-b border-black/5 px-5 py-4 font-display text-xl font-bold uppercase">Every test</h2>
          {history.length === 0 ? (
            <p className="p-5 text-sm text-ink/50">Nothing yet.</p>
          ) : (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-black/5">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-5 py-2.5 text-ink/60 tabular">{formatDate(h.testedOn)}</td>
                    <td className="px-5 py-2.5">{h.exerciseName}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular">{formatValue(h.value, h.unit)}</td>
                    <td className="px-5 py-2.5 text-right text-xs font-semibold text-emerald-700">
                      {h.isPr && h.previousBest !== null ? `PR ${formatDelta(h.value - h.previousBest, h.unit)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className="flex flex-wrap gap-3">
          <Link href="/technique" className="btn-primary">Lift technique</Link>
          <Link href={`/s/${school.slug}`} className="btn-dark">{school.shortName} record board</Link>
        </div>
      </main>
    </div>
  );
}

function HeaderStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3">
      <div className="font-display text-3xl font-bold tabular">{value}</div>
      <div className="text-[11px] tracking-wider text-white/55 uppercase">{label}</div>
    </div>
  );
}
