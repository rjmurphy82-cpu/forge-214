import { PageHeader, Empty } from "@/components/ui";
import { LeaderboardTable } from "@/components/leaderboard-table";
import { requireSchool } from "@/lib/auth";
import { WEIGHT_CLASSES } from "@/lib/config";
import { schoolYearOf } from "@/lib/format";
import { leaderboard, listExercises, powerTotals, type Gender } from "@/lib/queries";

export const instant = false;
export const metadata = { title: "Record boards" };

type SP = { ex?: string; g?: string; grade?: string; wc?: string; yr?: string };

export default async function RecordsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { school } = await requireSchool();
  const sp = await searchParams;
  const exercises = await listExercises();
  const exId = Number(sp.ex) || exercises[0].id;
  const ex = exercises.find((e) => e.id === exId) ?? exercises[0];
  const gender: Gender = sp.g === "F" ? "F" : "M";
  const grade = Number(sp.grade) || null;
  const wc = sp.wc || null;
  const yr = Number(sp.yr) || null;
  const thisYear = schoolYearOf(new Date());
  const [rows, totals] = await Promise.all([
    leaderboard(school.id, ex.id, { gender, grade, weightClass: wc, schoolYear: yr, limit: 25 }),
    powerTotals(school.id, gender, 10),
  ]);
  const classes = WEIGHT_CLASSES[gender];

  return (
    <>
      <PageHeader
        eyebrow={school.shortName}
        title="Record boards"
        actions={
          <a href={`/s/${school.slug}`} target="_blank" rel="noreferrer" className="btn-ghost">Public board ↗</a>
        }
      >
        Top marks by lift. Filter by grade at time of test, weight class, or school year.
      </PageHeader>

      <form className="card mb-6 grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="sm:col-span-2">
          <label className="label">Lift</label>
          <select name="ex" defaultValue={ex.id} className="input">
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Board</label>
          <select name="g" defaultValue={gender} className="input">
            <option value="M">Boys</option>
            <option value="F">Girls</option>
          </select>
        </div>
        <div>
          <label className="label">Grade</label>
          <select name="grade" defaultValue={grade ?? ""} className="input">
            <option value="">All</option>
            <option value="9">Freshman</option>
            <option value="10">Sophomore</option>
            <option value="11">Junior</option>
            <option value="12">Senior</option>
          </select>
        </div>
        <div>
          <label className="label">Weight class</label>
          <select name="wc" defaultValue={wc ?? ""} className="input">
            <option value="">All</option>
            {classes.map((c) => (
              <option key={c} value={c}>{c} lb</option>
            ))}
            <option value={`${classes[classes.length - 1]}+`}>{classes[classes.length - 1]}+ lb</option>
          </select>
        </div>
        <div>
          <label className="label">Season</label>
          <select name="yr" defaultValue={yr ?? ""} className="input">
            <option value="">All-time</option>
            {[0, 1, 2, 3].map((k) => (
              <option key={k} value={thisYear - k}>
                {thisYear - k - 1}–{String(thisYear - k).slice(2)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end sm:col-span-3 lg:col-span-6">
          <button className="btn-dark">Show board</button>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card overflow-hidden">
          <div className="forge-surface px-5 py-4 text-white">
            <div className="eyebrow text-accent">{gender === "M" ? "Boys" : "Girls"} · Top 25</div>
            <div className="font-display text-3xl font-bold uppercase">{ex.name}</div>
          </div>
          {rows.length ? <LeaderboardTable rows={rows} unit={ex.unit} /> : <div className="p-5"><Empty title="No marks match" /></div>}
        </section>
        <section className="card h-fit overflow-hidden">
          <div className="forge-surface px-5 py-4 text-white">
            <div className="eyebrow text-accent">{gender === "M" ? "Boys" : "Girls"} · Squat + Bench + Clean</div>
            <div className="font-display text-3xl font-bold uppercase">Power total</div>
          </div>
          {totals.length ? (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-black/5">
                {totals.map((t, i) => (
                  <tr key={t.athleteId}>
                    <td className="w-10 py-2.5 pl-4 font-display text-lg font-bold text-ink/30">{i + 1}</td>
                    <td className="py-2.5 font-semibold">{t.display}</td>
                    <td className="py-2.5 pr-4 text-right font-display text-xl font-bold tabular">{t.total.toLocaleString()} lb</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-5 text-sm text-ink/50">Athletes appear here once they have a squat, bench and clean on record.</p>
          )}
        </section>
      </div>
    </>
  );
}
