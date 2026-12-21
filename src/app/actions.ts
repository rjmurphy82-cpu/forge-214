"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import {
  assertAthleteInSchool,
  assertSectionManageable,
  checkRate,
  clearFails,
  noteFail,
  requireAdmin,
  requireSchool,
  requireStaff,
} from "@/lib/auth";
import { buildDemoData } from "@/lib/demo";
import { checkPw, encPw, hashPw, newPassword } from "@/lib/passwords";
import { recomputePrs, recomputeSchoolPrs } from "@/lib/queries";
import { displayFor, importRoster, periodName, RosterError, type RosterPreview } from "@/lib/roster";
import { clearSession, setSelectedSchoolId, setSession } from "@/lib/session";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const refreshAll = () => revalidatePath("/", "layout");

/* ---------- Sign in (same flow as the 214 stock sim) ---------- */

export type DirSection = { id: number; period: string; students: { id: number; name: string }[] };

/** Classes and student names for one teacher. Names appear only after a teacher is picked. */
export async function teacherDirectory(teacherId: number): Promise<{ sections: DirSection[] }> {
  const rows = (await db.execute(sql`
    select se.id as sec, se.period, a.id, a.display as name from sections se
    join teachers t on t.id = se.teacher_id
    left join athletes a on a.section_id = se.id and a.active
    where t.id = ${Number(teacherId) || 0} and t.active and se.active
    order by se.period, a.display
  `)) as unknown as { sec: number; period: string; id: number | null; name: string | null }[];
  const secs = new Map<number, DirSection>();
  for (const r of rows) {
    if (!secs.has(r.sec)) secs.set(r.sec, { id: r.sec, period: r.period, students: [] });
    if (r.id) secs.get(r.sec)!.students.push({ id: r.id, name: r.name! });
  }
  return { sections: [...secs.values()].filter((s) => s.students.length) };
}

export async function signIn(input: { kind: "student" | "teacher" | "admin"; id?: number; password: string }): Promise<{ error: string } | { to: string }> {
  const raw = String(input.password || "");
  const pw = raw.trim().toLowerCase();
  const h = await headers();
  const net = "ip:" + (h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "local");
  if (input.kind === "admin") {
    const real = process.env.ADMIN_PASSWORD || "";
    if (!real) return { error: "ADMIN_PASSWORD is not set in Vercel yet." };
    if (!(await checkRate(["adm", net]))) return { error: "Too many tries. Wait 15 minutes." };
    if (raw !== real) {
      await noteFail(["adm", net]);
      return { error: "That password isn’t right." };
    }
    await clearFails("adm");
    await setSession("a", 0, "admin:" + real);
    return { to: "/app" };
  }
  const id = Number(input.id) || 0;
  const key = (input.kind === "teacher" ? "tch:" : "stu:") + id;
  if (!(await checkRate([key, net]))) return { error: "Too many tries. Wait 15 minutes, or ask your coach to reset your password." };
  const [row] =
    input.kind === "teacher"
      ? await db.select({ id: schema.teachers.id, pwHash: schema.teachers.pwHash, active: schema.teachers.active }).from(schema.teachers).where(eq(schema.teachers.id, id))
      : await db.select({ id: schema.athletes.id, pwHash: schema.athletes.pwHash, active: schema.athletes.active }).from(schema.athletes).where(eq(schema.athletes.id, id));
  // Generated passwords are lowercase; a password someone set with capitals still works as typed.
  const ok = row && row.active && (checkPw(pw, row.pwHash) || checkPw(raw.trim(), row.pwHash));
  if (!ok) {
    await noteFail([key, net]);
    return { error: input.kind === "teacher" ? "That password isn’t right." : "That password isn’t right. Check with your coach if you forgot it." };
  }
  await clearFails(key);
  if (input.kind === "teacher") {
    await db.update(schema.teachers).set({ lastLogin: new Date() }).where(eq(schema.teachers.id, id));
    await setSession("t", id, row.pwHash);
    return { to: "/app" };
  }
  await db.update(schema.athletes).set({ lastLogin: new Date() }).where(eq(schema.athletes.id, id));
  await setSession("s", id, row.pwHash);
  return { to: "/me" };
}

