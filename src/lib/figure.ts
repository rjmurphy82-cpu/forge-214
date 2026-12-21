// Side-view stick figure built from a few authored points with two-bone IK.
// Angles: degrees, 0 = straight up, 90 = forward (the figure faces right), 180 = down.
// Coordinates live in a 320 x 300 box with the floor at y = 280.

export type Pt = [number, number];

export type Pose = {
  /** Near ankle with the foot flat. */
  ankle: Pt;
  /** Heel rise in degrees: the foot rotates about the toe (triple extension, sprinting). */
  rise?: number;
  hip: Pt;
  torso: number;
  /** Head direction; defaults to the torso angle. */
  neck?: number;
  /** Near hand position. */
  hand: Pt;
  /** Elbow bend side: 1 or -1 (see bend()). Default 1. */
  elbow?: 1 | -1;
  /** Knee bend side. Default 1 = forward when standing. */
  knee?: 1 | -1;
  /** Far-side limbs. Default: same as near, offset slightly for depth. */
  ankle2?: Pt;
  rise2?: number;
  hand2?: Pt;
  elbow2?: 1 | -1;
  knee2?: 1 | -1;
  /** Barbell plate center (null hides it). Defaults to the hand. */
  bar?: Pt | null;
};

export const FLOOR = 280;
export const L = { shin: 46, thigh: 48, torso: 58, neck: 19, head: 11, upper: 32, fore: 30, heel: 5, toe: 18, footDrop: 10 };

const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (a: number): Pt => [Math.sin(rad(a)), -Math.cos(rad(a))];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Two-bone IK: middle joint between root and end; side picks which of the two solutions. */
function bend(root: Pt, end: Pt, l1: number, l2: number, side: number): Pt {
  const dx = end[0] - root[0];
  const dy = end[1] - root[1];
  let d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.01;
  if (d > max) d = max;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / Math.hypot(dx, dy || 0.001);
  const uy = dy / Math.hypot(dx, dy || 0.001);
  const mx = root[0] + ux * a;
  const my = root[1] + uy * a;
  // perpendicular (-uy, ux) gives cross(u, k) > 0
  return [mx - uy * h * side, my + ux * h * side];
}

function reach(root: Pt, end: Pt, len: number): Pt {
  const dx = end[0] - root[0];
  const dy = end[1] - root[1];
  const d = Math.hypot(dx, dy) || 0.001;
  return d <= len ? end : [root[0] + (dx / d) * len, root[1] + (dy / d) * len];
}

function foot(ankleFlat: Pt, rise: number) {
  const toe: Pt = [ankleFlat[0] + L.toe, ankleFlat[1] + L.footDrop];
  const heel: Pt = [ankleFlat[0] - L.heel, ankleFlat[1] + L.footDrop];
  if (!rise) return { ankle: ankleFlat, toe, heel };
  const r = rad(rise);
  const rot = (p: Pt): Pt => {
    const x = p[0] - toe[0];
    const y = p[1] - toe[1];
    return [toe[0] + x * Math.cos(r) - y * Math.sin(r), toe[1] + x * Math.sin(r) + y * Math.cos(r)];
  };
  return { ankle: rot(ankleFlat), toe, heel: rot(heel) };
}

export type Limb = { a: Pt; b: Pt; c: Pt };
export type Skeleton = {
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  leg: Limb & { toe: Pt; heel: Pt };
  leg2: Limb & { toe: Pt; heel: Pt };
  arm: Limb;
  arm2: Limb;
  bar: Pt | null;
};

function leg(ankleFlat: Pt, rise: number, hip: Pt, side: number) {
  const f = foot(ankleFlat, rise);
  const knee = bend(f.ankle, hip, L.shin, L.thigh, side);
  return { a: f.ankle, b: knee, c: hip, toe: f.toe, heel: f.heel };
}

function arm(shoulder: Pt, hand: Pt, side: number): Limb {
  const elbow = bend(shoulder, hand, L.upper, L.fore, side);
  return { a: shoulder, b: elbow, c: reach(elbow, hand, L.fore) };
}

