import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { ForgeMark, Wordmark } from "@/components/brand";
import { LoginFlow } from "@/components/login-flow";
import { db } from "@/db";
import { getCurrentUser } from "@/lib/auth";

export const instant = false;
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const u = await getCurrentUser();
  if (u) redirect(u.role === "student" ? "/me" : "/app");
  const rows = (await db.execute(sql`
    select sc.slug, sc.short_name as name, sc.logo_url as logo, sc.sort_order, t.id, t.name as teacher
    from schools sc left join teachers t on t.school_id = sc.id and t.active
    order by sc.sort_order, t.name
  `)) as unknown as { slug: string; name: string; logo: string | null; id: number | null; teacher: string | null }[];
  const schools: { slug: string; name: string; logo: string | null; teachers: { id: number; name: string }[] }[] = [];
  for (const r of rows) {
    let s = schools.find((x) => x.slug === r.slug);
    if (!s) schools.push((s = { slug: r.slug, name: r.name, logo: r.logo, teachers: [] }));
    if (r.id) s.teachers.push({ id: r.id, name: r.teacher! });
  }
  return (
    <main className="forge-surface min-h-dvh">
      <header className="mx-auto flex max-w-[900px] items-center justify-between px-5 pt-6">
        <Link href="/" className="flex items-center gap-3">
          <ForgeMark className="h-9 w-9" />
          <Wordmark light className="text-xl" />
        </Link>
      </header>
      <LoginFlow schools={schools} />
    </main>
  );
}
