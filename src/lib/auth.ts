/**
 * Minimal single-user session handling, implemented with Web Crypto so the
 * same code runs in the Next.js proxy and in route handlers.
 *
 * Session cookie value: `<expiresAtMs>.<hmac>` signed with SESSION_SECRET
 * (or a key derived from APP_PASSWORD when SESSION_SECRET is not set).
 */

export const SESSION_COOKIE = "jh_session";
export const SESSION_TTL_DAYS = 14;

const encoder = new TextEncoder();

function readEnv(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export function getSessionSecret(): string | null {
  const explicit = readEnv("SESSION_SECRET");
  if (explicit) return explicit;
  const pw = readEnv("APP_PASSWORD");
  return pw ? `derived-from-password:${pw}` : null;
}

export function isPasswordProtected(): boolean {
  return Boolean(readEnv("APP_PASSWORD"));
}

export function isLocked(): boolean {
  return Boolean(readEnv("VERCEL")) && !readEnv("APP_PASSWORD");
}

function toBase64Url(bytes: ArrayBuffer): string {
  const bin = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return toBase64Url(sig);
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export async function createSessionToken(now = Date.now()): Promise<string> {
  const secret = getSessionSecret();
  if (!secret) throw new Error("No session secret configured");
  const expires = now + SESSION_TTL_DAYS * 24 * 3600 * 1000;
  return `${expires}.${await hmac(secret, `session:${expires}`)}`;
}

export async function verifySessionToken(token: string | undefined, now = Date.now()): Promise<boolean> {
  const secret = getSessionSecret();
  if (!secret || !token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!sig || !Number.isFinite(exp) || exp < now) return false;
  return safeEqual(sig, await hmac(secret, `session:${exp}`));
}

export async function checkPassword(candidate: string): Promise<boolean> {
  const pw = readEnv("APP_PASSWORD");
  if (!pw) return false;
  // Compare HMACs so the comparison time does not depend on the password length.
  const k = "password-check";
  return safeEqual(await hmac(k, candidate), await hmac(k, pw));
}

/**
 * Token the Chrome extension sends as `Authorization: Bearer <token>`.
 * INGEST_TOKEN wins; otherwise it is derived from the session secret so the
 * Settings page can display it. Only a LOCAL, unprotected install falls back
 * to the well-known "local-dev" token; a deployed instance without any secret
 * returns null and every ingest request is refused (fail closed).
 */
export async function getIngestToken(): Promise<string | null> {
  const explicit = readEnv("INGEST_TOKEN");
  if (explicit) return explicit;
  const secret = getSessionSecret();
  if (secret) return `jh_${(await hmac(secret, "ingest-token-v1")).slice(0, 32)}`;
  return readEnv("VERCEL") ? null : "local-dev";
}

export async function verifyBearer(header: string | null, expected: string | null): Promise<boolean> {
  if (!header || !expected) return false;
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  return safeEqual(m[1].trim(), expected);
}
