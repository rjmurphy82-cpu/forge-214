"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { signIn, teacherDirectory, type DirSection } from "@/app/actions";

type DirSchool = { slug: string; name: string; logo: string | null; teachers: { id: number; name: string }[] };
type Kind = "student" | "teacher";
type Go = { kind: Kind; teacher: number; sec?: number; student?: number; done?: boolean; picked?: boolean };

// Same sign-in steps as the 214 stock sim: school → student/teacher → teacher → class → name → password.
export function LoginFlow({ schools }: { schools: DirSchool[] }) {
  const [school, setSchool] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("student");
  const [teacher, setTeacher] = useState<number | null>(null);
  const [tdir, setTdir] = useState<DirSection[] | null>(null);
  const [sec, setSec] = useState<number | null>(null);
  const [student, setStudent] = useState<number | null>(null);
  const [admin, setAdmin] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const go = useRef<Go | null>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  const withTeachers = schools.filter((s) => s.teachers.length);
  const sch = schools.find((s) => s.slug === school);
  const t = sch?.teachers.find((x) => x.id === teacher);
  const section = tdir?.find((s) => s.id === sec);
  const stu = section?.students.find((s) => s.id === student);

  async function loadTeacher(id: number) {
    setTdir(null);
    try {
      const d = await teacherDirectory(id);
      setTdir(d.sections);
      if (d.sections.length === 1) setSec(d.sections[0].id);
      const g = go.current;
      if (g && g.kind === "student" && g.teacher === id && !g.picked) {
        g.picked = true;
        const s = d.sections.find((x) => x.id === g.sec);
        if (s && s.students.some((x) => x.id === g.student)) {
          setSec(s.id);
          setStudent(g.student!);
        }
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  // Remember the last school picked, and open straight to a name from a sign-in slip's QR code.
  function restore() {
    try {
      const m = JSON.parse(localStorage.getItem("f214login") || "null");
      if (m && schools.some((s) => s.slug === m.school && s.teachers.length)) {
        setSchool(m.school);
        setKind(m.kind || "student");
      }
    } catch {}
    const m = (location.hash || "").match(/^#go=(s)\.(\d+)\.(\d+)\.(\d+)$|^#go=(t)\.(\d+)$/);
    if (m) {
      history.replaceState(null, "", location.pathname);
      const g: Go = m[1] ? { kind: "student", teacher: +m[2], sec: +m[3], student: +m[4] } : { kind: "teacher", teacher: +m[6] };
      go.current = g;
      const s = schools.find((x) => x.teachers.some((tt) => tt.id === g.teacher));
      if (s) {
        setSchool(s.slug);
        setKind(g.kind);
        setTeacher(g.teacher);
        if (g.kind === "student") loadTeacher(g.teacher);
      }
    }
  }

  useEffect(() => {
    const t = setTimeout(restore, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showPw = admin || (teacher && kind === "teacher") || stu;
  useEffect(() => {
    if (showPw) setTimeout(() => pwRef.current?.focus(), 0);
  }, [showPw]);

  function back(to: "all" | "teacher" | "sec" | "student") {
    setErr(null);
    if (to === "all") {
      setAdmin(false);
      setSchool(null);
    }
    if (to === "all" || to === "teacher") {
      setTeacher(null);
      setTdir(null);
    }
    if (to === "all" || to === "teacher" || to === "sec") setSec(null);
    setStudent(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const pw = pwRef.current?.value || "";
    if (!pw) return;
    start(async () => {
      const body = admin ? { kind: "admin" as const, password: pw } : kind === "teacher" ? { kind, id: teacher!, password: pw } : { kind, id: student!, password: pw };
      const r = await signIn(body);
      if ("error" in r) {
        setErr(r.error);
        pwRef.current?.focus();
        return;
      }
      try {
        localStorage.setItem("f214login", JSON.stringify({ school, kind }));
      } catch {}
      window.location.assign(r.to);
    });
  }

  const crumbs: [() => void, string][] = [];
  if (admin) crumbs.push([() => back("all"), "Start over"]);
  else {
    if (sch) crumbs.push([() => back("all"), sch.name]);
    if (t) crumbs.push([() => back("teacher"), t.name]);
    if (section && tdir && tdir.length > 1) crumbs.push([() => back("sec"), section.period]);
    if (stu) crumbs.push([() => back("student"), stu.name]);
  }

  const pwForm = (who: string, hint: string) => (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.05] p-6" aria-busy={busy} autoComplete="off">
      <span className="font-display text-3xl font-bold text-white uppercase">{who}</span>
      <label htmlFor="lpw" className="eyebrow text-white/60">Password</label>
      <input
        id="lpw"
        ref={pwRef}
        type="password"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        className="rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-lg text-white outline-none focus:border-accent focus:ring-4 focus:ring-accent/20"
      />
      <span className="text-sm text-white/50">{hint}</span>
      <button type="submit" disabled={busy} className="btn-primary h-14 text-lg">
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );

  const tile = "flex min-h-[76px] items-center gap-4 rounded-xl border border-white/10 bg-white/[0.05] px-5 py-3.5 text-left text-xl font-semibold text-white transition hover:border-white/30 hover:bg-white/[0.09]";

  let body: React.ReactNode;
  let title = "Sign in";
  if (admin) {
    title = "District admin";
    body = pwForm("District admin", "The admin password is set in Vercel.");
  } else if (!school) {
    body = withTeachers.length ? (
      <>
        <span className="eyebrow text-white/60">Pick your school</span>
        <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
          {withTeachers.map((s) => (
            <button key={s.slug} type="button" className={tile} onClick={() => { setErr(null); setSchool(s.slug); }}>
              {s.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.logo} alt="" className="h-12 w-12 object-contain" />
              ) : null}
              <span>{s.name}</span>
            </button>
          ))}
        </div>
      </>
    ) : (
      <p className="text-white/60">No classes are set up yet. The district admin adds them from the roster spreadsheet.</p>
    );
  } else if (!teacher) {
    body = (
      <>
        <div className="flex flex-wrap gap-2.5" role="tablist" aria-label="I am a">
          {(["student", "teacher"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`h-[52px] rounded-full border px-6 text-lg font-semibold transition ${kind === k ? "border-accent bg-accent text-white" : "border-white/20 text-white/70 hover:text-white"}`}
            >
              {k === "student" ? "I’m a student" : "I’m a coach"}
            </button>
          ))}
        </div>
        <span className="eyebrow text-white/60">{kind === "student" ? "Who’s your teacher?" : "Which coach are you?"}</span>
        <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
          {sch!.teachers.map((x) => (
            <button
              key={x.id}
              type="button"
              className={tile}
              onClick={() => {
                setErr(null);
                setTeacher(x.id);
                if (kind === "student") loadTeacher(x.id);
              }}
            >
              {x.name}
            </button>
          ))}
        </div>
      </>
    );
  } else if (kind === "teacher") {
    body = pwForm(t?.name ?? "", "Your password is on the sheet the district admin gave you.");
  } else if (!tdir) {
    body = <p className="text-white/50">Loading…</p>;
  } else if (!section) {
    body = (
      <>
        <span className="eyebrow text-white/60">Which class are you in?</span>
        <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
          {tdir.map((s) => (
            <button key={s.id} type="button" className={tile} onClick={() => setSec(s.id)}>
              <span>
                {s.period}
                <small className="block text-sm font-normal text-white/50">{s.students.length} students</small>
              </span>
            </button>
          ))}
        </div>
        {tdir.length === 0 && <p className="text-white/50">No students in this coach’s classes yet.</p>}
      </>
    );
  } else if (!stu) {
    body = (
      <>
        <span className="eyebrow text-white/60">Find your name</span>
        <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
          {section.students.map((s) => (
            <button key={s.id} type="button" className={`${tile} min-h-[62px] text-lg`} onClick={() => setStudent(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </>
    );
  } else {
    body = pwForm(stu.name, "Your password is on the slip from your coach. Lost it? Your coach can make you a new one.");
  }

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-6 px-5 pt-11 pb-20">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-6xl font-bold text-white uppercase">{title}</h1>
        <p className="text-lg text-white/60">District 214 weight room · PRs, records and progress</p>
      </div>
      {crumbs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {crumbs.map(([fn, label], i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <span className="text-white/30" aria-hidden>›</span>}
              <button type="button" onClick={fn} className="rounded-full border border-white/15 px-3 py-1 font-semibold text-white/80 hover:bg-white/10">
                {label}
              </button>
            </span>
          ))}
        </div>
      )}
      {err && (
        <div role="alert" className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-red-100">
          {err}
        </div>
      )}
      {body}
      {!admin && (
        <button type="button" className="self-start text-sm text-white/50 underline hover:text-white" onClick={() => { back("all"); setAdmin(true); }}>
          District admin sign-in
        </button>
      )}
    </div>
  );
}
