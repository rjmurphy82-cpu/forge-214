export type Unit = "lb" | "in" | "sec" | "reps";

export function formatValue(value: number | null | undefined, unit: Unit, withUnit = true) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  switch (unit) {
    case "lb":
      return `${trim(value, 1)}${withUnit ? " lb" : ""}`;
    case "in":
      return `${trim(value, 1)}${withUnit ? "″" : ""}`;
    case "sec":
      return `${value.toFixed(2)}${withUnit ? "s" : ""}`;
    case "reps":
      return `${trim(value, 0)}${withUnit ? " reps" : ""}`;
  }
}

export function formatDelta(delta: number, unit: Unit) {
  const abs = Math.abs(delta);
  const body = unit === "sec" ? abs.toFixed(2) : trim(abs, 1);
  const suffix = unit === "lb" ? " lb" : unit === "in" ? "″" : unit === "sec" ? "s" : "";
  return `${unit === "sec" ? "−" : "+"}${body}${suffix}`;
}

function trim(n: number, digits: number) {
  return Number(n.toFixed(digits)).toLocaleString("en-US");
}

/** School year that a date falls in, named by its spring year (2026-27 => 2027). */
export function schoolYearOf(d: Date) {
  return d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear();
}

export function gradeFor(gradYear: number, on: Date = new Date()) {
  return 12 - (gradYear - schoolYearOf(on));
}

export function gradeLabel(grade: number) {
  if (grade <= 8) return "MS";
  if (grade > 12) return "Alum";
  return ["Fr", "So", "Jr", "Sr"][grade - 9];
}

export function classLabel(gradYear: number) {
  return `’${String(gradYear).slice(-2)}`;
}

export function todayISO() {
  const d = new Date();
  const tz = new Date(d.toLocaleString("en-US", { timeZone: "America/Chicago" }));
  return `${tz.getFullYear()}-${String(tz.getMonth() + 1).padStart(2, "0")}-${String(tz.getDate()).padStart(2, "0")}`;
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", opts);
}
