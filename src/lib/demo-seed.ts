import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildDemoData } from "./demo";
import { encPw, hashPw } from "./passwords";
import { recomputeSchoolPrs } from "./queries";
import { todayISO } from "./format";
import { addDays, loadFor, parseScheme, readinessScore, weekdayOf } from "./training";
import { maxesFor } from "./training-queries";

/** Every sample student signs in with this password. */
export const SAMPLE_STUDENT_PASSWORD = "sample";

/** Creates "Sample Coach" with classes P1/P3/P5/P7 and 48 fictional students with test history. */
export async function seedSampleData(schoolId: number, coachPassword: string, enteredBy: string) {
  const exercises = await db.select().from(schema.exercises);
  const { athletes, results } = buildDemoData(exercises);
  const [t] = await db
    .insert(schema.teachers)
    .values({ schoolId, name: "Sample Coach", pwHash: hashPw(coachPassword), pwEnc: encPw(coachPassword), isDemo: true })
    .returning();
  const secs = await db.insert(schema.sections).values(["P1", "P3", "P5", "P7"].map((period) => ({ teacherId: t.id, period }))).returning();
  const taken = new Set<string>();
  const kidPw = hashPw(SAMPLE_STUDENT_PASSWORD);
  const kidEnc = encPw(SAMPLE_STUDENT_PASSWORD);
  const inserted = await db
    .insert(schema.athletes)
    .values(
      athletes.map((a, i) => {
        let display = `${a.first} ${a.lastPart}.`;
        for (let n = 2; taken.has(display); n++) display = `${a.first} ${a.lastPart}. (${n})`;
        taken.add(display);
        return { ...a, display, schoolId, sectionId: secs[Math.floor(i / 2) % secs.length].id, pwHash: kidPw, pwEnc: kidEnc, isDemo: true };
      }),
    )
    .returning({ id: schema.athletes.id });
  const rows = results.map((r) => ({
    schoolId,
    athleteId: inserted[r.athleteIndex].id,
    exerciseId: r.exerciseId,
    value: r.value,
    bodyWeight: r.bodyWeight,
    testedOn: r.testedOn,
    enteredBy,
  }));
  for (let i = 0; i < rows.length; i += 500) await db.insert(schema.results).values(rows.slice(i, i + 500));
  await recomputeSchoolPrs(schoolId);
  await ensureSampleTraining(schoolId, t.id, t.name);
  return t;
}

const SAMPLE_WORKOUTS: { title: string; notes: string; items: { name: string; slug?: string; scheme: string; notes?: string }[] }[] = [
  {
    title: "Lower Body A",
    notes: "Warm up: 5 min bike, leg swings, 2 empty-bar sets.",
    items: [
      { name: "Back Squat", slug: "back-squat", scheme: "3x5 @ 75%", notes: "Depth: hip crease below the knee." },
      { name: "Romanian Deadlift", scheme: "3x8" },
      { name: "Walking Lunge", scheme: "3x10", notes: "10 each leg." },
      { name: "Plank", scheme: "3x30s" },
    ],
  },
  {
    title: "Upper Body A",
    notes: "Spotters on every bench set.",
    items: [
      { name: "Bench Press", slug: "bench-press", scheme: "5@65, 5@75, 5+@85", notes: "Last set: as many good reps as you can." },
      { name: "Pull-Ups", scheme: "3x8" },
      { name: "DB Row", scheme: "3x10" },
    ],
  },
  {
    title: "Power + Total Body",
    notes: "Bar speed first. Stop a set if reps slow down.",
    items: [
      { name: "Power Clean", slug: "power-clean", scheme: "5x3 @ 70%" },
      { name: "Deadlift", slug: "deadlift", scheme: "3x5 @ 70%" },
      { name: "Box Jump", scheme: "4x3" },
      { name: "Med Ball Slam", scheme: "3x8" },
    ],
  },
];

