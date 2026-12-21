import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildDemoData } from "./demo";
import { encPw, hashPw } from "./passwords";
import { recomputeSchoolPrs } from "./queries";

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
  return t;
}

/** Make sure a school has the sample coach and students, with known passwords. Safe to run on every deploy. */
export async function ensureSampleLogins(schoolId: number, coachPassword: string) {
  const [coach] = await db
    .select()
    .from(schema.teachers)
    .where(and(eq(schema.teachers.schoolId, schoolId), eq(schema.teachers.isDemo, true)))
    .limit(1);
  if (!coach) return { created: true, coach: await seedSampleData(schoolId, coachPassword, "Sample data") };
  // Keep the published sample passwords stable even if the data was loaded from Settings.
  await db.update(schema.teachers).set({ pwHash: hashPw(coachPassword), pwEnc: encPw(coachPassword), active: true }).where(eq(schema.teachers.id, coach.id));
  await db
    .update(schema.athletes)
    .set({ pwHash: hashPw(SAMPLE_STUDENT_PASSWORD), pwEnc: encPw(SAMPLE_STUDENT_PASSWORD) })
    .where(and(eq(schema.athletes.schoolId, schoolId), eq(schema.athletes.isDemo, true)));
  return { created: false, coach };
}
