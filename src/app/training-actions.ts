"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { assertSectionManageable, requireSchool, requireStudent } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { addDays, isIsoDate, parseScheme, readinessScore } from "@/lib/training";

const refreshAll = () => revalidatePath("/", "layout");
export type ActionResult = { error?: string; ok?: string; id?: number };

/* ---------- Workouts ---------- */

const ItemInput = z.object({
  name: z.string().trim().min(1, "Every line needs an exercise name.").max(80),
  exerciseId: z.number().int().positive().nullable(),
  scheme: z.string().max(200),
  notes: z.string().max(300),
});
const WorkoutInput = z.object({
  id: z.number().int().positive().nullable(),
  title: z.string().trim().min(1, "Give the workout a name.").max(80),
  notes: z.string().max(1000),
  items: z.array(ItemInput).min(1, "Add at least one exercise.").max(30),
});

export async function saveWorkout(raw: z.input<typeof WorkoutInput>): Promise<ActionResult> {
  const { user, school } = await requireSchool();
  const p = WorkoutInput.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0].message };
  const input = p.data;
  const parsed = [];
  for (const [i, it] of input.items.entries()) {
    const r = parseScheme(it.scheme);
    if ("error" in r) return { error: `Line ${i + 1} (${it.name}): ${r.error}` };
    if (r.sets.some((s) => s.pct !== null) && !it.exerciseId) return { error: `Line ${i + 1} (${it.name}): pick which max the % comes from.` };
    parsed.push({ ...it, sets: r.sets });
  }
  let id = input.id;
  if (id) {
    const [w] = await db.select().from(schema.workouts).where(and(eq(schema.workouts.id, id), eq(schema.workouts.schoolId, school.id)));
    if (!w) return { error: "Workout not found." };
    await db.update(schema.workouts).set({ title: input.title, notes: input.notes, updatedAt: new Date() }).where(eq(schema.workouts.id, id));
    // Keep item ids stable where possible so logged sets stay attached.
    const old = await db.select().from(schema.workoutItems).where(eq(schema.workoutItems.workoutId, id));
    for (const [pos, it] of parsed.entries()) {
      const prev = old[pos];
      const values = { position: pos, name: it.name, exerciseId: it.exerciseId, scheme: it.scheme.trim(), sets: it.sets, notes: it.notes };
      if (prev) await db.update(schema.workoutItems).set(values).where(eq(schema.workoutItems.id, prev.id));
      else await db.insert(schema.workoutItems).values({ workoutId: id, ...values });
    }
    const extra = old.slice(parsed.length).map((o) => o.id);
    if (extra.length) await db.delete(schema.workoutItems).where(inArray(schema.workoutItems.id, extra));
  } else {
    const [w] = await db.insert(schema.workouts).values({ schoolId: school.id, title: input.title, notes: input.notes, createdBy: user.name }).returning();
    id = w.id;
    await db.insert(schema.workoutItems).values(
      parsed.map((it, pos) => ({ workoutId: w.id, position: pos, name: it.name, exerciseId: it.exerciseId, scheme: it.scheme.trim(), sets: it.sets, notes: it.notes })),
    );
  }
  refreshAll();
  return { ok: "Saved.", id };
}

export async function duplicateWorkout(id: number) {
  const { user, school } = await requireSchool();
  const [w] = await db.select().from(schema.workouts).where(and(eq(schema.workouts.id, id), eq(schema.workouts.schoolId, school.id)));
  if (!w) throw new Error("Workout not found");
  const items = await db.select().from(schema.workoutItems).where(eq(schema.workoutItems.workoutId, id));
  const [copy] = await db.insert(schema.workouts).values({ schoolId: school.id, title: `${w.title} (copy)`.slice(0, 80), notes: w.notes, createdBy: user.name }).returning();
  if (items.length)
    await db
      .insert(schema.workoutItems)
      .values(items.map((i) => ({ workoutId: copy.id, position: i.position, name: i.name, exerciseId: i.exerciseId, scheme: i.scheme, sets: i.sets, notes: i.notes })));
  refreshAll();
  redirect(`/app/workouts/${copy.id}`);
}

