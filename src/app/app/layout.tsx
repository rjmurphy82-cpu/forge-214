import { logout, switchSchool } from "@/app/actions";
import { AppNav } from "@/components/app-nav";
import { ForgeMark, SchoolCrest, Wordmark, brandStyle } from "@/components/brand";
import { requireSchool } from "@/lib/auth";
import { listSchools } from "@/lib/queries";

export const instant = false;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, school } = await requireSchool();
  const schools = user.role === "admin" ? await listSchools() : [];
  return (
    <div style={brandStyle(school)} className="min-h-dvh md:grid md:grid-cols-[260px_1fr]">
      <aside className="forge-surface flex flex-col gap-6 p-4 text-white md:sticky md:top-0 md:h-dvh md:p-5">
        <div className="flex items-center justify-between gap-2.5 px-1">
          <div className="flex items-center gap-2.5">
            <ForgeMark className="h-8 w-8" />
            <Wordmark light className="text-xl" />
          </div>
          <form action={logout} className="md:hidden">
            <button className="rounded-lg border border-white/20 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10">Sign out</button>
          </form>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-3">
          <div className="flex items-center gap-3">
            <SchoolCrest school={school} className="h-10 w-10" />
            <div className="min-w-0">
              <div className="truncate font-display text-lg leading-tight font-bold uppercase">{school.shortName}</div>
              <div className="truncate text-xs text-white/55">{school.mascot}</div>
            </div>
          </div>
          {schools.length > 1 && (
            <form action={switchSchool} className="mt-3 flex gap-2">
              <select name="schoolId" defaultValue={school.id} className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/20 px-2 py-1.5 text-xs text-white">
                {schools.map((s) => (
                  <option key={s.id} value={s.id} className="text-ink">
                    {s.shortName}
                  </option>
                ))}
              </select>
              <button className="rounded-lg bg-white/10 px-2.5 text-xs font-semibold hover:bg-white/20">Switch</button>
            </form>
          )}
        </div>

        <AppNav displayHref={`/s/${school.slug}/display`} />

        <div className="mt-auto hidden border-t border-white/10 pt-4 md:block">
          <div className="text-sm font-medium">{user.name}</div>
          <div className="mb-3 text-xs text-white/50">{user.role === "admin" ? "Signed in with the admin password" : `Coach · ${school.shortName}`}</div>
          <form action={logout}>
            <button className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
              </svg>
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 px-5 py-8 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
