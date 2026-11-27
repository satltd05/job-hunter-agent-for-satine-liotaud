import "server-only";
import { config } from "./config";
import { toJobInputs } from "./ingest";
import type { JobInput, SearchPrefs } from "./types";

export const APIFY_MAX_ITEMS = 10;
export const APIFY_RUN_BUDGET_USD = 0.05;
type Row = Record<string, unknown>;
const str = (v: unknown): string | null => typeof v === "string" ? v : null;
const label = (v: unknown): string | null => Array.isArray(v) ? v.filter(x => typeof x === "string").join(", ") : str(v);

export function normalizeApifyItems(items: unknown[]): { jobs: JobInput[]; rejected: number } {
  const rows = items.map(raw => {
    const r: Row = raw && typeof raw === "object" ? raw as Row : {};
    const url = str(r.url) ?? str(r.jobUrl);
    let id = str(r.id) ?? str(r.jobKey);
    let validUrl: string | null = null;
    try {
      const u = new URL(url ?? "");
      if (u.protocol === "https:" && /(^|\.)indeed\.(com|fr)$/.test(u.hostname)) {
        validUrl = u.href; id ??= u.searchParams.get("jk");
      }
    } catch { /* Malformed listings are rejected below. */ }
    return { externalId: validUrl ? id ?? "" : "", url: validUrl,
      title: str(r.positionName) ?? str(r.title), company: str(r.company) ?? str(r.companyName),
      location: str(r.location), contractType: label(r.jobType), salary: str(r.salary),
      remote: label(r.jobSetting), description: str(r.description), contactEmail: null,
      publishedAt: str(r.postedAt) ?? str(r.datePublished) };
  });
  const result = toJobInputs("indeed", rows);
  return { ...result, jobs: result.jobs.map(j => ({ ...j, collectionMode: "cloud_api" })) };
}

export function apifyBlockedReason(): string | null {
  if (!config.apify.apiToken) return "APIFY_API_TOKEN missing.";
  if (!config.apify.sourceAuthorized) return "Indeed automated collection requires source authorization.";
  if (!config.apify.enabled) return "Apify collection is not enabled.";
  return null;
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.apify.com/v2/${path}`, {
    ...init, headers: { Authorization: `Bearer ${config.apify.apiToken}`, "Content-Type": "application/json" },
    cache: "no-store", signal: AbortSignal.timeout(65_000), redirect: "error",
  });
  // Never include remote response text: it can contain tokens or private request details.
  if (!res.ok) throw new Error(`Apify HTTP ${res.status}; no automatic paid retry.`);
  const json = await res.json();
  return (json.data ?? json) as T;
}

export async function fetchApifyOffers(prefs: SearchPrefs): Promise<{ jobs: JobInput[]; rejected: number }> {
  const blocked = apifyBlockedReason();
  if (blocked) throw new Error(blocked);
  const [user, usage, actor] = await Promise.all([
    api<{ plan: { tier: string; monthlyBasePriceUsd: number; monthlyUsageCreditsUsd: number }; isPaying: boolean }>("users/me"),
    api<{ totalUsageCreditsUsdAfterVolumeDiscount: number }>("users/me/usage/monthly"),
    api<{ pricingInfos: { startedAt: string; pricingModel: string }[] }>(`acts/${config.apify.actorId}`),
  ]);
  if (user.plan?.tier !== "FREE" || user.plan.monthlyBasePriceUsd !== 0 || user.isPaying) {
    throw new Error("Only a free Apify account is allowed; no subscription will be purchased.");
  }
  const remaining = Math.min(4, user.plan.monthlyUsageCreditsUsd) - usage.totalUsageCreditsUsdAfterVolumeDiscount;
  if (!Number.isFinite(remaining) || remaining < APIFY_RUN_BUDGET_USD + 0.1) throw new Error("Apify free usage budget exhausted.");
  const pricing = actor.pricingInfos?.filter(p => Date.parse(p.startedAt) <= Date.now())
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (pricing?.pricingModel !== "PAY_PER_EVENT") throw new Error("Actor pricing cannot be capped safely; collection disabled.");

  type Run = { id: string; status: string; defaultDatasetId: string };
  // One search per run; rotate through saved keywords so five keywords don't multiply cost.
  const index = Math.floor(Date.now() / (12 * 3600_000)) % prefs.keywords.length;
  let run = await api<Run>(`acts/${config.apify.actorId}/runs?timeout=120&memory=512&maxItems=${APIFY_MAX_ITEMS}&maxTotalChargeUsd=${APIFY_RUN_BUDGET_USD}&waitForFinish=60`, {
    method: "POST", body: JSON.stringify({ position: prefs.keywords[index], country: "FR",
      location: prefs.locationLabel, maxItemsPerSearch: APIFY_MAX_ITEMS,
      parseCompanyDetails: false, saveOnlyUniqueItems: true }),
  });
  const deadline = Date.now() + 80_000;
  while (["READY", "RUNNING"].includes(run.status) && Date.now() < deadline) {
    run = await api<Run>(`actor-runs/${encodeURIComponent(run.id)}?waitForFinish=30`);
  }
  if (run.status !== "SUCCEEDED") {
    if (["READY", "RUNNING"].includes(run.status)) await api(`actor-runs/${encodeURIComponent(run.id)}/abort`, { method: "POST" });
    throw new Error(`Apify run ${run.status}; no results presented as successful.`);
  }
  const rows = await api<unknown[]>(`datasets/${encodeURIComponent(run.defaultDatasetId)}/items?clean=true&limit=${APIFY_MAX_ITEMS}`);
  return normalizeApifyItems(rows);
}
