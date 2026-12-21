import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ForgeMark, SchoolCrest, Wordmark, brandStyle } from "@/components/brand";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { SignOutIfSignedIn } from "@/components/sign-out";
import { classLabel, formatDate, formatDelta, formatValue } from "@/lib/format";
import { getSchoolBySlug, leaderboard, listExercises, recentPrs, schoolRecords } from "@/lib/queries";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const school = await getSchoolBySlug((await params).slug);
  return { title: school ? `${school.shortName} record board` : "Record board" };
}

export default async function PublicBoard({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ g?: string }> }) {
  const school = await getSchoolBySlug((await params).slug);
  if (!school) notFound();
  const gender = (await searchParams).g === "F" ? "F" : "M";
  const dc = school.displayConfig ?? {};
  const all = await listExercises();
  const lifts = dc.exerciseIds?.length ? all.filter((e) => dc.exerciseIds!.includes(e.id)) : all.slice(0, 6);
  const [records, recent, boards] = await Promise.all([
    schoolRecords(school.id),
    recentPrs(school.id, dc.recentDays ?? 14, 10),
    Promise.all(lifts.map(async (e) => ({ ex: e, rows: await leaderboard(school.id, e.id, { gender, limit: 10 }) }))),
  ]);
  const rec = (id: number, g: "M" | "F") => records.find((r) => r.exerciseId === id && r.gender === g);

  return (
    <div style={brandStyle(school)} className="min-h-dvh">
      <header className="forge-surface text-white">
        <div className="mx-auto max-w-6xl px-6 pt-6 pb-12">
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2">
              <ForgeMark className="h-8 w-8" />
              <Wordmark light className="text-xl" />
            </Link>
            <div className="flex items-center gap-2">
              <Link href={`/s/${school.slug}/display`} className="btn border border-white/20 py-1.5 text-white hover:bg-white/10">
                TV display
              </Link>
              <Suspense>
                <SignOutIfSignedIn />
              </Suspense>
            </div>
          </div>
          <div className="mt-12 flex items-center gap-6">
            <SchoolCrest school={school} className="h-24 w-24" />
            <div>
              <div className="eyebrow text-accent">{school.name}</div>
              <h1 className="font-display text-5xl font-bold uppercase md:text-7xl">
                {school.mascot} <span className="text-white/50">Record Board</span>
              </h1>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-6 max-w-6xl space-y-8 px-6 pb-16">
        <section className="card overflow-hidden">
          <div className="border-b border-black/5 px-6 py-4">
            <h2 className="font-display text-2xl font-bold uppercase">School records</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-black/[0.02] text-left text-xs tracking-wide text-ink/50 uppercase">
                <tr>
                  <th className="px-6 py-3 font-semibold">Lift</th>
                  <th className="px-6 py-3 font-semibold">Boys</th>
                  <th className="px-6 py-3 font-semibold">Girls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {lifts.map((l) => (
                  <tr key={l.id}>
                    <td className="px-6 py-3 font-display text-lg font-bold uppercase">{l.name}</td>
                    {(["M", "F"] as const).map((g) => {
                      const r = rec(l.id, g);
                      return (
                        <td key={g} className="px-6 py-3">
                          {r ? (
                            <div className="flex items-baseline gap-3">
                              <span className="font-display text-2xl font-bold tabular">{formatValue(r.value, r.unit)}</span>
                              <span className="text-ink/60">
                                {r.display} {classLabel(r.gradYear)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-ink/30">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {recent.length > 0 && (
          <section>
            <h2 className="mb-4 font-display text-2xl font-bold uppercase">Recent PRs</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {recent.map((p) => (
                <div key={p.resultId} className="card p-4">
                  <div className="eyebrow text-accent">{p.shortName}</div>
                  <div className="mt-1 truncate font-semibold">
                    {p.display}
                  </div>
                  <div className="mt-2 flex items-end justify-between">
                    <span className="font-display text-2xl font-bold tabular">{formatValue(p.value, p.unit)}</span>
                    <span className="text-xs font-semibold text-emerald-700">{formatDelta(p.value - p.previousBest, p.unit)}</span>
                  </div>
                  <div className="mt-1 text-xs text-ink/40">{formatDate(p.testedOn, { month: "short", day: "numeric" })}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold uppercase">Top 10</h2>
            <div className="flex rounded-xl border border-black/10 bg-white p-1 text-sm font-semibold">
              <Link href="?g=M" className={`rounded-lg px-4 py-1.5 ${gender === "M" ? "bg-brand text-white" : "text-ink/60"}`}>Boys</Link>
              <Link href="?g=F" className={`rounded-lg px-4 py-1.5 ${gender === "F" ? "bg-brand text-white" : "text-ink/60"}`}>Girls</Link>
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {boards.map(({ ex, rows }) => (
              <div key={ex.id} className="card overflow-hidden">
                <div className="forge-surface px-5 py-3 font-display text-xl font-bold text-white uppercase">{ex.name}</div>
                {rows.length ? (
                  <LeaderboardTable rows={rows} unit={ex.unit} showBw={false} compact />
                ) : (
                  <p className="p-5 text-sm text-ink/40">No marks yet.</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
