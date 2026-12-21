// Runs database migrations and seeds reference data (exercises, the pilot school).
// Safe to run on every deploy. Skips quietly when DATABASE_URL is not set.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL not set, skipping migrations.");
  process.exit(0);
}

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
const db = drizzle(sql);

const EXERCISES = [
  ["back-squat", "Back Squat", "Squat", "strength", "lb", false, 10],
  ["bench-press", "Bench Press", "Bench", "strength", "lb", false, 20],
  ["power-clean", "Power Clean", "Clean", "power", "lb", false, 30],
  ["deadlift", "Deadlift", "Deadlift", "strength", "lb", false, 40],
  ["trap-bar-deadlift", "Trap Bar Deadlift", "Trap Bar", "strength", "lb", false, 45],
  ["front-squat", "Front Squat", "Front Squat", "strength", "lb", false, 50],
  ["hang-clean", "Hang Clean", "Hang Clean", "power", "lb", false, 55],
  ["push-press", "Push Press", "Push Press", "strength", "lb", false, 60],
  ["vertical-jump", "Vertical Jump", "Vertical", "power", "in", false, 70],
  ["broad-jump", "Broad Jump", "Broad Jump", "power", "in", false, 75],
  ["forty-yard-dash", "40-Yard Dash", "40 Yd", "speed", "sec", true, 80],
  ["pro-agility", "Pro Agility (5-10-5)", "5-10-5", "speed", "sec", true, 85],
  ["pull-ups", "Pull-Ups", "Pull-Ups", "other", "reps", false, 90],
];

// The six District 214 high schools, in the same order as the 214 stock sim sign-in.
// Colors are taken from each school's logo; change them any time in Settings.
const SCHOOLS = [
  { slug: "hersey", name: "John Hersey High School", short: "Hersey", mascot: "Huskies", city: "Arlington Heights", primary: "#4b3021", accent: "#f26a21", sort: 1 },
  { slug: "prospect", name: "Prospect High School", short: "Prospect", mascot: "Knights", city: "Mount Prospect", primary: "#0b2f5b", accent: "#3399cc", sort: 2 },
  { slug: "buffalo-grove", name: "Buffalo Grove High School", short: "Buffalo Grove", mascot: "Bison", city: "Buffalo Grove", primary: "#1f2a5e", accent: "#f08a1c", sort: 3 },
  { slug: "rolling-meadows", name: "Rolling Meadows High School", short: "Rolling Meadows", mascot: "Mustangs", city: "Rolling Meadows", primary: "#4b2378", accent: "#f2c400", sort: 4 },
  { slug: "elk-grove", name: "Elk Grove High School", short: "Elk Grove", mascot: "Grenadiers", city: "Elk Grove Village", primary: "#1f3214", accent: "#f0a81c", sort: 5 },
  { slug: "wheeling", name: "Wheeling High School", short: "Wheeling", mascot: "Wildcats", city: "Wheeling", primary: "#00428f", accent: "#c4b273", sort: 6 },
];

try {
  await migrate(db, { migrationsFolder: "./drizzle" });
  for (const [slug, name, shortName, category, unit, lower, sort] of EXERCISES) {
    await sql`
      insert into exercises (slug, name, short_name, category, unit, lower_is_better, sort_order)
      values (${slug}, ${name}, ${shortName}, ${category}, ${unit}, ${lower}, ${sort})
      on conflict (slug) do nothing`;
  }
  const ids = await sql`select id from exercises where slug in ('back-squat','bench-press','power-clean','deadlift','vertical-jump','forty-yard-dash') order by sort_order`;
  const display = JSON.stringify({ exerciseIds: ids.map((r) => r.id), intervalSeconds: 15, recentDays: 14, showTotals: true, showRecords: true, showRecent: true });
  for (const s of SCHOOLS) {
    await sql`
      insert into schools (slug, name, short_name, mascot, city, primary_color, accent_color, logo_url, sort_order, display_config)
      values (${s.slug}, ${s.name}, ${s.short}, ${s.mascot}, ${s.city}, ${s.primary}, ${s.accent}, ${"/logos/" + s.slug + ".png"}, ${s.sort}, ${display}::jsonb)
      on conflict (slug) do nothing`;
  }
  console.log("[migrate] done");
} catch (err) {
  console.error("[migrate] failed", err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
