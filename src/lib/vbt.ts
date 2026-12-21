// Velocity-based training (VBT): pure helpers for bar speed, zones and load-velocity profiles.

export type VPoint = { date: string; load: number; v: number };

/** Common training zones by mean concentric velocity (after Mann's VBT zones). */
export const ZONES = [
  { key: "abs", label: "Absolute strength", short: "Strength", min: 0, max: 0.5, color: "#7a1020" },
  { key: "acc", label: "Accelerative strength", short: "Accel.", min: 0.5, max: 0.75, color: "#ba0c2f" },
  { key: "ss", label: "Strength-speed", short: "Str-speed", min: 0.75, max: 1.0, color: "#e0673a" },
  { key: "sps", label: "Speed-strength", short: "Speed-str", min: 1.0, max: 1.3, color: "#d99a1e" },
  { key: "start", label: "Starting strength", short: "Speed", min: 1.3, max: 9, color: "#5b8a3a" },
] as const;

export function zoneFor(v: number) {
  return ZONES.find((z) => v >= z.min && v < z.max) ?? ZONES[ZONES.length - 1];
}

/**
 * Minimum velocity threshold: roughly how fast a true 1-rep max moves, by lift.
 * Only lifts with well-studied thresholds get an estimated max; for the Olympic lifts we track speed only.
 */
export const MVT: Record<string, number> = {
  "back-squat": 0.3,
  "front-squat": 0.3,
  "bench-press": 0.17,
  deadlift: 0.15,
};

/** Lifts that make sense to track with a bar sensor. */
export const VBT_LIFTS = ["back-squat", "bench-press", "power-clean", "deadlift", "front-squat", "hang-clean", "trap-bar-deadlift", "push-press"];

export type Profile = {
  slope: number; // m/s per lb (negative)
  intercept: number;
  r2: number;
  n: number;
  minLoad: number;
  maxLoad: number;
  e1rm: number | null;
};

/**
 * Fit a load-velocity line. Uses each day's fastest set at each load (the best rep shows capability,
 * slower sets are fatigue). Needs at least 3 points across a real spread of loads.
 */
export function fitProfile(points: VPoint[], mvt: number | null): Profile | null {
  const best = new Map<string, VPoint>();
  for (const p of points) {
    if (!(p.load > 0 && p.v > 0)) continue;
    const k = `${p.date}:${p.load}`;
    const cur = best.get(k);
    if (!cur || p.v > cur.v) best.set(k, p);
  }
  const pts = [...best.values()];
  if (pts.length < 3) return null;
  const loads = pts.map((p) => p.load);
  const minLoad = Math.min(...loads);
  const maxLoad = Math.max(...loads);
  if (maxLoad - minLoad < maxLoad * 0.15) return null;
  const n = pts.length;
  const mx = loads.reduce((a, b) => a + b, 0) / n;
  const my = pts.reduce((a, p) => a + p.v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const p of pts) {
    sxy += (p.load - mx) * (p.v - my);
    sxx += (p.load - mx) ** 2;
    syy += (p.v - my) ** 2;
  }
  if (!sxx) return null;
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy ? (sxy * sxy) / (sxx * syy) : 0;
  if (slope >= 0) return { slope, intercept, r2, n, minLoad, maxLoad, e1rm: null };
  let e1rm: number | null = null;
  if (mvt !== null && r2 >= 0.5) {
    const est = (mvt - intercept) / slope;
    // Don't extrapolate wildly from light sets only.
    if (est >= maxLoad && est <= maxLoad * 2.2) e1rm = Math.round(est / 5) * 5;
  }
  return { slope, intercept, r2, n, minLoad, maxLoad, e1rm };
}

export function predictV(p: Profile, load: number) {
  return p.intercept + p.slope * load;
}

/** Load (rounded to 5 lb) expected to move at a target speed, from the athlete's profile. */
export function loadForVelocity(p: Profile | null, v: number): number | null {
  if (!p || p.slope >= 0) return null;
  const load = (v - p.intercept) / p.slope;
  if (!Number.isFinite(load) || load <= 0) return null;
  return Math.max(5, Math.round(load / 5) * 5);
}

/** How a session's speed compares with what the profile expects at the same loads, as a percentage. */
export function speedVsProfile(p: Profile | null, session: VPoint[]): number | null {
  if (!p || !session.length) return null;
  // Compare each weight's fastest set, so planned fatigue at the end of a session doesn't read as a slow day.
  const best = new Map<number, number>();
  for (const s of session) if (s.load > 0) best.set(s.load, Math.max(best.get(s.load) ?? 0, s.v));
  const diffs = [...best].filter(([load]) => predictV(p, load) > 0.05).map(([load, v]) => (v - predictV(p, load)) / predictV(p, load));
  if (!diffs.length) return null;
  return Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 100);
}

/** Speed drop at the day's top load: fastest set vs slowest set, in percent. A big drop means fatigue. */
export function speedDrop(session: VPoint[]): number | null {
  if (!session.length) return null;
  const top = Math.max(...session.map((s) => s.load));
  const vs = session.filter((s) => s.load === top).map((s) => s.v);
  if (vs.length < 2) return null;
  const hi = Math.max(...vs);
  return Math.round(((hi - Math.min(...vs)) / hi) * 100);
}

export const KG_TO_LB = 2.20462;
