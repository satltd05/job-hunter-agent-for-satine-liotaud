import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/auth";
import { config } from "@/lib/config";
import { runFranceTravailSync } from "@/lib/sync";

export const maxDuration = 300;

/**
 * Vercel Cron entry point (see vercel.json: twice a day).
 * Vercel sends `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  if (config.cronSecret) {
    if (!safeEqual(auth, `Bearer ${config.cronSecret}`)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (config.isDeployed) {
    return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 401 });
  }
  const run = await runFranceTravailSync("cron");
  return NextResponse.json({ run }, { status: run.status === "error" ? 500 : 200 });
}
