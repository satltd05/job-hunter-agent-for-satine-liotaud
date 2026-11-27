import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
import { dedupeInputs, mergeJob, newJobFromInput } from "./merge";

type Row = Record<string, unknown>;

const JOB_MAP: Record<keyof Job, string> = {
  id: "id",
  source: "source",
  collectionMode: "collection_mode",
  externalId: "external_id",
  url: "url",
  title: "title",
  company: "company",
  location: "location",
  contractType: "contract_type",
  salary: "salary",
  remote: "remote",
  description: "description",
  contactEmail: "contact_email",
  publishedAt: "published_at",
  collectedAt: "collected_at",
  updatedAt: "updated_at",
  isSample: "is_sample",
  status: "status",
  score: "score",
  scoreMethod: "score_method",
  scoreExplanation: "score_explanation",
  matchingSkills: "matching_skills",
  missingSkills: "missing_skills",
  scoredAt: "scored_at",
  scoreError: "score_error",
};

const APP_MAP: Record<keyof Application, string> = {
  id: "id",
  jobId: "job_id",
  status: "status",
  letterLanguage: "letter_language",
  coverLetter: "cover_letter",
  letterMethod: "letter_method",
  cvSuggestions: "cv_suggestions",
  recipientEmail: "recipient_email",
  emailSubject: "email_subject",
  emailBody: "email_body",
  attachCv: "attach_cv",
  gmailDraftId: "gmail_draft_id",
  gmailMessageId: "gmail_message_id",
  approvedAt: "approved_at",
  sentAt: "sent_at",
  notes: "notes",
  createdAt: "created_at",
  updatedAt: "updated_at",
};

const RUN_MAP: Record<keyof SyncRun, string> = {
  id: "id",
  source: "source",
  mode: "mode",
  trigger: "trigger",
  status: "status",
  startedAt: "started_at",
  finishedAt: "finished_at",
  found: "found",
  inserted: "inserted",
  updated: "updated",
  scored: "scored",
  message: "message",
};

const CV_MAP: Record<keyof CvRecordWithFile, string> = {
  id: "id",
  fileName: "file_name",
  mimeType: "mime_type",
  fileSize: "file_size",
  rawText: "raw_text",
  profile: "profile",
  method: "method",
  uploadedAt: "uploaded_at",
  fileBase64: "file_base64",
};

function toRow<T extends object>(obj: Partial<T>, map: Record<keyof T, string>): Row {
  const row: Row = {};
  for (const [k, v] of Object.entries(obj)) {
    const col = map[k as keyof T];
    if (col && v !== undefined) row[col] = v;
  }
  return row;
}

function fromRow<T>(row: Row, map: Record<keyof T, string>): T {
  const out: Record<string, unknown> = {};
  for (const [k, col] of Object.entries(map) as [string, string][]) out[k] = row[col] ?? null;
  return out as T;
}

function jobFromRow(row: Row): Job {
  const j = fromRow<Job>(row, JOB_MAP);
  j.matchingSkills = (row.matching_skills as string[] | null) ?? [];
  j.missingSkills = (row.missing_skills as string[] | null) ?? [];
  j.isSample = Boolean(row.is_sample);
  return j;
}

