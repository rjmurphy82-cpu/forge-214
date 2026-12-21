import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Unit } from "./format";
import { TOTAL_LIFTS, WEIGHT_CLASSES } from "./config";

export type Gender = "M" | "F";

export type BoardFilters = {
  gender: Gender;
  grade?: number | null; // 9-12, grade at time of the test
  weightClass?: string | null; // e.g. "165" (up to 165) or "275+" (above 275)
  schoolYear?: number | null; // spring year, e.g. 2027 for 2026-27
  limit?: number;
};

export type BoardRow = {
  resultId: number;
  athleteId: number;
  display: string;
  gradYear: number;
  value: number;
  testedOn: string;
  bodyWeight: number | null;
};

const gradeExpr = sql`(12 - (a.grad_year - (extract(year from r.tested_on)::int + case when extract(month from r.tested_on) >= 7 then 1 else 0 end)))`;
const yearExpr = sql`(extract(year from r.tested_on)::int + case when extract(month from r.tested_on) >= 7 then 1 else 0 end)`;

function weightClassBounds(gender: Gender, wc: string): [number, number] | null {
  const classes = WEIGHT_CLASSES[gender];
  if (wc.endsWith("+")) return [Number(wc.slice(0, -1)), 10000];
  const top = Number(wc);
  const idx = classes.indexOf(top);
  if (idx === -1) return null;
  return [idx === 0 ? 0 : classes[idx - 1], top];
}

export async function getSchoolBySlug(slug: string) {
  const [s] = await db.select().from(schema.schools).where(eq(schema.schools.slug, slug));
  return s ?? null;
}

export async function listSchools() {
  return db.select().from(schema.schools).orderBy(asc(schema.schools.sortOrder));
}

export async function listExercises() {
  return db.select().from(schema.exercises).orderBy(asc(schema.exercises.sortOrder));
}

/** Top athletes for one exercise (one row per athlete: their best qualifying result). */
export async function leaderboard(schoolId: number, exerciseId: number, f: BoardFilters): Promise<BoardRow[]> {
  const [ex] = await db.select().from(schema.exercises).where(eq(schema.exercises.id, exerciseId));
  if (!ex) return [];
  const dir = ex.lowerIsBetter ? sql`asc` : sql`desc`;
  const conds = [sql`r.school_id = ${schoolId}`, sql`r.exercise_id = ${exerciseId}`, sql`a.gender = ${f.gender}`];
  if (f.grade) conds.push(sql`${gradeExpr} = ${f.grade}`);
  if (f.schoolYear) conds.push(sql`${yearExpr} = ${f.schoolYear}`);
  if (f.weightClass) {
    const b = weightClassBounds(f.gender, f.weightClass);
    if (b) conds.push(sql`coalesce(r.body_weight, a.body_weight) > ${b[0]} and coalesce(r.body_weight, a.body_weight) <= ${b[1]}`);
  }
  const where = sql.join(conds, sql` and `);
  const rows = await db.execute(sql`
    select * from (
      select distinct on (r.athlete_id)
        r.id as "resultId", r.athlete_id as "athleteId", a.display,
        a.grad_year as "gradYear", r.value::float8 as value, r.tested_on::text as "testedOn",
        coalesce(r.body_weight, a.body_weight)::float8 as "bodyWeight"
      from results r join athletes a on a.id = r.athlete_id
      where ${where}
      order by r.athlete_id, r.value ${dir}, r.tested_on asc
    ) best
    order by value ${dir}, "testedOn" asc
    limit ${f.limit ?? 10}
  `);
  return rows as unknown as BoardRow[];
}

export type RecordRow = {
  exerciseId: number;
  name: string;
  shortName: string;
  unit: Unit;
  gender: Gender;
  athleteId: number;
  display: string;
  gradYear: number;
  value: number;
  testedOn: string;
};

/** The single best mark per exercise and gender. */
export async function schoolRecords(schoolId: number): Promise<RecordRow[]> {
  const rows = await db.execute(sql`
    select distinct on (e.id, a.gender)
      e.id as "exerciseId", e.name, e.short_name as "shortName", e.unit, a.gender,
      a.id as "athleteId", a.display, a.grad_year as "gradYear",
      r.value::float8 as value, r.tested_on::text as "testedOn"
    from results r
    join athletes a on a.id = r.athlete_id
    join exercises e on e.id = r.exercise_id
    where r.school_id = ${schoolId}
    order by e.id, a.gender,
      case when e.lower_is_better then r.value end asc,
      case when not e.lower_is_better then r.value end desc,
      r.tested_on asc
  `);
  return rows as unknown as RecordRow[];
}

