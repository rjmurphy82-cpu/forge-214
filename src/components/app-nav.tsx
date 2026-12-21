"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/app", label: "Dashboard", icon: "M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z" },
  { href: "/app/calendar", label: "Calendar", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { href: "/app/workouts", label: "Workouts", icon: "M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" },
  { href: "/app/velocity", label: "Bar speed", icon: "M3 17a9 9 0 0 1 18 0M12 17l4-6M5 17h2M17 17h2M12 8v2" },
  { href: "/app/log", label: "Log results", icon: "M12 5v14M5 12h14" },
  { href: "/app/classes", label: "Classes", icon: "M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14M4 19h16M9 7h6M9 11h6" },
  { href: "/app/athletes", label: "Students", icon: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0" },
  { href: "/app/records", label: "Record boards", icon: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" },
  { href: "/app/technique", label: "Technique", icon: "M12 4a2 2 0 1 0 0 .01M9 21l2-7-3-3 2-4h4l3 4M7 11l3-4M14 14l3 7" },
  { href: "/app/announcements", label: "Announcements", icon: "M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6" },
  { href: "/app/results", label: "All results", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/app/integrations", label: "Integrations", icon: "M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5" },
  { href: "/app/settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" },
];

export function AppNav({ displayHref }: { displayHref: string }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {ITEMS.map((it) => {
        const active = it.href === "/app" ? path === "/app" : path.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active ? "bg-white/12 text-white" : "text-white/65 hover:bg-white/6 hover:text-white"
            }`}
          >
            <Icon d={it.icon} active={active} />
            {it.label}
          </Link>
        );
      })}
      <a
        href={displayHref}
        target="_blank"
        rel="noreferrer"
        className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/65 transition hover:bg-white/6 hover:text-white"
      >
        <Icon d="M3 5h18v12H3zM8 21h8M12 17v4" active={false} />
        TV display ↗
      </a>
    </nav>
  );
}

function Icon({ d, active }: { d: string; active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-[18px] w-[18px] ${active ? "text-accent" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
