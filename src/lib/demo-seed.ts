import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildDemoData } from "./demo";
import { encPw, hashPw } from "./passwords";
import { recomputeSchoolPrs } from "./queries";
import { todayISO } from "./format";
import { addDays, loadFor, parseScheme, readinessScore, weekdayOf } from "./training";
import { maxesFor } from "./training-queries";
import { MVT } from "./vbt";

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

const SPEED_DAY = {
  title: "Speed Day (VBT)",
  notes: "Bar sensors on squat and bench. Stop the set if speed drops more than 20%.",
  items: [
    { name: "Back Squat", slug: "back-squat", scheme: "4x3 @ 0.8 m/s", notes: "Pick the weight that moves at about 0.8 m/s." },
    { name: "Bench Press", slug: "bench-press", scheme: "4x3 @ 0.8 m/s" },
    { name: "Box Jump", scheme: "3x3" },
  ],
};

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

  const createWorkout = async (w: (typeof SAMPLE_WORKOUTS)[number]) => {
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
    return row;
  };
  let workouts = await db.select().from(schema.workouts).where(and(eq(schema.workouts.schoolId, schoolId), eq(schema.workouts.isDemo, true)));
  if (!workouts.length) for (const w of SAMPLE_WORKOUTS) workouts.push(await createWorkout(w));
  const speedDay = workouts.find((w) => w.title === SPEED_DAY.title) ?? (await createWorkout(SPEED_DAY));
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
  // A velocity-based session for P1 tomorrow, unless one is already on the calendar.
  const [speedSoon] = await db
    .select({ id: schema.assignments.id })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.workoutId, speedDay.id), gte(schema.assignments.date, today), lte(schema.assignments.date, addDays(today, 14))))
    .limit(1);
  if (!speedSoon) await db.insert(schema.assignments).values({ workoutId: speedDay.id, sectionId: sections[0].id, date: addDays(today, 1) }).onConflictDoNothing();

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

  await ensureSampleVelocity(schoolId, athletes.map((a) => a.id), today, bySlug);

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

/** Bar-speed history for sample athletes: four sessions on squat, bench and power clean, built from a believable profile. */
async function ensureSampleVelocity(schoolId: number, athleteIds: number[], today: string, bySlug: Map<string, number>) {
  const [has] = await db.select({ id: schema.vbtSets.id }).from(schema.vbtSets).where(and(eq(schema.vbtSets.schoolId, schoolId), eq(schema.vbtSets.source, "Sample data"))).limit(1);
  if (has || !athleteIds.length) return;
  const lifts = [
    { slug: "back-squat", v0: 1.75, mvt: MVT["back-squat"] },
    { slug: "bench-press", v0: 1.65, mvt: MVT["bench-press"] },
    { slug: "power-clean", v0: 2.0, mvt: 0.95 }, // clean speeds stay high; no estimated max shown for it
  ].filter((l) => bySlug.has(l.slug));
  const maxes = await maxesFor(athleteIds, lifts.map((l) => bySlug.get(l.slug)!));
  const rows: (typeof schema.vbtSets.$inferInsert)[] = [];
  const sessions = [-33, -26, -12, -5];
  for (const a of athleteIds) {
    for (const [li, l] of lifts.entries()) {
      const exId = bySlug.get(l.slug)!;
      const max = maxes.get(`${a}:${exId}`);
      if (!max) continue;
      const true1rm = max * (0.97 + noise(a, li, 7) * 0.14); // speed says some are stronger than their last test, some weaker
      for (const [si, d] of sessions.entries()) {
        const date = addDays(today, d);
        const tired = si === sessions.length - 1 && noise(a, li, 9) < 0.18;
        const pcts = [0.5, 0.6, 0.7, 0.8, 0.8];
        pcts.forEach((p, k) => {
          const load = Math.max(45, Math.round((max * p) / 5) * 5);
          let v = l.v0 - (l.v0 - l.mvt) * (load / true1rm);
          v += (noise(a, li, si, k) - 0.5) * 0.06;
          if (tired) v *= 0.9;
          if (k === pcts.length - 1) v *= 1 - (0.04 + noise(a, li, si, 11) * (tired ? 0.25 : 0.12)); // last set at the top weight is slower
          rows.push({
            schoolId,
            athleteId: a,
            exerciseId: exId,
            date,
            load,
            reps: l.slug === "power-clean" ? 2 : 3,
            meanVelocity: Math.round(Math.max(0.12, v) * 100) / 100,
            peakVelocity: Math.round(Math.max(0.2, v * 1.45) * 100) / 100,
            source: "Sample data",
            enteredBy: "Sample data",
          });
        });
      }
    }
  }
  for (let i = 0; i < rows.length; i += 500) await db.insert(schema.vbtSets).values(rows.slice(i, i + 500));
}