export type RecentPr = {
  resultId: number;
  athleteId: number;
  display: string;
  gradYear: number;
  gender: Gender;
  exerciseName: string;
  shortName: string;
  unit: Unit;
  lowerIsBetter: boolean;
  value: number;
  previousBest: number;
  testedOn: string;
};

export async function recentPrs(schoolId: number, days = 14, limit = 20): Promise<RecentPr[]> {
  const rows = await db.execute(sql`
    select r.id as "resultId", a.id as "athleteId", a.display,
      a.grad_year as "gradYear", a.gender, e.name as "exerciseName", e.short_name as "shortName", e.unit,
      e.lower_is_better as "lowerIsBetter", r.value::float8 as value, r.previous_best::float8 as "previousBest",
      r.tested_on::text as "testedOn"
    from results r
    join athletes a on a.id = r.athlete_id
    join exercises e on e.id = r.exercise_id
    where r.school_id = ${schoolId} and r.is_pr and r.tested_on >= (current_date - ${days}::int)
    order by r.tested_on desc,
      row_number() over (partition by r.tested_on, r.exercise_id order by (r.value - r.previous_best) / nullif(r.previous_best, 0) * case when e.lower_is_better then -1 else 1 end desc),
      e.sort_order
    limit ${limit}
  `);
  return rows as unknown as RecentPr[];
}

export type TotalRow = {
  athleteId: number;
  display: string;
  gradYear: number;
  total: number;
  lifts: Record<string, number>;
};

/** Best squat + bench + clean (or whatever TOTAL_LIFTS lists), only for athletes with all three. */
export async function powerTotals(schoolId: number, gender: Gender, limit = 10): Promise<TotalRow[]> {
  const slugs = sql.join(TOTAL_LIFTS.map((s) => sql`${s}`), sql`, `);
  const rows = (await db.execute(sql`
    with best as (
      select r.athlete_id, e.slug, max(r.value)::float8 as best
      from results r join exercises e on e.id = r.exercise_id
      where r.school_id = ${schoolId} and e.slug in (${slugs})
      group by r.athlete_id, e.slug
    )
    select a.id as "athleteId", a.display, a.grad_year as "gradYear",
      sum(b.best)::float8 as total, json_object_agg(b.slug, b.best) as lifts
    from best b join athletes a on a.id = b.athlete_id
    where a.gender = ${gender}
    group by a.id
    having count(*) = ${TOTAL_LIFTS.length}
    order by total desc
    limit ${limit}
  `)) as unknown as TotalRow[];
  return rows;
}

export type AthletePr = {
  exerciseId: number;
  name: string;
  unit: Unit;
  lowerIsBetter: boolean;
  value: number;
  testedOn: string;
  attempts: number;
};

export async function athletePrs(athleteId: number): Promise<AthletePr[]> {
  const rows = await db.execute(sql`
    select distinct on (e.id) e.id as "exerciseId", e.name, e.unit, e.lower_is_better as "lowerIsBetter",
      r.value::float8 as value, r.tested_on::text as "testedOn",
      (select count(*)::int from results r2 where r2.athlete_id = r.athlete_id and r2.exercise_id = e.id) as attempts
    from results r join exercises e on e.id = r.exercise_id
    where r.athlete_id = ${athleteId}
    order by e.id,
      case when e.lower_is_better then r.value end asc,
      case when not e.lower_is_better then r.value end desc,
      r.tested_on asc
  `);
  return (rows as unknown as AthletePr[]).sort((a, b) => a.exerciseId - b.exerciseId);
}

export async function athleteHistory(athleteId: number) {
  const rows = await db.execute(sql`
    select r.id, r.exercise_id as "exerciseId", e.name as "exerciseName", e.unit, e.lower_is_better as "lowerIsBetter",
      r.value::float8 as value, r.tested_on::text as "testedOn", r.is_pr as "isPr",
      r.previous_best::float8 as "previousBest", r.body_weight::float8 as "bodyWeight", r.notes
    from results r join exercises e on e.id = r.exercise_id
    where r.athlete_id = ${athleteId}
    order by r.tested_on desc, r.id desc
  `);
  return rows as unknown as {
    id: number;
    exerciseId: number;
    exerciseName: string;
    unit: Unit;
    lowerIsBetter: boolean;
    value: number;
    testedOn: string;
    isPr: boolean;
    previousBest: number | null;
    bodyWeight: number | null;
    notes: string;
  }[];
}

