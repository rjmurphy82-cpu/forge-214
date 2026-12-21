import { notFound } from "next/navigation";
import { ForgeMark, SchoolCrest, brandStyle } from "@/components/brand";
import { Clock, DisplayRotator } from "@/components/display-rotator";
import { APP_NAME, TOTAL_CLUBS } from "@/lib/config";
import { classLabel, formatDelta, formatValue, type Unit } from "@/lib/format";
import {
  getSchoolBySlug,
  leaderboard,
  listExercises,
  powerTotals,
  recentPrs,
  schoolRecords,
  type BoardRow,
  type RecentPr,
  type RecordRow,
  type TotalRow,
} from "@/lib/queries";

export const instant = false;
export const metadata = { title: "TV display" };

type SP = { only?: string; interval?: string; ex?: string };

export default async function DisplayPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const school = await getSchoolBySlug((await params).slug);
  if (!school) notFound();
  const sp = await searchParams;
  const dc = school.displayConfig ?? {};
  const all = await listExercises();
  const boardEx = (dc.exerciseIds?.length ? all.filter((e) => dc.exerciseIds!.includes(e.id)) : all.slice(0, 6)).sort((a, b) => a.sortOrder - b.sortOrder);
  const interval = Math.min(120, Math.max(5, Number(sp.interval) || dc.intervalSeconds || 15));

  const [records, recent, boards, totalsM, totalsF] = await Promise.all([
    schoolRecords(school.id),
    recentPrs(school.id, dc.recentDays ?? 14, 12),
    Promise.all(
      boardEx.map(async (e) => ({
        ex: e,
        M: await leaderboard(school.id, e.id, { gender: "M", limit: 10 }),
        F: await leaderboard(school.id, e.id, { gender: "F", limit: 10 }),
      })),
    ),
    powerTotals(school.id, "M", 10),
    powerTotals(school.id, "F", 10),
  ]);

  type Slide = { key: string; title: string; node: React.ReactNode; group: string };
  const slides: Slide[] = [];
  if ((dc.showRecent ?? true) && recent.length)
    slides.push({ key: "recent", group: "recent", title: "Recent PRs", node: <RecentSlide prs={recent} days={dc.recentDays ?? 14} /> });
  if (dc.showRecords ?? true)
    slides.push({ key: "records", group: "records", title: "School records", node: <RecordsSlide records={records.filter((r) => boardEx.some((e) => e.id === r.exerciseId))} lifts={boardEx} /> });
  for (const b of boards) {
    if (!b.M.length && !b.F.length) continue;
    slides.push({ key: `ex-${b.ex.id}`, group: "lifts", title: b.ex.name, node: <LiftSlide name={b.ex.name} unit={b.ex.unit} boys={b.M} girls={b.F} /> });
  }
  if ((dc.showTotals ?? true) && (totalsM.length || totalsF.length))
    slides.push({ key: "totals", group: "totals", title: "Power total", node: <TotalsSlide boys={totalsM} girls={totalsF} /> });

  let shown = slides;
  if (sp.only) shown = slides.filter((s) => s.group === sp.only || s.key === sp.only);
  if (sp.ex) shown = slides.filter((s) => s.key === `ex-${sp.ex}`);
  if (!shown.length) shown = [{ key: "empty", group: "empty", title: "", node: <EmptySlide /> }];

  const tickerItems = [
    ...(dc.message ? [dc.message] : []),
    ...recent.map((p) => `${p.display} · ${p.exerciseName} ${formatValue(p.value, p.unit)} (${formatDelta(p.value - p.previousBest, p.unit)})`),
  ];

  return (
    <div style={brandStyle(school)} className="forge-surface flex h-dvh w-screen flex-col overflow-hidden px-[2.6vw] pt-[2.2vw] pb-[1.4vw] text-white select-none">
      <header className="mb-[2vh] flex items-center gap-[1.2vw]">
        <SchoolCrest school={school} className="h-[5.2vw] w-[5.2vw]" />
        <div className="flex-1 leading-none">
          <div className="text-[0.95vw] font-semibold tracking-[0.35em] text-accent uppercase">{school.name}</div>
          <div className="mt-[0.5vh] font-display text-[3vw] font-bold tracking-wide uppercase">
            {school.mascot} <span className="text-white/45">Weight Room</span>
          </div>
        </div>
        <Clock />
      </header>

      <DisplayRotator slides={shown.map(({ key, title, node }) => ({ key, title, node }))} intervalSeconds={interval} />

      <footer className="mt-[1.4vh] flex items-center gap-[1.2vw]">
        <div className="flex items-center gap-[0.5vw]">
          <ForgeMark className="h-[2vw] w-[2vw]" />
          <span className="font-display text-[1.1vw] font-bold tracking-wider uppercase">{APP_NAME}</span>
        </div>
        <div className="relative h-[2.4vw] flex-1 overflow-hidden rounded-full bg-black/25">
          {tickerItems.length > 0 && (
            <div
              className="absolute inset-y-0 left-0 flex w-max items-center gap-[3vw] pl-[2vw] text-[1vw] whitespace-nowrap text-white/80"
              style={{ animation: `ticker ${Math.max(30, tickerItems.length * 8)}s linear infinite` }}
            >
              {[...tickerItems, ...tickerItems].map((t, i) => (
                <span key={i} className="flex items-center gap-[1vw]">
                  <span className="h-[0.5vw] w-[0.5vw] rotate-45 bg-accent" />
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

function SlideTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="mb-[2.2vh] leading-none">
      <div className="text-[1vw] font-semibold tracking-[0.35em] text-white/50 uppercase">{eyebrow}</div>
      <h2 className="mt-[0.6vh] font-display text-[4.6vw] font-extrabold tracking-tight uppercase">{title}</h2>
    </div>
  );
}

function RecentSlide({ prs, days }: { prs: RecentPr[]; days: number }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SlideTitle eyebrow={`Last ${days} days`} title="New personal records" />
      <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-3 gap-[1vw]">
        {prs.slice(0, 12).map((p, i) => (
          <div
            key={p.resultId}
            className="animate-fade-up flex flex-col justify-between rounded-[1vw] border border-white/10 bg-white/[0.06] p-[1.2vw]"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div>
              <div className="text-[0.8vw] font-semibold tracking-[0.25em] text-accent uppercase">{p.exerciseName}</div>
              <div className="mt-[0.5vh] truncate text-[1.5vw] font-semibold">
                {p.display} <span className="text-white/40">{classLabel(p.gradYear)}</span>
              </div>
            </div>
            <div className="flex items-end justify-between">
              <div className="font-display text-[3.4vw] leading-none font-bold tabular">{formatValue(p.value, p.unit)}</div>
              <div className="rounded-full bg-accent px-[0.7vw] py-[0.3vh] font-display text-[1.1vw] font-bold tabular">{formatDelta(p.value - p.previousBest, p.unit)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RecordsSlide({ records, lifts }: { records: RecordRow[]; lifts: { id: number; name: string }[] }) {
  const get = (exId: number, g: "M" | "F") => records.find((r) => r.exerciseId === exId && r.gender === g);
  const rows = lifts.filter((l) => get(l.id, "M") || get(l.id, "F"));
  const cell = (r?: RecordRow) =>
    r ? (
      <div className="flex items-baseline justify-between gap-[1vw]">
        <div className="min-w-0 truncate text-[1.45vw]">
          {r.display} <span className="text-white/40">{classLabel(r.gradYear)}</span>
        </div>
        <div className="font-display text-[3vw] leading-none font-bold tabular">{formatValue(r.value, r.unit)}</div>
      </div>
    ) : (
      <div className="text-[1.4vw] text-white/30">Open</div>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SlideTitle eyebrow="All-time" title="School records" />
      <div className="grid grid-cols-[16vw_1fr_1fr] gap-x-[2.5vw] border-b border-white/15 pb-[1vh] text-[0.95vw] font-semibold tracking-[0.3em] text-white/50 uppercase">
        <div>Lift</div>
        <div>Boys</div>
        <div>Girls</div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-around">
        {rows.map((l, i) => (
          <div key={l.id} className="animate-fade-up grid grid-cols-[16vw_1fr_1fr] items-center gap-x-[2.5vw] border-b border-white/8 py-[0.8vh]" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="font-display text-[2vw] font-bold text-accent uppercase">{l.name}</div>
            {cell(get(l.id, "M"))}
            {cell(get(l.id, "F"))}
          </div>
        ))}
        {rows.length === 0 && <div className="text-[1.6vw] text-white/40">Records appear as soon as results are logged.</div>}
      </div>
    </div>
  );
}

function BoardColumn({ label, rows, unit, total = false, club }: { label: string; rows: (BoardRow | TotalRow)[]; unit: Unit; total?: boolean; club?: number }) {
  const val = (r: BoardRow | TotalRow) => (total ? (r as TotalRow).total : (r as BoardRow).value);
  const fmt = (r: BoardRow | TotalRow) => (total ? `${val(r).toLocaleString()} lb` : formatValue(val(r), unit));
  const [first, ...rest] = rows;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="mb-[1vh] text-[1vw] font-semibold tracking-[0.35em] text-white/50 uppercase">{label}</div>
      {first ? (
        <>
          <div className="flex items-center gap-[1vw] rounded-[1vw] bg-accent px-[1.2vw] py-[1.3vh] shadow-[0_1vh_3vh_-1vh_rgba(0,0,0,0.5)]">
            <div className="font-display text-[3vw] leading-none font-extrabold">1</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[1.8vw] leading-tight font-bold">
                {first.display}
              </div>
              <div className="text-[0.9vw] tracking-[0.2em] text-white/80 uppercase">
                Class of {first.gradYear}
                {club && val(first) >= club ? ` · ${club.toLocaleString()} lb club` : ""}
              </div>
            </div>
            <div className="font-display text-[3.6vw] leading-none font-extrabold tabular">{fmt(first)}</div>
          </div>
          <ol className="mt-[0.8vh] flex min-h-0 flex-1 flex-col">
            {rest.map((r, i) => (
              <li key={i} className="flex flex-1 items-center gap-[1vw] border-b border-white/8 px-[1.2vw] last:border-0" style={{ maxHeight: "6.2vh" }}>
                <span className="w-[2vw] font-display text-[1.6vw] font-bold text-white/35">{i + 2}</span>
                <span className="min-w-0 flex-1 truncate text-[1.45vw]">
                  {r.display} <span className="text-white/40">{classLabel(r.gradYear)}</span>
                  {club && val(r) >= club && <span className="ml-[0.6vw] align-middle text-[0.8vw] font-semibold tracking-wider text-accent uppercase">Club</span>}
                </span>
                <span className="font-display text-[2vw] font-bold tabular">{fmt(r)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="rounded-[1vw] border border-dashed border-white/15 p-[2vw] text-[1.4vw] text-white/40">No marks yet</div>
      )}
    </div>
  );
}

function LiftSlide({ name, unit, boys, girls }: { name: string; unit: Unit; boys: BoardRow[]; girls: BoardRow[] }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SlideTitle eyebrow="Top 10 · All-time" title={name} />
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-[3vw]">
        <BoardColumn label="Boys" rows={boys} unit={unit} />
        <BoardColumn label="Girls" rows={girls} unit={unit} />
      </div>
    </div>
  );
}

function TotalsSlide({ boys, girls }: { boys: TotalRow[]; girls: TotalRow[] }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SlideTitle eyebrow="Squat + Bench + Clean" title="Power total" />
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-[3vw]">
        <BoardColumn label={`Boys · ${TOTAL_CLUBS.M.toLocaleString()} lb club`} rows={boys} unit="lb" total club={TOTAL_CLUBS.M} />
        <BoardColumn label={`Girls · ${TOTAL_CLUBS.F.toLocaleString()} lb club`} rows={girls} unit="lb" total club={TOTAL_CLUBS.F} />
      </div>
    </div>
  );
}

function EmptySlide() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <div className="font-display text-[5vw] font-extrabold uppercase">The board is waiting.</div>
      <div className="mt-[1vh] text-[1.6vw] text-white/50">Records and PRs show up here as soon as coaches log results.</div>
    </div>
  );
}
