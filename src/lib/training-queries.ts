import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { StaffUser } from "./auth";

export type SectionRow = { id: number; period: string; teacherId: number; teacherName: string };

/** Classes this staff member runs: a coach's own classes, or every class in the school for the admin. */
export async function manageableSections(user: StaffUser, schoolId: number): Promise<SectionRow[]> {
  const rows = await db
    .select({ id: schema.sections.id, period: schema.sections.period, teacherId: schema.teachers.id, teacherName: schema.teachers.name })
    .from(schema.sections)
    .innerJoin(schema.teachers, eq(schema.teachers.id, schema.sections.teacherId))
    .where(
      and(
        eq(schema.teachers.schoolId, schoolId),
        eq(schema.sections.active, true),
        eq(schema.teachers.active, true),
        user.role === "teacher" ? eq(schema.teachers.id, user.id) : undefined,
      ),
    )
    .orderBy(asc(schema.teachers.name), asc(schema.sections.period));
  return rows;
}

export async function listWorkouts(schoolId: number) {
  return db.execute(sql`
    select w.id, w.title, w.notes, w.created_by as "createdBy", w.updated_at as "updatedAt",
      (select count(*)::int from workout_items i where i.workout_id = w.id) as items,
      (select max(a.date)::text from workout_assignments a where a.workout_id = w.id) as "lastScheduled"
    from workouts w where w.school_id = ${schoolId}
    order by w.updated_at desc
  `) as unknown as Promise<{ id: number; title: string; notes: string; createdBy: string; updatedAt: string; items: number; lastScheduled: string | null }[]>;
}

export async function getWorkout(id: number, schoolId: number) {
  const [w] = await db.select().from(schema.workouts).where(and(eq(schema.workouts.id, id), eq(schema.workouts.schoolId, schoolId)));
  if (!w) return null;
  const items = await db.select().from(schema.workoutItems).where(eq(schema.workoutItems.workoutId, id)).orderBy(asc(schema.workoutItems.position));
  return { ...w, items };
}

export type CalendarEntry = { id: number; date: string; sectionId: number; workoutId: number; title: string };

export async function assignmentsBetween(sectionIds: number[], from: string, to: string): Promise<CalendarEntry[]> {
  if (!sectionIds.length) return [];
  return db
    .select({
      id: schema.assignments.id,
      date: schema.assignments.date,
      sectionId: schema.assignments.sectionId,
      workoutId: schema.assignments.workoutId,
      title: schema.workouts.title,
    })
    .from(schema.assignments)
    .innerJoin(schema.workouts, eq(schema.workouts.id, schema.assignments.workoutId))
    .where(and(inArray(schema.assignments.sectionId, sectionIds), gte(schema.assignments.date, from), lte(schema.assignments.date, to)))
    .orderBy(asc(schema.assignments.date), asc(schema.assignments.id));
}

/** Best result per athlete for each lift (the max that % loads come from). */
export async function maxesFor(athleteIds: number[], exerciseIds: number[]) {
  const map = new Map<string, number>();
  if (!athleteIds.length || !exerciseIds.length) return map;
  const rows = (await db.execute(sql`
    select r.athlete_id as a, r.exercise_id as e, max(r.value)::float8 as v
    from results r join exercises e on e.id = r.exercise_id and e.unit = 'lb'
    where r.athlete_id in (${sql.join(athleteIds.map((x) => sql`${x}`), sql`, `)})
      and r.exercise_id in (${sql.join(exerciseIds.map((x) => sql`${x}`), sql`, `)})
    group by r.athlete_id, r.exercise_id
  `)) as unknown as { a: number; e: number; v: number }[];
  for (const r of rows) map.set(`${r.a}:${r.e}`, r.v);
  return map;
}

type Item = typeof schema.workoutItems.$inferSelect;
export type DayWorkout = { assignmentId: number; workoutId: number; title: string; notes: string; items: (Item & { exerciseName: string | null; exerciseSlug: string | null })[] };

async function workoutsForAssignments(rows: { id: number; workoutId: number }[]): Promise<DayWorkout[]> {
  if (!rows.length) return [];
  const wIds = [...new Set(rows.map((r) => r.workoutId))];
  const ws = await db.select().from(schema.workouts).where(inArray(schema.workouts.id, wIds));
  const items = await db
    .select({ item: schema.workoutItems, exerciseName: schema.exercises.name, exerciseSlug: schema.exercises.slug })
    .from(schema.workoutItems)
    .leftJoin(schema.exercises, eq(schema.exercises.id, schema.workoutItems.exerciseId))
    .where(inArray(schema.workoutItems.workoutId, wIds))
    .orderBy(asc(schema.workoutItems.position));
  return rows.map((r) => {
    const w = ws.find((x) => x.id === r.workoutId)!;
    return {
      assignmentId: r.id,
      workoutId: w.id,
      title: w.title,
      notes: w.notes,
      items: items.filter((x) => x.item.workoutId === w.id).map((x) => ({ ...x.item, exerciseName: x.exerciseName, exerciseSlug: x.exerciseSlug })),
    };
  });
}

