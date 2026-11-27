import "server-only";
import { config, features } from "./config";
import { getRepo } from "./db";
import { fetchAllOffers } from "./france-travail";
import { scorePending } from "./scoring";
import { getSearchPrefs } from "./settings";
import { consumeQuota } from "./quota";
import type { SyncRun, SyncTrigger } from "./types";

/**
 * Cloud collection: France Travail API → database → scoring.
 * Called twice a day by Vercel Cron, or manually from the dashboard.
 */
export async function runFranceTravailSync(trigger: Exclude<SyncTrigger, "extension">): Promise<SyncRun> {
  if (!(await consumeQuota("france-travail:daily", 4, 86400))) throw new Error("France Travail daily search limit reached.");
  const repo = getRepo();
  const run = await repo.createSyncRun({
    source: "france_travail",
    mode: "cloud_api",
    trigger,
    status: "running",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    found: 0,
    inserted: 0,
    updated: 0,
    scored: 0,
    message: null,
  });

  const finish = (patch: Partial<SyncRun>) =>
    repo.updateSyncRun(run.id, { ...patch, finishedAt: new Date().toISOString() }).then((r) => r ?? { ...run, ...patch });

  if (!features.franceTravail) {
    return finish({
      status: "error",
      message: "France Travail API not configured: set FRANCE_TRAVAIL_CLIENT_ID and FRANCE_TRAVAIL_CLIENT_SECRET.",
    });
  }

  try {
    const prefs = await getSearchPrefs(repo);
    const { jobs, errors } = await fetchAllOffers(
      {
        clientId: config.franceTravail.clientId!,
        clientSecret: config.franceTravail.clientSecret!,
        scope: config.franceTravail.scope,
        tokenUrl: config.franceTravail.tokenUrl,
        apiBase: config.franceTravail.apiBase,
      },
      prefs,
    );
    const { inserted, updated } = await repo.upsertJobs(jobs);
    const scoring = await scorePending({ limit: 40, timeBudgetMs: 150_000 });

    const notes: string[] = [`Keywords: ${prefs.keywords.join(", ")}`];
    if (scoring.reason === "no_cv") notes.push("Upload a CV to enable scoring.");
    if (scoring.reason === "quota") notes.push("Gemini quota reached — remaining jobs will be scored next run.");
    if (scoring.remaining && scoring.reason !== "quota") notes.push("More jobs are waiting to be scored.");
    notes.push(...errors.map((e) => e.slice(0, 200)));

    const status = errors.length && jobs.length === 0 ? "error" : errors.length ? "partial" : "success";
    return finish({
      status,
      found: jobs.length,
      inserted,
      updated,
      scored: scoring.scored,
      message: notes.join(" · "),
    });
  } catch (err) {
    return finish({ status: "error", message: (err as Error).message.slice(0, 500) });
  }
}
