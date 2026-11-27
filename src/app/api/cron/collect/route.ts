import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth";
import { config } from "@/lib/config";
import { consumeQuota } from "@/lib/quota";
import { runApifySync } from "@/lib/apify-sync";
import { runFranceTravailSync } from "@/lib/sync";

export const maxDuration = 300;
export async function GET(req: Request) {
  if (!(await verifyBearer(req.headers.get("authorization"), config.cronSecret ?? null))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const slot = new URL(req.url).searchParams.get("slot");
  if (slot !== "morning" && slot !== "evening") return NextResponse.json({ error: "Invalid slot" }, { status: 400 });
  const date = new Date().toISOString().slice(0, 10);
  if (!(await consumeQuota(`collection:${date}:${slot}`, 1, 86400))) {
    return NextResponse.json({ skipped: true, reason: "This collection slot has already run." });
  }
  // Keep the university's official France Travail pipeline alongside Apify.
  const results = await Promise.allSettled([runFranceTravailSync("cron"), runApifySync("cron")]);
  const [franceTravail, apify] = results.map(r => r.status === "fulfilled" ? r.value : { error: "Collection failed" });
  return NextResponse.json({ franceTravail, apify });
}