export async function deleteWorkout(id: number) {
  const { school } = await requireSchool();
  await db.delete(schema.workouts).where(and(eq(schema.workouts.id, id), eq(schema.workouts.schoolId, school.id)));
  refreshAll();
  redirect("/app/workouts");
}

const ScheduleInput = z.object({
  workoutId: z.number().int().positive(),
  sectionIds: z.array(z.number().int().positive()).min(1, "Pick at least one class."),
  date: z.string().refine(isIsoDate, "Pick a date."),
  weeks: z.number().int().min(1).max(16),
});

/** Put a workout on the calendar for one or more classes, optionally repeating weekly. */
export async function scheduleWorkout(raw: z.input<typeof ScheduleInput>): Promise<ActionResult> {
  const { user, school } = await requireSchool();
  const p = ScheduleInput.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0].message };
  const { workoutId, sectionIds, date, weeks } = p.data;
  const [w] = await db.select().from(schema.workouts).where(and(eq(schema.workouts.id, workoutId), eq(schema.workouts.schoolId, school.id)));
  if (!w) return { error: "Workout not found." };
  for (const s of sectionIds) {
    const row = await assertSectionManageable(s, user).catch((e: Error) => ({ error: e.message }));
    if ("error" in row) return { error: row.error };
    if (row.schoolId !== school.id) return { error: "That class is at another school." };
  }
  const rows = sectionIds.flatMap((sectionId) => Array.from({ length: weeks }, (_, k) => ({ workoutId, sectionId, date: addDays(date, 7 * k) })));
  await db.insert(schema.assignments).values(rows).onConflictDoNothing();
  refreshAll();
  return { ok: `Scheduled ${rows.length} class day${rows.length === 1 ? "" : "s"}.` };
}

export async function unschedule(assignmentId: number) {
  const { user } = await requireSchool();
  const [a] = await db.select().from(schema.assignments).where(eq(schema.assignments.id, assignmentId));
  if (!a) return;
  await assertSectionManageable(a.sectionId, user);
  await db.delete(schema.assignments).where(eq(schema.assignments.id, assignmentId));
  refreshAll();
}

/* ---------- Attendance ---------- */

const STATUSES = ["present", "absent", "tardy", "excused"] as const;

export async function saveAttendance(sectionId: number, date: string, entries: { athleteId: number; status: (typeof STATUSES)[number] }[]): Promise<ActionResult> {
  const { user } = await requireSchool();
  await assertSectionManageable(sectionId, user);
  if (!isIsoDate(date)) return { error: "Bad date." };
  const ok = entries.filter((e) => STATUSES.includes(e.status));
  const roster = await db.select({ id: schema.athletes.id }).from(schema.athletes).where(eq(schema.athletes.sectionId, sectionId));
  const allowed = new Set(roster.map((r) => r.id));
  for (const e of ok) {
    if (!allowed.has(e.athleteId)) continue;
    await db
      .insert(schema.attendance)
      .values({ sectionId, athleteId: e.athleteId, date, status: e.status })
      .onConflictDoUpdate({ target: [schema.attendance.athleteId, schema.attendance.sectionId, schema.attendance.date], set: { status: e.status, updatedAt: new Date() } });
  }
  refreshAll();
  return { ok: "Attendance saved." };
}

/* ---------- Announcements ---------- */

export async function postAnnouncement(_: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const { user, school } = await requireSchool();
  const body = String(fd.get("body") ?? "").trim();
  const target = String(fd.get("target") ?? "school");
  if (!body) return { error: "Write a message first." };
  if (body.length > 1000) return { error: "Keep it under 1,000 characters." };
  let sectionId: number | null = null;
  if (target !== "school") {
    sectionId = Number(target);
    const row = await assertSectionManageable(sectionId, user);
    if (row.schoolId !== school.id) return { error: "That class is at another school." };
  }
  await db.insert(schema.announcements).values({
    schoolId: school.id,
    sectionId,
    author: user.name,
    authorTeacherId: user.role === "teacher" ? user.id : null,
    body,
  });
  refreshAll();
  return { ok: "Posted." };
}

