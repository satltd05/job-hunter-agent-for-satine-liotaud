import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { getReadRepo } from "./public-repo";
import type { Application, CvRecord, Job, SyncRun } from "./types";

/** Server-side reads for pages. Each call opts the render into request time. */

export async function loadJobs(): Promise<Job[]> {
  await connection();
  return (await getReadRepo()).listJobs({ limit: 1000 });
}

/** Deduplicated per request (the overview page reads it from two components). */
export const loadOverview = cache(async function loadOverview(): Promise<{
  jobs: Job[];
  applications: Application[];
  runs: SyncRun[];
  cv: CvRecord | null;
  freshLast24h: number;
}> {
  await connection();
  const repo = (await getReadRepo());
  const dayAgo = Date.now() - 86_400_000;
  const [jobs, applications, runs, cvFull] = await Promise.all([
    repo.listJobs({ limit: 1000 }),
    repo.listApplications(),
    repo.listSyncRuns({ limit: 100 }),
    repo.getActiveCv(),
  ]);
  const freshLast24h = jobs.filter((j) => !j.isSample && new Date(j.collectedAt).getTime() > dayAgo).length;
  return { jobs, applications, runs, cv: stripCv(cvFull), freshLast24h };
});

export async function loadCv(): Promise<CvRecord | null> {
  await connection();
  return stripCv(await (await getReadRepo()).getActiveCv());
}

function stripCv<T extends { fileBase64?: string | null }>(cv: T | null): Omit<T, "fileBase64"> | null {
  if (!cv) return null;
  const { fileBase64: _f, ...rest } = cv;
  void _f;
  return rest;
}

export function lastRunBySource(runs: SyncRun[]): Partial<Record<SyncRun["source"], SyncRun>> {
  const out: Partial<Record<SyncRun["source"], SyncRun>> = {};
  for (const r of runs) if (!out[r.source] || out[r.source]!.startedAt < r.startedAt) out[r.source] = r;
  return out;
}
