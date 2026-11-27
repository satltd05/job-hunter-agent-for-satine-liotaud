import "server-only";
import { features } from "./config";
import { getRepo } from "./db";
import { GeminiError, scoreJobsWithGemini } from "./gemini";
import { heuristicScore } from "./heuristic";
import type { CvRecord, Job, ScoreResult } from "./types";

const BATCH_SIZE = 5;

export interface ScoringSummary {
  scored: number;
  remaining: boolean;
  method: "gemini" | "heuristic" | "mixed" | "none";
  reason?: "no_cv" | "nothing_to_score" | "quota" | "time_budget";
  errors: string[];
}

async function saveResult(r: ScoreResult, scoreError: string | null = null) {
  await getRepo().updateJob(r.jobId, {
    score: r.score,
    scoreMethod: r.method,
    scoreExplanation: r.explanation,
    matchingSkills: r.matchingSkills,
    missingSkills: r.missingSkills,
    scoredAt: new Date().toISOString(),
    scoreError,
  });
}

function heuristicFor(job: Job, cv: CvRecord): ScoreResult {
  return heuristicScore(job, cv.profile, cv.rawText);
}

/**
 * Score jobs that have no score yet.
 * - Gemini configured: batches of 5 jobs per request (free-tier friendly).
 *   A quota error stops the run; remaining jobs are retried next time.
 * - Gemini not configured (or forceHeuristic): deterministic keyword scoring.
 */
export async function scorePending(
  opts: { limit?: number; timeBudgetMs?: number; includeHeuristic?: boolean; forceHeuristic?: boolean } = {},
): Promise<ScoringSummary> {
  const repo = getRepo();
  const cv = await repo.getActiveCv();
  if (!cv) return { scored: 0, remaining: false, method: "none", reason: "no_cv", errors: [] };

  const limit = opts.limit ?? 30;
  const useGemini = features.gemini && !opts.forceHeuristic;
  const jobs = await repo.listJobsToScore(limit, { includeHeuristic: useGemini && opts.includeHeuristic });
  if (jobs.length === 0) return { scored: 0, remaining: false, method: "none", reason: "nothing_to_score", errors: [] };

  if (!useGemini) {
    for (const job of jobs) await saveResult(heuristicFor(job, cv));
    return { scored: jobs.length, remaining: jobs.length === limit, method: "heuristic", errors: [] };
  }

  const started = Date.now();
  const budget = opts.timeBudgetMs ?? 120_000;
  const errors: string[] = [];
  let scored = 0;
  let usedHeuristic = false;
  for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
    if (Date.now() - started > budget) {
      return { scored, remaining: true, method: usedHeuristic ? "mixed" : "gemini", reason: "time_budget", errors };
    }
    const batch = jobs.slice(i, i + BATCH_SIZE);
    try {
      const results = await scoreJobsWithGemini(cv.profile, cv.rawText, batch);
      for (const r of results) await saveResult(r);
      scored += results.length;
    } catch (err) {
      const message = (err as Error).message;
      errors.push(message);
      if (err instanceof GeminiError && err.quota) {
        return { scored, remaining: true, method: usedHeuristic ? "mixed" : "gemini", reason: "quota", errors };
      }
      // Non-quota failure (malformed answer, network…): keep the batch usable.
      for (const job of batch) await saveResult(heuristicFor(job, cv), `Gemini failed, heuristic used: ${message.slice(0, 200)}`);
      scored += batch.length;
      usedHeuristic = true;
    }
  }
  return { scored, remaining: jobs.length === limit, method: usedHeuristic ? "mixed" : "gemini", errors };
}

/** Score (or re-score) one job immediately, falling back to the heuristic on any Gemini error. */
export async function scoreOne(jobId: string): Promise<{ job: Job | null; error?: string }> {
  const repo = getRepo();
  const [job, cv] = await Promise.all([repo.getJob(jobId), repo.getActiveCv()]);
  if (!job) return { job: null, error: "Job not found" };
  if (!cv) return { job, error: "Upload your CV first" };
  if (features.gemini) {
    try {
      const [r] = await scoreJobsWithGemini(cv.profile, cv.rawText, [job]);
      await saveResult(r);
      return { job: await repo.getJob(jobId) };
    } catch (err) {
      const message = (err as Error).message;
      await saveResult(heuristicFor(job, cv), `Gemini failed, heuristic used: ${message.slice(0, 200)}`);
      return { job: await repo.getJob(jobId), error: message };
    }
  }
  await saveResult(heuristicFor(job, cv));
  return { job: await repo.getJob(jobId) };
}
