import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { pwVersion, sign } from "./passwords";

const COOKIE = "f214s";
const SCHOOL_COOKIE = "f214_school";
export type RoleCode = "s" | "t" | "a"; // student, teacher, district admin
const DAYS: Record<RoleCode, number> = { s: 14, t: 7, a: 1 };

export type Session = { r: RoleCode; id: number; v: string; e: number };

export async function setSession(role: RoleCode, id: number, pwHash: string) {
  const body = Buffer.from(JSON.stringify({ r: role, id, v: pwVersion(pwHash), e: Date.now() + DAYS[role] * 86400000 })).toString("base64url");
  (await cookies()).set(COOKIE, body + "." + sign(body), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS[role] * 86400,
  });
}

export async function readSession(): Promise<Session | null> {
  const tok = (await cookies()).get(COOKIE)?.value;
  if (!tok) return null;
  await connection(); // session expiry depends on the current time: always render per request
  const [body, mac] = tok.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
    if (!s || !s.e || s.e < Date.now() || !["s", "t", "a"].includes(s.r)) return null;
    return s;
  } catch {
    return null;
  }
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
  jar.delete(SCHOOL_COOKIE);
}

export async function readSelectedSchoolId(): Promise<number | null> {
  const v = (await cookies()).get(SCHOOL_COOKIE)?.value;
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

export async function setSelectedSchoolId(id: number) {
  (await cookies()).set(SCHOOL_COOKIE, String(id), { path: "/", sameSite: "lax", maxAge: 86400 });
}
