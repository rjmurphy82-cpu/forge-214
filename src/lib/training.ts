import type { PrescribedSet } from "@/db/schema";

// Pure helpers for workouts: the set-scheme shorthand, percentage loads and readiness.

/**
 * Parse a coach's shorthand into sets. Groups are separated by commas:
 *   "3x5 @ 75%"            three sets of 5 at 75%
 *   "5@65, 5@75, 5+@85"     5/3/1 style waves
 *   "4 x 8-10"              no percentage (bodyweight or coach's call)
 *   "1 x AMRAP @ 70"
 * Returns null with a message when the text can't be read.
 */
export function parseScheme(text: string): { sets: PrescribedSet[] } | { error: string } {
  const src = text.trim();
  if (!src) return { sets: [] };
  const sets: PrescribedSet[] = [];
  for (const raw of src.split(/[,;]/)) {
    const g = raw.trim();
    if (!g) continue;
    const m = g.match(/^(?:(\d{1,2})\s*[x×*]\s*)?([^@]+?)\s*(?:@\s*(\d{1,3}(?:\.\d+)?)\s*%?)?$/i);
    if (!m) return { error: `Couldn't read "${g}". Try "3x5 @ 75%".` };
    const count = m[1] ? Number(m[1]) : 1;
    const reps = m[2].trim();
    const pct = m[3] ? Number(m[3]) : null;
    if (count < 1 || count > 20) return { error: `"${g}": use 1 to 20 sets.` };
    if (reps.length > 12) return { error: `"${g}": reps should be short, like 5, 8-10, 5+ or AMRAP.` };
    if (pct !== null && (pct < 20 || pct > 110)) return { error: `"${g}": percent should be between 20 and 110.` };
    for (let i = 0; i < count; i++) sets.push({ reps, pct });
  }
  if (sets.length > 30) return { error: "That's more than 30 sets." };
  return { sets };
}

/** Compact text for a set list: "3x5 @ 75%, 1x5+ @ 85%". */
export function formatSets(sets: PrescribedSet[]): string {
  const out: string[] = [];
  for (let i = 0; i < sets.length; ) {
    let j = i;
    while (j < sets.length && sets[j].reps === sets[i].reps && sets[j].pct === sets[i].pct) j++;
    const n = j - i;
    out.push(`${n}x${sets[i].reps}${sets[i].pct !== null ? ` @ ${sets[i].pct}%` : ""}`);
    i = j;
  }
  return out.join(", ");
}

/** Working weight from a max, rounded to the nearest 5 lb (the smallest jump with 2.5 lb plates). */
export function loadFor(max: number | null | undefined, pct: number | null): number | null {
  if (!max || pct === null) return null;
  return Math.max(5, Math.round((max * pct) / 100 / 5) * 5);
}

export const CHECKIN_FIELDS = [
  { key: "sleep", label: "Sleep", low: "Barely slept", high: "Great sleep" },
  { key: "energy", label: "Energy", low: "Drained", high: "Full tank" },
  { key: "soreness", label: "Soreness", low: "Very sore", high: "Fresh" },
  { key: "stress", label: "Stress", low: "Very stressed", high: "Relaxed" },
] as const;
export type CheckinKey = (typeof CHECKIN_FIELDS)[number]["key"];

/** Each answer is 1 (poor) to 5 (great); readiness is 0-100. */
export function readinessScore(v: Record<CheckinKey, number>): number {
  const sum = v.sleep + v.energy + v.soreness + v.stress;
  return Math.round(((sum - 4) / 16) * 100);
}

export function readinessBand(score: number): { label: string; tone: "good" | "ok" | "low" } {
  if (score >= 70) return { label: "Ready", tone: "good" };
  if (score >= 45) return { label: "Moderate", tone: "ok" };
  return { label: "Low", tone: "low" };
}

/** ISO dates (YYYY-MM-DD) helpers that never touch time zones. */
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekdayOf(iso: string): number {
  return new Date(iso + "T12:00:00Z").getUTCDay();
}
export function isIsoDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z"));
}
