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

export interface UpsertResult {
  inserted: number;
  updated: number;
  ids: string[];
}

export interface Repo {
  readonly kind: "supabase" | "file";
  /** False when data lives in an ephemeral location (e.g. /tmp on Vercel). */
  readonly persistent: boolean;

  upsertJobs(jobs: JobInput[]): Promise<UpsertResult>;
  listJobs(opts?: { limit?: number }): Promise<Job[]>;
  getJob(id: string): Promise<Job | null>;
  updateJob(id: string, patch: JobPatch): Promise<Job | null>;
  listJobsToScore(limit: number, opts?: { includeHeuristic?: boolean }): Promise<Job[]>;
  clearAllScores(): Promise<number>;
  deleteSampleData(): Promise<number>;

  getActiveCv(): Promise<CvRecordWithFile | null>;
  saveCv(cv: Omit<CvRecordWithFile, "id">): Promise<CvRecord>;

  listApplications(): Promise<Application[]>;
  getApplication(id: string): Promise<Application | null>;
  getApplicationByJob(jobId: string): Promise<Application | null>;
  createApplication(jobId: string, init?: ApplicationPatch): Promise<Application>;
  updateApplication(id: string, patch: ApplicationPatch): Promise<Application | null>;

  createSyncRun(run: Omit<SyncRun, "id">): Promise<SyncRun>;
  updateSyncRun(id: string, patch: Partial<Omit<SyncRun, "id">>): Promise<SyncRun | null>;
  listSyncRuns(opts?: { limit?: number; source?: JobSource }): Promise<SyncRun[]>;

  getSetting<T>(key: string): Promise<T | null>;
  setSetting<T>(key: string, value: T): Promise<void>;
  deleteSetting(key: string): Promise<void>;
}
