import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { requireSchool } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { listWorkouts } from "@/lib/training-queries";

export const instant = false;
export const metadata = { title: "Workouts" };

export default async function WorkoutsPage() {
  const { school } = await requireSchool();
  const list = await listWorkouts(school.id);
  return (
    <>
      <PageHeader
        eyebrow={school.shortName}
        title="Workouts"
        actions={
          <>
            <Link href="/app/calendar" className="btn-ghost">Calendar</Link>
            <Link href="/app/workouts/new" className="btn-primary">New workout</Link>
          </>
        }
      >
        Build a workout once, then put it on the calendar for any of your classes. Percent-based sets turn into each athlete&rsquo;s own weights from their tested max.
      </PageHeader>
      {list.length === 0 ? (
        <Empty title="No workouts yet">
          Create your first workout, for example Back Squat <b>3x5 @ 75%</b>, Bench <b>5@65, 5@75, 5+@85</b>, then schedule it.
          <div className="mt-4">
            <Link href="/app/workouts/new" className="btn-primary">New workout</Link>
          </div>
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((w) => (
            <Link key={w.id} href={`/app/workouts/${w.id}`} className="card group p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="font-display text-2xl font-bold uppercase group-hover:text-accent">{w.title}</div>
              {w.notes && <p className="mt-1 line-clamp-2 text-sm text-ink/60">{w.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/50">
                <span>{w.items} exercise{w.items === 1 ? "" : "s"}</span>
                <span>{w.lastScheduled ? `Last on calendar ${formatDate(w.lastScheduled)}` : "Not scheduled yet"}</span>
                {w.createdBy && <span>By {w.createdBy}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
