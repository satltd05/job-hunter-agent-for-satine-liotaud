import { NextResponse, type NextRequest } from "next/server";
import { isOwnerSession, SESSION_COOKIE } from "@/lib/auth";
import { createGuestToken, GUEST_COOKIE, GUEST_HEADER, verifyGuestToken } from "@/lib/guest-auth";

/**
 * The dashboard pages are public (public listings). This proxy adds an early
 * gate for the API: every write, and every read of private data, requires the
 * owner session. Machine endpoints authenticate themselves:
 * - /api/ingest*  → Chrome extension bearer token
 * - /api/cron/*   → CRON_SECRET bearer sent by Vercel Cron
 * - /api/owner/*  → owner unlock form / leave owner mode
 */
const SELF_AUTHENTICATED = ["/api/ingest", "/api/ingest/config", "/api/cron/france-travail", "/api/cron/collect", "/api/owner/unlock", "/api/owner/leave"];

/** Reads that would expose private data (letters, Gmail account). */
const OWNER_ONLY_READS = [/^\/api\/gmail\//];
const visitorPath = (p: string) => /^\/api\/(cv|settings|jobs|applications|scoring)(\/|$)/.test(p) && !/\/gmail-(send|draft)$/.test(p);

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function needsOwner(pathname: string, method: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (SELF_AUTHENTICATED.includes(pathname)) return false;
  if (!SAFE_METHODS.has(method.toUpperCase())) return true;
  return OWNER_ONLY_READS.some((re) => re.test(pathname));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const h = new Headers(request.headers);
  h.delete(GUEST_HEADER);
  if (await isOwnerSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next({ request: { headers: h } });
  if (SELF_AUTHENTICATED.includes(pathname)) return NextResponse.next({ request: { headers: h } });
  if (needsOwner(pathname, request.method) && !visitorPath(pathname)) return NextResponse.json({ error: "This integration is unavailable for anonymous sessions." }, { status: 403 });
  if (!SAFE_METHODS.has(request.method) && (request.headers.get("sec-fetch-site") === "cross-site" || (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin))) return NextResponse.json({ error: "Cross-origin action refused" }, { status: 403 });
  let token = request.cookies.get(GUEST_COOKIE)?.value;
  if (!(await verifyGuestToken(token))) token = await createGuestToken();
  h.set(GUEST_HEADER, token!);
  const res = NextResponse.next({ request: { headers: h } });
  res.cookies.set(GUEST_COOKIE, token!, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 86400 });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)"],
};
