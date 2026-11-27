import { NextResponse, type NextRequest } from "next/server";
import { isOwnerSession, SESSION_COOKIE } from "@/lib/auth";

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
const OWNER_ONLY_READS = [/^\/api\/applications\/[^/]+\/letter$/, /^\/api\/gmail\//];

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function needsOwner(pathname: string, method: string): boolean {
  if (!pathname.startsWith("/api/")) return false;
  if (SELF_AUTHENTICATED.includes(pathname)) return false;
  if (!SAFE_METHODS.has(method.toUpperCase())) return true;
  return OWNER_ONLY_READS.some((re) => re.test(pathname));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!needsOwner(pathname, request.method)) return NextResponse.next();
  if (await isOwnerSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  return NextResponse.json(
    { error: "This action is reserved for the private owner workspace." },
    { status: 403 },
  );
}

export const config = {
  matcher: ["/api/:path*"],
};
