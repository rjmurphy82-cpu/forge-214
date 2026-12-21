import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { PageHeader } from "@/components/ui";
import { VbtImport } from "@/components/vbt-import";
import { db, schema } from "@/db";
import { requireSchool } from "@/lib/auth";
import { todayISO } from "@/lib/format";
import { vbtLifts } from "@/lib/vbt-queries";

export const instant = false;
export const metadata = { title: "Import bar speeds" };

export default async function ImportVelocity() {
  const { school } = await requireSchool();
  const [athletes, lifts] = await Promise.all([
    db
      .select({ id: schema.athletes.id, name: schema.athletes.display })
      .from(schema.athletes)
      .where(and(eq(schema.athletes.schoolId, school.id), eq(schema.athletes.active, true)))
      .orderBy(asc(schema.athletes.display)),
    vbtLifts(),
  ]);
  return (
    <>
      <PageHeader eyebrow="Bar speed" title="Import from a sensor" actions={<Link href="/app/velocity" className="btn-ghost">← Bar speed</Link>}>
        Export a CSV from your sensor&rsquo;s app (GymAware, Vitruve, Perch, Enode, Metric VBT or any other) and drop it here. Columns are matched automatically, kilograms are converted to pounds, and per-rep files are rolled up into sets. Names are matched to your roster by first name and last initial, so full last names in the file are never saved.
      </PageHeader>
      <VbtImport athletes={athletes} lifts={lifts.map((l) => ({ id: l.id, name: l.name, slug: l.slug }))} today={todayISO()} />
    </>
  );
}
