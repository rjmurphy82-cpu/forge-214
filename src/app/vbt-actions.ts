"use server";

import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireSchool } from "@/lib/auth";
import { isIsoDate } from "@/lib/training";
import { KG_TO_LB } from "@/lib/vbt";

export type VbtResult = { error?: string; ok?: string; count?: number };
const refreshAll = () => revalidatePath("/", "layout");

const SetInput = z.object({
  athleteId: z.number().int().positive(),
  exerciseId: z.number().int().positive(),
  date: z.string().refine(isIsoDate, "Use a real date."),
  load: z.number().positive().max(1500),
  reps: z.number().int().min(1).max(50).nullable(),
  meanVelocity: z.number().min(0.05).max(4),
  peakVelocity: z.number().min(0.05).max(6).nullable(),
  peakPower: z.number().int().min(1).max(15000).nullable(),
});

/** One set typed in by a coach (from a phone app, a sensor's screen or a stopwatch-and-tape session). */
export async function addVbtSet(_: VbtResult | undefined, fd: FormData): Promise<VbtResult> {
  const { user, school } = await requireSchool();
  const num = (k: string) => {
    const v = String(fd.get(k) ?? "").trim();
    return v ? Number(v) : null;
  };
  const kg = fd.get("unit") === "kg";
  const load = num("load");
  const p = SetInput.safeParse({
    athleteId: num("athleteId"),
    exerciseId: num("exerciseId"),
    date: String(fd.get("date") ?? ""),
    load: load !== null && kg ? load * KG_TO_LB : load,
    reps: num("reps"),
    meanVelocity: num("meanVelocity"),
    peakVelocity: null,
    peakPower: null,
  });
  if (!p.success) return { error: "Pick a student and lift, and enter a weight and a speed between 0.05 and 4 m/s." };
  const ok = await athletesInSchool([p.data.athleteId], school.id);
  if (!ok.size) return { error: "Student not found." };
  await db.insert(schema.vbtSets).values({ ...p.data, load: round1(p.data.load), schoolId: school.id, source: "manual", enteredBy: user.name });
  refreshAll();
  return { ok: "Set added." };
}

const ImportInput = z.object({
  source: z.string().max(40),
  rows: z.array(SetInput).min(1).max(5000),
});

/** Rows already matched to students and lifts in the browser. Checked again here. */
export async function importVbt(raw: z.input<typeof ImportInput>): Promise<VbtResult> {
  const { user, school } = await requireSchool();
  const p = ImportInput.safeParse(raw);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Some rows couldn't be read." };
  const ids = await athletesInSchool([...new Set(p.data.rows.map((r) => r.athleteId))], school.id);
  const rows = p.data.rows.filter((r) => ids.has(r.athleteId));
  if (!rows.length) return { error: "None of the rows matched students at this school." };
  const batch = crypto.randomBytes(6).toString("hex");
  const source = p.data.source.trim() || "CSV import";
  const values = rows.map((r) => ({ ...r, load: round1(r.load), schoolId: school.id, source, batch, enteredBy: user.name }));
  for (let i = 0; i < values.length; i += 500) await db.insert(schema.vbtSets).values(values.slice(i, i + 500));
  refreshAll();
  return { ok: `Imported ${values.length} set${values.length === 1 ? "" : "s"}.`, count: values.length };
}

export async function deleteVbtSet(id: number) {
  const { school } = await requireSchool();
  await db.delete(schema.vbtSets).where(and(eq(schema.vbtSets.id, id), eq(schema.vbtSets.schoolId, school.id)));
  refreshAll();
}

export async function deleteVbtBatch(batch: string) {
  const { school } = await requireSchool();
  if (!batch) return;
  await db.delete(schema.vbtSets).where(and(eq(schema.vbtSets.batch, batch), eq(schema.vbtSets.schoolId, school.id)));
  refreshAll();
}

async function athletesInSchool(ids: number[], schoolId: number) {
  if (!ids.length) return new Set<number>();
  const rows = await db
    .select({ id: schema.athletes.id })
    .from(schema.athletes)
    .where(and(inArray(schema.athletes.id, ids), eq(schema.athletes.schoolId, schoolId)));
  return new Set(rows.map((r) => r.id));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
