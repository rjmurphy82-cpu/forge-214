import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import QRCode from "qrcode";
import { ForgeMark } from "@/components/brand";
import { PrintButton } from "@/components/print-button";
import { SignOutButton } from "@/components/sign-out";
import { db } from "@/db";
import { requireStaff } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";
import { decPw } from "@/lib/passwords";

export const instant = false;
export const metadata = { title: "Sign-in slips" };

type Row = {
  sectionId: number; period: string; teacherId: number; teacher: string; teacherPwEnc: string | null;
  school: string; logo: string | null; accent: string; id: number | null; display: string | null; pwEnc: string | null;
};

// Printable sign-in slips, one page per class: the coach's sign-in on top, cut-apart student slips below.
// Each slip's QR code opens the sign-in page with school, coach, class and name already picked.
export default async function SlipsPage({ searchParams }: { searchParams: Promise<{ section?: string; teacher?: string }> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const sectionId = Number(sp.section) || 0;
  const teacherId = Number(sp.teacher) || 0;
  if (!sectionId && !teacherId) notFound();
  const rows = (await db.execute(sql`
    select se.id as "sectionId", se.period, t.id as "teacherId", t.name as teacher, t.pw_enc as "teacherPwEnc",
      sc.short_name as school, sc.logo_url as logo, sc.accent_color as accent, a.id, a.display, a.pw_enc as "pwEnc"
    from sections se join teachers t on t.id = se.teacher_id join schools sc on sc.id = t.school_id
    left join athletes a on a.section_id = se.id and a.active
    where se.active and ${sectionId ? sql`se.id = ${sectionId}` : sql`t.id = ${teacherId}`}
      ${user.role === "teacher" ? sql`and t.id = ${user.id}` : sql``}
    order by se.period, a.display
  `)) as unknown as Row[];
  if (!rows.length) notFound();

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const classes = new Map<number, Row[]>();
  for (const r of rows) (classes.get(r.sectionId) || classes.set(r.sectionId, []).get(r.sectionId)!).push(r);

  const qr = async (path: string) => QRCode.toString(origin + path, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  const pages = await Promise.all(
    [...classes.values()].map(async (list) => {
      const c = list[0];
      const kids = await Promise.all(
        list.filter((r) => r.id).map(async (r) => ({ id: r.id!, name: r.display!, pw: decPw(r.pwEnc), svg: await qr(`/login#go=s.${c.teacherId}.${c.sectionId}.${r.id}`) })),
      );
      const showTeacher = user.role === "admin" || user.id === c.teacherId;
      return { c, kids, teacherPw: showTeacher ? decPw(c.teacherPwEnc) : null, teacherSvg: await qr(`/login#go=t.${c.teacherId}`) };
    }),
  );

  return (
    <div className="min-h-dvh bg-white text-black print:bg-white">
      <style>{`@media print { @page { margin: 0.4in; } .page { break-after: page; } .noprint { display: none !important; } }`}</style>
      <div className="noprint sticky top-0 z-10 flex items-center justify-between border-b bg-white/95 px-6 py-3 backdrop-blur">
        <div className="text-sm text-black/60">{pages.reduce((n, p) => n + p.kids.length, 0)} slips · one page per class. Cut along the dashed lines.</div>
        <div className="flex items-center gap-2">
          <PrintButton />
          <SignOutButton light />
        </div>
      </div>
      {pages.map(({ c, kids, teacherPw, teacherSvg }) => (
        <div key={c.sectionId} className="page mx-auto max-w-[7.5in] px-2 py-6">
          <div className="mb-4 flex items-center gap-4 border-b-2 border-black pb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.logo && <img src={c.logo} alt="" className="h-12 w-12 object-contain" />}
            <div className="flex-1">
              <div className="font-display text-2xl font-bold uppercase">{c.teacher} · {c.period}</div>
              <div className="text-sm text-black/60">{c.school} · {APP_NAME} sign-in slips</div>
            </div>
            {teacherPw && (
              <div className="flex items-center gap-3 rounded-lg border border-black/20 px-3 py-2">
                <div className="h-16 w-16" dangerouslySetInnerHTML={{ __html: teacherSvg }} />
                <div className="text-xs">
                  <div className="font-semibold uppercase">Coach sign-in</div>
                  <div>{c.teacher}</div>
                  <div className="font-mono text-base font-bold">{teacherPw}</div>
                </div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2">
            {kids.map((k) => (
              <div key={k.id} className="flex items-center gap-3 border border-dashed border-black/40 p-3" style={{ breakInside: "avoid" }}>
                <div className="h-[84px] w-[84px] shrink-0" dangerouslySetInnerHTML={{ __html: k.svg }} />
                <div className="min-w-0 flex-1 text-[12px] leading-snug">
                  <div className="flex items-center gap-1.5">
                    <ForgeMark className="h-4 w-4" />
                    <span className="font-display text-[11px] font-bold tracking-wider uppercase">{APP_NAME}</span>
                  </div>
                  <div className="mt-1 truncate text-lg font-bold">{k.name}</div>
                  <div>
                    Password: <span className="font-mono text-base font-bold">{k.pw ?? "ask your coach"}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-black/60">
                    Scan, or go to {origin.replace(/^https?:\/\//, "")} → {c.school} → {c.teacher} → {c.period}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {kids.length === 0 && <p className="text-sm text-black/50">No students in this class yet.</p>}
        </div>
      ))}
    </div>
  );
}
