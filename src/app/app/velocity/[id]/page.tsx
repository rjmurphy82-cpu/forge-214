import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteVbtSet } from "@/app/vbt-actions";
import { LvChart } from "@/components/lv-chart";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { ZoneChip } from "@/components/zone-chip";
import { assertAthleteInSchool, requireSchool } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { addDays } from "@/lib/training";
import { maxesFor } from "@/lib/training-queries";
import { fitProfile, loadForVelocity, MVT, speedDrop, ZONES } from "@/lib/vbt";
import { vbtLifts, velocityRows } from "@/lib/vbt-queries";

export const instant = false;
export const metadata = { title: "Bar speed" };

export default async function AthleteVelocity({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lift?: string; days?: string }> }) {
  const { school } = await requireSchool();
  const { id } = await params;
  const sp = await searchParams;
  const athlete = await assertAthleteInSchool(Number(id), school.id).catch(() => notFound());
  const lifts = await vbtLifts();
  const lift = lifts.find((l) => l.slug === sp.lift) ?? lifts[0];
  const days = sp.days === "all" ? null : 90;
  const today = todayISO();
  const rows = await velocityRows(school.id, lift.id, { athleteIds: [athlete.id], since: days ? addDays(today, -days) : undefined });
  const mvt = MVT[lift.slug] ?? null;
  const profile = fitProfile(rows, mvt);
  const tested = (await maxesFor([athlete.id], [lift.id])).get(`${athlete.id}:${lift.id}`) ?? null;
  const dates = [...new Set(rows.map((r) => r.date))];

  return (
    <>
      <PageHeader eyebrow={`Bar speed · ${lift.name}`} title={athlete.display} actions={<Link href={`/app/velocity?lift=${lift.slug}`} className="btn-ghost">← All athletes</Link>}>
        {days ? "Last 90 days. " : "All time. "}
        <Link className="font-semibold text-accent" href={`/app/velocity/${athlete.id}?lift=${lift.slug}${days ? "&days=all" : ""}`}>
          {days ? "Show all time" : "Show last 90 days"}
        </Link>
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-2">
        {lifts.map((l) => (
          <Link
            key={l.id}
            href={`/app/velocity/${athlete.id}?lift=${l.slug}${days ? "" : "&days=all"}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${l.id === lift.id ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-black/25"}`}
          >
            {l.name}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <Empty title={`No ${lift.name} bar speeds yet`}>Import a sensor export or add sets on the Bar speed page.</Empty>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-4">
            <Stat label="Est. max from speed" value={profile?.e1rm ? `${profile.e1rm} lb` : "—"} hint={mvt === null ? "Speed only for this lift" : profile?.e1rm ? `Where the line hits ${mvt} m/s` : "Needs 3+ sets across light and heavy weights"} />
            <Stat label="Tested max" value={tested ? `${tested} lb` : "—"} hint={tested && profile?.e1rm ? `${profile.e1rm >= tested ? "+" : ""}${profile.e1rm - tested} lb vs speed estimate` : undefined} />
            <Stat label="Profile fit" value={profile ? `${Math.round(profile.r2 * 100)}%` : "—"} hint="How well the sets fit a straight line (R²)" />
            <Stat label="Sessions" value={dates.length} hint={`${rows.length} sets`} />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
            <div className="card p-5">
              <h2 className="mb-1 font-display text-xl font-bold uppercase">Load-velocity profile</h2>
              <p className="mb-3 text-sm text-ink/55">Each dot is a set. The line is this athlete&rsquo;s profile: heavier weight, slower bar.</p>
              <LvChart points={rows.map((r) => ({ date: r.date, load: r.load, v: r.v, source: r.source }))} line={profile} mvt={mvt} e1rm={profile?.e1rm ?? null} testedMax={tested} />
            </div>
            <div className="card p-5">
              <h2 className="mb-1 font-display text-xl font-bold uppercase">Weights by zone</h2>
              <p className="mb-3 text-sm text-ink/55">From the profile. Use these when a workout calls for a speed.</p>
              {profile && profile.slope < 0 ? (
                <ul className="divide-y divide-black/5 text-sm">
                  {ZONES.map((z) => {
                    const heavy = loadForVelocity(profile, Math.max(z.min, mvt ?? 0.15));
                    const light = loadForVelocity(profile, z.max < 9 ? z.max : 1.5);
                    return (
                      <li key={z.key} className="flex items-center justify-between gap-2 py-2">
                        <span className="flex items-center gap-2">
                          <ZoneChip v={(z.min + Math.min(z.max, 1.6)) / 2} label={false} />
                          {z.label}
                        </span>
                        <span className="font-semibold tabular-nums">{light && heavy ? (light === heavy ? `${light} lb` : `${light}–${heavy} lb`) : "—"}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-ink/55">Needs at least 3 sets across light and heavy weights.</p>
              )}
            </div>
          </div>

          <div className="card mt-6 overflow-hidden">
            <div className="border-b border-black/5 px-4 py-3">
              <h2 className="font-display text-xl font-bold uppercase">Sessions</h2>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-black/[0.02] text-left text-xs font-semibold tracking-wide text-ink/50 uppercase">
                <tr>
                  <th className="px-4 py-2">Day</th>
                  <th className="px-3 py-2">Sets (lb × reps · m/s)</th>
                  <th className="px-3 py-2">Speed drop</th>
                  <th className="px-4 py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {dates.map((d) => {
                  const sets = rows.filter((r) => r.date === d).sort((a, b) => a.load - b.load);
                  const drop = speedDrop(sets);
                  return (
                    <tr key={d} className="align-top">
                      <td className="px-4 py-2.5 whitespace-nowrap font-semibold">{formatDate(d, { weekday: "short", month: "short", day: "numeric" })}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {sets.map((s, i) => (
                            <span key={i} className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
                              <ZoneChip v={s.v} label={false} />
                              {s.load}
                              {s.reps ? `×${s.reps}` : ""} · {s.v.toFixed(2)}
                              {s.id !== null && (
                                <form action={deleteVbtSet.bind(null, s.id)} className="inline">
                                  <button className="ml-0.5 text-ink/30 hover:text-red-700" aria-label="Delete set" title="Delete set">×</button>
                                </form>
                              )}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{drop === null ? "—" : <span className={drop > 20 ? "font-semibold text-red-700" : ""}>{drop}%</span>}</td>
                      <td className="px-4 py-2.5 text-ink/60">{[...new Set(sets.map((s) => s.source))].join(", ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