export function solve(p: Pose): Skeleton {
  const shoulder = add(p.hip, mul(dir(p.torso), L.torso));
  const head = add(shoulder, mul(dir(p.neck ?? p.torso), L.neck));
  const ankle2 = p.ankle2 ?? ([p.ankle[0] - 5, p.ankle[1]] as Pt);
  const hand2 = p.hand2 ?? ([p.hand[0] - 5, p.hand[1] - 1] as Pt);
  return {
    hip: p.hip,
    shoulder,
    head,
    leg: leg(p.ankle, p.rise ?? 0, p.hip, p.knee ?? 1),
    leg2: leg(ankle2, p.rise2 ?? p.rise ?? 0, p.hip, p.knee2 ?? p.knee ?? 1),
    arm: arm(shoulder, p.hand, p.elbow ?? 1),
    arm2: arm(shoulder, hand2, p.elbow2 ?? p.elbow ?? 1),
    bar: p.bar === null ? null : (p.bar ?? p.hand),
  };
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function lerpOpt(a: Pt | undefined, b: Pt | undefined, t: number): Pt | undefined {
  if (!a && !b) return undefined;
  return lerpPt(a ?? b!, b ?? a!, t);
}

export function blend(a: Pose, b: Pose, t: number): Pose {
  const k = ease(Math.min(1, Math.max(0, t)));
  const n = (x: number | undefined, y: number | undefined, d = 0) => lerp(x ?? d, y ?? d, k);
  const s = <T,>(x: T, y: T) => (k < 0.5 ? x : y);
  const barA = a.bar === undefined ? a.hand : a.bar;
  const barB = b.bar === undefined ? b.hand : b.bar;
  return {
    ankle: lerpPt(a.ankle, b.ankle, k),
    rise: n(a.rise, b.rise),
    hip: lerpPt(a.hip, b.hip, k),
    torso: n(a.torso, b.torso),
    neck: n(a.neck ?? a.torso, b.neck ?? b.torso),
    hand: lerpPt(a.hand, b.hand, k),
    elbow: s(a.elbow, b.elbow),
    knee: s(a.knee, b.knee),
    ankle2: lerpOpt(a.ankle2 ?? [a.ankle[0] - 5, a.ankle[1]], b.ankle2 ?? [b.ankle[0] - 5, b.ankle[1]], k),
    rise2: n(a.rise2 ?? a.rise, b.rise2 ?? b.rise),
    hand2: lerpOpt(a.hand2 ?? [a.hand[0] - 5, a.hand[1] - 1], b.hand2 ?? [b.hand[0] - 5, b.hand[1] - 1], k),
    elbow2: s(a.elbow2 ?? a.elbow, b.elbow2 ?? b.elbow),
    knee2: s(a.knee2 ?? a.knee, b.knee2 ?? b.knee),
    bar: barA && barB ? lerpPt(barA, barB, k) : s(barA, barB),
  };
}

export type Frame = { pose: Pose; /** ms to move here from the previous frame */ move: number; /** ms to hold */ hold?: number; phase: number; /** Dip the figure out and back in (loop reset). */ fade?: boolean };

/** Total loop length and the pose at time t (ms). */
export function timeline(frames: Frame[]) {
  const total = frames.reduce((s, f) => s + f.move + (f.hold ?? 0), 0);
  function at(tms: number): { pose: Pose; phase: number; opacity: number } {
    let t = ((tms % total) + total) % total;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const prev = frames[(i - 1 + frames.length) % frames.length];
      if (t < f.move) {
        const k = t / f.move;
        return { pose: blend(prev.pose, f.pose, k), phase: f.phase, opacity: f.fade ? Math.abs(1 - 2 * k) : 1 };
      }
      t -= f.move;
      if (t < (f.hold ?? 0)) return { pose: f.pose, phase: f.phase, opacity: 1 };
      t -= f.hold ?? 0;
    }
    return { pose: frames[0].pose, phase: frames[0].phase, opacity: 1 };
  }
  return { total, at };
}
