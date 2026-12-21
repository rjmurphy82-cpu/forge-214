import "server-only";
import { redirect } from "next/navigation";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { pwVersion } from "./passwords";
import { readSelectedSchoolId, readSession } from "./session";

export type CurrentUser =
  | { role: "admin"; id: 0; name: string; schoolId: null }
  | { role: "teacher"; id: number; name: string; schoolId: number }
  | { role: "student"; id: number; name: string; schoolId: number };

/** Verify the cookie against the database so a reset password or removed account is signed out right away. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const s = await readSession();
  if (!s) return null;
  if (s.r === "a") {
    const pw = process.env.ADMIN_PASSWORD || "";
    return pw && s.v === pwVersion("admin:" + pw) ? { role: "admin", id: 0, name: "District admin", schoolId: null } : null;
  }
  if (s.r === "t") {
    const [t] = await db.select().from(schema.teachers).where(eq(schema.teachers.id, s.id));
    return t && t.active && pwVersion(t.pwHash) === s.v ? { role: "teacher", id: t.id, name: t.name, schoolId: t.schoolId } : null;
  }
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, s.id));
  return a && a.active && pwVersion(a.pwHash) === s.v ? { role: "student", id: a.id, name: a.display, schoolId: a.schoolId } : null;
}

export type StaffUser = Exclude<CurrentUser, { role: "student" }>;

/** Coaches and the district admin. Students are sent to their own page. */
export async function requireStaff(): Promise<StaffUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.role === "student") redirect("/me");
  return u;
}

export async function requireAdmin() {
  const u = await requireStaff();
  if (u.role !== "admin") redirect("/app");
  return u;
}

export async function requireStudent() {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.role !== "student") redirect("/app");
  return u;
}

/** The school a coach or admin is working in. Coaches are locked to their own school. */
export async function requireSchool() {
  const user = await requireStaff();
  let schoolId = user.role === "teacher" ? user.schoolId : await readSelectedSchoolId();
  let [school] = schoolId ? await db.select().from(schema.schools).where(eq(schema.schools.id, schoolId)) : [];
  if (!school && user.role === "admin") {
    [school] = await db.select().from(schema.schools).orderBy(asc(schema.schools.sortOrder)).limit(1);
    schoolId = school?.id ?? null;
  }
  if (!school) redirect("/login");
  return { user, school };
}

export async function assertAthleteInSchool(athleteId: number, schoolId: number) {
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, athleteId));
  if (!a || a.schoolId !== schoolId) throw new Error("Student not found");
  return a;
}

/** Coaches may manage only their own classes; the admin may manage any. */
export async function assertSectionManageable(sectionId: number, user: StaffUser) {
  const [row] = (await db.execute(sql`
    select se.id, se.teacher_id as "teacherId", t.school_id as "schoolId" from sections se join teachers t on t.id = se.teacher_id where se.id = ${sectionId}
  `)) as unknown as { id: number; teacherId: number; schoolId: number }[];
  if (!row) throw new Error("Class not found");
  if (user.role === "teacher" && row.teacherId !== user.id) throw new Error("That class belongs to another coach.");
  return row;
}

// Login rate limits, as in the stock sim: 8 wrong passwords per account per 15 minutes,
// and a much higher per-network limit since a whole school shares one address.
export async function checkRate(keys: string[]) {
  const rows = (await db.execute(sql`
    select k, count(*)::int as n from login_fail
    where k in (${sql.join(keys.map((k) => sql`${k}`), sql`, `)}) and at > now() - interval '15 minutes'
    group by k
  `)) as unknown as { k: string; n: number }[];
  return !rows.some((r) => r.n >= (r.k.startsWith("ip:") ? 150 : 8));
}
export async function noteFail(keys: string[]) {
  for (const k of keys) await db.insert(schema.loginFail).values({ k });
  await db.execute(sql`delete from login_fail where at < now() - interval '1 day'`);
}
export async function clearFails(key: string) {
  await db.execute(sql`delete from login_fail where k = ${key}`);
}
