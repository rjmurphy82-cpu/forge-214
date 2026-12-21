import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, actions, children }: { eyebrow?: string; title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="eyebrow mb-1 text-accent">{eyebrow}</div>}
        <h1 className="font-display text-4xl font-bold tracking-tight uppercase">{title}</h1>
        {children && <div className="mt-2 max-w-2xl text-sm text-ink/60">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card p-5">
      <div className="label">{label}</div>
      <div className="font-display text-4xl font-bold tabular">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink/50">{hint}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-black/15 bg-white/50 px-6 py-10 text-center">
      <div className="font-display text-xl font-semibold uppercase">{title}</div>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-ink/60">{children}</div>}
    </div>
  );
}

export function Badge({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "muted" | "brand" }) {
  const cls =
    tone === "accent"
      ? "bg-accent/12 text-[color-mix(in_oklab,var(--accent)_75%,black)]"
      : tone === "brand"
        ? "bg-brand text-white"
        : "bg-black/5 text-ink/60";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${cls}`}>{children}</span>;
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" | "success" }) {
  const cls =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-amber-200 bg-amber-50 text-amber-900";
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}
