import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteWorkout, duplicateWorkout, unschedule } from "@/app/training-actions";
import { PageHeader } from "@/components/ui";
import { ScheduleForm, WorkoutEditor } from "@/components/workout-editor";
import { requireSchool } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { listExercises } from "@/lib/queries";
import { sectionLabel } from "@/lib/section-label";
import { addDays } from "@/lib/training";
import { assignmentsBetween, getWorkout, manageableSections } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "Workout" };

export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, school } = await requireSchool();
  const w = await getWorkout(Number((await params).id), school.id);
  if (!w) notFound();
  const lifts = (await listExercises()).filter((e) => e.unit === "lb").map((e) => ({ id: e.id, name: e.name }));
  const sections = await manageableSections(user, school.id);
  const multi = new Set(sections.map((s) => s.teacherId)).size > 1;
  const today = todayISO();
  const upcoming = (await assignmentsBetween(sections.map((s) => s.id), addDays(today, -14), addDays(today, 120))).filter((a) => a.workoutId === w.id);

  return (
    <>
      <PageHeader
        eyebrow="Workout"
        title={w.title}
        actions={
          <>
            <form action={duplicateWorkout.bind(null, w.id)}>
              <button className="btn-ghost">Duplicate</button>
            </form>
            <form action={deleteWorkout.bind(null, w.id)}>
              <button className="btn-danger">Delete</button>
            </form>
          </>
        }
      >
        {w.createdBy ? `Created by ${w.createdBy}. ` : ""}Edits apply everywhere this workout is scheduled.
      </PageHeader>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <WorkoutEditor lifts={lifts} initial={{ id: w.id, title: w.title, notes: w.notes, items: w.items.map((i) => ({ name: i.name, exerciseId: i.exerciseId, scheme: i.scheme, notes: i.notes })) }} />
        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="mb-4 font-display text-xl font-bold uppercase">Put it on the calendar</h2>
            <ScheduleForm workoutId={w.id} sections={sections.map((s) => ({ id: s.id, label: sectionLabel(s, multi) }))} today={today} />
          </div>
          <div className="card p-5">
            <h2 className="mb-3 font-display text-xl font-bold uppercase">Scheduled</h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-ink/50">Not on any of your class calendars yet.</p>
            ) : (
              <ul className="divide-y divide-black/5 text-sm">
                {upcoming.map((a) => {
                  const s = sections.find((x) => x.id === a.sectionId)!;
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                      <Link href={`/app/session?section=${a.sectionId}&date=${a.date}`} className="hover:text-accent">
                        <span className={a.date === today ? "font-bold text-accent" : a.date < today ? "text-ink/45" : ""}>{formatDate(a.date, { weekday: "short", month: "short", day: "numeric" })}</span>
                        <span className="text-ink/50"> · {sectionLabel(s, multi)}</span>
                      </Link>
                      <form action={unschedule.bind(null, a.id)}>
                        <button className="text-xs font-semibold text-ink/40 hover:text-red-700" aria-label="Remove from calendar">Remove</button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
