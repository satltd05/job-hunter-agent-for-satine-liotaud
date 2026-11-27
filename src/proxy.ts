import { NextResponse, type NextRequest } from "next/server";
import { isLocked, isPasswordProtected, SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

/**
 * Paths reachable without a dashboard session. They authenticate themselves:
 * - /api/cron/*   → CRON_SECRET bearer sent by Vercel Cron
 * - /api/ingest/* → extension bearer token
 */
const PUBLIC_PREFIXES = ["/login", "/api/auth/", "/api/cron/", "/api/ingest", "/api/health"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Local / unprotected mode: everything is open (a banner warns about it).
  if (!isPasswordProtected() && !isLocked()) return NextResponse.next();

  const ok = !isLocked() && (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value));
  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: isLocked() ? "Dashboard locked: set APP_PASSWORD" : "Not signed in" },
      { status: 401 },
    );
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)"],
};
