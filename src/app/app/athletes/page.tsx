import Link from "next/link";
import { sql } from "drizzle-orm";
import { createAthlete } from "@/app/actions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AthleteFields, gradYearOptions } from "@/components/athlete-fields";
import { AthleteTable, type AthleteRow } from "@/components/athlete-table";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { requireSchool } from "@/lib/auth";
import { formatDate, gradeFor, gradeLabel } from "@/lib/format";
import { schoolSections } from "@/lib/queries";

export const instant = false;
export const metadata = { title: "Students" };

export default async function AthletesPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const { user, school } = await requireSchool();
  const sp = await searchParams;
  const raw = (await db.execute(sql`
    select a.id, a.display, a.gender, a.grad_year as "gradYear", a.sport, a.body_weight::float8 as "bodyWeight", a.active,
      coalesce(t.name || ' · ' || se.period, 'No class') as "className", t.id as "teacherId",
      count(r.id) filter (where r.is_pr)::int as prs, max(r.tested_on)::text as "lastTested"
    from athletes a
    left join sections se on se.id = a.section_id left join teachers t on t.id = se.teacher_id
    left join results r on r.athlete_id = a.id
    where a.school_id = ${school.id}
    group by a.id, t.id, se.id
    order by a.display
  `)) as unknown as (Omit<AthleteRow, "grade" | "mine"> & { teacherId: number | null })[];
  const rows: AthleteRow[] = raw.map((r) => ({
    ...r,
    mine: user.role === "teacher" && r.teacherId === user.id,
    grade: gradeLabel(gradeFor(r.gradYear)),
    lastTested: r.lastTested ? formatDate(r.lastTested, { month: "short", day: "numeric" }) : null,
  }));
  const sections = await schoolSections(school.id, user.role === "teacher" ? user.id : undefined);

  return (
    <>
      <PageHeader eyebrow={school.shortName} title="Students">
        Names show as first name and last initial only. Click a student for PRs, history and their password.
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div>{rows.length ? <AthleteTable rows={rows} isCoach={user.role === "teacher"} /> : <Empty title="No students yet">Add one here, or load the roster spreadsheet on the Classes page.</Empty>}</div>
        <section className="card h-fit p-5">
          <h2 className="mb-4 font-display text-xl font-bold uppercase">Add a student</h2>
          {sections.length ? (
            <ActionForm action={createAthlete} resetOnSuccess>
              <AthleteFields gradYears={gradYearOptions()} sections={sections} defaultSection={Number(sp.section) || undefined} />
              <SubmitButton className="btn-primary w-full">Add student</SubmitButton>
            </ActionForm>
          ) : (
            <p className="text-sm text-ink/60">
              Students belong to a class. <Link href="/app/classes" className="font-semibold text-accent">Set up a class first →</Link>
            </p>
          )}
        </section>
      </div>
    </>
  );
}
