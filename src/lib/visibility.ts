/**
 * What a public VISITOR may see. Pure functions, used by API routes and pages.
 * Jobs are public listings; the owner's CV, letters, emails, notes and Gmail
 * account are private.
 */
import type { Application, CvRecord, Job, SyncRun } from "./types";

/** Public listing fields only; matching results and shortlist belong to the owner. */
export function publicJob(job: Job): Job {
  return { ...job, status: "new", score: null, scoreMethod: null,
    scoreExplanation: null, matchingSkills: [], missingSkills: [],
    scoredAt: null, scoreError: null, contactEmail: null };
}

export function publicRun(run: SyncRun): SyncRun {
  return { ...run, message: run.status === "error" ? "Collection unavailable. The owner can view details." : null };
}

export interface PublicCvView {
  uploaded: true;
  method: CvRecord["method"];
  uploadedAt: string;
  skills: string[];
  tools: string[];
  languages: string[];
  targetRoles: string[];
}

/** Skills-level summary only: no name, headline, summary, experience, education, file or text. */
export function publicCv(cv: CvRecord | null): PublicCvView | null {
  if (!cv) return null;
  return {
    uploaded: true,
    method: cv.method,
    uploadedAt: cv.uploadedAt,
    skills: cv.profile.skills,
    tools: cv.profile.tools,
    languages: cv.profile.languages,
    targetRoles: cv.profile.targetRoles,
  };
}

export type PublicApplicationView = Pick<
  Application,
  "id" | "jobId" | "status" | "letterMethod" | "createdAt" | "updatedAt" | "sentAt"
> & { hasLetter: boolean; private: true };

/** Pipeline status only: the letter, email, recipient, CV tips, notes and Gmail ids stay private. */
export function publicApplication(app: Application): PublicApplicationView {
  return {
    id: app.id,
    jobId: app.jobId,
    status: app.status,
    letterMethod: app.letterMethod,
    hasLetter: Boolean(app.coverLetter),
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    sentAt: app.sentAt,
    private: true,
  };
}
