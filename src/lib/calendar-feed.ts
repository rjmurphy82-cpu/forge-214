import "server-only";
import { sign } from "./passwords";

/** A class's private calendar-feed token: the section id plus a signature, so the link can't be guessed. */
export function calToken(sectionId: number) {
  return `${sectionId}-${sign(`cal:${sectionId}`).slice(0, 22)}`;
}

export function readCalToken(token: string): number | null {
  const m = token.replace(/\.ics$/i, "").match(/^(\d+)-([\w-]{22})$/);
  if (!m) return null;
  const id = Number(m[1]);
  return calToken(id) === `${m[1]}-${m[2]}` ? id : null;
}
