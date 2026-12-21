"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { previewOrImportRoster } from "@/app/actions";

type Res = Awaited<ReturnType<typeof previewOrImportRoster>> | undefined;

export function RosterImport() {
  const [csv, setCsv] = useState("");
  const [state, action, pending] = useActionState<Res, FormData>(async (s, fd) => previewOrImportRoster(s, fd), undefined);
  const commitRef = useRef<HTMLInputElement>(null);
  const p = state?.preview;

  return (
    <form action={action} className="space-y-4">
      <input ref={commitRef} type="hidden" name="commit" value="0" />
      <textarea
        name="csv"
        rows={7}
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        className="input font-mono text-xs"
        placeholder={"School,Teacher,Period,First Name,Last Name,Gender,Grad Year,Weight,Sport\nHersey,Coach Murphy,P3,Jack,Miller,M,2028,185,Football"}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="btn-ghost cursor-pointer">
          Choose CSV file
          <input
            type="file"
            accept=".csv,.tsv,.txt"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setCsv(await f.text());
            }}
          />
        </label>
        <button type="submit" className="btn-dark" disabled={pending || !csv.trim()} onClick={() => commitRef.current && (commitRef.current.value = "0")}>
          {pending ? "Checking…" : "Preview"}
        </button>
        {p && !state?.committed && p.totals.newStudents + p.totals.newTeachers > 0 && (
          <button type="submit" className="btn-primary" disabled={pending} onClick={() => commitRef.current && (commitRef.current.value = "1")}>
            Import {p.totals.newStudents} new student{p.totals.newStudents === 1 ? "" : "s"}
          </button>
        )}
        <a href="/roster-template.csv" className="text-sm font-semibold text-accent">Download template</a>
      </div>

      {state?.error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{state.error}</p>}

      {p && (
        <div className="space-y-3 rounded-xl border border-black/10 p-4 text-sm">
          {state?.committed ? (
            <p className="font-semibold text-emerald-700">
              Imported. Print sign-in slips now: passwords are also on each student’s page if one gets lost.
            </p>
          ) : (
            <p>
              <b>{p.totals.students}</b> students in <b>{p.totals.classes}</b> classes across <b>{p.totals.teachers}</b> coaches.{" "}
              <b>{p.totals.newStudents}</b> new students and <b>{p.totals.newTeachers}</b> new coaches would be added.
            </p>
          )}
          {p.warnings.length > 0 && (
            <ul className="list-disc space-y-1 rounded-lg bg-amber-50 py-2 pr-3 pl-6 text-amber-900">
              {p.warnings.slice(0, 25).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
              {p.warnings.length > 25 && <li>…and {p.warnings.length - 25} more</li>}
            </ul>
          )}
          <table className="w-full">
            <thead className="text-left text-xs text-ink/50 uppercase">
              <tr>
                <th className="py-1">School</th>
                <th className="py-1">Coach · class</th>
                <th className="py-1 text-right">Students</th>
                <th className="py-1">New names</th>
                {state?.committed && <th />}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {p.classes.map((c, i) => (
                <tr key={i}>
                  <td className="py-1.5">{c.school}</td>
                  <td className="py-1.5">{c.teacher} · {c.period}</td>
                  <td className="py-1.5 text-right tabular">{c.students}</td>
                  <td className="py-1.5 text-xs text-ink/60">{c.newNames.join(", ") || "—"}</td>
                  {state?.committed && (
                    <td className="py-1.5 text-right">
                      <Link href={`/print/slips?section=${p.imported?.sectionIds[i]}`} target="_blank" className="text-xs font-semibold text-accent">Slips ↗</Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </form>
  );
}
