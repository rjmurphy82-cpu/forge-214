"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type Slide = { key: string; title: string; node: ReactNode };

export function DisplayRotator({ slides, intervalSeconds, refreshSeconds = 120 }: { slides: Slide[]; intervalSeconds: number; refreshSeconds?: number }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [cursor, setCursor] = useState(false);
  const idx = slides.length ? i % slides.length : 0;

  useEffect(() => {
    if (slides.length < 2) return;
    const t = setTimeout(() => setI((n) => n + 1), intervalSeconds * 1000);
    return () => clearTimeout(t);
  }, [i, intervalSeconds, slides.length]);

  // Pull fresh data periodically so new PRs show up without touching the TV.
  useEffect(() => {
    const t = setInterval(() => router.refresh(), refreshSeconds * 1000);
    return () => clearInterval(t);
  }, [router, refreshSeconds]);

  // Keep the screen awake where the browser allows it.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const req = () => nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    req();
    const onVis = () => document.visibilityState === "visible" && req();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") setI((n) => n + 1);
      if (e.key === "ArrowLeft") setI((n) => (n - 1 + slides.length) % slides.length);
      if (e.key === "f") document.documentElement.requestFullscreen?.().catch(() => {});
    };
    let t: ReturnType<typeof setTimeout>;
    const onMove = () => {
      setCursor(true);
      clearTimeout(t);
      t = setTimeout(() => setCursor(false), 2500);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousemove", onMove);
      clearTimeout(t);
    };
  }, [slides.length]);

  const slide = slides[idx];
  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${cursor ? "" : "cursor-none"}`}>
      <div key={`${slide?.key}-${i}`} className="animate-fade-up flex min-h-0 flex-1 flex-col">
        {slide?.node}
      </div>
      <div className="mt-[1.2vh] flex items-center gap-[0.6vw]">
        {slides.map((s, k) => (
          <div key={s.key} className="h-[0.35vh] flex-1 overflow-hidden rounded-full bg-white/12">
            {k === idx && (
              <div
                key={i}
                className="h-full origin-left rounded-full bg-accent"
                style={{ animation: `slide-progress ${intervalSeconds}s linear forwards` }}
              />
            )}
            {k < idx && <div className="h-full bg-white/35" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (!now) return null;
  return (
    <div className="text-right leading-none">
      <div className="font-display text-[2.6vw] font-bold tabular">
        {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
      </div>
      <div className="mt-[0.4vh] text-[0.85vw] tracking-[0.2em] text-white/55 uppercase">
        {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
      </div>
    </div>
  );
}
