import Link from "next/link";
import { sql } from "drizzle-orm";
import { addClass, addTeacher, newClassPasswords, removeTeacher, renameClass, resetTeacherPassword } from "@/app/actions";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { RosterImport } from "@/components/roster-import";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/db";
import { requireSchool } from "@/lib/auth";
import { decPw } from "@/lib/passwords";

export const instant = false;
export const metadata = { title: "Classes" };

// Raw SQL queries return timestamps as text, not Date objects.
const ago = (at: string | Date | null) => {
  if (!at) return "never";
  const d = new Date(at);
  const m = Math.round((Date.now() - d.getTime()) / 60000);
  return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} day${Math.round(m / 1440) === 1 ? "" : "s"} ago`;
};

export default async function ClassesPage() {
  const { user, school } = await requireSchool();
  const isAdmin = user.role === "admin";
  const sections = (await db.execute(sql`
    select se.id, se.period, t.id as "teacherId", t.name as teacher,
      count(a.id) filter (where a.active)::int as students,
      count(a.id) filter (where a.active and a.last_login is not null)::int as "signedIn"
    from sections se join teachers t on t.id = se.teacher_id
    left join athletes a on a.section_id = se.id
    where t.school_id = ${school.id} and t.active and se.active
      ${user.role === "teacher" ? sql`and t.id = ${user.id}` : sql``}
    group by se.id, t.id
    order by t.name, se.period
  `)) as unknown as { id: number; period: string; teacherId: number; teacher: string; students: number; signedIn: number }[];
  const coaches = isAdmin
    ? ((await db.execute(sql`
        select id, name, pw_enc as "pwEnc", last_login as "lastLogin", is_demo as "isDemo" from teachers
        where school_id = ${school.id} and active order by name
      `)) as unknown as { id: number; name: string; pwEnc: string | null; lastLogin: string | null; isDemo: boolean }[])
    : [];

  return (
    <>
      <PageHeader eyebrow={school.shortName} title={isAdmin ? "Classes & coaches" : "My classes"}>
        Students sign in the same way as the 214 stock sim: school, coach, class, name, then the password on their slip.
      </PageHeader>

      <div className="space-y-6">
        {sections.length === 0 && <Empty title="No classes yet">{isAdmin ? "Import the roster spreadsheet below, or add a coach and class by hand." : "Add a class below, then add students to it."}</Empty>}
        <div className="grid gap-4 lg:grid-cols-2">
          {sections.map((se) => (
            <section key={se.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-display text-2xl font-bold uppercase">{se.teacher} · {se.period}</div>
                  <div className="text-sm text-ink/60">
                    {se.students} students · {se.signedIn} have signed in
                  </div>
                </div>
                <Link href={`/print/slips?section=${se.id}`} target="_blank" className="btn-primary shrink-0">Print sign-in slips</Link>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={`/app/athletes?section=${se.id}`} className="btn-ghost py-1.5 text-xs">+ Add a student</Link>
                <form action={newClassPasswords}>
                  <input type="hidden" name="sectionId" value={se.id} />
                  <ConfirmButton message={`Give everyone in ${se.teacher} ${se.period} a new password? Their old ones stop working.`} className="btn-ghost py-1.5 text-xs">
                    New passwords for this class
                  </ConfirmButton>
                </form>
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-ink/50">Rename class</summary>
                <ActionForm action={renameClass} className="mt-2 flex gap-2">
                  <input type="hidden" name="sectionId" value={se.id} />
                  <input name="period" defaultValue={se.period} className="input max-w-[160px] py-1.5" />
                  <SubmitButton className="btn-dark py-1.5 text-xs">Rename</SubmitButton>
                </ActionForm>
              </details>
            </section>
          ))}
        </div>

        <section className="card p-5">
          <h2 className="mb-3 font-display text-xl font-bold uppercase">Add a class</h2>
          <ActionForm action={addClass} resetOnSuccess className="flex flex-wrap items-end gap-3">
            {isAdmin && (
              <div>
                <label className="label">Coach</label>
                <select name="teacherId" className="input w-auto" required defaultValue="">
                  <option value="" disabled>Select…</option>
                  {coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="label">Period</label>
              <input name="period" required placeholder="P4" className="input w-32" />
            </div>
            <SubmitButton className="btn-dark">Add class</SubmitButton>
          </ActionForm>
        </section>

        {isAdmin && (
          <>
            <section className="card p-5">
              <h2 className="font-display text-xl font-bold uppercase">Load the roster</h2>
              <p className="mt-1 mb-4 text-sm text-ink/60">
                Paste from Google Sheets or Excel, or choose a CSV. Columns: <b>School, Teacher, Period, First Name, Last Name, Gender, Grad Year</b> (or Grade), and optional <b>Weight, Sport</b>.
                Full last names are used only to tell students apart and are never saved. Re-importing an updated sheet only adds new students. Works for any D214 school.
              </p>
              <RosterImport />
            </section>

            <section className="card p-5">
              <h2 className="mb-3 font-display text-xl font-bold uppercase">Coaches at {school.shortName}</h2>
              {coaches.length > 0 && (
                <ul className="mb-5 divide-y divide-black/5 rounded-xl border border-black/10">
                  {coaches.map((c) => {
                    const pw = decPw(c.pwEnc);
                    return (
                      <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                        <div className="min-w-[160px] flex-1">
                          <div className="font-semibold">{c.name}</div>
                          <div className="text-xs text-ink/50">Last sign-in {ago(c.lastLogin)}</div>
                        </div>
                        {pw && <code className="rounded bg-black/5 px-2 py-1 text-xs font-semibold">{pw}</code>}
                        <Link href={`/print/slips?teacher=${c.id}`} target="_blank" className="text-xs font-semibold text-accent">All slips ↗</Link>
                        <ActionForm action={resetTeacherPassword} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={c.id} />
                          <SubmitButton className="text-xs font-semibold text-ink/60 hover:text-ink" pendingText="…">New password</SubmitButton>
                        </ActionForm>
                        <form action={removeTeacher}>
                          <input type="hidden" name="id" value={c.id} />
                          <ConfirmButton message={`Remove ${c.name}? They can no longer sign in, and their classes leave the sign-in list.`} className="text-xs text-ink/40 hover:text-red-700">Remove</ConfirmButton>
                        </form>
                      </li>
                    );
                  })}
                </ul>
              )}
              <ActionForm action={addTeacher} resetOnSuccess className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="label">Coach name (as shown at sign-in)</label>
                  <input name="name" required placeholder="Coach Murphy" className="input w-64" />
                </div>
                <div>
                  <label className="label">First class (optional)</label>
                  <input name="period" placeholder="P3" className="input w-28" />
                </div>
                <SubmitButton className="btn-dark">Add coach</SubmitButton>
              </ActionForm>
            </section>
          </>
        )}
      </div>
    </>
  );
}
