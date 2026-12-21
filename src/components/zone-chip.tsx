import { zoneFor } from "@/lib/vbt";

/** A small swatch plus the zone's short name. Text stays ink so it reads in any school's colors. */
export function ZoneChip({ v, label = true }: { v: number; label?: boolean }) {
  const z = zoneFor(v);
  return (
    <span className="inline-flex items-center gap-1 align-middle text-[11px] text-ink/60" title={z.label}>
      <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: z.color }} />
      {label && z.short}
    </span>
  );
}
