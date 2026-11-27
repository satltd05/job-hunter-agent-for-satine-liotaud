import { NextResponse } from "next/server";
import { checkOwnerKey, createSessionToken, SESSION_COOKIE, SESSION_TTL_DAYS } from "@/lib/auth";
import { consumeQuota } from "@/lib/quota";
import { createHash } from "node:crypto";

/** Owner key is accepted only in a same-origin POST body, never in a URL. */
export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin || req.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Same-origin request required" }, { status: 403 });
  }
  const ip = req.headers.get("x-vercel-forwarded-for") ?? req.headers.get("x-forwarded-for") ?? "local";
  const bucket = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  if (!(await consumeQuota(`owner-unlock:${bucket}`, 10, 900))) {
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  }
  const data = await req.json().catch(() => null);
  if (typeof data?.key !== "string" || data.key.length > 200 || !(await checkOwnerKey(data.key))) {
    return NextResponse.json({ error: "Invalid owner key" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 3600,
  });
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
