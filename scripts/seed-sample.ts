// Gives the pilot school a sample coach and sample students with known passwords, so the
// app can be tried without real roster data. Runs on each deploy; skips when there is no
// database. Remove the sample data from Settings; set SAMPLE_LOGINS=off to stop re-seeding.
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { ensureSampleLogins } from "@/lib/demo-seed";

const SCHOOL = "hersey";
const COACH_PASSWORD = "coach214";

async function main() {
  if (!process.env.DATABASE_URL || !process.env.SESSION_SECRET) return console.log("[sample] no database or secret, skipping.");
  if (process.env.SAMPLE_LOGINS === "off") return console.log("[sample] SAMPLE_LOGINS=off, skipping.");
  const [school] = await db.select().from(schema.schools).where(eq(schema.schools.slug, SCHOOL));
  if (!school) return console.log("[sample] school not found, skipping.");
  const r = await ensureSampleLogins(school.id, COACH_PASSWORD);
  console.log(`[sample] ${r.created ? "created" : "kept"} sample coach and students at ${school.shortName}.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("[sample] failed:", e);
    process.exit(0); // never block a deploy on sample data
  });
