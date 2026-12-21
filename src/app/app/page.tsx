import Link from "next/link";
import { loadDemoData } from "@/app/actions";
import { SubmitButton } from "@/components/action-form";
import { PrFeed } from "@/components/pr-feed";
import { TodayPanel } from "@/components/today-panel";
import { Empty, PageHeader, Stat } from "@/components/ui";
import { requireSchool } from "@/lib/auth";
import { formatValue, gradeFor, gradeLabel } from "@/lib/format";
import { dashboardStats, recentPrs, schoolRecords, topPrGetters } from "@/lib/queries";

export const instant = false;
export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const { user, school } = await requireSchool();
  const [stats, prs, leaders, records] = await Promise.all([
    dashboardStats(school.id),
    recentPrs(school.id, 30, 8),
    topPrGetters(school.id, 30, 6),
    schoolRecords(school.id),
  ]);
  const firstName = user.role === "admin" ? "" : user.name;

  if (stats.athletes === 0) {
    return (
      <>
        <PageHeader eyebrow={school.name} title={firstName ? `Welcome, ${firstName}` : "Welcome"} />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-6">
            <div className="eyebrow text-accent">Start fresh</div>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase">Add your roster</h2>
            <p className="mt-2 text-sm text-ink/60">Add athletes one at a time or paste a CSV export from your current system.</p>
            <Link href="/app/athletes" className="btn-primary mt-5">Add athletes</Link>
          </div>
          <div className="card p-6">
            <div className="eyebrow text-ink/50">Just looking?</div>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase">Load sample data</h2>
            <p className="mt-2 text-sm text-ink/60">
              Adds 48 made-up athletes with six months of test results so you can see the boards and TV display. Remove it any time in Settings.
            </p>
            <form action={loadDemoData} className="mt-5">
              <SubmitButton className="btn-dark" pendingText="Loading…">Load sample data</SubmitButton>
            </form>
          </div>
        </div>
      </>
    );
  }

  const boys = records.filter((r) => r.gender === "M").slice(0, 6);
  const girls = records.filter((r) => r.gender === "F").slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow={school.name}
        title={firstName ? `Welcome back, ${firstName}` : `${school.shortName} overview`}
        actions={
          <>
            <Link href="/app/log" className="btn-primary">+ Log results</Link>
            <a href={`/s/${school.slug}/display`} target="_blank" rel="noreferrer" className="btn-ghost">Open TV display</a>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Active students" value={stats.athletes} />
        <Stat label="Results · 30 days" value={stats.results30} />
        <Stat label="PRs · 30 days" value={<span className="text-accent">{stats.prs30}</span>} />
        <Stat label="PRs all time" value={stats.prsall} />
      </div>

      <TodayPanel user={user} schoolId={school.id} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold uppercase">Recent PRs</h2>
            <Link href="/app/records" className="text-sm font-semibold text-accent">Record boards →</Link>
          </div>
          {prs.length ? <PrFeed prs={prs} /> : <p className="py-6 text-sm text-ink/50">No PRs in the last 30 days yet.</p>}
        </section>

        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="mb-3 font-display text-2xl font-bold uppercase">Most PRs · 30 days</h2>
            {leaders.length ? (
              <ol className="space-y-2">
                {leaders.map((l, i) => (
                  <li key={l.athleteId} className="flex items-center gap-3">
                    <span className="w-5 font-display text-lg font-bold text-ink/30">{i + 1}</span>
                    <Link href={`/app/athletes/${l.athleteId}`} className="flex-1 font-medium hover:text-accent">
                      {l.display}
                      <span className="ml-2 text-xs text-ink/50">{gradeLabel(gradeFor(l.gradYear))}</span>
                    </Link>
                    <span className="font-display text-xl font-bold text-accent tabular">{l.prs}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-ink/50">Nothing yet.</p>
            )}
          </section>
          <section className="card p-6">
            <h2 className="mb-3 font-display text-2xl font-bold uppercase">School records</h2>
            {records.length === 0 ? (
              <Empty title="No records yet" />
            ) : (
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                <div className="eyebrow pb-1 text-ink/40">Boys</div>
                <div className="eyebrow pb-1 text-ink/40">Girls</div>
                {Array.from({ length: Math.max(boys.length, girls.length) }).map((_, i) => (
                  <RecordPair key={i} a={boys[i]} b={girls[i]} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function RecordPair({ a, b }: { a?: Awaited<ReturnType<typeof schoolRecords>>[number]; b?: Awaited<ReturnType<typeof schoolRecords>>[number] }) {
  const cell = (r?: typeof a) =>
    r ? (
      <div className="flex justify-between border-b border-black/5 py-1.5">
        <span className="text-ink/60">{r.shortName}</span>
        <span className="font-semibold tabular">{formatValue(r.value, r.unit)}</span>
      </div>
    ) : (
      <div />
    );
  return (
    <>
      {cell(a)}
      {cell(b)}
    </>
  );
}
