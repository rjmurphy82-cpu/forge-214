import { desc, eq } from "drizzle-orm";
import { deleteAnnouncement } from "@/app/training-actions";
import { AnnounceForm } from "@/components/announce-form";
import { Empty, PageHeader } from "@/components/ui";
import { db, schema } from "@/db";
import { requireSchool } from "@/lib/auth";
import { sectionLabel } from "@/lib/section-label";
import { manageableSections } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const { user, school } = await requireSchool();
  const sections = await manageableSections(user, school.id);
  const multi = new Set(sections.map((s) => s.teacherId)).size > 1;
  const posts = await db.select().from(schema.announcements).where(eq(schema.announcements.schoolId, school.id)).orderBy(desc(schema.announcements.createdAt)).limit(50);
  const allSections = await db
    .select({ id: schema.sections.id, period: schema.sections.period, teacherName: schema.teachers.name })
    .from(schema.sections)
    .innerJoin(schema.teachers, eq(schema.teachers.id, schema.sections.teacherId))
    .where(eq(schema.teachers.schoolId, school.id));
  const targets = [
    { value: "school", label: `Everyone at ${school.shortName}` },
    ...sections.map((s) => ({ value: String(s.id), label: sectionLabel(s, multi) })),
  ];
  return (
    <>
      <PageHeader eyebrow={school.shortName} title="Announcements">
        Post a note to one class or the whole school. Students see it at the top of their page. Students can&rsquo;t reply, so there are no private messages with students to monitor.
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="card h-fit p-5">
          <AnnounceForm targets={targets} />
        </div>
        <div className="space-y-3">
          {posts.length === 0 && <Empty title="Nothing posted yet" />}
          {posts.map((p) => {
            const sec = allSections.find((s) => s.id === p.sectionId);
            const mine = user.role === "admin" || p.authorTeacherId === user.id;
            return (
              <div key={p.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs font-semibold tracking-wide text-ink/50 uppercase">
                    {sec ? sectionLabel(sec, true) : `All of ${school.shortName}`} · {p.author} ·{" "}
                    {p.createdAt.toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </div>
                  {mine && (
                    <form action={deleteAnnouncement.bind(null, p.id)}>
                      <button className="text-xs font-semibold text-ink/40 hover:text-red-700">Delete</button>
                    </form>
                  )}
                </div>
                <p className="mt-1.5 text-sm whitespace-pre-wrap">{p.body}</p>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
