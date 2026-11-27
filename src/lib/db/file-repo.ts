import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  Application,
  ApplicationPatch,
  CvRecord,
  CvRecordWithFile,
  Job,
  JobInput,
  JobPatch,
  JobSource,
  SyncRun,
} from "../types";
import type { Repo, UpsertResult } from "./repo";
import { dedupeInputs, mergeJob, newJobFromInput, sortJobs } from "./merge";

export interface FileDb {
  version: 1;
  jobs: Job[];
  applications: Application[];
  cvs: CvRecordWithFile[];
  syncRuns: SyncRun[];
  settings: Record<string, unknown>;
}

export const EMPTY: FileDb = { version: 1, jobs: [], applications: [], cvs: [], syncRuns: [], settings: {} };
const MAX_SYNC_RUNS = 200;

/**
 * JSON-file storage for local development and zero-configuration demos.
 * Not meant for concurrent multi-instance use; on Vercel it lives in /tmp and
 * is therefore temporary (the dashboard says so and recommends Supabase).
 */
export class FileRepo implements Repo {
  readonly kind = "file" as const;
  readonly persistent: boolean;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly filePath: string, persistent = true) {
    this.persistent = persistent;
  }

  private async read(): Promise<FileDb> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<FileDb>;
      return { ...EMPTY, ...parsed, settings: parsed.settings ?? {} } as FileDb;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(EMPTY);
      throw err;
    }
  }

  private async write(db: FileDb): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(db, null, 2), "utf8");
  }

  /** Serialise read-modify-write cycles within this process. */
  protected mutate<T>(fn: (db: FileDb) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const db = await this.read();
      const result = await fn(db);
      await this.write(db);
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  protected async snapshot(): Promise<FileDb> {
    await this.queue;
    return this.read();
  }

  async upsertJobs(inputs: JobInput[]): Promise<UpsertResult> {
    return this.mutate((db) => {
      const now = new Date().toISOString();
      let inserted = 0;
      let updated = 0;
      const ids: string[] = [];
      for (const input of dedupeInputs(inputs)) {
        const idx = db.jobs.findIndex((j) => j.source === input.source && j.externalId === input.externalId);
        if (idx === -1) {
          const job = newJobFromInput(input, randomUUID(), now);
          db.jobs.push(job);
          ids.push(job.id);
          inserted++;
        } else {
          const { job, changed } = mergeJob(db.jobs[idx], input, now);
          db.jobs[idx] = job;
          ids.push(job.id);
          if (changed) updated++;
        }
      }
      return { inserted, updated, ids };
    });
  }

  async listJobs(opts: { limit?: number } = {}): Promise<Job[]> {
    const db = await this.snapshot();
    return sortJobs(db.jobs).slice(0, opts.limit ?? 1000);
  }

  async getJob(id: string): Promise<Job | null> {
    const db = await this.snapshot();
    return db.jobs.find((j) => j.id === id) ?? null;
  }

  async updateJob(id: string, patch: JobPatch): Promise<Job | null> {
    return this.mutate((db) => {
      const idx = db.jobs.findIndex((j) => j.id === id);
      if (idx === -1) return null;
      db.jobs[idx] = { ...db.jobs[idx], ...patch, updatedAt: new Date().toISOString() };
      return db.jobs[idx];
    });
  }

  async listJobsToScore(limit: number, opts: { includeHeuristic?: boolean } = {}): Promise<Job[]> {
    const db = await this.snapshot();
    return sortJobs(db.jobs)
      .filter(
        (j) =>
          j.status !== "dismissed" &&
          (j.score == null || (opts.includeHeuristic && j.scoreMethod === "heuristic")),
      )
      .slice(0, limit);
  }

  async clearAllScores(): Promise<number> {
    return this.mutate((db) => {
      let n = 0;
      db.jobs = db.jobs.map((j) => {
        if (j.score == null && !j.scoreError) return j;
        n++;
        return {
          ...j,
          score: null,
          scoreMethod: null,
          scoreExplanation: null,
          matchingSkills: [],
          missingSkills: [],
          scoredAt: null,
          scoreError: null,
        };
      });
      return n;
    });
  }

  async deleteSampleData(): Promise<number> {
    return this.mutate((db) => {
      const sampleIds = new Set(db.jobs.filter((j) => j.isSample).map((j) => j.id));
      db.jobs = db.jobs.filter((j) => !sampleIds.has(j.id));
      db.applications = db.applications.filter((a) => !sampleIds.has(a.jobId));
      return sampleIds.size;
    });
  }

  async getActiveCv(): Promise<CvRecordWithFile | null> {
    const db = await this.snapshot();
    return db.cvs.at(-1) ?? null;
  }

  async saveCv(cv: Omit<CvRecordWithFile, "id">): Promise<CvRecord> {
    return this.mutate((db) => {
      const record: CvRecordWithFile = { ...cv, id: randomUUID() };
      // Keep only the latest CV to avoid storing personal files needlessly.
      db.cvs = [record];
      const { fileBase64: _file, ...rest } = record;
      void _file;
      return rest;
    });
  }

  async listApplications(): Promise<Application[]> {
    const db = await this.snapshot();
    return [...db.applications].sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
  }

  async getApplication(id: string): Promise<Application | null> {
    const db = await this.snapshot();
    return db.applications.find((a) => a.id === id) ?? null;
  }

  async getApplicationByJob(jobId: string): Promise<Application | null> {
    const db = await this.snapshot();
    return db.applications.find((a) => a.jobId === jobId) ?? null;
  }

  async createApplication(jobId: string, init: ApplicationPatch = {}): Promise<Application> {
    return this.mutate((db) => {
      const existing = db.applications.find((a) => a.jobId === jobId);
      if (existing) return existing;
      const now = new Date().toISOString();
      const app: Application = {
        id: randomUUID(),
        jobId,
        status: "preparing",
        letterLanguage: "fr",
        coverLetter: null,
        letterMethod: null,
        cvSuggestions: [],
        recipientEmail: null,
        emailSubject: null,
        emailBody: null,
        attachCv: true,
        gmailDraftId: null,
        gmailMessageId: null,
        approvedAt: null,
        sentAt: null,
        notes: null,
        createdAt: now,
        updatedAt: now,
        ...init,
      };
      db.applications.push(app);
      return app;
    });
  }

  async updateApplication(id: string, patch: ApplicationPatch): Promise<Application | null> {
    return this.mutate((db) => {
      const idx = db.applications.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      db.applications[idx] = { ...db.applications[idx], ...patch, updatedAt: new Date().toISOString() };
      return db.applications[idx];
    });
  }

  async createSyncRun(run: Omit<SyncRun, "id">): Promise<SyncRun> {
    return this.mutate((db) => {
      const record = { ...run, id: randomUUID() };
      db.syncRuns.push(record);
      if (db.syncRuns.length > MAX_SYNC_RUNS) db.syncRuns = db.syncRuns.slice(-MAX_SYNC_RUNS);
      return record;
    });
  }

  async updateSyncRun(id: string, patch: Partial<Omit<SyncRun, "id">>): Promise<SyncRun | null> {
    return this.mutate((db) => {
      const idx = db.syncRuns.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      db.syncRuns[idx] = { ...db.syncRuns[idx], ...patch };
      return db.syncRuns[idx];
    });
  }

  async listSyncRuns(opts: { limit?: number; source?: JobSource } = {}): Promise<SyncRun[]> {
    const db = await this.snapshot();
    return db.syncRuns
      .filter((r) => !opts.source || r.source === opts.source)
      .sort((a, b) => (b.startedAt > a.startedAt ? 1 : -1))
      .slice(0, opts.limit ?? 50);
  }

  async getSetting<T>(key: string): Promise<T | null> {
    const db = await this.snapshot();
    return (db.settings[key] as T | undefined) ?? null;
  }

  async setSetting<T>(key: string, value: T): Promise<void> {
    await this.mutate((db) => {
      db.settings[key] = value;
    });
  }

  async deleteSetting(key: string): Promise<void> {
    await this.mutate((db) => {
      delete db.settings[key];
    });
  }
}