export async function logout() {
  await clearSession();
  redirect("/login");
}

export async function switchSchool(fd: FormData) {
  await requireAdmin();
  const id = num(fd, "schoolId");
  if (id) await setSelectedSchoolId(id);
  refreshAll();
  redirect("/app");
}

/* ---------- Students ---------- */

const athleteSchema = z.object({
  first: z.string().min(1).max(40),
  last: z.string().max(60),
  gender: z.enum(["M", "F"]),
  gradYear: z.number().int().min(2000).max(2100),
  bodyWeight: z.number().positive().max(600).nullable(),
  sport: z.string().max(40),
  sectionId: z.number().int().positive(),
});

function readAthlete(fd: FormData) {
  return athleteSchema.safeParse({
    first: str(fd, "first"),
    last: str(fd, "last"),
    gender: str(fd, "gender"),
    gradYear: num(fd, "gradYear") ?? 0,
    bodyWeight: num(fd, "bodyWeight"),
    sport: str(fd, "sport"),
    sectionId: num(fd, "sectionId") ?? 0,
  });
}

export async function createAthlete(_: FormState, fd: FormData): Promise<FormState> {
  const { user, school } = await requireSchool();
  const p = readAthlete(fd);
  if (!p.success || !p.data.last) return { error: "First name, last name, class, gender and grad year are required." };
  try {
    const sec = await assertSectionManageable(p.data.sectionId, user);
    if (sec.schoolId !== school.id) return { error: "Pick a class at this school." };
  } catch (e) {
    return { error: (e as Error).message };
  }
  const name = await displayFor(school.id, p.data.first, p.data.last);
  const pw = newPassword();
  await db.insert(schema.athletes).values({
    schoolId: school.id,
    sectionId: p.data.sectionId,
    ...name,
    gender: p.data.gender,
    gradYear: p.data.gradYear,
    bodyWeight: p.data.bodyWeight,
    sport: p.data.sport,
    pwHash: hashPw(pw),
    pwEnc: encPw(pw),
  });
  refreshAll();
  return { ok: `Added ${name.display}. Their password is ${pw} (also on the class sign-in slips).` };
}

export async function updateAthlete(_: FormState, fd: FormData): Promise<FormState> {
  const { user, school } = await requireSchool();
  const id = num(fd, "id")!;
  const a = await assertAthleteInSchool(id, school.id);
  const p = readAthlete(fd);
  if (!p.success) return { error: "First name, class, gender and grad year are required." };
  try {
    await assertSectionManageable(p.data.sectionId, user);
  } catch (e) {
    return { error: (e as Error).message };
  }
  let name = { first: a.first, lastPart: a.lastPart, display: a.display };
  const lastPart = str(fd, "lastPart").replace(/\.$/, "");
  if (p.data.first !== a.first || lastPart !== a.lastPart) {
    name = { first: p.data.first, lastPart, display: `${p.data.first} ${lastPart}.` };
    const [clash] = await db.select({ id: schema.athletes.id }).from(schema.athletes).where(and(eq(schema.athletes.schoolId, school.id), eq(schema.athletes.display, name.display)));
    if (clash && clash.id !== id) return { error: `${name.display} is already used at this school. Add another letter of the last name.` };
  }
  await db
    .update(schema.athletes)
    .set({ ...name, gender: p.data.gender, gradYear: p.data.gradYear, bodyWeight: p.data.bodyWeight, sport: p.data.sport, sectionId: p.data.sectionId, active: fd.get("active") === "on" })
    .where(eq(schema.athletes.id, id));
  refreshAll();
  return { ok: "Saved." };
}

export async function deleteAthlete(fd: FormData) {
  const { school } = await requireSchool();
  const id = num(fd, "id")!;
  await assertAthleteInSchool(id, school.id);
  await db.delete(schema.athletes).where(eq(schema.athletes.id, id));
  refreshAll();
  redirect("/app/athletes");
}

