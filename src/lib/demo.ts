import type { Exercise } from "@/db/schema";

// Fictional sample roster for trying the app before real data goes in.
// Everything created here is flagged is_demo and can be removed in Settings.

const FIRST_M = ["Jake", "Owen", "Marcus", "Ethan", "Luke", "Diego", "Nate", "Caleb", "Ty", "Mason", "Andre", "Ryan", "Cole", "Isaac", "Leo", "Gavin", "Sam", "Evan", "Jordan", "Max", "Mateo", "Brady", "Kyle", "Noah"];
const FIRST_F = ["Ava", "Maya", "Sofia", "Grace", "Lily", "Emma", "Zoe", "Nora", "Claire", "Jada", "Mia", "Olivia", "Ella", "Kate", "Lucy", "Ruby", "Anna", "Tessa", "Paige", "Leah", "Isla", "Sydney", "Brooke", "Hannah"];
const LAST = ["Novak", "Kowalski", "Rivera", "Brennan", "Schultz", "Patel", "Murray", "Lindqvist", "Okafor", "Delgado", "Hoffman", "Nguyen", "Castillo", "Walsh", "Becker", "Moreno", "Fischer", "Kaminski", "Reyes", "Sullivan", "Larsen", "Bauer", "Ortiz", "Keller", "Dunn", "Ramos", "Wolfe", "Hart"];
const SPORTS_M = ["Football", "Football", "Football", "Wrestling", "Basketball", "Baseball", "Soccer", "Track"];
const SPORTS_F = ["Volleyball", "Basketball", "Soccer", "Softball", "Track", "Swim", "Lacrosse", "Cheer"];

type Range = { M: [number, number]; F: [number, number]; step: number };
const RANGES: Record<string, Range> = {
  "back-squat": { M: [185, 455], F: [95, 265], step: 5 },
  "bench-press": { M: [135, 315], F: [65, 155], step: 5 },
  "power-clean": { M: [135, 285], F: [75, 175], step: 5 },
  deadlift: { M: [225, 505], F: [135, 315], step: 5 },
  "vertical-jump": { M: [20, 34], F: [14, 24], step: 0.5 },
  "forty-yard-dash": { M: [4.55, 5.6], F: [5.25, 6.4], step: 0.01 },
};

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function buildDemoData(exercises: Exercise[]) {
  const rand = rng(214);
  const now = new Date();
  const spring = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const athletes: { first: string; lastPart: string; gender: "M" | "F"; gradYear: number; bodyWeight: number; sport: string }[] = [];
  const talent: number[] = [];
  for (let i = 0; i < 48; i++) {
    const gender = i % 2 === 0 ? "M" : "F";
    const firsts = gender === "M" ? FIRST_M : FIRST_F;
    const grade = 9 + (Math.floor(i / 2) % 4);
    const bw = gender === "M" ? 135 + Math.round(rand() * 120) : 110 + Math.round(rand() * 75);
    athletes.push({
      first: firsts[Math.floor(i / 2) % firsts.length],
      lastPart: LAST[(i * 5 + 3) % LAST.length].charAt(0),
      gender,
      gradYear: spring + (12 - grade),
      bodyWeight: bw,
      sport: (gender === "M" ? SPORTS_M : SPORTS_F)[Math.floor(rand() * 8)],
    });
    // Older and heavier athletes trend stronger.
    talent.push(Math.min(1, Math.max(0, 0.15 + (grade - 9) * 0.18 + (rand() - 0.5) * 0.5)));
  }

  const dates = [180, 120, 63, 28, 6].map((daysAgo) => iso(new Date(now.getTime() - daysAgo * 86400000)));
  const results: { athleteIndex: number; exerciseId: number; value: number; bodyWeight: number; testedOn: string }[] = [];
  for (const ex of exercises) {
    const r = RANGES[ex.slug];
    if (!r) continue;
    athletes.forEach((a, idx) => {
      const [lo, hi] = r[a.gender];
      const t = talent[idx];
      dates.forEach((d, k) => {
        if (rand() < 0.18) return; // missed a test day
        const progress = (k - dates.length + 1) * 0.04 + (rand() - 0.5) * 0.04;
        const frac = Math.min(1, Math.max(0, ex.lowerIsBetter ? 1 - t - progress : t + progress));
        const raw = lo + (hi - lo) * frac;
        const value = Math.round(raw / r.step) * r.step;
        results.push({ athleteIndex: idx, exerciseId: ex.id, value: Number(value.toFixed(2)), bodyWeight: a.bodyWeight, testedOn: d });
      });
    });
  }
  return { athletes, results };
}
