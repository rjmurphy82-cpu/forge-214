import "server-only";
import { inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { VBT_LIFTS, type VPoint } from "./vbt";

/** The lifts a bar sensor is useful for, in display order. */
export async function vbtLifts() {
  const ex = await db.select().from(schema.exercises).where(inArray(schema.exercises.slug, VBT_LIFTS));
  return VBT_LIFTS.map((s) => ex.find((e) => e.slug === s)).filter((e) => !!e);
}

export type VRow = VPoint & { id: number | null; athleteId: number; peak: number | null; power: number | null; source: string; reps: number | null };

/**
 * Every bar-speed set for a lift: sensor imports and coach entries (vbt_sets) plus speeds athletes
 * typed into their workout log (set_logs.velocity). Newest first.
 */
export async function velocityRows(schoolId: number, exerciseId: number, opts: { athleteIds?: number[]; since?: string } = {}): Promise<VRow[]> {
  const ids = opts.athleteIds;
  if (ids && !ids.length) return [];
  const athleteFilter = (col: string) => (ids ? sql`and ${sql.raw(col)} in (${sql.join(ids.map((x) => sql`${x}`), sql`, `)})` : sql``);
  const since = opts.since ?? "1900-01-01";
  const rows = (await db.execute(sql`
    select id, athlete_id as "athleteId", to_char(date, 'YYYY-MM-DD') as date, load::float8 as load, mean_velocity::float8 as v,
           peak_velocity::float8 as peak, peak_power as power, source, reps
    from vbt_sets
    where school_id = ${schoolId} and exercise_id = ${exerciseId} and date >= ${since} ${athleteFilter("athlete_id")}
    union all
    select null::int, sl.athlete_id, to_char(wa.date, 'YYYY-MM-DD'), sl.weight::float8, sl.velocity::float8, null, null, 'workout log', sl.reps
    from set_logs sl
    join workout_items wi on wi.id = sl.item_id
    join workout_assignments wa on wa.id = sl.assignment_id
    join athletes a on a.id = sl.athlete_id
    where a.school_id = ${schoolId} and wi.exercise_id = ${exerciseId} and sl.velocity is not null and sl.weight is not null
      and wa.date >= ${since} ${athleteFilter("sl.athlete_id")}
    order by 3 desc, 4 desc
  `)) as unknown as VRow[];
  return rows;
}

/** Group rows by athlete. */
export function byAthlete(rows: VRow[]) {
  const m = new Map<number, VRow[]>();
  for (const r of rows) {
    const list = m.get(r.athleteId) ?? [];
    list.push(r);
    m.set(r.athleteId, list);
  }
  return m;
}

/** Count of bar-speed sets in a school since a date, for the dashboard tile. */
export async function velocityCount(schoolId: number, since: string) {
  const [r] = (await db.execute(sql`
    select (select count(*) from vbt_sets where school_id = ${schoolId} and date >= ${since})
         + (select count(*) from set_logs sl join workout_assignments wa on wa.id = sl.assignment_id join athletes a on a.id = sl.athlete_id
            where a.school_id = ${schoolId} and sl.velocity is not null and wa.date >= ${since}) as n
  `)) as unknown as { n: string | number }[];
  return Number(r?.n ?? 0);
}
