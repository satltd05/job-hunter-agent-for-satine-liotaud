import "server-only";
import { getRepo } from "./db";
import { apifyBlockedReason, fetchApifyOffers } from "./apify";
import { consumeQuota } from "./quota";
import { getSearchPrefs } from "./settings";
import { scorePending } from "./scoring";
import type { SyncRun } from "./types";

export async function runApifySync(trigger: "cron" | "manual") {
  const blocked = apifyBlockedReason();
  if (blocked) return { skipped: true, reason: blocked, run: null };
  // Both cron and owner requests share one atomic limit, across all server instances.
  const date = new Date().toISOString().slice(0, 10);
  if (!(await consumeQuota(`apify:${date}`, 2, 86400))) return { skipped: true, reason: "Apify daily limit reached.", run: null };
  const repo = getRepo();
  const run = await repo.createSyncRun({ source: "indeed", mode: "cloud_api", trigger,
    status: "running", startedAt: new Date().toISOString(), finishedAt: null,
    found: 0, inserted: 0, updated: 0, scored: 0, message: "Apify collection" });
  const finish = async (patch: Partial<SyncRun>) => ({ skipped: false, reason: null,
    run: await repo.updateSyncRun(run.id, { ...patch, finishedAt: new Date().toISOString() }) });
  try {
    const { jobs, rejected } = await fetchApifyOffers(await getSearchPrefs(repo));
    const saved = await repo.upsertJobs(jobs);
    const scored = await scorePending({ limit: 10, timeBudgetMs: 60_000 });
    return finish({ status: rejected ? "partial" : "success", found: jobs.length,
      inserted: saved.inserted, updated: saved.updated, scored: scored.scored,
      message: `Apify: ${jobs.length} real offers; ${rejected} invalid items rejected.${scored.reason === "no_cv" ? " Upload a CV to enable matching." : ""}` });
  } catch (err) {
    return finish({ status: "error", message: (err as Error).message.slice(0, 300) });
  }
}
