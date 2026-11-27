/** Client- and server-safe redirect sanitising (no secrets here). */

/**
 * Turn an untrusted `?next=` value into a same-origin path, or "/".
 * Rejects backslashes and control characters (browsers treat "\" like "/",
 * so "/\evil.com" would otherwise become a protocol-relative URL).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || typeof next !== "string") return "/";
  if (/[\\\u0000-\u001f\u007f]/.test(next) || !next.startsWith("/") || next.startsWith("//")) return "/";
  try {
    const base = "http://same-origin.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return "/";
    return `${url.pathname}${url.search}${url.hash}` || "/";
  } catch {
    return "/";
  }
}