function appFromRow(row: Row): Application {
  const a = fromRow<Application>(row, APP_MAP);
  a.cvSuggestions = (row.cv_suggestions as Application["cvSuggestions"] | null) ?? [];
  a.attachCv = row.attach_cv !== false;
  return a;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Supabase ${what} failed: ${res.error.message}`);
  return res.data;
}

const CV_LIST_COLUMNS = "id,file_name,mime_type,file_size,raw_text,profile,method,uploaded_at";

export class SupabaseRepo implements Repo {
  readonly kind = "supabase" as const;
  readonly persistent = true;
  private readonly db: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.db = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async upsertJobs(inputs: JobInput[]): Promise<UpsertResult> {
    const unique = dedupeInputs(inputs);
    if (unique.length === 0) return { inserted: 0, updated: 0, ids: [] };
    const now = new Date().toISOString();

    const existing = new Map<string, Job>();
    const bySource = new Map<string, string[]>();
    for (const i of unique) bySource.set(i.source, [...(bySource.get(i.source) ?? []), i.externalId]);
    for (const [source, ids] of bySource) {
      for (const part of chunk(ids, 50)) {
        const rows = check(
          await this.db.from("jobs").select("*").eq("source", source).in("external_id", part),
          "job lookup",
        ) as Row[];
        for (const r of rows) {
          const j = jobFromRow(r);
          existing.set(`${j.source}::${j.externalId}`, j);
        }
      }
    }

    let inserted = 0;
    let updated = 0;
    const rows: Row[] = [];
    const ids: string[] = [];
    for (const input of unique) {
      const prev = existing.get(`${input.source}::${input.externalId}`);
      if (!prev) {
        const job = newJobFromInput(input, randomUUID(), now);
        rows.push(toRow(job, JOB_MAP));
        ids.push(job.id);
        inserted++;
      } else {
        const { job, changed } = mergeJob(prev, input, now);
        ids.push(job.id);
        if (changed) {
          rows.push(toRow(job, JOB_MAP));
          updated++;
        }
      }
    }
    for (const part of chunk(rows, 100)) {
      check(await this.db.from("jobs").upsert(part, { onConflict: "source,external_id" }), "job upsert");
    }
    return { inserted, updated, ids };
  }

  async listJobs(opts: { limit?: number } = {}): Promise<Job[]> {
    const rows = check(
      await this.db
        .from("jobs")
        .select("*")
        .order("collected_at", { ascending: false })
        .limit(opts.limit ?? 1000),
      "job list",
    ) as Row[];
    return rows.map(jobFromRow);
  }

  async getJob(id: string): Promise<Job | null> {
    const row = check(await this.db.from("jobs").select("*").eq("id", id).maybeSingle(), "job get") as Row | null;
    return row ? jobFromRow(row) : null;
  }

  async updateJob(id: string, patch: JobPatch): Promise<Job | null> {
    const row = check(
      await this.db
        .from("jobs")
        .update({ ...toRow(patch, JOB_MAP), updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .maybeSingle(),
      "job update",
    ) as Row | null;
    return row ? jobFromRow(row) : null;
  }

  async listJobsToScore(limit: number, opts: { includeHeuristic?: boolean } = {}): Promise<Job[]> {
    let q = this.db.from("jobs").select("*").neq("status", "dismissed");
    q = opts.includeHeuristic ? q.or("score.is.null,score_method.eq.heuristic") : q.is("score", null);
    const rows = check(await q.order("collected_at", { ascending: false }).limit(limit), "jobs to score") as Row[];
    return rows.map(jobFromRow);
  }

  async clearAllScores(): Promise<number> {
    const res = await this.db
      .from("jobs")
      .update(
        {
          score: null,
          score_method: null,
          score_explanation: null,
          matching_skills: [],
          missing_skills: [],
          scored_at: null,
          score_error: null,
        },
        { count: "exact" },
      )
      .or("score.not.is.null,score_error.not.is.null");
    if (res.error) throw new Error(`Supabase clear scores failed: ${res.error.message}`);
    return res.count ?? 0;
  }

  async deleteSampleData(): Promise<number> {
    const res = await this.db.from("jobs").delete({ count: "exact" }).eq("is_sample", true);
    if (res.error) throw new Error(`Supabase delete sample failed: ${res.error.message}`);
    return res.count ?? 0;
  }

  async getActiveCv(): Promise<CvRecordWithFile | null> {
    const row = check(
      await this.db.from("cv_documents").select("*").order("uploaded_at", { ascending: false }).limit(1).maybeSingle(),
      "cv get",
    ) as Row | null;
    return row ? fromRow<CvRecordWithFile>(row, CV_MAP) : null;
  }

  async saveCv(cv: Omit<CvRecordWithFile, "id">): Promise<CvRecord> {
    // Keep only the latest CV.
    check(await this.db.from("cv_documents").delete().not("id", "is", null), "cv cleanup");
    const row = check(
      await this.db
        .from("cv_documents")
        .insert(toRow({ ...cv, id: randomUUID() }, CV_MAP))
        .select(CV_LIST_COLUMNS)
        .single(),
      "cv insert",
    ) as unknown as Row;
    const { fileBase64: _f, ...rest } = fromRow<CvRecordWithFile>(row, CV_MAP);
    void _f;
    return rest;
  }

  async listApplications(): Promise<Application[]> {
    const rows = check(
      await this.db.from("applications").select("*").order("updated_at", { ascending: false }),
      "application list",
    ) as Row[];
    return rows.map(appFromRow);
  }

  async getApplication(id: string): Promise<Application | null> {
    const row = check(
      await this.db.from("applications").select("*").eq("id", id).maybeSingle(),
      "application get",
    ) as Row | null;
    return row ? appFromRow(row) : null;
  }

  async getApplicationByJob(jobId: string): Promise<Application | null> {
    const row = check(
      await this.db.from("applications").select("*").eq("job_id", jobId).maybeSingle(),
      "application by job",
    ) as Row | null;
    return row ? appFromRow(row) : null;
  }

  async createApplication(jobId: string, init: ApplicationPatch = {}): Promise<Application> {
    const existing = await this.getApplicationByJob(jobId);
    if (existing) return existing;
    const now = new Date().toISOString();
    const row = check(
      await this.db
        .from("applications")
        .insert({
          id: randomUUID(),
          job_id: jobId,
          status: "preparing",
          letter_language: "fr",
          attach_cv: true,
          cv_suggestions: [],
          created_at: now,
          updated_at: now,
          ...toRow(init, APP_MAP),
        })
        .select("*")
        .single(),
      "application insert",
    ) as Row;
    return appFromRow(row);
  }

  async updateApplication(id: string, patch: ApplicationPatch): Promise<Application | null> {
    const row = check(
      await this.db
        .from("applications")
        .update({ ...toRow(patch, APP_MAP), updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .maybeSingle(),
      "application update",
    ) as Row | null;
    return row ? appFromRow(row) : null;
  }

  async createSyncRun(run: Omit<SyncRun, "id">): Promise<SyncRun> {
    const row = check(
      await this.db
        .from("sync_runs")
        .insert(toRow({ ...run, id: randomUUID() }, RUN_MAP))
        .select("*")
        .single(),
      "sync run insert",
    ) as Row;
    return fromRow<SyncRun>(row, RUN_MAP);
  }

  async updateSyncRun(id: string, patch: Partial<Omit<SyncRun, "id">>): Promise<SyncRun | null> {
    const row = check(
      await this.db.from("sync_runs").update(toRow(patch, RUN_MAP)).eq("id", id).select("*").maybeSingle(),
      "sync run update",
    ) as Row | null;
    return row ? fromRow<SyncRun>(row, RUN_MAP) : null;
  }

  async listSyncRuns(opts: { limit?: number; source?: JobSource } = {}): Promise<SyncRun[]> {
    let q = this.db.from("sync_runs").select("*");
    if (opts.source) q = q.eq("source", opts.source);
    const rows = check(
      await q.order("started_at", { ascending: false }).limit(opts.limit ?? 50),
      "sync run list",
    ) as Row[];
    return rows.map((r) => fromRow<SyncRun>(r, RUN_MAP));
  }

  async getSetting<T>(key: string): Promise<T | null> {
    const row = check(
      await this.db.from("app_settings").select("value").eq("key", key).maybeSingle(),
      "setting get",
    ) as { value: T } | null;
    return row ? row.value : null;
  }

  async setSetting<T>(key: string, value: T): Promise<void> {
    check(
      await this.db
        .from("app_settings")
        .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" }),
      "setting set",
    );
  }

  async deleteSetting(key: string): Promise<void> {
    check(await this.db.from("app_settings").delete().eq("key", key), "setting delete");
  }
}
