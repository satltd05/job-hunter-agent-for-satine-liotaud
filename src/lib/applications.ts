import "server-only";
import { config, features } from "./config";
import { getRepo } from "./db";
import { generateApplicationPack } from "./gemini";
import { upsertDraft, sendDraft } from "./gmail";
import { heuristicCvSuggestions, heuristicScore, templateLetter } from "./heuristic";
import { letterFileName, renderLetterPdf } from "./letter-pdf";
import { buildMimeMessage, isValidEmail, toBase64Url, type MimeAttachment } from "./mime";
import type { Application, Job } from "./types";

export class ApplicationError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "ApplicationError";
  }
}

export async function ensureApplication(jobId: string): Promise<{ job: Job; app: Application }> {
  const repo = getRepo();
  const job = await repo.getJob(jobId);
  if (!job) throw new ApplicationError("Job not found", 404);
  const app = await repo.createApplication(jobId, { recipientEmail: job.contactEmail });
  if (job.status !== "shortlisted") await repo.updateJob(job.id, { status: "shortlisted" });
  return { job, app };
}

/** Generate the cover letter, email and CV suggestions (Gemini, or a labelled template). */
export async function generateForApplication(
  appId: string,
  language: "fr" | "en",
): Promise<{ app: Application; warning?: string }> {
  const repo = getRepo();
  const app = await repo.getApplication(appId);
  if (!app) throw new ApplicationError("Application not found", 404);
  const [job, cv] = await Promise.all([repo.getJob(app.jobId), repo.getActiveCv()]);
  if (!job) throw new ApplicationError("Job not found", 404);
  if (!cv) throw new ApplicationError("Upload your CV first (CV page).");

  let warning: string | undefined;
  if (features.gemini) {
    try {
      const pack = await generateApplicationPack({ profile: cv.profile, cvText: cv.rawText, job, language, ownerName: config.ownerName });
      const updated = await repo.updateApplication(app.id, {
        letterLanguage: language,
        coverLetter: pack.coverLetter,
        letterMethod: "gemini",
        cvSuggestions: pack.cvSuggestions,
        emailSubject: pack.emailSubject,
        emailBody: pack.emailBody,
        status: app.status === "preparing" ? "ready" : app.status,
      });
      return { app: updated! };
    } catch (err) {
      warning = `Gemini failed, a template was used instead: ${(err as Error).message.slice(0, 200)}`;
    }
  }

  const matching = job.matchingSkills.length ? job.matchingSkills : heuristicScore(job, cv.profile, cv.rawText).matchingSkills;
  const missing = job.missingSkills.length ? job.missingSkills : heuristicScore(job, cv.profile, cv.rawText).missingSkills;
  const t = templateLetter(job, cv.profile, matching, language, config.ownerName);
  const updated = await repo.updateApplication(app.id, {
    letterLanguage: language,
    coverLetter: t.coverLetter,
    letterMethod: "template",
    cvSuggestions: heuristicCvSuggestions(missing, job.title),
    emailSubject: t.emailSubject,
    emailBody: t.emailBody,
    status: app.status === "preparing" ? "ready" : app.status,
  });
  return { app: updated!, warning };
}

export function senderName(profileName: string | null | undefined): string {
  return profileName?.trim() || config.ownerName;
}

export async function buildLetterPdf(app: Application): Promise<{ bytes: Uint8Array; fileName: string }> {
  const repo = getRepo();
  const [job, cv] = await Promise.all([repo.getJob(app.jobId), repo.getActiveCv()]);
  if (!app.coverLetter) throw new ApplicationError("Generate or write a cover letter first.");
  const name = senderName(cv?.profile.fullName);
  const subject = app.emailSubject || `${app.letterLanguage === "fr" ? "Candidature" : "Application"} – ${job?.title ?? ""}`;
  const bytes = await renderLetterPdf({ senderName: name, language: app.letterLanguage, subject, body: app.coverLetter });
  return { bytes, fileName: letterFileName(name, app.letterLanguage) };
}

async function buildRawMessage(app: Application): Promise<string> {
  const repo = getRepo();
  const cv = await repo.getActiveCv();
  if (!app.emailSubject || !app.emailBody) throw new ApplicationError("Email subject and body are required.");
  const attachments: MimeAttachment[] = [];
  if (app.coverLetter) {
    const pdf = await buildLetterPdf(app);
    attachments.push({
      filename: pdf.fileName,
      mimeType: "application/pdf",
      contentBase64: Buffer.from(pdf.bytes).toString("base64"),
    });
  }
  if (app.attachCv && cv?.fileBase64) {
    attachments.push({ filename: cv.fileName, mimeType: cv.mimeType, contentBase64: cv.fileBase64 });
  }
  const to = app.recipientEmail && isValidEmail(app.recipientEmail) ? app.recipientEmail.trim() : null;
  return toBase64Url(buildMimeMessage({ to, subject: app.emailSubject, body: app.emailBody, attachments }));
}

/** Create or refresh the Gmail draft. Never sends anything. */
export async function saveGmailDraft(appId: string): Promise<Application> {
  if (!features.gmail) throw new ApplicationError("Gmail is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).");
  const repo = getRepo();
  const app = await repo.getApplication(appId);
  if (!app) throw new ApplicationError("Application not found", 404);
  const raw = await buildRawMessage(app);
  const { draftId } = await upsertDraft(raw, app.gmailDraftId);
  const updated = await repo.updateApplication(app.id, {
    gmailDraftId: draftId,
    status: ["preparing", "ready"].includes(app.status) ? "gmail_draft" : app.status,
  });
  return updated!;
}

export interface SendApproval {
  confirmed: boolean;
  to: string;
  subject: string;
  body: string;
}

/**
 * Send the application email — only with an explicit approval whose content
 * matches exactly what is stored (what the user reviewed in the dialog).
 */
export async function sendWithApproval(appId: string, approval: SendApproval): Promise<Application> {
  if (!features.gmail) throw new ApplicationError("Gmail is not configured.");
  if (features.locked) throw new ApplicationError("Set APP_PASSWORD before sending emails from a deployed dashboard.", 403);
  if (approval.confirmed !== true) throw new ApplicationError("Explicit approval is required to send.", 403);

  const repo = getRepo();
  const app = await repo.getApplication(appId);
  if (!app) throw new ApplicationError("Application not found", 404);
  const job = await repo.getJob(app.jobId);
  if (job?.isSample) throw new ApplicationError("This is SAMPLE data: sending is disabled. Create a draft instead.", 403);
  if (app.sentAt) throw new ApplicationError("This application was already sent.", 409);
  if (!app.recipientEmail || !isValidEmail(app.recipientEmail)) throw new ApplicationError("A valid recipient email is required.");
  if (
    approval.to.trim() !== app.recipientEmail.trim() ||
    approval.subject !== (app.emailSubject ?? "") ||
    approval.body !== (app.emailBody ?? "")
  ) {
    throw new ApplicationError("The email changed after you reviewed it. Please review and approve again.", 409);
  }

  const approvedAt = new Date().toISOString();
  // Refresh the draft with exactly the approved content, then send that draft.
  const raw = await buildRawMessage(app);
  const { draftId } = await upsertDraft(raw, app.gmailDraftId);
  await repo.updateApplication(app.id, { gmailDraftId: draftId, approvedAt });
  const { messageId } = await sendDraft(draftId);
  const updated = await repo.updateApplication(app.id, {
    gmailMessageId: messageId,
    gmailDraftId: null,
    sentAt: new Date().toISOString(),
    status: "sent",
  });
  return updated!;
}
