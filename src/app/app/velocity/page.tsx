import Link from "next/link";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { deleteVbtBatch } from "@/app/vbt-actions";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { VbtEntryForm } from "@/components/vbt-entry-form";
import { ZoneChip } from "@/components/zone-chip";
import { db, schema } from "@/db";
import { requireSchool } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { addDays } from "@/lib/training";
import { maxesFor } from "@/lib/training-queries";
import { fitProfile, MVT, speedDrop, speedVsProfile } from "@/lib/vbt";
import { byAthlete, vbtLifts, velocityCount, velocityRows } from "@/lib/vbt-queries";

export const instant = false;
export const metadata = { title: "Bar speed (VBT)" };

export default async function VelocityPage({ searchParams }: { searchParams: Promise<{ lift?: string }> }) {
  const { school } = await requireSchool();
  const sp = await searchParams;
  const lifts = await vbtLifts();
  const lift = lifts.find((l) => l.slug === sp.lift) ?? lifts[0];
  const today = todayISO();
  const since = addDays(today, -120);
  const mvt = MVT[lift.slug] ?? null;

  const [athletes, rows, count30, batches] = await Promise.all([
    db
      .select({ id: schema.athletes.id, name: schema.athletes.display })
      .from(schema.athletes)
      .where(and(eq(schema.athletes.schoolId, school.id), eq(schema.athletes.active, true)))
      .orderBy(asc(schema.athletes.display)),
    velocityRows(school.id, lift.id, { since }),
    velocityCount(school.id, addDays(today, -30)),
    db
      .selectDistinct({ batch: schema.vbtSets.batch, source: schema.vbtSets.source, enteredBy: schema.vbtSets.enteredBy, createdAt: schema.vbtSets.createdAt })
      .from(schema.vbtSets)
      .where(and(eq(schema.vbtSets.schoolId, school.id), ne(schema.vbtSets.batch, "")))
      .orderBy(desc(schema.vbtSets.createdAt))
      .limit(200),
  ]);
  const names = new Map(athletes.map((a) => [a.id, a.name]));
  const grouped = byAthlete(rows);
  const maxes = await maxesFor([...grouped.keys()], [lift.id]);

  const table = [...grouped.entries()]
    .filter(([id]) => names.has(id))
    .map(([id, list]) => {
      const last = list[0].date;
      const lastSession = list.filter((r) => r.date === last);
      const earlier = list.filter((r) => r.date !== last);
      const profileAll = fitProfile(list, mvt);
      const profileBefore = fitProfile(earlier, mvt);
      const top = lastSession.reduce((a, b) => (b.load > a.load || (b.load === a.load && b.v > a.v) ? b : a));
      return {
        id,
        name: names.get(id)!,
        sessions: new Set(list.map((r) => r.date)).size,
        last,
        top,
        vsUsual: speedVsProfile(profileBefore, lastSession),
        drop: speedDrop(lastSession),
        e1rm: profileAll?.e1rm ?? null,
        tested: maxes.get(`${id}:${lift.id}`) ?? null,
      };
    })
    .sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.name.localeCompare(b.name)));

  const profiles = table.filter((t) => t.e1rm).length;
  const drops = table.map((t) => t.drop).filter((d): d is number => d !== null);
  const avgDrop = drops.length ? Math.round(drops.reduce((a, b) => a + b, 0) / drops.length) : null;
  const uniqueBatches = [...new Map(batches.map((b) => [b.batch, b])).values()].slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow={school.shortName}
        title="Bar speed"
        actions={
          <Link href="/app/velocity/import" className="btn-dark">
            Import from a sensor
          </Link>
        }
      >
        Velocity-based training. Speeds come from a bar sensor&rsquo;s export, from athletes typing them into their workout log, or from you below. Each athlete gets a load-velocity profile, an estimated max from bar speed, and a check on whether today is a fast or slow day.
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-2">
        {lifts.map((l) => (
          <Link
            key={l.id}
            href={`/app/velocity?lift=${l.slug}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${l.id === lift.id ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-black/25"}`}
          >
            {l.name}
          </Link>
        ))}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Sets with bar speed · 30 days" value={count30} hint="All lifts" />
        <Stat label={`${lift.name} profiles`} value={mvt === null ? "—" : profiles} hint={mvt === null ? "Speed tracking only for this lift" : "Athletes with an estimated max"} />
        <Stat label="Avg speed drop, last session" value={avgDrop === null ? "—" : `${avgDrop}%`} hint="Over 20% usually means fatigue" />
      </div>

      <div className="grid gap-6 2xl:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          <div className="border-b border-black/5 px-4 py-3">
            <h2 className="font-display text-xl font-bold uppercase">{lift.name}: last 120 days</h2>
          </div>
          {table.length === 0 ? (
            <div className="p-6">
              <Empty title="No bar speeds yet">Import a sensor export, add a set on the right, or have athletes type speeds into their workout log.</Empty>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-black/[0.02] text-left text-xs font-semibold tracking-wide text-ink/50 uppercase">
                  <tr>
                    <th className="px-4 py-2">Athlete</th>
                    <th className="px-3 py-2">Last session</th>
                    <th className="px-3 py-2">Top set</th>
                    <th className="px-3 py-2" title="Average speed vs. what their profile predicts at the same weights">Speed vs usual</th>
                    <th className="px-3 py-2" title="Fastest vs slowest set at the day's top weight">Speed drop</th>
                    <th className="px-3 py-2 text-right">Est. max</th>
                    <th className="px-4 py-2 text-right">Tested max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {table.map((t) => (
                    <tr key={t.id} className="hover:bg-black/[0.015]">
                      <td className="px-4 py-2.5 font-semibold whitespace-nowrap">
                        <Link href={`/app/velocity/${t.id}?lift=${lift.slug}`} className="hover:text-accent">
                          {t.name}
                        </Link>
                        <div className="text-xs font-normal text-ink/45">{t.sessions} session{t.sessions === 1 ? "" : "s"}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-ink/70">{formatDate(t.last, { month: "short", day: "numeric" })}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="tabular-nums">{t.top.load} lb · {t.top.v.toFixed(2)}</span> <ZoneChip v={t.top.v} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                        {t.vsUsual === null ? <span className="text-ink/35">—</span> : <Delta pct={t.vsUsual} />}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                        {t.drop === null ? <span className="text-ink/35">—</span> : <span className={t.drop > 20 ? "font-semibold text-red-700" : ""}>{t.drop}%{t.drop > 20 ? " high" : ""}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">{t.e1rm ? `${t.e1rm} lb` : <span className="font-normal text-ink/35">—</span>}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums text-ink/70">{t.tested ? `${t.tested} lb` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-1 2xl:content-start">
          <div className="card p-5 md:row-span-2 2xl:row-span-1">
            <h2 className="mb-3 font-display text-xl font-bold uppercase">Add a set</h2>
            <VbtEntryForm athletes={athletes} lifts={lifts.map((l) => ({ id: l.id, name: l.name }))} liftId={lift.id} today={today} />
          </div>
          {uniqueBatches.length > 0 && (
            <div className="card p-5">
              <h2 className="mb-2 font-display text-xl font-bold uppercase">Recent imports</h2>
              <ul className="divide-y divide-black/5 text-sm">
                {uniqueBatches.map((b) => (
                  <li key={b.batch} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-semibold">{b.source}</span>
                      <span className="block text-xs text-ink/50">
                        {b.enteredBy} · {b.createdAt.toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" })}
                      </span>
                    </span>
                    <form action={deleteVbtBatch.bind(null, b.batch)}>
                      <button className="text-xs font-semibold text-ink/45 hover:text-red-700">Undo</button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ZoneKey />
        </div>
      </div>
    </>
  );
}

function Delta({ pct }: { pct: number }) {
  const up = pct >= 0;
  const big = Math.abs(pct) >= 8;
  return (
    <span className={big ? (up ? "font-semibold text-emerald-700" : "font-semibold text-red-700") : "text-ink/70"}>
      {up ? "▲" : "▼"} {up ? "+" : ""}
      {pct}%{big ? (up ? " fast day" : " slow day") : ""}
    </span>
  );
}

function ZoneKey() {
  return (
    <div className="card p-5 text-sm">
      <h2 className="mb-2 font-display text-xl font-bold uppercase">Speed zones</h2>
      <ZoneList />
      <p className="mt-3 text-xs text-ink/50">
        Program a zone in any workout with a speed target, like <b>3x3 @ 0.8 m/s</b>. Athletes with a profile get a suggested weight that should move at that speed.
      </p>
    </div>
  );
}

function ZoneList() {
  return (
    <ul className="space-y-1.5">
      {[
        ["Absolute strength", "under 0.50 m/s"],
        ["Accelerative strength", "0.50 to 0.75"],
        ["Strength-speed", "0.75 to 1.00"],
        ["Speed-strength", "1.00 to 1.30"],
        ["Starting strength (speed)", "over 1.30"],
      ].map(([a, b], i) => (
        <li key={a} className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <ZoneChip v={[0.3, 0.6, 0.9, 1.1, 1.4][i]} label={false} />
            {a}
          </span>
          <span className="text-ink/55 tabular-nums">{b}</span>
        </li>
      ))}
    </ul>
  );
}
