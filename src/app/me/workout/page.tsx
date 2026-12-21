import Link from "next/link";
import { logout } from "@/app/actions";
import { eq } from "drizzle-orm";
import { brandStyle } from "@/components/brand";
import { WorkoutLogger, type LoggerWorkout } from "@/components/workout-logger";
import { db, schema } from "@/db";
import { requireStudent } from "@/lib/auth";
import { formatDate, todayISO } from "@/lib/format";
import { getTechnique } from "@/lib/technique";
import { addDays, isIsoDate, loadFor } from "@/lib/training";
import { studentDay } from "@/lib/training-queries";
import { fitProfile, loadForVelocity, MVT, VBT_LIFTS, type Profile } from "@/lib/vbt";
import { velocityRows } from "@/lib/vbt-queries";

export const instant = false;
export const metadata = { title: "My workout" };

export default async function MyWorkout({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireStudent();
  const sp = await searchParams;
  const today = todayISO();
  const date = isIsoDate(sp.date) ? sp.date : today;
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, me.id));
  const [school] = await db.select().from(schema.schools).where(eq(schema.schools.id, a.schoolId));
  const day = await studentDay(a.id, a.sectionId, date);
  // Load-velocity profiles for lifts with a speed target, so "3x3 @ 0.8 m/s" turns into a starting weight.
  const speedLifts = new Map<number, string>();
  for (const w of day.workouts) for (const i of w.items) if (i.exerciseId && i.exerciseSlug && i.sets.some((s) => s.mps)) speedLifts.set(i.exerciseId, i.exerciseSlug);
  const profiles = new Map<number, Profile | null>();
  for (const [exId, slug] of speedLifts) {
    const rows = await velocityRows(a.schoolId, exId, { athleteIds: [a.id], since: addDays(today, -90) });
    profiles.set(exId, fitProfile(rows, MVT[slug] ?? null));
  }
  const workouts: LoggerWorkout[] = day.workouts.map((w) => ({
    assignmentId: w.assignmentId,
    title: w.title,
    notes: w.notes,
    items: w.items.map((i) => {
      const max = i.exerciseId ? (day.maxes.get(`${a.id}:${i.exerciseId}`) ?? null) : null;
      const usesPct = i.sets.some((s) => s.pct !== null);
      const profile = i.exerciseId ? (profiles.get(i.exerciseId) ?? null) : null;
      return {
        id: i.id,
        name: i.name,
        notes: i.notes,
        maxName: usesPct ? i.exerciseName : null,
        max,
        technique: (i.exerciseSlug && getTechnique(i.exerciseSlug)?.slug) || null,
        speed: i.sets.some((s) => s.mps) || (!!i.exerciseSlug && VBT_LIFTS.includes(i.exerciseSlug)),
        sets: i.sets.map((s) => ({ ...s, target: loadFor(max, s.pct) ?? (s.mps ? loadForVelocity(profile, s.mps) : null) })),
      };
    }),
  }));
  const loggedBy = (assignmentId: number) =>
    Object.fromEntries(day.logs.filter((l) => l.assignmentId === assignmentId).map((l) => [`${l.itemId}:${l.setIndex}`, { weight: l.weight, reps: l.reps, velocity: l.velocity }]));

  return (
    <div style={brandStyle(school)} className="min-h-dvh">
      <header className="forge-surface text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-5">
          <Link href="/me" className="text-sm font-semibold text-white/75 hover:text-white">← My page</Link>
          <div className="flex items-center gap-2 text-sm">
            <Link href={`/me/workout?date=${addDays(date, -1)}`} className="rounded-lg px-2 py-1 hover:bg-white/10" aria-label="Previous day">←</Link>
            <span className="font-semibold">{formatDate(date, { weekday: "short", month: "short", day: "numeric" })}</span>
            <Link href={`/me/workout?date=${addDays(date, 1)}`} className="rounded-lg px-2 py-1 hover:bg-white/10" aria-label="Next day">→</Link>
            <form action={logout} className="ml-2">
              <button className="rounded-lg border border-white/20 px-3 py-1.5 font-semibold text-white hover:bg-white/10">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-6">
        {workouts.length === 0 ? (
          <div className="card p-8 text-center text-ink/60">
            No workout for your class on this day.
            {date !== today && (
              <div className="mt-3">
                <Link href="/me/workout" className="btn-ghost">Go to today</Link>
              </div>
            )}
          </div>
        ) : (
          workouts.map((w) => <WorkoutLogger key={w.assignmentId} w={w} logged={loggedBy(w.assignmentId)} />)
        )}
        <p className="text-center text-xs text-ink/45">Weights come from your best tested max and round to the nearest 5 lb. Go by feel: if a set looks off, ask your coach. If you have a bar sensor or speed app, type the average speed in the Speed column.</p>
      </main>
    </div>
  );
}
