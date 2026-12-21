import Link from "next/link";
import { sql } from "drizzle-orm";
import { deleteResult } from "@/app/actions";
import { ConfirmButton } from "@/components/action-form";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { requireSchool } from "@/lib/auth";
import { formatDate, formatDelta, formatValue, type Unit } from "@/lib/format";

export const instant = false;
export const metadata = { title: "All results" };

const PAGE = 100;

export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { school } = await requireSchool();
  const page = Math.max(0, Number((await searchParams).p) || 0);
  const rows = (await db.execute(sql`
    select r.id, r.tested_on::text as "testedOn", r.value::float8 as value, r.is_pr as "isPr", r.previous_best::float8 as "previousBest",
      e.name as exercise, e.unit, a.id as "athleteId", a.display, r.entered_by as "enteredBy"
    from results r join athletes a on a.id = r.athlete_id join exercises e on e.id = r.exercise_id
    where r.school_id = ${school.id}
    order by r.tested_on desc, r.id desc
    limit ${PAGE + 1} offset ${page * PAGE}
  `)) as unknown as {
    id: number; testedOn: string; value: number; isPr: boolean; previousBest: number | null; exercise: string; unit: Unit;
    athleteId: number; display: string; enteredBy: string | null;
  }[];
  const more = rows.length > PAGE;

  return (
    <>
      <PageHeader eyebrow={school.shortName} title="All results">Every logged test, newest first. Delete a mistake and PRs recalculate.</PageHeader>
      {rows.length === 0 ? (
        <Empty title="Nothing logged yet" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-black/[0.02] text-left text-xs tracking-wide text-ink/50 uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Athlete</th>
                <th className="px-4 py-3 font-semibold">Lift</th>
                <th className="px-4 py-3 text-right font-semibold">Result</th>
                <th className="px-4 py-3 font-semibold"></th>
                <th className="px-4 py-3 font-semibold">Entered by</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {rows.slice(0, PAGE).map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 text-ink/60 tabular">{formatDate(r.testedOn)}</td>
                  <td className="px-4 py-2.5">
                    <Link href={`/app/athletes/${r.athleteId}`} className="font-semibold hover:text-accent">{r.display}</Link>
                  </td>
                  <td className="px-4 py-2.5">{r.exercise}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular">{formatValue(r.value, r.unit)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold text-emerald-700">
                    {r.isPr && r.previousBest !== null ? `PR ${formatDelta(r.value - r.previousBest, r.unit)}` : ""}
                  </td>
                  <td className="px-4 py-2.5 text-ink/50">{r.enteredBy ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right">
                    <form action={deleteResult}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton message="Delete this result?" className="text-xs text-ink/40 hover:text-red-700">Delete</ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-between border-t border-black/5 p-4 text-sm">
            {page > 0 ? <Link href={`?p=${page - 1}`} className="font-semibold text-accent">← Newer</Link> : <span />}
            {more && <Link href={`?p=${page + 1}`} className="font-semibold text-accent">Older →</Link>}
          </div>
        </div>
      )}
    </>
  );
}