export async function resetAthletePassword(_: FormState, fd: FormData): Promise<FormState> {
  const { school } = await requireSchool();
  const id = num(fd, "id")!;
  const a = await assertAthleteInSchool(id, school.id);
  const pw = newPassword();
  await db.update(schema.athletes).set({ pwHash: hashPw(pw), pwEnc: encPw(pw) }).where(eq(schema.athletes.id, id));
  await clearFails("stu:" + id);
  refreshAll();
  return { ok: `New password for ${a.display}: ${pw}` };
}

/* ---------- Classes & coaches ---------- */

export async function newClassPasswords(fd: FormData) {
  const user = await requireStaff();
  const sectionId = num(fd, "sectionId")!;
  await assertSectionManageable(sectionId, user);
  const kids = await db.select({ id: schema.athletes.id }).from(schema.athletes).where(and(eq(schema.athletes.sectionId, sectionId), eq(schema.athletes.active, true)));
  for (const k of kids) {
    const pw = newPassword();
    await db.update(schema.athletes).set({ pwHash: hashPw(pw), pwEnc: encPw(pw) }).where(eq(schema.athletes.id, k.id));
  }
  refreshAll();
  redirect(`/print/slips?section=${sectionId}`);
}

export async function renameClass(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireStaff();
  const sectionId = num(fd, "sectionId")!;
  await assertSectionManageable(sectionId, user);
  const period = periodName(str(fd, "period"));
  if (!period) return { error: "Enter a class name like P3." };
  await db.update(schema.sections).set({ period }).where(eq(schema.sections.id, sectionId));
  refreshAll();
  return { ok: "Renamed." };
}

export async function addClass(_: FormState, fd: FormData): Promise<FormState> {
  const { user, school } = await requireSchool();
  const teacherId = user.role === "teacher" ? user.id : num(fd, "teacherId");
  const period = periodName(str(fd, "period"));
  if (!teacherId || !period) return { error: "Pick a coach and enter a period like P3." };
  const [t] = await db.select().from(schema.teachers).where(eq(schema.teachers.id, teacherId));
  if (!t || t.schoolId !== school.id) return { error: "Coach not found at this school." };
  const [dupe] = await db.select().from(schema.sections).where(and(eq(schema.sections.teacherId, teacherId), eq(schema.sections.period, period)));
  if (dupe) return { error: `${t.name} already has ${period}.` };
  await db.insert(schema.sections).values({ teacherId, period });
  refreshAll();
  return { ok: `Added ${t.name} · ${period}.` };
}

export async function addTeacher(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const { school } = await requireSchool();
  const name = str(fd, "name").replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) return { error: "Enter the coach's name as it should appear on sign-in (for example, Coach Murphy)." };
  const [dupe] = await db.select().from(schema.teachers).where(and(eq(schema.teachers.schoolId, school.id), eq(schema.teachers.name, name)));
  if (dupe) return { error: `${name} already has an account at ${school.shortName}.` };
  const pw = newPassword();
  const [t] = await db.insert(schema.teachers).values({ schoolId: school.id, name, pwHash: hashPw(pw), pwEnc: encPw(pw) }).returning();
  const period = periodName(str(fd, "period"));
  if (period) await db.insert(schema.sections).values({ teacherId: t.id, period });
  refreshAll();
  return { ok: `${name} can sign in with ${pw}` };
}

export async function resetTeacherPassword(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = num(fd, "id")!;
  const pw = newPassword();
  const [t] = await db.update(schema.teachers).set({ pwHash: hashPw(pw), pwEnc: encPw(pw) }).where(eq(schema.teachers.id, id)).returning();
  await clearFails("tch:" + id);
  refreshAll();
  return { ok: `New password for ${t?.name}: ${pw}` };
}

export async function removeTeacher(fd: FormData) {
  await requireAdmin();
  const id = num(fd, "id")!;
  await db.update(schema.teachers).set({ active: false }).where(eq(schema.teachers.id, id));
  refreshAll();
}

