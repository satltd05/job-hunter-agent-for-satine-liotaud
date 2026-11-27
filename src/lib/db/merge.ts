import type { Job, JobInput } from "../types";

const LISTING_FIELDS = [
  "url",
  "title",
  "company",
  "location",
  "contractType",
  "salary",
  "remote",
  "description",
  "contactEmail",
  "publishedAt",
] as const;

/** Description growth (in characters) that makes a previous score stale. */
const RESCORE_DESCRIPTION_GROWTH = 200;

export function newJobFromInput(input: JobInput, id: string, now: string): Job {
  return {
    ...input,
    id,
    collectedAt: now,
    updatedAt: now,
    status: "new",
    score: null,
    scoreMethod: null,
    scoreExplanation: null,
    matchingSkills: [],
    missingSkills: [],
    scoredAt: null,
    scoreError: null,
  };
}

/**
 * Merge a freshly collected listing into an existing job:
 * - new non-empty values overwrite old ones, empty values never erase data
 *   (a search-results scan has no full description, a detail-page scan does);
 * - user state (status) and the score are kept, unless the description became
 *   substantially richer, in which case the job is re-queued for scoring.
 */
export function mergeJob(existing: Job, input: JobInput, now: string): { job: Job; changed: boolean } {
  const next: Job = { ...existing };
  let changed = false;
  for (const field of LISTING_FIELDS) {
    const value = input[field];
    if (value != null && value !== "" && value !== existing[field]) {
      (next as unknown as Record<string, unknown>)[field] = value;
      changed = true;
    }
  }
  const oldLen = existing.description?.length ?? 0;
  const newLen = next.description?.length ?? 0;
  if (existing.score != null && newLen - oldLen >= RESCORE_DESCRIPTION_GROWTH) {
    next.score = null;
    next.scoreMethod = null;
    next.scoreExplanation = null;
    next.matchingSkills = [];
    next.missingSkills = [];
    next.scoredAt = null;
  }
  if (changed) next.updatedAt = now;
  return { job: next, changed };
}

export function sortJobs(jobs: Job[]): Job[] {
  return [...jobs].sort((a, b) => (b.collectedAt > a.collectedAt ? 1 : b.collectedAt < a.collectedAt ? -1 : 0));
}

export function dedupeInputs(inputs: JobInput[]): JobInput[] {
  const map = new Map<string, JobInput>();
  for (const i of inputs) {
    const key = `${i.source}::${i.externalId}`;
    const prev = map.get(key);
    // Keep the richest version when the same job appears twice in one batch.
    if (!prev || (i.description?.length ?? 0) > (prev.description?.length ?? 0)) map.set(key, i);
  }
  return [...map.values()];
}
