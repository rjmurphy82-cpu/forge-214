import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

// Optimistic sign-in check so signed-out visitors and students are redirected before any
// page renders. Pages still verify the session against the database.
function role(req: NextRequest): string | null {
  const tok = req.cookies.get("f214s")?.value;
  const secret = process.env.SESSION_SECRET;
  if (!tok || !secret) return null;
  const [body, mac] = tok.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(crypto.createHmac("sha256", secret).update(body).digest("base64url"));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return s && s.e > Date.now() ? s.r : null;
  } catch {
    return null;
  }
}

export function proxy(req: NextRequest) {
  const r = role(req);
  const path = req.nextUrl.pathname;
  const to = (p: string) => NextResponse.redirect(new URL(p, req.url));
  if (path.startsWith("/me")) {
    if (!r) return to("/login");
    if (r !== "s") return to("/app");
  } else if (!r) return to("/login");
  else if (r === "s") return to("/me");
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/print/:path*", "/me/:path*"] };