export async function dashboardStats(schoolId: number) {
  const [row] = (await db.execute(sql`
    select
      (select count(*)::int from athletes where school_id = ${schoolId} and active) as athletes,
      (select count(*)::int from results where school_id = ${schoolId} and tested_on >= current_date - 30) as results30,
      (select count(*)::int from results where school_id = ${schoolId} and is_pr and tested_on >= current_date - 30) as prs30,
      (select count(*)::int from results where school_id = ${schoolId} and is_pr) as prsAll
  `)) as unknown as { athletes: number; results30: number; prs30: number; prsall: number }[];
  return row;
}

export async function topPrGetters(schoolId: number, days = 30, limit = 5) {
  const rows = await db.execute(sql`
    select a.id as "athleteId", a.display, a.grad_year as "gradYear",
      a.gender, count(*)::int as prs
    from results r join athletes a on a.id = r.athlete_id
    where r.school_id = ${schoolId} and r.is_pr and r.tested_on >= current_date - ${days}::int
    group by a.id
    order by prs desc, a.display asc
    limit ${limit}
  `);
  return rows as unknown as { athleteId: number; display: string; gradYear: number; gender: Gender; prs: number }[];
}

/** Recompute PR flags (in date order) for one athlete+exercise, or for a whole school. */
export async function recomputePrs(athleteId: number, exerciseId: number) {
  await recompute(sql`r.athlete_id = ${athleteId} and r.exercise_id = ${exerciseId}`);
}

export async function recomputeSchoolPrs(schoolId: number) {
  await recompute(sql`r.school_id = ${schoolId}`);
}

async function recompute(where: ReturnType<typeof sql>) {
  await db.execute(sql`
    with ordered as (
      select r.id, r.value, e.lower_is_better as lower,
        case when e.lower_is_better then min(r.value) over w else max(r.value) over w end as prev_best
      from results r join exercises e on e.id = r.exercise_id
      where ${where}
      window w as (partition by r.athlete_id, r.exercise_id order by r.tested_on, r.id
                   rows between unbounded preceding and 1 preceding)
    ), flagged as (
      select id, prev_best,
        (prev_best is not null and case when lower then value < prev_best else value > prev_best end) as pr
      from ordered
    )
    update results set is_pr = f.pr, previous_best = case when f.pr then f.prev_best else null end
    from flagged f where results.id = f.id
  `);
}

/** Classes at a school, for pickers. Coaches see their own first. */
export async function schoolSections(schoolId: number, onlyTeacherId?: number) {
  const rows = (await db.execute(sql`
    select se.id, se.period, t.id as "teacherId", t.name as teacher
    from sections se join teachers t on t.id = se.teacher_id
    where t.school_id = ${schoolId} and t.active and se.active
      ${onlyTeacherId ? sql`and t.id = ${onlyTeacherId}` : sql``}
    order by t.name, se.period
  `)) as unknown as { id: number; period: string; teacherId: number; teacher: string }[];
  return rows.map((r) => ({ ...r, label: `${r.teacher} · ${r.period}` }));
}

/** Where a student ranks at their school (same gender) for each lift they've tested. */
export async function athleteRanks(athleteId: number) {
  const rows = await db.execute(sql`
    with me as (select id, school_id, gender, grad_year from athletes where id = ${athleteId}),
    best as (
      select r.exercise_id, r.athlete_id, a.grad_year,
        case when bool_or(e.lower_is_better) then min(r.value) else max(r.value) end as v,
        bool_or(e.lower_is_better) as lower
      from results r join athletes a on a.id = r.athlete_id join exercises e on e.id = r.exercise_id, me
      where r.school_id = me.school_id and a.gender = me.gender
      group by r.exercise_id, r.athlete_id, a.grad_year
    )
    select b.exercise_id as "exerciseId",
      (select count(*)::int from best o where o.exercise_id = b.exercise_id and (case when b.lower then o.v < b.v else o.v > b.v end)) + 1 as rank,
      (select count(*)::int from best o where o.exercise_id = b.exercise_id) as "of",
      (select count(*)::int from best o where o.exercise_id = b.exercise_id and o.grad_year = b.grad_year and (case when b.lower then o.v < b.v else o.v > b.v end)) + 1 as "classRank",
      (select count(*)::int from best o where o.exercise_id = b.exercise_id and o.grad_year = b.grad_year) as "classOf"
    from best b where b.athlete_id = ${athleteId}
  `);
  return rows as unknown as { exerciseId: number; rank: number; of: number; classRank: number; classOf: number }[];
}
