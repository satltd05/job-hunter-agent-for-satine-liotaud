import { after, NextResponse } from "next/server";
import { getIngestToken, verifyBearer } from "@/lib/auth";
import { getRepo } from "@/lib/db";
import { fail, HttpError, readJson } from "@/lib/http";
import { ingestSchema, toJobInputs } from "@/lib/ingest";
import { scorePending } from "@/lib/scoring";
import { corsHeaders } from "./cors";

export const maxDuration = 120;

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/**
 * Receives listings extracted by the Chrome extension from pages the user
 * opened in their own browser session (user-triggered "Scan" button).
 */
export async function POST(req: Request) {
  const headers = corsHeaders(req);
  try {
    if (!(await verifyBearer(req.headers.get("authorization"), await getIngestToken()))) {
      throw new HttpError(401, "Invalid extension token. Copy it from the dashboard: Settings → Chrome extension.");
    }
    const payload = await readJson(req, ingestSchema);
    const { jobs, rejected } = toJobInputs(payload.source, payload.listings);
    const repo = getRepo();
    const startedAt = new Date().toISOString();
    const { inserted, updated } = await repo.upsertJobs(jobs);
    const hasCv = Boolean(await repo.getActiveCv());
    await repo.createSyncRun({
      source: payload.source,
      mode: "browser_extension",
      trigger: "extension",
      status: jobs.length === 0 ? "error" : rejected ? "partial" : "success",
      startedAt,
      finishedAt: new Date().toISOString(),
      found: jobs.length,
      inserted,
      updated,
      scored: 0,
      message: [
        `${payload.pageType} page`,
        payload.pageUrl ? new URL(payload.pageUrl).pathname.slice(0, 120) : null,
        rejected ? `${rejected} listing(s) rejected (missing title/id)` : null,
        jobs.length === 0 ? "No valid listing in payload" : null,
      ]
        .filter(Boolean)
        .join(" · "),
    });
    if (hasCv && inserted + updated > 0) {
      after(() => scorePending({ limit: 25, timeBudgetMs: 100_000 }).catch((e) => console.error("ingest scoring", e)));
    }
    return NextResponse.json(
      { ok: true, received: payload.listings.length, accepted: jobs.length, inserted, updated, rejected, scoring: hasCv ? "scheduled" : "no_cv" },
      { headers },
    );
  } catch (err) {
    const res = fail(err);
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  }
}
