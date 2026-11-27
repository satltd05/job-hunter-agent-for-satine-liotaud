import { getSessionSecret, hmac, safeEqual } from "./auth";
export const GUEST_COOKIE = "jh_guest";
export const GUEST_HEADER = "x-jh-guest";
export async function createGuestToken() {
  const secret = getSessionSecret();
  if (!secret) throw new Error("Session signing unavailable");
  const payload = `${crypto.randomUUID()}.${Date.now() + 86400000}`;
  return `${payload}.${await hmac(secret, `guest:${payload}`)}`;
}
export async function verifyGuestToken(token: string | null | undefined): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const [id, expiry, signature, extra] = token.split(".");
  if (extra || !/^[0-9a-f-]{36}$/.test(id) || !/^\d{13}$/.test(expiry) || Number(expiry) <= Date.now() || Number(expiry) > Date.now() + 86405000) return null;
  const secret = getSessionSecret();
  return secret && safeEqual(signature ?? "", await hmac(secret, `guest:${id}.${expiry}`)) ? id : null;
}
