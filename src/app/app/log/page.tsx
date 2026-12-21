import Link from "next/link";
import { sql } from "drizzle-orm";
import { LogSheet } from "@/components/log-sheet";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { requireSchool } from "@/lib/auth";
import { gradeFor, gradeLabel, todayISO } from "@/lib/format";
import { listExercises } from "@/lib/queries";

export const instant = false;
export const metadata = { title: "Log results" };

export default async function LogPage({ searchParams }: { searchParams: Promise<{ athlete?: string }> }) {
  const { user, school } = await requireSchool();
  const sp = await searchParams;
  const focus = sp.athlete ? Number(sp.athlete) : undefined;
  const [exercises, athletes, bestRows] = await Promise.all([
    listExercises(),
    db.execute(sql`
      select a.id, a.display, a.gender, a.grad_year as "gradYear", a.sport, a.body_weight::float8 as "bodyWeight",
        coalesce(t.name || ' · ' || se.period, 'No class') as "className", t.id as "teacherId"
      from athletes a left join sections se on se.id = a.section_id left join teachers t on t.id = se.teacher_id
      where a.school_id = ${school.id} and a.active
      order by a.display
    `) as unknown as Promise<{ id: number; display: string; gender: "M" | "F"; gradYear: number; sport: string; bodyWeight: number | null; className: string; teacherId: number | null }[]>,
    db.execute(sql`
      select r.exercise_id as e, r.athlete_id as a,
        case when bool_or(x.lower_is_better) then min(r.value) else max(r.value) end::float8 as best
      from results r join exercises x on x.id = r.exercise_id
      where r.school_id = ${school.id}
      group by r.exercise_id, r.athlete_id
    `),
  ]);
  const bests: Record<string, number> = {};
  for (const r of bestRows as unknown as { e: number; a: number; best: number }[]) bests[`${r.e}:${r.a}`] = r.best;
  const focused = focus ? athletes.find((a) => a.id === focus) : undefined;

  return (
    <>
      <PageHeader eyebrow={school.shortName} title={focused ? `Log · ${focused.display}` : "Log results"}>
        Pick the lift and date, then type results down the column. PRs light up as you go.
        {focused && (
          <>
            {" "}
            <Link href="/app/log" className="font-semibold text-accent">Log for the whole roster →</Link>
          </>
        )}
      </PageHeader>
      {athletes.length === 0 ? (
        <Empty title="No athletes yet">
          <Link href="/app/athletes" className="font-semibold text-accent">Add your roster</Link> first.
        </Empty>
      ) : (
        <LogSheet
          exercises={exercises.map((e) => ({ id: e.id, name: e.name, unit: e.unit, lowerIsBetter: e.lowerIsBetter }))}
          athletes={athletes.map((a) => ({
            id: a.id,
            name: a.display,
            className: a.className,
            mine: user.role === "teacher" && a.teacherId === user.id,
            gender: a.gender,
            grade: gradeLabel(gradeFor(a.gradYear)),
            sport: a.sport,
            bodyWeight: a.bodyWeight,
          }))}
          bests={bests}
          today={todayISO()}
          focusAthlete={focused?.id}
        />
      )}
    </>
  );
}
