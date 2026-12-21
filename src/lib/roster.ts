import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { encPw, hashPw, newPassword } from "./passwords";

// Roster import, modeled on the 214 stock sim. Columns:
//   School, Teacher, Period, First Name, Last Name, Gender, Grad Year (or Grade)  + optional Weight, Sport
// Only the first name and the shortest piece of the last name that keeps names apart
// within the school are stored ("Jack M.", or "Jack Ma." and "Jack Mi.").

export function schoolSlug(raw: string): string | null {
  const s = String(raw || "").toLowerCase();
  if (/hersey|jhhs/.test(s)) return "hersey";
  if (/prospect|phs\b/.test(s)) return "prospect";
  if (/buffalo|bghs/.test(s)) return "buffalo-grove";
  if (/rolling|meadows|rmhs/.test(s)) return "rolling-meadows";
  if (/elk|eghs/.test(s)) return "elk-grove";
  if (/wheeling|whs\b/.test(s)) return "wheeling";
  return null;
}

export function periodName(raw: string) {
  const s = String(raw || "").trim();
  const m = s.match(/^(?:p|per|period|hour|hr)?\.?\s*(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:period|hour))?$/i);
  return m ? "P" + Number(m[1]) : s.slice(0, 20);
}

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const cap = (s: string) => s.replace(/(^|[\s\-'])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

export function parseTable(text: string) {
  text = String(text || "").replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delim = (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(f);
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = "";
    } else f += c;
  }
  if (f || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export function springYear(d = new Date()) {
  return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear();
}

function parseGender(raw: string): "M" | "F" | null {
  const g = clean(raw).toUpperCase();
  if (/^(M|B|MALE|BOY|BOYS)$/.test(g)) return "M";
  if (/^(F|G|W|FEMALE|GIRL|GIRLS)$/.test(g)) return "F";
  return null;
}

export class RosterError extends Error {}

function columns(header: string[]) {
  const h = header.map((x) => x.toLowerCase().replace(/[^a-z]/g, ""));
  const find = (...names: string[]) => h.findIndex((x) => names.some((n) => x === n || x.includes(n)));
  const col = {
    school: find("school", "building", "campus"),
    teacher: find("teacher", "instructor", "coach"),
    period: find("period", "hour", "section", "class"),
    first: find("firstname", "studentfirst", "first"),
    last: find("lastname", "studentlast", "last", "surname"),
    gender: find("gender", "sex"),
    grad: find("gradyear", "graduation", "classof", "grad", "year"),
    grade: h.findIndex((x) => x === "grade" || x === "gr" || x === "gradelevel"),
    weight: find("weight", "bodyweight", "bw"),
    sport: find("sport", "team"),
  };
  // "class" can match "Class of"; prefer a dedicated period column.
  if (col.period === col.grad) col.period = find("period", "hour", "section");
  const need: [keyof typeof col, string][] = [
    ["school", "School"],
    ["teacher", "Teacher"],
    ["period", "Period"],
    ["first", "First Name"],
    ["last", "Last Name"],
    ["gender", "Gender"],
  ];
  const missing = need.filter(([k]) => col[k] < 0).map(([, l]) => l);
  if (col.grad < 0 && col.grade < 0) missing.push("Grad Year (or Grade)");
  if (missing.length) throw new RosterError("The first row needs these column headings: " + missing.join(", ") + ".");
  return col;
}

type Kid = { first: string; last: string; gender: "M" | "F"; gradYear: number; weight: number | null; sport: string; line: number; n: number; part: string; display: string };
type PlannedClass = { slug: string; teacher: string; period: string; kids: Kid[] };

export function planRoster(text: string) {
  const rows = parseTable(text);
  if (rows.length < 2) throw new RosterError("Paste the spreadsheet with its heading row and at least one student.");
  const col = columns(rows[0]);
  const warnings: string[] = [];
  const classes = new Map<string, PlannedClass>();
  const spring = springYear();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const slug = schoolSlug(r[col.school]);
    const teacher = clean(r[col.teacher]);
    const period = periodName(r[col.period]);
    const first = cap(clean(r[col.first]).toLowerCase());
    const last = cap(clean(r[col.last]).toLowerCase());
    const gender = parseGender(r[col.gender]);
    let gradYear = col.grad >= 0 ? Number(clean(r[col.grad]).replace(/^'/, "")) : NaN;
    if (gradYear > 0 && gradYear < 100) gradYear += 2000;
    if (!(gradYear > 2000) && col.grade >= 0) {
      const g = Number(clean(r[col.grade]).replace(/\D/g, ""));
      if (g >= 9 && g <= 12) gradYear = spring + (12 - g);
    }
    if (!slug) return warnings.push(`Row ${line}: "${clean(r[col.school])}" isn’t one of the six D214 schools. Skipped.`);
    if (!teacher || !period) return warnings.push(`Row ${line}: missing teacher or period. Skipped.`);
    if (!first || !last) return warnings.push(`Row ${line}: missing a student name. Skipped.`);
    if (!gender) return warnings.push(`Row ${line}: gender should be M or F (or Boy/Girl). Skipped.`);
    if (!(gradYear > 2000 && gradYear < 2100)) return warnings.push(`Row ${line}: missing grad year or grade. Skipped.`);
    if (first.length > 40 || last.length > 60 || teacher.length > 60) return warnings.push(`Row ${line}: a name is too long. Skipped.`);
    const w = col.weight >= 0 ? Number(clean(r[col.weight])) : NaN;
    const key = slug + "|" + teacher + "|" + period;
    if (!classes.has(key)) classes.set(key, { slug, teacher, period, kids: [] });
    classes.get(key)!.kids.push({
      first,
      last,
      gender,
      gradYear,
      weight: Number.isFinite(w) && w > 0 && w < 600 ? w : null,
      sport: col.sport >= 0 ? clean(r[col.sport]).slice(0, 40) : "",
      line,
      n: 1,
      part: "",
      display: "",
    });
  });
  return { classes: [...classes.values()], warnings };
}

/**
 * Give each new student the shortest last-name piece that keeps their display name
 * unique in the school, counting students already there.
 */
function nameKids(kids: Kid[], taken: Set<string>, warnings: string[]) {
  for (const k of kids) k.n = 1;
  for (let round = 0; round < 30; round++) {
    const seen = new Map<string, Kid[]>();
    for (const k of kids) {
      const d = k.first + " " + k.last.slice(0, k.n);
      (seen.get(d) || seen.set(d, []).get(d)!).push(k);
    }
    let changed = false;
    for (const [d, group] of seen) {
      const clashesExisting = taken.has(d + ".");
      if (group.length < 2 && !clashesExisting) continue;
      if (!clashesExisting && group.every((k) => k.last === group[0].last)) continue;
      for (const k of group) if (k.n < k.last.length) {
        k.n++;
        changed = true;
      }
    }
    if (!changed) break;
  }
  for (const k of kids) {
    k.part = k.last.slice(0, k.n);
    let d = k.first + " " + k.part + ".";
    if (taken.has(d)) {
      let count = 2;
      while (taken.has(`${d} (${count})`)) count++;
      warnings.push(`Row ${k.line}: ${d} is already used at this school. Listed as "${d} (${count})".`);
      d += ` (${count})`;
    }
    taken.add(d);
    k.display = d;
  }
}

export type RosterPreview = {
  warnings: string[];
  classes: { school: string; teacher: string; period: string; students: number; newNames: string[] }[];
  totals: { classes: number; teachers: number; students: number; newStudents: number; newTeachers: number };
  imported?: { sectionIds: number[] };
};

/** Preview (commit = false) or import. Re-importing an updated sheet only adds new students. */
export async function importRoster(text: string, commit: boolean): Promise<RosterPreview> {
  const { classes, warnings } = planRoster(text);
  if (!classes.length) throw new RosterError(warnings[0] || "No students found.");
  const schools = await db.select().from(schema.schools);
  const bySlug = new Map(schools.map((s) => [s.slug, s]));
  const existing = (await db.execute(sql`
    select sc.slug, t.name as teacher, se.period, a.first, a.display, a.gender, a.grad_year as "gradYear"
    from athletes a join schools sc on sc.id = a.school_id
    left join sections se on se.id = a.section_id left join teachers t on t.id = se.teacher_id
    where a.active
  `)) as unknown as { slug: string; teacher: string | null; period: string | null; first: string; display: string; gender: string; gradYear: number }[];
  const existingTeachers = (await db.execute(sql`select sc.slug, t.name from teachers t join schools sc on sc.id = t.school_id`)) as unknown as { slug: string; name: string }[];
  const teacherSet = new Set(existingTeachers.map((t) => t.slug + "|" + t.name));

  // A student already in the same class with the same first name, last initial, gender and grad year is the same kid.
  const sameKid = (slug: string, c: PlannedClass, k: Kid) =>
    existing.some(
      (e) => e.slug === slug && e.teacher === c.teacher && e.period === c.period && e.first === k.first && e.gender === k.gender && e.gradYear === k.gradYear && e.display.split(" ")[1]?.[0] === k.last[0],
    );

  const perSchool = new Map<string, Kid[]>();
  const newKids = new Set<Kid>();
  for (const c of classes)
    for (const k of c.kids)
      if (!sameKid(c.slug, c, k)) {
        newKids.add(k);
        (perSchool.get(c.slug) || perSchool.set(c.slug, []).get(c.slug)!).push(k);
      }
  for (const [slug, kids] of perSchool) nameKids(kids, new Set(existing.filter((e) => e.slug === slug).map((e) => e.display)), warnings);

  const teachersInSheet = new Set(classes.map((c) => c.slug + "|" + c.teacher));
  const preview: RosterPreview = {
    warnings,
    classes: classes.map((c) => ({
      school: bySlug.get(c.slug)!.shortName,
      teacher: c.teacher,
      period: c.period,
      students: c.kids.length,
      newNames: c.kids.filter((k) => newKids.has(k)).map((k) => k.display),
    })),
    totals: {
      classes: classes.length,
      teachers: teachersInSheet.size,
      students: classes.reduce((n, c) => n + c.kids.length, 0),
      newStudents: newKids.size,
      newTeachers: [...teachersInSheet].filter((t) => !teacherSet.has(t)).length,
    },
  };
  if (!commit) return preview;

  const sectionIds: number[] = [];
  await db.transaction(async (tx) => {
    for (const c of classes) {
      const school = bySlug.get(c.slug)!;
      let [t] = await tx.select().from(schema.teachers).where(sql`${schema.teachers.schoolId} = ${school.id} and ${schema.teachers.name} = ${c.teacher}`);
      if (!t) {
        const pw = newPassword();
        [t] = await tx.insert(schema.teachers).values({ schoolId: school.id, name: c.teacher, pwHash: hashPw(pw), pwEnc: encPw(pw) }).returning();
      } else if (!t.active) await tx.update(schema.teachers).set({ active: true }).where(eq(schema.teachers.id, t.id));
      let [se] = await tx.select().from(schema.sections).where(sql`${schema.sections.teacherId} = ${t.id} and ${schema.sections.period} = ${c.period}`);
      if (!se) [se] = await tx.insert(schema.sections).values({ teacherId: t.id, period: c.period }).returning();
      else if (!se.active) await tx.update(schema.sections).set({ active: true }).where(eq(schema.sections.id, se.id));
      sectionIds.push(se.id);
      const kids = c.kids.filter((k) => newKids.has(k));
      if (kids.length)
        await tx.insert(schema.athletes).values(
          kids.map((k) => {
            const pw = newPassword();
            return {
              schoolId: school.id,
              sectionId: se.id,
              first: k.first,
              lastPart: k.part,
              display: k.display,
              gender: k.gender,
              gradYear: k.gradYear,
              bodyWeight: k.weight,
              sport: k.sport,
              pwHash: hashPw(pw),
              pwEnc: encPw(pw),
            };
          }),
        );
    }
  });
  return { ...preview, imported: { sectionIds } };
}

/** Display name for one student added by hand, unique within the school. */
export async function displayFor(schoolId: number, first: string, last: string, exceptId?: number) {
  const rows = await db
    .select({ id: schema.athletes.id, display: schema.athletes.display })
    .from(schema.athletes)
    .where(eq(schema.athletes.schoolId, schoolId));
  const taken = new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.display));
  const kid: Kid = { first: cap(clean(first).toLowerCase()), last: cap(clean(last).toLowerCase()), gender: "M", gradYear: 0, weight: null, sport: "", line: 0, n: 1, part: "", display: "" };
  nameKids([kid], taken, []);
  return { first: kid.first, lastPart: kid.part, display: kid.display };
}
