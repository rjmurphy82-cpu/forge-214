"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { importVbt } from "@/app/vbt-actions";
import { KG_TO_LB } from "@/lib/vbt";

type Lift = { id: number; name: string; slug: string };
type Athlete = { id: number; name: string };
type Field = "athlete" | "first" | "last" | "exercise" | "date" | "load" | "mean" | "peak" | "power" | "reps" | "rep" | "set";

const FIELDS: { key: Field; label: string; test: RegExp }[] = [
  { key: "first", label: "First name", test: /^first/i },
  { key: "last", label: "Last name", test: /^(last|sur)/i },
  { key: "athlete", label: "Athlete name", test: /athlete|^name$|full ?name|user|player/i },
  { key: "exercise", label: "Exercise", test: /exercise|lift|movement/i },
  { key: "date", label: "Date", test: /date|time|session|day/i },
  { key: "load", label: "Weight", test: /load|weight|mass/i },
  { key: "mean", label: "Mean speed (m/s)", test: /mean.*vel|avg.*vel|average.*vel|mpv|mcv|mean.*speed|avg.*speed/i },
  { key: "peak", label: "Peak speed (m/s)", test: /peak.*vel|max.*vel|peak.*speed/i },
  { key: "power", label: "Peak power (W)", test: /power/i },
  { key: "reps", label: "Reps in set", test: /^reps$|rep ?count|repetitions/i },
  { key: "rep", label: "Rep number", test: /^rep( ?#| ?number| ?no\.?)?$/i },
  { key: "set", label: "Set number", test: /^set( ?#| ?number| ?no\.?)?$/i },
];

const SOURCES = ["GymAware", "Vitruve", "Perch", "Enode / Vmaxpro", "Metric VBT", "Other app or sensor"];

export function VbtImport({ athletes, lifts, today }: { athletes: Athlete[]; lifts: Lift[]; today: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [source, setSource] = useState(SOURCES[0]);
  const [unit, setUnit] = useState<"auto" | "lb" | "kg">("auto");
  const [fallbackDate, setFallbackDate] = useState(today);
  const [fallbackLift, setFallbackLift] = useState(lifts[0]?.id ?? 0);
  const [map, setMap] = useState<Partial<Record<Field, number>> | null>(null);
  const [nameFix, setNameFix] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ error?: string; ok?: string } | null>(null);
  const [pending, start] = useTransition();

  const table = useMemo(() => parseCsv(text), [text]);
  const header = useMemo(() => table[0] ?? [], [table]);
  const auto = useMemo(() => detect(header), [header]);
  const cols = map ?? auto;
  const kg = unit === "kg" || (unit === "auto" && cols.load !== undefined && /kg/i.test(header[cols.load] ?? ""));

  const parsed = useMemo(() => {
    const body = table.slice(1).filter((r) => r.some((c) => c.trim()));
    const get = (r: string[], f: Field) => (cols[f] !== undefined ? (r[cols[f]!] ?? "").trim() : "");
    const raw = body.map((r) => {
      const name = get(r, "athlete") || [get(r, "first"), get(r, "last")].filter(Boolean).join(" ");
      const load = num(get(r, "load"));
      return {
        name,
        lift: get(r, "exercise") ? matchLift(get(r, "exercise"), lifts) : fallbackLift,
        liftText: get(r, "exercise"),
        date: parseDate(get(r, "date")) ?? fallbackDate,
        load: load !== null ? (kg ? load * KG_TO_LB : load) : null,
        mean: num(get(r, "mean")),
        peak: num(get(r, "peak")),
        power: num(get(r, "power")),
        reps: num(get(r, "reps")),
        set: get(r, "set"),
        isRep: cols.rep !== undefined,
      };
    });
    // Per-rep exports: combine reps into sets (mean of the reps' speeds, best peak).
    type Row = (typeof raw)[number];
    let rows: Row[] = raw;
    if (cols.rep !== undefined) {
      const groups = new Map<string, Row[]>();
      for (const r of raw) {
        const k = [r.name, r.lift, r.date, r.load, r.set].join("|");
        groups.set(k, [...(groups.get(k) ?? []), r]);
      }
      rows = [...groups.values()].map((g) => {
        const ms = g.map((x) => x.mean).filter((x): x is number => x !== null);
        const ps = g.map((x) => x.peak).filter((x): x is number => x !== null);
        const pw = g.map((x) => x.power).filter((x): x is number => x !== null);
        return {
          ...g[0],
          mean: ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : null,
          peak: ps.length ? Math.max(...ps) : null,
          power: pw.length ? Math.max(...pw) : null,
          reps: g.length,
        };
      });
    }
    const byName = new Map(athletes.map((a) => [norm(a.name), a.id]));
    return rows.map((r) => {
      const athleteId = nameFix[r.name] ?? matchAthlete(r.name, byName);
      const problem = !athleteId
        ? "Student not matched"
        : !r.lift
          ? "Lift not recognized"
          : r.load === null || r.load <= 0
            ? "No weight"
            : r.mean === null || r.mean < 0.05 || r.mean > 4
              ? "No mean speed"
              : null;
      return { ...r, athleteId, problem };
    });
  }, [table, cols, kg, lifts, athletes, nameFix, fallbackDate, fallbackLift]);

  const unmatched = [...new Set(parsed.filter((r) => !r.athleteId && r.name).map((r) => r.name))];
  const good = parsed.filter((r) => !r.problem);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setMap(null);
    setText(await f.text());
  }

  function submit() {
    setMsg(null);
    start(async () => {
      const r = await importVbt({
        source,
        rows: good.map((g) => ({
          athleteId: g.athleteId!,
          exerciseId: g.lift!,
          date: g.date,
          load: Math.round(g.load! * 10) / 10,
          reps: g.reps && g.reps >= 1 && g.reps <= 50 ? Math.round(g.reps) : null,
          meanVelocity: Math.round(g.mean! * 1000) / 1000,
          peakVelocity: g.peak && g.peak >= 0.05 && g.peak <= 6 ? Math.round(g.peak * 1000) / 1000 : null,
          peakPower: g.power && g.power >= 1 && g.power <= 15000 ? Math.round(g.power) : null,
        })),
      });
      setMsg(r);
      if (r.ok) {
        setText("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      {msg?.ok && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-l-4 border-emerald-600 p-4 text-sm">
          <span className="font-semibold text-emerald-800">{msg.ok}</span>
          <Link href="/app/velocity" className="btn-dark py-1.5">See bar speed</Link>
        </div>
      )}
      <div className="card space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="i-source">Where it came from</label>
            <select id="i-source" className="input" value={source} onChange={(e) => setSource(e.target.value)}>
              {SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="i-unit">Weight unit</label>
            <select id="i-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}>
              <option value="auto">Detect from header</option>
              <option value="lb">Pounds</option>
              <option value="kg">Kilograms</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="i-date">Day, if the file has none</label>
            <input id="i-date" type="date" className="input" value={fallbackDate} onChange={(e) => setFallbackDate(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="i-lift">Lift, if the file has none</label>
            <select id="i-lift" className="input" value={fallbackLift} onChange={(e) => setFallbackLift(Number(e.target.value))}>
              {lifts.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="i-file">CSV export</label>
          <input id="i-file" type="file" accept=".csv,text/csv,text/plain" className="block text-sm" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <div>
          <label className="label" htmlFor="i-text">Or paste it</label>
          <textarea
            id="i-text"
            rows={6}
            className="input font-mono text-xs"
            value={text}
            onChange={(e) => {
              setMap(null);
              setText(e.target.value);
            }}
            placeholder={"Athlete,Exercise,Date,Load (lb),Mean Velocity (m/s)\nAva O.,Back Squat,2026-12-14,95,0.81"}
          />
        </div>
      </div>

      {header.length > 0 && (
        <div className="card p-5">
          <h2 className="mb-1 font-display text-xl font-bold uppercase">Columns</h2>
          <p className="mb-3 text-sm text-ink/55">Matched from the header. Fix any that are wrong.</p>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`c-${f.key}`}>{f.label}</label>
                <select
                  id={`c-${f.key}`}
                  className="input py-1.5 text-sm"
                  value={cols[f.key] ?? ""}
                  onChange={(e) => setMap({ ...cols, [f.key]: e.target.value === "" ? undefined : Number(e.target.value) })}
                >
                  <option value="">(none)</option>
                  {header.map((h, i) => (
                    <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          {cols.rep !== undefined && <p className="mt-3 text-xs text-ink/55">This file has one row per rep. Reps are combined into sets: the set&rsquo;s speed is the average of its reps.</p>}
        </div>
      )}

      {unmatched.length > 0 && (
        <div className="card p-5">
          <h2 className="mb-1 font-display text-xl font-bold uppercase">Match students</h2>
          <p className="mb-3 text-sm text-ink/55">These names didn&rsquo;t match anyone at your school. Pick the student, or leave them out.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {unmatched.map((n) => (
              <div key={n} className="flex items-center gap-2">
                <span className="w-40 truncate text-sm font-semibold">{n}</span>
                <select className="input py-1.5 text-sm" value={nameFix[n] ?? ""} onChange={(e) => setNameFix({ ...nameFix, [n]: Number(e.target.value) })} aria-label={`Student for ${n}`}>
                  <option value="">Leave out</option>
                  {athletes.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {parsed.length > 0 && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/5 px-4 py-3">
            <h2 className="font-display text-xl font-bold uppercase">
              Preview: {good.length} of {parsed.length} sets ready
            </h2>
            <div className="flex items-center gap-3">
              {msg?.error && <span className="text-sm text-red-700">{msg.error}</span>}
              <button type="button" className="btn-primary" disabled={pending || !good.length} onClick={submit}>
                {pending ? "Importing…" : `Import ${good.length} set${good.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-xs font-semibold tracking-wide text-ink/50 uppercase">
                <tr>
                  <th className="px-4 py-2">Student</th>
                  <th className="px-3 py-2">Lift</th>
                  <th className="px-3 py-2">Day</th>
                  <th className="px-3 py-2 text-right">Weight (lb)</th>
                  <th className="px-3 py-2 text-right">Reps</th>
                  <th className="px-3 py-2 text-right">Mean m/s</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {parsed.slice(0, 200).map((r, i) => (
                  <tr key={i} className={r.problem ? "bg-red-50/60" : ""}>
                    <td className="px-4 py-1.5">{r.athleteId ? athletes.find((a) => a.id === r.athleteId)?.name : <span className="text-ink/45">{r.name || "—"}</span>}</td>
                    <td className="px-3 py-1.5">{lifts.find((l) => l.id === r.lift)?.name ?? <span className="text-ink/45">{r.liftText || "—"}</span>}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.date}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{r.load !== null ? Math.round(r.load) : "—"}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{r.reps ?? "—"}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{r.mean !== null ? r.mean.toFixed(2) : "—"}</td>
                    <td className="px-4 py-1.5 text-xs text-red-700">{r.problem}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {parsed.length > 200 && <p className="px-4 py-2 text-xs text-ink/50">Showing the first 200 rows.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- parsing helpers ---------- */

function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  if (!src.trim()) return [];
  const firstLine = src.split(/\r?\n/, 1)[0];
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.slice(0, 20001);
}

function detect(header: string[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  const used = new Set<number>();
  for (const f of FIELDS) {
    const i = header.findIndex((h, idx) => !used.has(idx) && f.test.test(h.trim()));
    if (i >= 0) {
      out[f.key] = i;
      used.add(i);
    }
  }
  // A bare "Velocity" column is the mean speed when nothing more specific was found.
  if (out.mean === undefined) {
    const i = header.findIndex((h, idx) => !used.has(idx) && /velocity|speed/i.test(h));
    if (i >= 0) out.mean = i;
  }
  return out;
}

function num(s: string): number | null {
  if (!s) return null;
  const n = Number(s.replace(/[^\d.,-]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function parseDate(s: string): string | null {
  if (!s) return null;
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(/\s*\(\d+\)$/, "").trim();

/** "Ava Olsen", "Olsen, Ava", "ava o." and "Ava O" all match the roster's "Ava O.". */
function matchAthlete(name: string, byName: Map<string, number>): number | null {
  if (!name) return null;
  let n = name.trim();
  const comma = n.match(/^([^,]+),\s*(.+)$/);
  if (comma) n = `${comma[2]} ${comma[1]}`;
  const exact = byName.get(norm(n)) ?? byName.get(norm(n) + ".");
  if (exact) return exact;
  const parts = n.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const key = norm(`${parts[0]} ${parts[parts.length - 1][0]}.`);
    return byName.get(key) ?? null;
  }
  return null;
}

function matchLift(text: string, lifts: Lift[]): number | null {
  const t = text.toLowerCase();
  const pick = (slug: string) => lifts.find((l) => l.slug === slug)?.id ?? null;
  const exact = lifts.find((l) => l.name.toLowerCase() === t);
  if (exact) return exact.id;
  if (/trap|hex/.test(t)) return pick("trap-bar-deadlift");
  if (/front/.test(t) && /squat/.test(t)) return pick("front-squat");
  if (/squat/.test(t)) return pick("back-squat");
  if (/bench/.test(t)) return pick("bench-press");
  if (/hang/.test(t) && /clean/.test(t)) return pick("hang-clean");
  if (/clean/.test(t)) return pick("power-clean");
  if (/dead/.test(t)) return pick("deadlift");
  if (/push ?press/.test(t)) return pick("push-press");
  return null;
}
