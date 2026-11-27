import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { FileRepo } from "@/lib/db/file-repo";
import { buildSampleJobs, SAMPLE_COUNT } from "@/lib/sample-data";
import type { JobInput } from "@/lib/types";

const dir = mkdtempSync(path.join(tmpdir(), "jh-repo-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const base: JobInput = {
  source: "indeed",
  collectionMode: "browser_extension",
  externalId: "jk1",
  url: "https://fr.indeed.com/viewjob?jk=jk1",
  title: "Business Developer",
  company: "Kelvio",
  location: "Paris",
  contractType: null,
  salary: null,
  remote: null,
  description: "Short snippet",
  contactEmail: null,
  publishedAt: null,
  isSample: false,
};

describe("FileRepo", () => {
  const repo = new FileRepo(path.join(dir, "db.json"));

  it("inserts, then merges without erasing data", async () => {
    const r1 = await repo.upsertJobs([base, { ...base, externalId: "jk2", title: "Sales" }]);
    expect(r1).toMatchObject({ inserted: 2, updated: 0 });
    const r2 = await repo.upsertJobs([{ ...base, description: null, salary: "40K €" }]);
    expect(r2).toMatchObject({ inserted: 0, updated: 1 });
    const job = (await repo.listJobs()).find((j) => j.externalId === "jk1")!;
    expect(job.description).toBe("Short snippet");
    expect(job.salary).toBe("40K €");
  });

  it("keeps the score unless the description becomes much richer", async () => {
    const job = (await repo.listJobs()).find((j) => j.externalId === "jk1")!;
    await repo.updateJob(job.id, { score: 7, scoreMethod: "gemini", scoreExplanation: "ok" });
    await repo.upsertJobs([{ ...base, company: "Kelvio SAS" }]);
    expect((await repo.getJob(job.id))!.score).toBe(7);
    await repo.upsertJobs([{ ...base, description: "Full description ".repeat(30) }]);
    const after = (await repo.getJob(job.id))!;
    expect(after.score).toBeNull();
    expect(after.description).toContain("Full description");
  });

  it("lists jobs to score, excluding dismissed ones", async () => {
    const jobs = await repo.listJobs();
    await repo.updateJob(jobs[0].id, { status: "dismissed" });
    const toScore = await repo.listJobsToScore(10);
    expect(toScore.find((j) => j.id === jobs[0].id)).toBeUndefined();
  });

  it("stores applications, sync runs and settings", async () => {
    const job = (await repo.listJobs())[0];
    const app = await repo.createApplication(job.id, { recipientEmail: "rh@kelvio.fr" });
    expect(await repo.createApplication(job.id)).toMatchObject({ id: app.id });
    const updated = await repo.updateApplication(app.id, { coverLetter: "Madame, Monsieur", status: "ready" });
    expect(updated).toMatchObject({ status: "ready", coverLetter: "Madame, Monsieur", recipientEmail: "rh@kelvio.fr" });

    const run = await repo.createSyncRun({
      source: "france_travail", mode: "cloud_api", trigger: "cron", status: "running",
      startedAt: new Date().toISOString(), finishedAt: null, found: 0, inserted: 0, updated: 0, scored: 0, message: null,
    });
    await repo.updateSyncRun(run.id, { status: "success", found: 12 });
    expect((await repo.listSyncRuns({ source: "france_travail" }))[0]).toMatchObject({ status: "success", found: 12 });

    await repo.setSetting("k", { a: 1 });
    expect(await repo.getSetting("k")).toEqual({ a: 1 });
    await repo.deleteSetting("k");
    expect(await repo.getSetting("k")).toBeNull();
  });

  it("keeps only the latest CV and never returns the file in saveCv", async () => {
    const profile = { fullName: null, headline: null, summary: null, skills: [], tools: [], languages: [], education: [], experiences: [], experienceYears: null, targetRoles: [], preferredLocations: [] };
    await repo.saveCv({ fileName: "a.pdf", mimeType: "application/pdf", fileSize: 1, rawText: "a", profile, method: "heuristic", uploadedAt: "2026-01-01", fileBase64: "AAA" });
    const saved = await repo.saveCv({ fileName: "b.pdf", mimeType: "application/pdf", fileSize: 1, rawText: "b", profile, method: "heuristic", uploadedAt: "2026-01-02", fileBase64: "BBB" });
    expect(saved).not.toHaveProperty("fileBase64");
    expect((await repo.getActiveCv())!.fileName).toBe("b.pdf");
  });

  it("loads and removes clearly-flagged sample data only", async () => {
    const sample = buildSampleJobs();
    expect(sample).toHaveLength(SAMPLE_COUNT);
    expect(sample.every((s) => s.isSample && s.collectionMode === "sample" && s.url === null && /example\.com$/.test(s.contactEmail!))).toBe(true);
    expect(sample.every((s) => /\(exemple\)/.test(s.company!))).toBe(true);
    await repo.upsertJobs(sample);
    const before = (await repo.listJobs()).length;
    expect(await repo.deleteSampleData()).toBe(SAMPLE_COUNT);
    expect((await repo.listJobs()).length).toBe(before - SAMPLE_COUNT);
    expect((await repo.listJobs()).some((j) => j.isSample)).toBe(false);
  });
});
