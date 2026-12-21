import "server-only";
import crypto from "node:crypto";

// Same scheme as the 214 stock sim: scrypt hashes for sign-in, plus an AES-GCM copy
// (key derived from SESSION_SECRET) so coaches can reprint sign-in slips.

export function sessionSecret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  throw new Error("SESSION_SECRET is not set (needs 32+ characters).");
}

export function hashPw(pw: string) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pw).normalize("NFKC"), salt, 32);
  return "s1$" + salt.toString("base64url") + "$" + h.toString("base64url");
}

export function checkPw(pw: string, stored: string | null | undefined) {
  if (!stored || typeof pw !== "string" || pw.length > 200) return false;
  const [v, salt, hash] = stored.split("$");
  if (v !== "s1" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = crypto.scryptSync(pw.normalize("NFKC"), Buffer.from(salt, "base64url"), want.length);
  return crypto.timingSafeEqual(want, got);
}

function encKey() {
  return crypto.createHash("sha256").update("pw-enc:" + sessionSecret()).digest();
}
export function encPw(pw: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const body = Buffer.concat([c.update(String(pw), "utf8"), c.final()]);
  return "e1$" + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function decPw(enc: string | null | undefined) {
  try {
    if (!enc || !enc.startsWith("e1$")) return null;
    const raw = Buffer.from(enc.slice(3), "base64url");
    const d = crypto.createDecipheriv("aes-256-gcm", encKey(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// Easy to read aloud and type on a Chromebook: two short words and two digits, like "bluefox27".
const W1 = "blue red gold green gray pink tan teal lime navy plum mint ruby jade sky sun moon star cool calm bold fast tall wise kind brave lucky sunny happy quick swift bright sharp proud".split(" ");
const W2 = "fox owl bear wolf hawk deer frog lion seal crab duck goat yak elk ant bee eel cod emu koi lynx mole newt orca puma swan toad wren otter panda tiger zebra eagle bison falcon".split(" ");
export function newPassword() {
  const r = (n: number) => crypto.randomInt(n);
  return W1[r(W1.length)] + W2[r(W2.length)] + String(10 + r(90));
}

/** Short fingerprint of the current password. Changing a password signs out old sessions. */
export function pwVersion(hash: string) {
  return crypto.createHash("sha256").update(String(hash || "")).digest("base64url").slice(0, 10);
}

export function sign(data: string) {
  return crypto.createHmac("sha256", sessionSecret()).update(data).digest("base64url");
}
