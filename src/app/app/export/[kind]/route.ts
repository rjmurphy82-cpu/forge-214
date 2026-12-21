import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { requireSchool } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { todayISO } from "@/lib/format";
import { manageableSections } from "@/lib/training-queries";

// CSV downloads for spreadsheets, Smartabase-style athlete management systems, or district reporting.
// Students appear only as first name + last initial, the same as everywhere else in Forge 214.
const KINDS = ["results", "workout-logs", "checkins", "attendance", "velocity"] as const;
type Kind = (typeof KINDS)[number];

export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!KINDS.includes(kind as Kind)) return new Response("Not found", { status: 404 });
  const { user, school } = await requireSchool();
  // Wellness, attendance and workout logs: a coach gets their own classes; the admin gets the whole school.
  const sections = await manageableSections(user, school.id);
  const ids = sections.length ? sql.join(sections.map((s) => sql`${s.id}`), sql`, `) : sql`null`;
  const mine: SQL = sql`a.section_id in (${ids})`;

  let header: string[] = [];
  let q: SQL;
  switch (kind as Kind) {
    case "results":
      header = ["date", "athlete", "grad_year", "class", "exercise", "value", "unit", "body_weight", "is_pr", "entered_by"];
      q = sql`select r.tested_on::text, a.display, a.grad_year, se.period, e.name, r.value::float8, e.unit, r.body_weight::float8, r.is_pr, r.entered_by
              from results r join athletes a on a.id = r.athlete_id join exercises e on e.id = r.exercise_id left join sections se on se.id = a.section_id
              where r.school_id = ${school.id} order by r.tested_on desc, a.display`;
      break;
    case "workout-logs":
      header = ["date", "athlete", "class", "workout", "exercise", "set", "weight_lb", "reps", "bar_speed_mps"];
      q = sql`select wa.date::text, a.display, se.period, w.title, wi.name, sl.set_index + 1, sl.weight::float8, sl.reps, sl.velocity::float8
              from set_logs sl join athletes a on a.id = sl.athlete_id join workout_assignments wa on wa.id = sl.assignment_id
              join workouts w on w.id = wa.workout_id join workout_items wi on wi.id = sl.item_id left join sections se on se.id = a.section_id
              where a.school_id = ${school.id} and ${mine} order by wa.date desc, a.display, wi.position, sl.set_index`;
      break;
    case "checkins":
      header = ["date", "athlete", "class", "sleep", "energy", "soreness", "stress", "readiness", "note"];
      q = sql`select c.date::text, a.display, se.period, c.sleep, c.energy, c.soreness, c.stress, c.readiness, c.note
              from checkins c join athletes a on a.id = c.athlete_id left join sections se on se.id = a.section_id
              where c.school_id = ${school.id} and ${mine} order by c.date desc, a.display`;
      break;
    case "attendance":
      header = ["date", "athlete", "class", "status"];
      q = sql`select at.date::text, a.display, se.period, at.status
              from attendance at join athletes a on a.id = at.athlete_id join sections se on se.id = at.section_id
              where a.school_id = ${school.id} and at.section_id in (${ids}) order by at.date desc, se.period, a.display`;
      break;
    case "velocity":
      header = ["date", "athlete", "exercise", "load_lb", "reps", "mean_mps", "peak_mps", "peak_power_w", "source"];
      q = sql`select v.date::text, a.display, e.name, v.load::float8, v.reps, v.mean_velocity::float8, v.peak_velocity::float8, v.peak_power, v.source
              from vbt_sets v join athletes a on a.id = v.athlete_id join exercises e on e.id = v.exercise_id
              where v.school_id = ${school.id}
              union all
              select wa.date::text, a.display, e.name, sl.weight::float8, sl.reps, sl.velocity::float8, null, null, 'workout log'
              from set_logs sl join athletes a on a.id = sl.athlete_id join workout_assignments wa on wa.id = sl.assignment_id
              join workout_items wi on wi.id = sl.item_id join exercises e on e.id = wi.exercise_id
              where a.school_id = ${school.id} and sl.velocity is not null
              order by 1 desc, 2`;
      break;
  }
  const rows = (await db.execute(q)) as unknown as Record<string, string | number | null>[];
  const csv = toCsv(header, rows.map((r) => Object.values(r) as (string | number | null)[]));
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="forge214-${school.slug}-${kind}-${todayISO()}.csv"`,
      "cache-control": "no-store",
    },
  });
}
