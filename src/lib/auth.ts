/**
 * Access model (no login screen, no accounts):
 *
 * - Everyone who opens the site is a VISITOR and sees a public view of real listings.
 * - The owner switches her own browser to OWNER mode from Settings using a private key sent in a POST body, which sets a signed,
 *   httpOnly cookie. Owner mode enables uploads, AI generation, syncs, Gmail.
 * - The Chrome extension and Vercel Cron use their own bearer secrets.
 *
 * Implemented with Web Crypto so the same code runs in the proxy and in
 * route handlers. Session cookie value: `<expiresAtMs>.<hmac>`.
 */

export const SESSION_COOKIE = "jh_session";
export const SESSION_TTL_DAYS = 30;

const encoder = new TextEncoder();

function readEnv(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export function getOwnerKey(): string | null {
  return readEnv("OWNER_KEY") ?? readEnv("APP_PASSWORD") ?? null;
}

export function getSessionSecret(): string | null {
  const explicit = readEnv("SESSION_SECRET");
  if (explicit) return explicit;
  const owner = getOwnerKey();
  return owner ? `derived-from-owner-key:${owner}` : null;
}

/**
 * Local development without any OWNER_KEY: the single local user is the
 * owner (nothing is public). A deployed instance never gets this shortcut.
 */
export function isLocalOpenMode(): boolean {
  return process.env.NODE_ENV === "development" && !readEnv("VERCEL") && !getOwnerKey();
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
  return `${expires}.${await hmac(secret, `owner-session:${expires}`)}`;
}

export async function verifySessionToken(token: string | undefined, now = Date.now()): Promise<boolean> {
  const secret = getSessionSecret();
  if (!secret || !token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (token.split(".").length !== 2 || !sig || !Number.isFinite(exp) || exp <= now) return false;
  return safeEqual(sig, await hmac(secret, `owner-session:${exp}`));
}

/** True when the request comes from the owner (signed cookie, or local open mode). */
export async function isOwnerSession(cookieValue: string | undefined): Promise<boolean> {
  if (isLocalOpenMode()) return true;
  return verifySessionToken(cookieValue);
}

export async function checkOwnerKey(candidate: string | null | undefined): Promise<boolean> {
  const key = getOwnerKey();
  if (!key || !candidate) return false;
  // Compare HMACs so timing does not depend on the key length.
  const k = "owner-key-check";
  return safeEqual(await hmac(k, candidate), await hmac(k, key));
}

/**
 * Token the Chrome extension sends as `Authorization: Bearer <token>`.
 * INGEST_TOKEN wins; otherwise it is derived from the session secret so the
 * Settings page can show it to the owner. Only a LOCAL install without any
 * secret falls back to "local-dev"; a deployed instance without a secret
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