export async function deleteAnnouncement(id: number) {
  const { user, school } = await requireSchool();
  const [a] = await db.select().from(schema.announcements).where(and(eq(schema.announcements.id, id), eq(schema.announcements.schoolId, school.id)));
  if (!a) return;
  if (user.role === "teacher" && a.authorTeacherId !== user.id) throw new Error("Only the coach who posted it can remove it.");
  await db.delete(schema.announcements).where(eq(schema.announcements.id, id));
  refreshAll();
}

/* ---------- Students: logging and check-ins ---------- */

const LogInput = z.object({
  assignmentId: z.number().int().positive(),
  sets: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        setIndex: z.number().int().min(0).max(29),
        weight: z.number().min(0).max(1500).nullable(),
        reps: z.number().int().min(0).max(300).nullable(),
        velocity: z.number().min(0.05).max(4).nullable().optional(),
      }),
    )
    .max(400),
});

export async function saveSetLogs(raw: z.input<typeof LogInput>): Promise<ActionResult> {
  const me = await requireStudent();
  const p = LogInput.safeParse(raw);
  if (!p.success) return { error: "Check the numbers: weight up to 1,500 lb, reps up to 300, bar speed 0.05 to 4 m/s." };
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, me.id));
  const [asg] = await db.select().from(schema.assignments).where(eq(schema.assignments.id, p.data.assignmentId));
  if (!asg || !a.sectionId || asg.sectionId !== a.sectionId) return { error: "That workout isn't assigned to your class." };
  const items = await db.select({ id: schema.workoutItems.id }).from(schema.workoutItems).where(eq(schema.workoutItems.workoutId, asg.workoutId));
  const valid = new Set(items.map((i) => i.id));
  for (const s of p.data.sets) {
    if (!valid.has(s.itemId)) continue;
    const velocity = s.velocity ?? null;
    if (s.weight === null && s.reps === null && velocity === null) {
      await db
        .delete(schema.setLogs)
        .where(and(eq(schema.setLogs.assignmentId, asg.id), eq(schema.setLogs.athleteId, me.id), eq(schema.setLogs.itemId, s.itemId), eq(schema.setLogs.setIndex, s.setIndex)));
      continue;
    }
    await db
      .insert(schema.setLogs)
      .values({ assignmentId: asg.id, athleteId: me.id, itemId: s.itemId, setIndex: s.setIndex, weight: s.weight, reps: s.reps, velocity })
      .onConflictDoUpdate({
        target: [schema.setLogs.assignmentId, schema.setLogs.athleteId, schema.setLogs.itemId, schema.setLogs.setIndex],
        set: { weight: s.weight, reps: s.reps, velocity, updatedAt: new Date() },
      });
  }
  refreshAll();
  return { ok: "Workout saved." };
}

const Score = z.coerce.number().int().min(1).max(5);

export async function submitCheckin(_: ActionResult | undefined, fd: FormData): Promise<ActionResult> {
  const me = await requireStudent();
  const p = z
    .object({ sleep: Score, energy: Score, soreness: Score, stress: Score, note: z.string().max(280) })
    .safeParse({ sleep: fd.get("sleep"), energy: fd.get("energy"), soreness: fd.get("soreness"), stress: fd.get("stress"), note: String(fd.get("note") ?? "").trim() });
  if (!p.success) return { error: "Answer all four questions." };
  const v = p.data;
  const date = todayISO();
  const readiness = readinessScore(v);
  await db
    .insert(schema.checkins)
    .values({ schoolId: me.schoolId, athleteId: me.id, date, ...v, readiness })
    .onConflictDoUpdate({ target: [schema.checkins.athleteId, schema.checkins.date], set: { ...v, readiness } });
  refreshAll();
  return { ok: "Thanks! Check-in saved." };
}
