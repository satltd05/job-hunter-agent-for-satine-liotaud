import { ownerGuard } from "@/lib/viewer";
import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { features } from "@/lib/config";
import { buildAuthUrl, redirectUriFor } from "@/lib/gmail";

export async function GET(req: NextRequest) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  if (!features.gmail) {
    return NextResponse.redirect(new URL("/settings?gmail=not_configured", req.url));
  }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(buildAuthUrl(redirectUriFor(req.nextUrl.origin), state));
  res.cookies.set("jh_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/gmail",
    maxAge: 600,
  });
  return res;
}