/** Deterministic pseudo-random 0..1 from a few integers, so re-seeding gives the same picture. */
function noise(...n: number[]) {
  let h = 2166136261;
  for (const x of n) h = Math.imul(h ^ x, 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Sample workouts on the calendar for the sample coach's classes, from last week through two weeks out,
 * plus today's check-ins, recent attendance, logged sets and an announcement. Runs on every deploy so the
 * sample calendar always has "today" filled in. Everything is insert-if-missing.
 */
export async function ensureSampleTraining(schoolId: number, teacherId: number, coachName: string) {
  const today = todayISO();
  const exercises = await db.select().from(schema.exercises);
  const bySlug = new Map(exercises.map((e) => [e.slug, e.id]));

  let workouts = await db.select().from(schema.workouts).where(and(eq(schema.workouts.schoolId, schoolId), eq(schema.workouts.isDemo, true)));
  if (!workouts.length) {
    for (const w of SAMPLE_WORKOUTS) {
      const [row] = await db.insert(schema.workouts).values({ schoolId, title: w.title, notes: w.notes, createdBy: coachName, isDemo: true }).returning();
      await db.insert(schema.workoutItems).values(
        w.items.map((it, position) => {
          const parsed = parseScheme(it.scheme);
          return {
            workoutId: row.id,
            position,
            name: it.name,
            exerciseId: it.slug ? (bySlug.get(it.slug) ?? null) : null,
            scheme: it.scheme,
            sets: "sets" in parsed ? parsed.sets : [],
            notes: it.notes ?? "",
          };
        }),
      );
      workouts.push(row);
    }
  }
  workouts = SAMPLE_WORKOUTS.map((s) => workouts.find((w) => w.title === s.title)).filter((w) => !!w);
  if (!workouts.length) return;

  const sections = await db.select().from(schema.sections).where(eq(schema.sections.teacherId, teacherId));
  if (!sections.length) return;

  // Weekdays from a week ago to two weeks out; each class rotates Lower / Upper / Power.
  const plan: { workoutId: number; sectionId: number; date: string }[] = [];
  for (let d = -7; d <= 14; d++) {
    const date = addDays(today, d);
    const wd = weekdayOf(date);
    if ((wd === 0 || wd === 6) && d !== 0) continue; // keep today even on a weekend so the demo has a session
    sections.forEach((s, si) => plan.push({ workoutId: workouts[(d + 21 + si) % workouts.length].id, sectionId: s.id, date }));
  }
  await db.insert(schema.assignments).values(plan).onConflictDoNothing();

  const athletes = await db
    .select({ id: schema.athletes.id, sectionId: schema.athletes.sectionId })
    .from(schema.athletes)
    .where(and(eq(schema.athletes.schoolId, schoolId), eq(schema.athletes.isDemo, true), inArray(schema.athletes.sectionId, sections.map((s) => s.id))));
  if (!athletes.length) return;

  // Today's check-ins for about two thirds of the students (a few feeling rough, so the coach view has something to flag).
  const checkins = athletes
    .filter((a) => noise(a.id, 1) < 0.68)
    .map((a) => {
      const low = noise(a.id, 2) < 0.12;
      const v = (k: number) => Math.max(1, Math.min(5, Math.round((low ? 1.6 : 3.6) + noise(a.id, k) * 1.6)));
      const vals = { sleep: v(3), energy: v(4), soreness: v(5), stress: v(6) };
      return { schoolId, athleteId: a.id, date: today, ...vals, readiness: readinessScore(vals), note: low ? "Didn't sleep much." : "" };
    });
  if (checkins.length) await db.insert(schema.checkins).values(checkins).onConflictDoNothing();

  // Past sessions: attendance and logged sets.
  const past = await db
    .select()
    .from(schema.assignments)
    .where(and(inArray(schema.assignments.sectionId, sections.map((s) => s.id)), inArray(schema.assignments.date, plan.filter((p) => p.date < today).map((p) => p.date))));
  if (!past.length) return;
  const items = await db.select().from(schema.workoutItems).where(inArray(schema.workoutItems.workoutId, workouts.map((w) => w.id)));
  const maxes = await maxesFor(athletes.map((a) => a.id), [...new Set(items.map((i) => i.exerciseId).filter((x): x is number => !!x))]);

  const att: (typeof schema.attendance.$inferInsert)[] = [];
  const logs: (typeof schema.setLogs.$inferInsert)[] = [];
  for (const asg of past) {
    for (const a of athletes.filter((x) => x.sectionId === asg.sectionId)) {
      const r = noise(a.id, Number(asg.date.replaceAll("-", "")));
      const status = r < 0.06 ? "absent" : r < 0.1 ? "tardy" : r < 0.12 ? "excused" : "present";
      att.push({ sectionId: asg.sectionId, athleteId: a.id, date: asg.date, status });
      if (status === "absent" || status === "excused" || r > 0.85) continue; // some forget to log
      for (const it of items.filter((i) => i.workoutId === asg.workoutId)) {
        it.sets.forEach((set, setIndex) => {
          const target = loadFor(it.exerciseId ? maxes.get(`${a.id}:${it.exerciseId}`) : null, set.pct);
          const reps = parseInt(set.reps, 10);
          logs.push({
            assignmentId: asg.id,
            athleteId: a.id,
            itemId: it.id,
            setIndex,
            weight: target,
            reps: Number.isFinite(reps) ? reps + (set.reps.endsWith("+") ? Math.floor(noise(a.id, asg.id) * 4) : 0) : null,
          });
        });
      }
    }
  }
  for (let i = 0; i < att.length; i += 500) await db.insert(schema.attendance).values(att.slice(i, i + 500)).onConflictDoNothing();
  for (let i = 0; i < logs.length; i += 500) await db.insert(schema.setLogs).values(logs.slice(i, i + 500)).onConflictDoNothing();

  const [hasPost] = await db.select({ id: schema.announcements.id }).from(schema.announcements).where(eq(schema.announcements.authorTeacherId, teacherId)).limit(1);
  if (!hasPost) {
    await db.insert(schema.announcements).values([
      { schoolId, sectionId: null, author: coachName, authorTeacherId: teacherId, body: "Max-out week is coming up. Do your daily check-in before class so I can plan your loads." },
      { schoolId, sectionId: sections[0].id, author: coachName, authorTeacherId: teacherId, body: "P1: we're on the turf Friday for sprints and jumps. Bring shoes." },
    ]);
  }
}

/** Make sure a school has the sample coach and students, with known passwords. Safe to run on every deploy. */
export async function ensureSampleLogins(schoolId: number, coachPassword: string) {
  const [coach] = await db
    .select()
    .from(schema.teachers)
    .where(and(eq(schema.teachers.schoolId, schoolId), eq(schema.teachers.isDemo, true)))
    .limit(1);
  if (!coach) return { created: true, coach: await seedSampleData(schoolId, coachPassword, "Sample data") };
  await ensureSampleTraining(schoolId, coach.id, coach.name);
  // Keep the published sample passwords stable even if the data was loaded from Settings.
  await db.update(schema.teachers).set({ pwHash: hashPw(coachPassword), pwEnc: encPw(coachPassword), active: true }).where(eq(schema.teachers.id, coach.id));
  await db
    .update(schema.athletes)
    .set({ pwHash: hashPw(SAMPLE_STUDENT_PASSWORD), pwEnc: encPw(SAMPLE_STUDENT_PASSWORD) })
    .where(and(eq(schema.athletes.schoolId, schoolId), eq(schema.athletes.isDemo, true)));
  return { created: false, coach };
}