/** Everything a coach needs to run a class on a day. */
export async function sessionData(sectionId: number, date: string) {
  const asg = await db
    .select({ id: schema.assignments.id, workoutId: schema.assignments.workoutId })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.sectionId, sectionId), eq(schema.assignments.date, date)))
    .orderBy(asc(schema.assignments.id));
  const workouts = await workoutsForAssignments(asg);
  const roster = await db
    .select({ id: schema.athletes.id, display: schema.athletes.display, gender: schema.athletes.gender, gradYear: schema.athletes.gradYear })
    .from(schema.athletes)
    .where(and(eq(schema.athletes.sectionId, sectionId), eq(schema.athletes.active, true)))
    .orderBy(asc(schema.athletes.display));
  const ids = roster.map((r) => r.id);
  const exIds = [...new Set(workouts.flatMap((w) => w.items.map((i) => i.exerciseId).filter((x): x is number => !!x)))];
  const [maxes, att, chk, logs] = await Promise.all([
    maxesFor(ids, exIds),
    ids.length
      ? db.select().from(schema.attendance).where(and(eq(schema.attendance.sectionId, sectionId), eq(schema.attendance.date, date)))
      : [],
    ids.length ? db.select().from(schema.checkins).where(and(inArray(schema.checkins.athleteId, ids), eq(schema.checkins.date, date))) : [],
    asg.length
      ? db
          .select({ athleteId: schema.setLogs.athleteId, n: sql<number>`count(*)::int` })
          .from(schema.setLogs)
          .where(inArray(schema.setLogs.assignmentId, asg.map((a) => a.id)))
          .groupBy(schema.setLogs.athleteId)
      : [],
  ]);
  return { workouts, roster, maxes, attendance: att, checkins: chk, loggedSets: new Map(logs.map((l) => [l.athleteId, l.n])) };
}

/** A student's workouts for a day, with their own maxes and what they've logged. */
export async function studentDay(athleteId: number, sectionId: number | null, date: string) {
  const asg = sectionId
    ? await db
        .select({ id: schema.assignments.id, workoutId: schema.assignments.workoutId })
        .from(schema.assignments)
        .where(and(eq(schema.assignments.sectionId, sectionId), eq(schema.assignments.date, date)))
        .orderBy(asc(schema.assignments.id))
    : [];
  const workouts = await workoutsForAssignments(asg);
  const exIds = [...new Set(workouts.flatMap((w) => w.items.map((i) => i.exerciseId).filter((x): x is number => !!x)))];
  const [maxes, logs] = await Promise.all([
    maxesFor([athleteId], exIds),
    asg.length
      ? db.select().from(schema.setLogs).where(and(eq(schema.setLogs.athleteId, athleteId), inArray(schema.setLogs.assignmentId, asg.map((a) => a.id))))
      : [],
  ]);
  return { workouts, maxes, logs };
}

/** Upcoming and recent workout days for a student's class. */
export async function studentSchedule(sectionId: number | null, from: string, to: string) {
  if (!sectionId) return [];
  return assignmentsBetween([sectionId], from, to);
}

export async function announcementsFor(schoolId: number, sectionId: number | null, limit = 10) {
  return db
    .select({ id: schema.announcements.id, body: schema.announcements.body, author: schema.announcements.author, createdAt: schema.announcements.createdAt, sectionId: schema.announcements.sectionId })
    .from(schema.announcements)
    .where(
      and(
        eq(schema.announcements.schoolId, schoolId),
        sectionId ? or(isNull(schema.announcements.sectionId), eq(schema.announcements.sectionId, sectionId)) : isNull(schema.announcements.sectionId),
      ),
    )
    .orderBy(desc(schema.announcements.createdAt))
    .limit(limit);
}

export async function checkinFor(athleteId: number, date: string) {
  const [c] = await db.select().from(schema.checkins).where(and(eq(schema.checkins.athleteId, athleteId), eq(schema.checkins.date, date)));
  return c ?? null;
}

/** Today's check-ins across a set of classes, lowest readiness first. */
export async function readinessToday(sectionIds: number[], date: string) {
  if (!sectionIds.length) return [];
  return db
    .select({ athleteId: schema.athletes.id, display: schema.athletes.display, sectionId: schema.athletes.sectionId, readiness: schema.checkins.readiness, note: schema.checkins.note })
    .from(schema.checkins)
    .innerJoin(schema.athletes, eq(schema.athletes.id, schema.checkins.athleteId))
    .where(and(inArray(schema.athletes.sectionId, sectionIds), eq(schema.checkins.date, date)))
    .orderBy(asc(schema.checkins.readiness));
}

/** Attendance totals per student over a range (for the student page and reports). */
export async function attendanceSummary(athleteId: number) {
  const rows = (await db.execute(sql`
    select status, count(*)::int as n from attendance where athlete_id = ${athleteId} group by status
  `)) as unknown as { status: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<"present" | "absent" | "tardy" | "excused", number>>;
}
