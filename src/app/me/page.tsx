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

export const instant = false;
export const metadata = { title: "My PRs" };

export default async function MePage() {
  const me = await requireStudent();
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, me.id));
  const [school] = await db.select().from(schema.schools).where(eq(schema.schools.id, a.schoolId));
  const [prs, history, ranks] = await Promise.all([athletePrs(a.id), athleteHistory(a.id), athleteRanks(a.id)]);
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
