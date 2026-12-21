import { Suspense } from "react";
import Link from "next/link";
import { ForgeMark, Wordmark } from "@/components/brand";
import { SignOutIfSignedIn } from "@/components/sign-out";

export const metadata = { title: "Technique" };

export default function PublicTechniqueLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="forge-surface text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link href="/" className="flex items-center gap-2">
            <ForgeMark className="h-8 w-8" />
            <Wordmark light className="text-xl" />
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/technique" className="text-sm font-semibold text-white/70 hover:text-white">All lifts</Link>
            <Suspense>
              <SignOutIfSignedIn />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  );
}
