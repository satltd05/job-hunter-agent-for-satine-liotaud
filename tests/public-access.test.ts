import { afterEach, describe, expect, it, vi } from "vitest";
import type { Repo } from "@/lib/db/repo";
import type { Job } from "@/lib/types";
import { newJobFromInput } from "@/lib/db/merge";
import { buildSampleJobs } from "@/lib/sample-data";
import { needsOwner } from "@/proxy";
import { isOwnerSession, createSessionToken, verifySessionToken } from "@/lib/auth";
vi.mock("@/lib/viewer", () => ({ isOwner: vi.fn(async () => false) }));
vi.mock("@/lib/db", () => ({ getRepo: vi.fn() }));
import { publicRepo } from "@/lib/public-repo";

afterEach(() => vi.unstubAllEnvs());
describe("Public data boundary", () => {
  const base = newJobFromInput({ ...buildSampleJobs()[0], isSample: false }, "real", new Date().toISOString());
  const job: Job = { ...base, score: 9, scoreMethod: "gemini", scoreExplanation: "Private CV details", matchingSkills: ["Private"], status: "shortlisted", contactEmail: "private@example.com" };
  const read = vi.fn(async () => [job, { ...job, id: "sample", isSample: true }]);
  const repo = {
    kind: "supabase", persistent: true, listJobs: read, getJob: vi.fn(async () => job),
    getActiveCv: vi.fn(), listApplications: vi.fn(), getApplication: vi.fn(), getSetting: vi.fn(),
    updateJob: vi.fn(), listSyncRuns: vi.fn(async () => [{ status: "error", message: "Sensitive upstream data" }]),
  } as unknown as Repo;
  it("keeps real listings while removing matching and shortlist data", async () => {
    const jobs = await publicRepo(repo).listJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ id: "real", score: null, scoreExplanation: null, matchingSkills: [], status: "new", contactEmail: null });
    expect(await publicRepo(repo).getJob("real")).toEqual(jobs[0]);
  });
  it("never reads CVs, letters, applications, or settings from the owner store", async () => {
    const view = publicRepo(repo);
    expect(await view.getActiveCv()).toBeNull();
    expect(await view.listApplications()).toEqual([]);
    expect(await view.getApplication("x")).toBeNull();
    expect(await view.getSetting("gmail_tokens")).toBeNull();
    expect(repo.getActiveCv).not.toHaveBeenCalled();
    expect(repo.getSetting).not.toHaveBeenCalled();
    await expect(view.updateJob("real", { status: "dismissed" })).rejects.toThrow("Owner access required");
    expect(repo.updateJob).not.toHaveBeenCalled();
    // Async repository access must not become a thenable and hang SSR.
    expect(await Promise.resolve(view)).toBe(view);
  });
  it("removes upstream errors from public run history", async () => {
    expect((await publicRepo(repo).listSyncRuns())[0].message).not.toContain("Sensitive");
  });
});

describe("Access policy", () => {
  it("opens all pages and protects private API methods", () => {
    for (const path of ["/", "/jobs", "/applications", "/cv", "/sync", "/settings"]) expect(needsOwner(path, "GET")).toBe(false);
    for (const path of ["/api/cv", "/api/settings", "/api/scoring/run", "/api/sync/apify", "/api/applications"]) expect(needsOwner(path, "POST")).toBe(true);
    expect(needsOwner("/api/gmail/connect", "GET")).toBe(true);
    expect(needsOwner("/api/applications/id/letter", "GET")).toBe(false);
    expect(needsOwner("/api/ingest-unsafe", "POST")).toBe(true);
    expect(needsOwner("/api/cron/collect", "GET")).toBe(false);
  });
  it("fails closed in production without credentials and rejects extra token segments", async () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("VERCEL", "1");
    vi.stubEnv("OWNER_KEY", ""); vi.stubEnv("APP_PASSWORD", ""); vi.stubEnv("SESSION_SECRET", "");
    expect(await isOwnerSession(undefined)).toBe(false);
    vi.stubEnv("SESSION_SECRET", "isolated-test-secret");
    const token = await createSessionToken();
    expect(await verifySessionToken(token)).toBe(true);
    expect(await verifySessionToken(token + ".extra")).toBe(false);
  });
});
