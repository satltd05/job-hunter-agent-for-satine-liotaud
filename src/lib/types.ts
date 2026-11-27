// Shared domain types (safe to import from client and server code).

export type JobSource = "france_travail" | "wttj" | "indeed" | "hellowork" | "meteojob";
export type BrowserSource = Exclude<JobSource, "france_travail">;

/** How a job reached the database. */
export type CollectionMode = "cloud_api" | "browser_extension" | "sample";

export type JobStatus = "new" | "shortlisted" | "dismissed";
export type ScoreMethod = "gemini" | "heuristic";

export interface Job {
  id: string;
  source: JobSource;
  collectionMode: CollectionMode;
  externalId: string;
  url: string | null;
  title: string;
  company: string | null;
  location: string | null;
  contractType: string | null;
  salary: string | null;
  remote: string | null;
  description: string | null;
  contactEmail: string | null;
  publishedAt: string | null;
  collectedAt: string;
  updatedAt: string;
  isSample: boolean;
  status: JobStatus;
  score: number | null;
  scoreMethod: ScoreMethod | null;
  scoreExplanation: string | null;
  matchingSkills: string[];
  missingSkills: string[];
  scoredAt: string | null;
  scoreError: string | null;
}

/** Listing fields provided by a collector (API or extension). */
export type JobInput = Pick<
  Job,
  | "source"
  | "collectionMode"
  | "externalId"
  | "url"
  | "title"
  | "company"
  | "location"
  | "contractType"
  | "salary"
  | "remote"
  | "description"
  | "contactEmail"
  | "publishedAt"
  | "isSample"
>;

export type JobPatch = Partial<
  Pick<
    Job,
    | "status"
    | "score"
    | "scoreMethod"
    | "scoreExplanation"
    | "matchingSkills"
    | "missingSkills"
    | "scoredAt"
    | "scoreError"
    | "description"
  >
>;

export interface ScoreResult {
  jobId: string;
  score: number;
  explanation: string;
  matchingSkills: string[];
  missingSkills: string[];
  method: ScoreMethod;
}

export interface CvProfileData {
  fullName: string | null;
  headline: string | null;
  summary: string | null;
  skills: string[];
  tools: string[];
  languages: string[];
  education: string[];
  experiences: { title: string; company: string | null; period: string | null }[];
  experienceYears: number | null;
  targetRoles: string[];
  preferredLocations: string[];
}

export interface CvRecord {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  rawText: string;
  profile: CvProfileData;
  method: ScoreMethod;
  uploadedAt: string;
}

/** CV with the original file, used only server-side for Gmail attachments. */
export interface CvRecordWithFile extends CvRecord {
  fileBase64: string | null;
}

export type ApplicationStatus =
  | "preparing"
  | "ready"
  | "gmail_draft"
  | "sent"
  | "applied"
  | "interview"
  | "offer"
  | "rejected";

export type LetterMethod = "gemini" | "template";

export interface CvSuggestion {
  section: string;
  suggestion: string;
  reason: string;
  priority: "high" | "medium" | "low";
}

export interface Application {
  id: string;
  jobId: string;
  status: ApplicationStatus;
  letterLanguage: "fr" | "en";
  coverLetter: string | null;
  letterMethod: LetterMethod | null;
  cvSuggestions: CvSuggestion[];
  recipientEmail: string | null;
  emailSubject: string | null;
  emailBody: string | null;
  attachCv: boolean;
  gmailDraftId: string | null;
  gmailMessageId: string | null;
  approvedAt: string | null;
  sentAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ApplicationPatch = Partial<
  Omit<Application, "id" | "jobId" | "createdAt" | "updatedAt">
>;

export type SyncTrigger = "cron" | "manual" | "extension";
export type SyncStatus = "running" | "success" | "partial" | "error";

export interface SyncRun {
  id: string;
  source: JobSource;
  mode: Exclude<CollectionMode, "sample">;
  trigger: SyncTrigger;
  status: SyncStatus;
  startedAt: string;
  finishedAt: string | null;
  found: number;
  inserted: number;
  updated: number;
  scored: number;
  message: string | null;
}

export interface SearchPrefs {
  /** Each keyword is searched separately (max 5). */
  keywords: string[];
  /** City / area typed into the browser job sites (e.g. "Paris"). */
  locationLabel: string;
  /** France Travail department codes, comma-separated (e.g. "75,92"). */
  departements: string;
  /** France Travail contract codes (CDI, CDD, MIS, SAI...). Empty = all. */
  contractTypes: string[];
  /** Only offers published in the last N days (France Travail). */
  publishedSinceDays: 1 | 3 | 7 | 14 | 31;
  /** Max offers fetched per keyword (France Travail, max 150). */
  maxResultsPerKeyword: number;
}

export interface GmailTokens {
  refreshToken: string;
  accessToken: string | null;
  expiresAt: number | null;
  email: string | null;
  connectedAt: string;
}
