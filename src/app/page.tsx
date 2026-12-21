import { Suspense } from "react";
import Link from "next/link";
import { ForgeMark, SchoolCrest, Wordmark } from "@/components/brand";
import { LiftLoop } from "@/components/lift-figure";
import { SignOutIfSignedIn } from "@/components/sign-out";
import { APP_NAME, DISTRICT_NAME } from "@/lib/config";
import { listSchools } from "@/lib/queries";
import { TECHNIQUES, getTechnique } from "@/lib/technique";

export const instant = false;

// District 214 brand: charcoal and 214 Red (PMS 200C).
const D214 = { ["--brand" as string]: "#2d2b26", ["--accent" as string]: "#ba0c2f" };

export default async function Home() {
  const schools = await listSchools();
  const hero = getTechnique("power-clean")!;
  return (
    <main style={D214} className="min-h-dvh bg-[#2d2b26] text-white">
      {/* Hero */}
      <div className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:repeating-linear-gradient(135deg,#fff_0_1px,transparent_1px_14px)]" />
        <div className="relative mx-auto max-w-6xl px-6 pt-7">
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ForgeMark className="h-10 w-10" />
              <Wordmark light />
            </div>
            <nav className="flex items-center gap-2">
              <Link href="/technique" className="btn hidden text-white/75 hover:text-white sm:inline-flex">
                Lift technique
              </Link>
              <Suspense>
                <SignOutIfSignedIn
                  fallback={
                    <Link href="/login" className="btn bg-accent text-white shadow-[0_8px_24px_-8px_rgba(186,12,47,.8)] hover:brightness-110">
                      Sign in
                    </Link>
                  }
                />
              </Suspense>
            </nav>
          </header>

          <section className="grid items-center gap-10 py-16 md:grid-cols-[1.15fr_1fr] md:py-24">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-4 w-4 bg-accent" aria-hidden />
                <span className="text-sm font-bold tracking-[0.3em] text-white/80 uppercase">{DISTRICT_NAME}</span>
              </div>
              <h1 className="mt-6 font-display text-6xl leading-[0.9] font-extrabold uppercase md:text-[6.5rem]">
                Built in the
                <br />
                weight room.
                <span className="mt-2 block text-[#e0223f]">Proven on the board.</span>
              </h1>
              <p className="mt-7 max-w-lg text-lg text-white/70">
                {APP_NAME} tracks every max, flags every PR, teaches every lift, and puts each school&rsquo;s record boards up on the fitness center screens.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/login" className="btn bg-accent px-6 py-3.5 text-base text-white hover:brightness-110">
                  Sign in
                </Link>
                <Link href="/technique" className="btn border-2 border-white/80 px-6 py-3 text-base text-white hover:bg-white hover:text-[#2d2b26]">
                  Learn the lifts
                </Link>
              </div>
            </div>

            {/* Red block with a white sweep, echoing the 214 mark, and a live lift demo */}
            <div className="relative mx-auto aspect-square w-full max-w-[460px]">
              <div className="absolute inset-0 bg-accent shadow-[0_40px_80px_-30px_rgba(186,12,47,.7)]" />
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="none">
                <path d="M0 1 C 62 1, 80 40, 80 50 C 80 72, 52 99, 0 99 L 0 84 C 38 84, 64 68, 64 50 C 64 30, 44 3, 0 1 Z" fill="#fff" fillOpacity="0.95" />
              </svg>
              <div className="absolute inset-0 overflow-hidden">
                <LiftLoop t={hero} className="absolute top-[14%] left-[-4%] h-[72%] w-[72%] text-white drop-shadow-[0_6px_10px_rgba(0,0,0,.25)] [--accent:#2d2b26]" />
              </div>
            </div>
          </section>
        </div>

        {/* Stat strip */}
        <div className="relative border-y border-white/10 bg-black/25">
          <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-white/10 px-6">
            {[
              [String(schools.length), "High schools"],
              [String(TECHNIQUES.length), "Tested lifts"],
              ["Live", "TV record boards"],
            ].map(([n, l]) => (
              <div key={l} className="px-4 py-6 text-center first:pl-0 last:pr-0">
                <div className="font-display text-4xl font-extrabold text-white md:text-5xl">{n}</div>
                <div className="mx-auto mt-2 h-1 w-8 bg-accent" aria-hidden />
                <div className="mt-2 text-xs font-bold tracking-[0.25em] text-white/60 uppercase">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Schools */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="font-display text-4xl font-extrabold uppercase md:text-5xl">
            Record boards<span className="text-[#e0223f]">.</span>
          </h2>
          <span className="hidden text-sm text-white/50 sm:block">Pick a school</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {schools.map((s) => (
            <div key={s.id} className="group relative overflow-hidden bg-[#24221e] p-5 ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:ring-white/25">
              <span aria-hidden className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-accent transition group-hover:scale-x-100" />
              <div className="flex items-center gap-4">
                <SchoolCrest school={s} className="h-14 w-14" />
                <div>
                  <div className="font-display text-2xl font-bold uppercase">{s.shortName}</div>
                  <div className="text-sm text-white/55">
                    {s.mascot} · {s.city}
                  </div>
                </div>
              </div>
              <div className="mt-5 flex gap-2">
                <Link href={`/s/${s.slug}`} className="btn flex-1 bg-white text-[#2d2b26] hover:bg-accent hover:text-white">
                  Record board
                </Link>
                <Link href={`/s/${s.slug}/display`} className="btn flex-1 border border-white/20 text-white hover:border-white/60">
                  TV display
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6 text-sm text-white/45">
          <span>
            {APP_NAME} · {DISTRICT_NAME}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 bg-accent" aria-hidden /> Strength &amp; performance
          </span>
        </div>
      </footer>
    </main>
  );
}
