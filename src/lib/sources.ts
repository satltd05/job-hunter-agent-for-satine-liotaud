import type { ApplicationStatus, CollectionMode, JobSource } from "./types";

export interface SourceMeta {
  id: JobSource;
  label: string;
  short: string;
  mode: Exclude<CollectionMode, "sample">;
  /** Accent colour used for the source dot / badge. */
  color: string;
  homepage: string;
}

export const SOURCES: Record<JobSource, SourceMeta> = {
  france_travail: {
    id: "france_travail",
    label: "France Travail",
    short: "FT",
    mode: "cloud_api",
    color: "#38bdf8",
    homepage: "https://candidat.francetravail.fr/offres/recherche",
  },
  wttj: {
    id: "wttj",
    label: "Welcome to the Jungle",
    short: "WTTJ",
    mode: "browser_extension",
    color: "#facc15",
    homepage: "https://www.welcometothejungle.com/fr/jobs",
  },
  indeed: {
    id: "indeed",
    label: "Indeed",
    short: "Indeed",
    mode: "browser_extension",
    color: "#818cf8",
    homepage: "https://fr.indeed.com/",
  },
  hellowork: {
    id: "hellowork",
    label: "HelloWork",
    short: "HW",
    mode: "browser_extension",
    color: "#f472b6",
    homepage: "https://www.hellowork.com/fr-fr/",
  },
  meteojob: {
    id: "meteojob",
    label: "Meteojob",
    short: "MJ",
    mode: "browser_extension",
    color: "#34d399",
    homepage: "https://www.meteojob.com/",
  },
};

export const SOURCE_LIST: SourceMeta[] = Object.values(SOURCES);
export const BROWSER_SOURCES = SOURCE_LIST.filter((s) => s.mode === "browser_extension");

export const MODE_LABEL: Record<CollectionMode, string> = {
  cloud_api: "Cloud · automatic",
  browser_extension: "Browser · Chrome extension",
  sample: "Sample data",
};

export const APPLICATION_STATUSES: { id: ApplicationStatus; label: string }[] = [
  { id: "preparing", label: "Preparing" },
  { id: "ready", label: "Ready to send" },
  { id: "gmail_draft", label: "Gmail draft" },
  { id: "sent", label: "Sent" },
  { id: "applied", label: "Applied (other channel)" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
  { id: "rejected", label: "Rejected" },
];

export const APPLICATION_STATUS_LABEL = Object.fromEntries(
  APPLICATION_STATUSES.map((s) => [s.id, s.label]),
) as Record<ApplicationStatus, string>;

/** Twice-daily cloud schedule, in UTC (mirrors vercel.json). */
export const CRON_SCHEDULE_UTC_HOURS = [6, 15];
