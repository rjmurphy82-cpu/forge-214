import type { CSSProperties } from "react";
import { APP_NAME } from "@/lib/config";

type SchoolLike = { primaryColor: string; accentColor: string; shortName: string; logoUrl: string | null };

export function brandStyle(school?: Pick<SchoolLike, "primaryColor" | "accentColor"> | null): CSSProperties {
  if (!school) return {};
  return { ["--brand" as string]: school.primaryColor, ["--accent" as string]: school.accentColor };
}

/** Forge 214 product mark: a struck-iron hexagon with the district number. */
export function ForgeMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id="fm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="color-mix(in oklab, var(--accent) 60%, #7a1d00)" />
        </linearGradient>
      </defs>
      <path d="M24 2 43 13v22L24 46 5 35V13z" fill="url(#fm-g)" />
      <path d="M24 6.5 39.2 15.3v17.4L24 41.5 8.8 32.7V15.3z" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1" />
      <text x="24" y="30.5" textAnchor="middle" fontFamily="var(--font-barlow)" fontWeight="800" fontSize="17" fill="#fff" letterSpacing="-0.5">
        214
      </text>
    </svg>
  );
}

export function Wordmark({ className = "", light = false }: { className?: string; light?: boolean }) {
  const [first, ...rest] = APP_NAME.split(" ");
  return (
    <span className={`font-display text-2xl font-bold tracking-wide uppercase ${light ? "text-white" : "text-ink"} ${className}`}>
      {first}
      {rest.length > 0 && <span className="text-accent"> {rest.join(" ")}</span>}
    </span>
  );
}

/** School crest: uploaded logo if set, otherwise a monogram shield in school colors. */
export function SchoolCrest({ school, className = "h-12 w-12" }: { school: SchoolLike; className?: string }) {
  if (school.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={school.logoUrl} alt={`${school.shortName} logo`} className={`${className} object-contain`} />;
  }
  return (
    <svg viewBox="0 0 48 56" className={className} aria-label={`${school.shortName} crest`}>
      <path d="M24 2 45 9v19c0 13-9 22-21 26C12 50 3 41 3 28V9z" fill={school.accentColor} />
      <path d="M24 6 41 12v16c0 11-7.5 18.5-17 22-9.5-3.5-17-11-17-22V12z" fill={school.primaryColor} />
      <text x="24" y="36" textAnchor="middle" fontFamily="var(--font-barlow)" fontWeight="800" fontSize="24" fill="#fff">
        {school.shortName.charAt(0)}
      </text>
    </svg>
  );
}