export async function previewOrImportRoster(_: unknown, fd: FormData): Promise<{ error?: string; preview?: RosterPreview; committed?: boolean }> {
  await requireAdmin();
  const text = String(fd.get("csv") ?? "");
  const commit = fd.get("commit") === "1";
  try {
    const preview = await importRoster(text, commit);
    if (commit) refreshAll();
    return { preview, committed: commit };
  } catch (e) {
    if (e instanceof RosterError) return { error: e.message };
    throw e;
  }
}

/* ---------- Results ---------- */

export async function logResults(_: FormState, fd: FormData): Promise<FormState> {
  const { user, school } = await requireSchool();
  const exerciseId = num(fd, "exerciseId");
  const testedOn = str(fd, "testedOn");
  if (!exerciseId || !/^\d{4}-\d{2}-\d{2}$/.test(testedOn)) return { error: "Pick a lift and a date." };
  const entries: { athleteId: number; value: number; bodyWeight: number | null }[] = [];
  for (const [k, v] of fd.entries()) {
    const m = /^value-(\d+)$/.exec(k);
    if (!m) continue;
    const s = String(v).trim();
    const value = Number(s);
    if (s === "" || !Number.isFinite(value) || value <= 0) continue;
    const bw = num(fd, `bw-${m[1]}`);
    entries.push({ athleteId: Number(m[1]), value, bodyWeight: bw && bw > 0 && bw < 600 ? bw : null });
  }
  if (!entries.length) return { error: "Enter at least one result." };
  const [ex] = await db.select().from(schema.exercises).where(eq(schema.exercises.id, exerciseId));
  if (!ex) return { error: "Pick a lift." };
  // Catch typos before they land on the record board (a 999 lb squat, a 0.5 second 40).
  const LIMITS = { lb: [5, 1100], in: [1, 160], sec: [1, 120], reps: [1, 300] } as const;
  const [lo, hi] = LIMITS[ex.unit];
  const off = entries.filter((e) => e.value < lo || e.value > hi);
  if (off.length) return { error: `${off.length} result${off.length === 1 ? " looks" : "s look"} off for ${ex.name} (expected ${lo}–${hi} ${ex.unit}). Fix and save again.` };
  const owned = await db
    .select({ id: schema.athletes.id })
    .from(schema.athletes)
    .where(and(eq(schema.athletes.schoolId, school.id), inArray(schema.athletes.id, entries.map((e) => e.athleteId))));
  const ok = new Set(owned.map((o) => o.id));
  const valid = entries.filter((e) => ok.has(e.athleteId));
  await db.insert(schema.results).values(
    valid.map((e) => ({ schoolId: school.id, athleteId: e.athleteId, exerciseId, value: e.value, bodyWeight: e.bodyWeight, testedOn, enteredBy: user.name })),
  );
  for (const e of valid) {
    if (e.bodyWeight) await db.update(schema.athletes).set({ bodyWeight: e.bodyWeight }).where(eq(schema.athletes.id, e.athleteId));
    await recomputePrs(e.athleteId, exerciseId);
  }
  const [{ c }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(schema.results)
    .where(and(eq(schema.results.exerciseId, exerciseId), eq(schema.results.testedOn, testedOn), eq(schema.results.isPr, true), inArray(schema.results.athleteId, valid.map((v) => v.athleteId))));
  refreshAll();
  return { ok: `Saved ${valid.length} result${valid.length === 1 ? "" : "s"}. ${c} new PR${c === 1 ? "" : "s"}${c ? "!" : "."}` };
}

export async function deleteResult(fd: FormData) {
  const { school } = await requireSchool();
  const id = num(fd, "id")!;
  const [r] = await db.select().from(schema.results).where(eq(schema.results.id, id));
  if (!r || r.schoolId !== school.id) return;
  await db.delete(schema.results).where(eq(schema.results.id, id));
  await recomputePrs(r.athleteId, r.exerciseId);
  refreshAll();
}

/* ---------- School settings ---------- */

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export async function updateSchool(_: FormState, fd: FormData): Promise<FormState> {
  const { school } = await requireSchool();
  const p = z
    .object({
      name: z.string().min(2),
      shortName: z.string().min(1).max(24),
      mascot: z.string().max(40),
      city: z.string().max(60),
      primaryColor: hex,
      accentColor: hex,
      logoUrl: z.string().regex(/^(https:\/\/|\/)\S+$/).or(z.literal("")),
    })
    .safeParse({
      name: str(fd, "name"),
      shortName: str(fd, "shortName"),
      mascot: str(fd, "mascot"),
      city: str(fd, "city"),
      primaryColor: str(fd, "primaryColor"),
      accentColor: str(fd, "accentColor"),
      logoUrl: str(fd, "logoUrl"),
    });
  if (!p.success) return { error: "Check the fields: colors must be hex like #4b3021 and the logo must be an https:// link." };
  await db.update(schema.schools).set({ ...p.data, logoUrl: p.data.logoUrl || null }).where(eq(schema.schools.id, school.id));
  refreshAll();
  return { ok: "School branding saved." };
}

export async function updateDisplay(_: FormState, fd: FormData): Promise<FormState> {
  const { school } = await requireSchool();
  await db
    .update(schema.schools)
    .set({
      displayConfig: {
        exerciseIds: fd.getAll("exerciseIds").map(Number).filter(Number.isFinite),
        intervalSeconds: Math.min(120, Math.max(5, num(fd, "intervalSeconds") ?? 15)),
        recentDays: Math.min(90, Math.max(1, num(fd, "recentDays") ?? 14)),
        showRecords: fd.get("showRecords") === "on",
        showRecent: fd.get("showRecent") === "on",
        showTotals: fd.get("showTotals") === "on",
        message: str(fd, "message").slice(0, 140),
      },
    })
    .where(eq(schema.schools.id, school.id));
  refreshAll();
  return { ok: "Display settings saved. Screens pick them up within two minutes." };
}

/* ---------- Sample data ---------- */

export async function loadDemoData() {
  const { user, school } = await requireSchool();
  const exercises = await db.select().from(schema.exercises);
  const { athletes, results } = buildDemoData(exercises);
  const pw = newPassword();
  const [t] = await db.insert(schema.teachers).values({ schoolId: school.id, name: "Sample Coach", pwHash: hashPw(pw), pwEnc: encPw(pw), isDemo: true }).returning();
  const secs = await db.insert(schema.sections).values(["P1", "P3", "P5", "P7"].map((period) => ({ teacherId: t.id, period }))).returning();
  const taken = new Set<string>();
  const kidPw = hashPw("sample");
  const kidEnc = encPw("sample");
  const inserted = await db
    .insert(schema.athletes)
    .values(
      athletes.map((a, i) => {
        let display = `${a.first} ${a.lastPart}.`;
        for (let n = 2; taken.has(display); n++) display = `${a.first} ${a.lastPart}. (${n})`;
        taken.add(display);
        return { ...a, display, schoolId: school.id, sectionId: secs[Math.floor(i / 2) % secs.length].id, pwHash: kidPw, pwEnc: kidEnc, isDemo: true };
      }),
    )
    .returning({ id: schema.athletes.id });
  const rows = results.map((r) => ({
    schoolId: school.id,
    athleteId: inserted[r.athleteIndex].id,
    exerciseId: r.exerciseId,
    value: r.value,
    bodyWeight: r.bodyWeight,
    testedOn: r.testedOn,
    enteredBy: user.name,
  }));
  for (let i = 0; i < rows.length; i += 500) await db.insert(schema.results).values(rows.slice(i, i + 500));
  await recomputeSchoolPrs(school.id);
  refreshAll();
  redirect("/app");
}

export async function clearDemoData() {
  const { school } = await requireSchool();
  await db.delete(schema.athletes).where(and(eq(schema.athletes.schoolId, school.id), eq(schema.athletes.isDemo, true)));
  await db.delete(schema.teachers).where(and(eq(schema.teachers.schoolId, school.id), eq(schema.teachers.isDemo, true)));
  refreshAll();
  redirect("/app/settings");
}
