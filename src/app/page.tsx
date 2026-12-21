import Link from "next/link";
import { ForgeMark, SchoolCrest, Wordmark } from "@/components/brand";
import { APP_NAME, APP_TAGLINE, DISTRICT_NAME } from "@/lib/config";
import { listSchools } from "@/lib/queries";

export const instant = false;

export default async function Home() {
  const schools = await listSchools();
  return (
    <main className="forge-surface min-h-dvh text-white">
      <div className="mx-auto flex max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ForgeMark className="h-10 w-10" />
            <Wordmark light />
          </div>
          <div className="flex items-center gap-2">
            <Link href="/technique" className="btn text-white/80 hover:text-white">
              Lift technique
            </Link>
            <Link href="/login" className="btn border border-white/20 bg-white/5 text-white hover:bg-white/10">
              Sign in
            </Link>
          </div>
        </header>

        <section className="py-24 md:py-32">
          <div className="eyebrow text-accent">{DISTRICT_NAME}</div>
          <h1 className="mt-4 max-w-4xl font-display text-6xl leading-[0.95] font-bold uppercase md:text-8xl">
            Built in the weight room. <span className="text-accent">Proven on the board.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-white/70">
            {APP_NAME} tracks every max, flags every PR, and puts your school&rsquo;s record boards up on the fitness center screens.
          </p>
        </section>

        <section>
          <div className="eyebrow mb-4 text-white/50">Record boards</div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {schools.map((s) => (
              <div
                key={s.id}
                className="group rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur transition hover:border-white/25 hover:bg-white/[0.07]"
              >
                <div className="flex items-center gap-4">
                  <SchoolCrest school={s} className="h-14 w-14" />
                  <div>
                    <div className="font-display text-2xl font-bold uppercase">{s.shortName}</div>
                    <div className="text-sm text-white/60">
                      {s.mascot} · {s.city}
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex gap-2">
                  <Link href={`/s/${s.slug}`} className="btn flex-1 bg-white text-ink hover:bg-white/90">
                    Record board
                  </Link>
                  <Link href={`/s/${s.slug}/display`} className="btn flex-1 border border-white/20 text-white hover:bg-white/10">
                    TV display
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-24 border-t border-white/10 pt-6 text-sm text-white/40">
          {APP_NAME} · {APP_TAGLINE}
        </footer>
      </div>
    </main>
  );
}
