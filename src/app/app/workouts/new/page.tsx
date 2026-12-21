import { PageHeader } from "@/components/ui";
import { WorkoutEditor } from "@/components/workout-editor";
import { requireSchool } from "@/lib/auth";
import { listExercises } from "@/lib/queries";

export const instant = false;
export const metadata = { title: "New workout" };

export default async function NewWorkout() {
  await requireSchool();
  const lifts = (await listExercises()).filter((e) => e.unit === "lb").map((e) => ({ id: e.id, name: e.name }));
  return (
    <>
      <PageHeader eyebrow="Workouts" title="New workout">
        Type sets as <b>3x5 @ 75%</b>, waves as <b>5@65, 5@75, 5+@85</b>, or leave off the % for bodyweight work.
      </PageHeader>
      <WorkoutEditor lifts={lifts} />
    </>
  );
}
