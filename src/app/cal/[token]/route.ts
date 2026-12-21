import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { readCalToken } from "@/lib/calendar-feed";
import { todayISO } from "@/lib/format";
import { addDays, formatSets } from "@/lib/training";

// Subscribe-able calendar (iCal) of one class's scheduled workouts, for Google Calendar, Apple Calendar or Outlook.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sectionId = readCalToken(token);
  if (!sectionId) return new Response("Not found", { status: 404 });
  const [sec] = await db
    .select({ period: schema.sections.period, coach: schema.teachers.name, school: schema.schools.shortName })
    .from(schema.sections)
    .innerJoin(schema.teachers, eq(schema.teachers.id, schema.sections.teacherId))
    .innerJoin(schema.schools, eq(schema.schools.id, schema.teachers.schoolId))
    .where(eq(schema.sections.id, sectionId));
  if (!sec) return new Response("Not found", { status: 404 });
  const today = todayISO();
  const asg = await db
    .select({ id: schema.assignments.id, date: schema.assignments.date, workoutId: schema.workouts.id, title: schema.workouts.title, notes: schema.workouts.notes })
    .from(schema.assignments)
    .innerJoin(schema.workouts, eq(schema.workouts.id, schema.assignments.workoutId))
    .where(and(eq(schema.assignments.sectionId, sectionId), gte(schema.assignments.date, addDays(today, -60)), lte(schema.assignments.date, addDays(today, 180))))
    .orderBy(asc(schema.assignments.date));
  const items = asg.length
    ? await db
        .select()
        .from(schema.workoutItems)
        .where(inArray(schema.workoutItems.workoutId, [...new Set(asg.map((a) => a.workoutId))]))
        .orderBy(asc(schema.workoutItems.position))
    : [];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Forge 214//Workouts//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`${sec.school} ${sec.period} workouts`)}`,
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const a of asg) {
    const d = a.date.replace(/-/g, "");
    const desc = [
      a.notes,
      ...items.filter((i) => i.workoutId === a.workoutId).map((i, n) => `${n + 1}. ${i.name}${i.sets.length ? ` ${formatSets(i.sets)}` : i.scheme ? ` ${i.scheme}` : ""}`),
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:forge214-asg-${a.id}@forge-214`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${addDays(a.date, 1).replace(/-/g, "")}`,
      `SUMMARY:${esc(`${sec.period}: ${a.title}`)}`,
      `DESCRIPTION:${esc(desc)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "private, max-age=300" },
  });
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// iCal lines must be folded at 75 octets.
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) {
    let n = 74;
    while (Buffer.byteLength(rest.slice(0, n)) > 74) n--;
    out.push(rest.slice(0, n));
    rest = " " + rest.slice(n);
  }
  out.push(rest);
  return out.join("\r\n");
}
