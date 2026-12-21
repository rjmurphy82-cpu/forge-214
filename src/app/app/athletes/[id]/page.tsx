import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { deleteAthlete, deleteResult, resetAthletePassword, updateAthlete } from "@/app/actions";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { AthleteFields, gradYearOptions } from "@/components/athlete-fields";
import { ProgressChart } from "@/components/progress-chart";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { db, schema } from "@/db";
import { requireSchool } from "@/lib/auth";
import { formatDate, formatDelta, formatValue, gradeFor, gradeLabel } from "@/lib/format";
import { athleteHistory, athletePrs, athleteRanks, schoolSections } from "@/lib/queries";
import { decPw } from "@/lib/passwords";

export const instant = false;

export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const { school } = await requireSchool();
  const id = Number((await params).id);
  if (!Number.isFinite(id)) notFound();
  const [a] = await db.select().from(schema.athletes).where(eq(schema.athletes.id, id));
  if (!a || a.schoolId !== school.id) notFound();
  const [prs, history, ranks, sections] = await Promise.all([athletePrs(id), athleteHistory(id), athleteRanks(id), schoolSections(school.id)]);
  const pw = decPw(a.pwEnc);
  const grade = gradeFor(a.gradYear);

  return (
    <>
      <div className="mb-4 text-sm">
        <Link href="/app/athletes" className="text-ink/50 hover:text-accent">← Students</Link>
      </div>
      <PageHeader
        eyebrow={`${a.gender === "M" ? "Boys" : "Girls"} · ${gradeLabel(grade)} · Class of ${a.gradYear}${a.sport ? ` · ${a.sport}` : ""}`}
        title={a.display}
        actions={<Link href={`/app/log?athlete=${a.id}`} className="btn-primary">+ Log result</Link>}
      >
        {a.bodyWeight ? `${a.bodyWeight} lb` : null} {!a.active && <Badge tone="muted">Inactive</Badge>} {a.isDemo && <Badge tone="muted">Sample data</Badge>}
      </PageHeader>

      {prs.length === 0 ? (
        <Empty title="No results yet">Log a test for {a.first} to start tracking PRs.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {prs.map((p) => {
            const pts = history.filter((h) => h.exerciseId === p.exerciseId);
            return (
              <div key={p.exerciseId} className="card p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="label mb-0">{p.name}</div>
                    <div className="font-display text-4xl font-bold tabular">{formatValue(p.value, p.unit)}</div>
                    <div className="text-xs text-ink/50">
                      Best · {formatDate(p.testedOn)} · {p.attempts} test{p.attempts === 1 ? "" : "s"}
                    </div>
                    <RankLine r={ranks.find((x) => x.exerciseId === p.exerciseId)} />
                  </div>
                  <Badge>PR</Badge>
                </div>
                <div className="mt-3 text-ink">
                  <ProgressChart points={pts} unit={p.unit} lowerIsBetter={p.lowerIsBetter} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_380px]">
        <section className="card overflow-hidden">
          <h2 className="border-b border-black/5 px-5 py-4 font-display text-xl font-bold uppercase">History</h2>
          {history.length === 0 ? (
            <p className="p-5 text-sm text-ink/50">No results yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-black/[0.02] text-left text-xs tracking-wide text-ink/50 uppercase">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Date</th>
                  <th className="px-5 py-2.5 font-semibold">Lift</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Result</th>
                  <th className="px-5 py-2.5 font-semibold"></th>
                  <th className="px-5 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-5 py-2.5 text-ink/60 tabular">{formatDate(h.testedOn)}</td>
                    <td className="px-5 py-2.5">{h.exerciseName}</td>
                    <td className="px-5 py-2.5 text-right font-semibold tabular">{formatValue(h.value, h.unit)}</td>
                    <td className="px-5 py-2.5">
                      {h.isPr && h.previousBest !== null && (
                        <span className="text-xs font-semibold text-emerald-700">PR {formatDelta(h.value - h.previousBest, h.unit)}</span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <form action={deleteResult}>
                        <input type="hidden" name="id" value={h.id} />
                        <ConfirmButton message="Delete this result?" className="text-xs text-ink/40 hover:text-red-700">Delete</ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className="space-y-6">
        <section className="card p-5">
          <h2 className="mb-1 font-display text-xl font-bold uppercase">Sign-in</h2>
          <p className="mb-4 text-sm text-ink/60">
            {a.lastLogin ? `Last signed in ${a.lastLogin.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.` : "Hasn’t signed in yet."}
            {pw ? <> Password: <code className="rounded bg-black/5 px-1.5 py-0.5 font-semibold">{pw}</code></> : null}
          </p>
          <ActionForm action={resetAthletePassword}>
            <input type="hidden" name="id" value={a.id} />
            <SubmitButton className="btn-ghost w-full" pendingText="Making one…">Make a new password</SubmitButton>
          </ActionForm>
        </section>
        <section className="card h-fit p-5">
          <h2 className="mb-4 font-display text-xl font-bold uppercase">Edit student</h2>
          <ActionForm action={updateAthlete}>
            <input type="hidden" name="id" value={a.id} />
            <AthleteFields a={a} gradYears={gradYearOptions(a.gradYear)} sections={sections} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={a.active} /> Active (shows on roster and log sheets)
            </label>
            <SubmitButton className="btn-dark w-full">Save changes</SubmitButton>
          </ActionForm>
          <form action={deleteAthlete} className="mt-4 border-t border-black/5 pt-4">
            <input type="hidden" name="id" value={a.id} />
            <ConfirmButton message={`Delete ${a.display} and all of their results? This can't be undone.`} className="btn-danger w-full">
              Delete student
            </ConfirmButton>
          </form>
        </section>
        </div>
      </div>
    </>
  );
}

function RankLine({ r }: { r?: { rank: number; of: number; classRank: number; classOf: number } }) {
  if (!r || r.of < 2) return null;
  return (
    <div className="mt-1 text-xs font-semibold text-accent">
      #{r.rank} of {r.of} at school{r.classOf > 1 ? ` · #${r.classRank} in class` : ""}
    </div>
  );
}
