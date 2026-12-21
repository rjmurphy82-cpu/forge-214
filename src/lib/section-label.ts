/** "P3" for a coach's own classes; "Coach Name · P3" when listing several coaches' classes. */
export function sectionLabel(s: { period: string; teacherName: string }, withCoach: boolean) {
  return withCoach ? `${s.teacherName} · ${s.period}` : s.period;
}
