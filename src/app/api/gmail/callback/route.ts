import { ownerGuard } from "@/lib/viewer";
import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/auth";
import { exchangeCode, redirectUriFor } from "@/lib/gmail";

export async function GET(req: NextRequest) {
  const denied = await ownerGuard(req, true);
  if (denied) return denied;
  const url = req.nextUrl;
  const back = (params: Record<string, string>) => {
    const target = new URL("/settings", req.url);
    for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
    const res = NextResponse.redirect(target);
    res.cookies.set("jh_oauth_state", "", { path: "/api/gmail", maxAge: 0 });
    return res;
  };

  const error = url.searchParams.get("error");
  if (error) return back({ gmail: "error", message: error });

  const state = url.searchParams.get("state") ?? "";
  const expected = req.cookies.get("jh_oauth_state")?.value ?? "";
  if (!state || !expected || !safeEqual(state, expected)) {
    return back({ gmail: "error", message: "Invalid OAuth state, please try again" });
  }
  const code = url.searchParams.get("code");
  if (!code) return back({ gmail: "error", message: "Missing authorization code" });

  try {
    await exchangeCode(code, redirectUriFor(url.origin));
    return back({ gmail: "connected" });
  } catch (err) {
    return back({ gmail: "error", message: (err as Error).message.slice(0, 200) });
  }
}
