import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";

/** Switch this browser back to the public read-only view. */
export function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
