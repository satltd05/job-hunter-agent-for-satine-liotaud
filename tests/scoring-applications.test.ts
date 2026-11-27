import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CvProfileData, JobInput } from "@/lib/types";

const scoreJobsWithGemini = vi.fn();
vi.mock("@/lib/gemini", async (orig) => {
  const actual = await orig<typeof import("@/lib/gemini")>();
  return { ...actual, scoreJobsWithGemini };
});

const upsertDraft = vi.fn(async () => ({ draftId: "draft-1", messageId: "m-1" }));
const sendDraft = vi.fn(async () => ({ messageId: "sent-1" }));
vi.mock("@/lib/gmail", async (orig) => {
  const actual = await orig<typeof import("@/lib/gmail")>();
  return { ...actual, upsertDraft, sendDraft };
});

const dir = mkdtempSync(path.join(tmpdir(), "jh-score-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const profile: CvProfileData = {
  fullName: "Camille Martin", headline: "Étudiante en marketing", summary: null, skills: ["Digital marketing", "SEO"], tools: ["Excel"],
  languages: ["English"], education: [], experiences: [], experienceYears: 1, targetRoles: ["Chargée de marketing"], preferredLocations: [],
};

function input(id: string, extra: Partial<JobInput> = {}): JobInput {
  return {
    source: "france_travail", collectionMode: "cloud_api", externalId: id, url: null, title: `Chargé de marketing digital ${id}`,
    company: "ACME", location: "Paris", contractType: "CDI", salary: null, remote: null,
    description: "SEO, Google Ads, réseaux sociaux, Excel, anglais.", contactEmail: null, publishedAt: null, isSample: false, ...extra,
  };
}

let n = 0;
async function setup(env: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("LOCAL_DB_PATH", path.join(dir, `db-${n++}.json`));
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
  vi.stubEnv("VERCEL", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const { getRepo } = await import("@/lib/db");
  const scoring = await import("@/lib/scoring");
  const apps = await import("@/lib/applications");
  return { repo: getRepo(), ...scoring, ...apps };
}

async function addCv(repo: Awaited<ReturnType<typeof setup>>["repo"]) {
  await repo.saveCv({
    fileName: "cv.pdf", mimeType: "application/pdf", fileSize: 3, rawText: "Étudiante master marketing digital SEO Excel anglais",
    profile, method: "heuristic", uploadedAt: new Date().toISOString(), fileBase64: Buffer.from("%PDF-1.4").toString("base64"),
  });
}

beforeEach(() => {
  scoreJobsWithGemini.mockReset();
  upsertDraft.mockClear();
  sendDraft.mockClear();
});

describe("scorePending", () => {
  it("does nothing without a CV", async () => {
    const { repo, scorePending } = await setup({});
    await repo.upsertJobs([input("1")]);
    expect(await scorePending()).toMatchObject({ scored: 0, reason: "no_cv" });
  });

  it("uses the labelled heuristic when Gemini is not configured", async () => {
    const { repo, scorePending } = await setup({});
    await addCv(repo);
    await repo.upsertJobs([input("1"), input("2")]);
    const r = await scorePending();
    expect(r).toMatchObject({ scored: 2, method: "heuristic" });
    const jobs = await repo.listJobs();
    expect(jobs.every((j) => j.scoreMethod === "heuristic" && j.score! >= 1)).toBe(true);
    expect(scoreJobsWithGemini).not.toHaveBeenCalled();
  });

  it("scores in batches of five with Gemini and stops cleanly on quota", async () => {
    const { repo, scorePending } = await setup({ GEMINI_API_KEY: "k" });
    const { GeminiError } = await import("@/lib/gemini");
    await addCv(repo);
    await repo.upsertJobs(Array.from({ length: 8 }, (_, i) => input(String(i))));
    scoreJobsWithGemini
      .mockImplementationOnce(async (_p: unknown, _t: unknown, jobs: { id: string }[]) =>
        jobs.map((j) => ({ jobId: j.id, score: 8, explanation: "ok", matchingSkills: [], missingSkills: [], method: "gemini" })),
      )
      .mockRejectedValueOnce(new GeminiError("quota", 429, true));
    const r = await scorePending();
    expect(scoreJobsWithGemini.mock.calls[0][2]).toHaveLength(5);
    expect(r).toMatchObject({ scored: 5, reason: "quota", remaining: true });
    expect((await repo.listJobsToScore(20)).length).toBe(3);
  });

  it("falls back to the heuristic for a batch when Gemini answers badly", async () => {
    const { repo, scorePending } = await setup({ GEMINI_API_KEY: "k" });
    const { GeminiError } = await import("@/lib/gemini");
    await addCv(repo);
    await repo.upsertJobs([input("1")]);
    scoreJobsWithGemini.mockRejectedValueOnce(new GeminiError("schema mismatch"));
    const r = await scorePending();
    expect(r).toMatchObject({ scored: 1, method: "mixed" });
    const [job] = await repo.listJobs();
    expect(job.scoreMethod).toBe("heuristic");
    expect(job.scoreError).toMatch(/Gemini failed/);
  });
});

describe("application approval guard", () => {
  async function prepared(sample = false) {
    const ctx = await setup({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" });
    await addCv(ctx.repo);
    const { ids } = await ctx.repo.upsertJobs([input("x", { isSample: sample, collectionMode: sample ? "sample" : "cloud_api" })]);
    const app = await ctx.repo.createApplication(ids[0], {
      recipientEmail: "rh@acme.fr",
      emailSubject: "Candidature",
      emailBody: "Bonjour",
      coverLetter: "Madame, Monsieur, voici ma lettre.",
    });
    return { ...ctx, app };
  }

  it("refuses to send without explicit approval", async () => {
    const { app, sendWithApproval } = await prepared();
    await expect(sendWithApproval(app.id, { confirmed: false, to: "rh@acme.fr", subject: "Candidature", body: "Bonjour" })).rejects.toMatchObject({ status: 403 });
    expect(sendDraft).not.toHaveBeenCalled();
  });

  it("refuses when the content differs from what was reviewed", async () => {
    const { app, sendWithApproval } = await prepared();
    await expect(sendWithApproval(app.id, { confirmed: true, to: "rh@acme.fr", subject: "Other", body: "Bonjour" })).rejects.toMatchObject({ status: 409 });
    expect(sendDraft).not.toHaveBeenCalled();
  });

  it("never sends sample offers", async () => {
    const { app, sendWithApproval } = await prepared(true);
    await expect(sendWithApproval(app.id, { confirmed: true, to: "rh@acme.fr", subject: "Candidature", body: "Bonjour" })).rejects.toThrow(/SAMPLE/);
  });

  it("sends the approved draft once, with the letter PDF and CV attached", async () => {
    const { app, sendWithApproval, repo } = await prepared();
    const sent = await sendWithApproval(app.id, { confirmed: true, to: "rh@acme.fr", subject: "Candidature", body: "Bonjour" });
    expect(sent).toMatchObject({ status: "sent", gmailMessageId: "sent-1" });
    expect(sent.approvedAt).toBeTruthy();
    const raw = Buffer.from((upsertDraft.mock.calls[0] as unknown as [string])[0], "base64url").toString("utf8");
    expect(raw).toContain("To: rh@acme.fr");
    expect(raw).toContain("application/pdf");
    expect(raw).toContain("cv.pdf");
    expect(sendDraft).toHaveBeenCalledWith("draft-1");
    await expect(sendWithApproval(app.id, { confirmed: true, to: "rh@acme.fr", subject: "Candidature", body: "Bonjour" })).rejects.toMatchObject({ status: 409 });
    expect((await repo.getApplication(app.id))!.status).toBe("sent");
  });

  it("renders the cover letter as a real PDF, replacing unsupported characters", async () => {
    const { app, buildLetterPdf } = await prepared();
    const { bytes, fileName } = await buildLetterPdf({ ...app, coverLetter: "Bonjour 👋 l’équipe – « merci »\n\nCordialement" });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(fileName).toBe("Lettre_de_motivation_Camille_Martin.pdf");
  });
});
