import Link from "next/link";
import { LiftPlayer, LiftThumb } from "@/components/lift-figure";
import { TECHNIQUES, type Technique } from "@/lib/technique";

/** Card grid of every lift, linking to `${base}/${slug}`. */
export function TechniqueGrid({ base }: { base: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {TECHNIQUES.map((t) => (
        <Link key={t.slug} href={`${base}/${t.slug}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
          <div className="forge-surface text-white">
            <LiftThumb t={t} className="mx-auto block h-52 w-full" />
          </div>
          <div className="p-4">
            <div className="font-display text-2xl font-bold uppercase group-hover:text-accent">{t.name}</div>
            <p className="mt-1 text-sm text-ink/60">{t.summary}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function TechniqueDetail({ t, base }: { t: Technique; base: string }) {
  const i = TECHNIQUES.findIndex((x) => x.slug === t.slug);
  const prev = TECHNIQUES[(i - 1 + TECHNIQUES.length) % TECHNIQUES.length];
  const next = TECHNIQUES[(i + 1) % TECHNIQUES.length];
  return (
    <div className="space-y-6">
      <LiftPlayer t={t} dark />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-display text-xl font-bold uppercase">Common faults</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink/80">
            {t.faults.map((f) => (
              <li key={f} className="flex gap-2">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-red-100 text-[10px] font-bold text-red-700" aria-hidden>
                  ✕
                </span>
                {f}
              </li>
            ))}
          </ul>
        </div>
        {t.safety && (
          <div className="card border-l-4 border-l-accent p-5">
            <h2 className="font-display text-xl font-bold uppercase">Safety</h2>
            <p className="mt-3 text-sm text-ink/80">{t.safety}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-3 text-sm font-semibold">
        <Link href={`${base}/${prev.slug}`} className="btn-ghost">← {prev.name}</Link>
        <Link href={base} className="btn-ghost">All lifts</Link>
        <Link href={`${base}/${next.slug}`} className="btn-ghost">{next.name} →</Link>
      </div>
    </div>
  );
}
